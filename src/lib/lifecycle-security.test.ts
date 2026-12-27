import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_PERMISSIONS_FALSE,
  ALL_PERMISSIONS_TRUE,
  canSubmitStaffAmcProposal,
  resolveJobClaimOutcome,
} from "./request-view-rules";
import {
  checkRateLimit,
  detectUploadedFileType,
  resetRateLimitBucketsForTests,
  sanitizeBaseFileName,
  validateUploadedFile,
} from "./upload-security";

test("resolveJobClaimOutcome allows valid open job matching technician category", () => {
  const decision = resolveJobClaimOutcome({
    exists: true,
    amcContractId: null,
    customerId: "cust-1",
    actorUserId: "tech-user-1",
    categoryId: "cat-ac",
    technicianCategoryIds: ["cat-ac", "cat-fridge"],
    currentStatus: "open",
    claimedRowExists: true,
  });
  assert.deepEqual(decision, { ok: true });
});

test("resolveJobClaimOutcome handles conflict, AMC, self-accept, and category mismatch", () => {
  assert.deepEqual(
    resolveJobClaimOutcome({
      exists: false,
      actorUserId: "tech-1",
      technicianCategoryIds: ["cat-ac"],
    }).ok,
    false,
  );

  const amc = resolveJobClaimOutcome({
    exists: true,
    amcContractId: "amc-123",
    customerId: "cust-1",
    actorUserId: "tech-1",
    categoryId: "cat-ac",
    technicianCategoryIds: ["cat-ac"],
    currentStatus: "open",
  });
  assert.equal(amc.ok, false);
  if (!amc.ok) assert.equal(amc.reason, "amc_reserved");

  const self = resolveJobClaimOutcome({
    exists: true,
    customerId: "tech-1",
    actorUserId: "tech-1",
    categoryId: "cat-ac",
    technicianCategoryIds: ["cat-ac"],
    currentStatus: "open",
  });
  assert.equal(self.ok, false);
  if (!self.ok) assert.equal(self.reason, "self_accept");

  const mismatch = resolveJobClaimOutcome({
    exists: true,
    customerId: "cust-1",
    actorUserId: "tech-1",
    categoryId: "cat-tv",
    technicianCategoryIds: ["cat-ac"],
    currentStatus: "open",
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.reason, "category_mismatch");

  const alreadyAssigned = resolveJobClaimOutcome({
    exists: true,
    customerId: "cust-1",
    actorUserId: "tech-1",
    categoryId: "cat-ac",
    technicianCategoryIds: ["cat-ac"],
    currentStatus: "assigned",
  });
  assert.equal(alreadyAssigned.ok, false);
  if (!alreadyAssigned.ok) assert.equal(alreadyAssigned.reason, "already_claimed");

  // Simulates concurrent race where pre-check saw 'open' but atomic UPDATE returned null
  const raceLost = resolveJobClaimOutcome({
    exists: true,
    actorUserId: "tech-1",
    technicianCategoryIds: ["cat-ac"],
    claimedRowExists: false,
  });
  assert.equal(raceLost.ok, false);
  if (!raceLost.ok) assert.equal(raceLost.reason, "already_claimed");
});

test("canSubmitStaffAmcProposal enforces admin and sub-admin can_view_amcs authorization", () => {
  assert.deepEqual(
    canSubmitStaffAmcProposal({ isAdmin: true, isSubAdmin: false, permissions: ALL_PERMISSIONS_FALSE }),
    { allowed: true, senderRole: "admin" },
  );

  assert.deepEqual(
    canSubmitStaffAmcProposal({
      isAdmin: false,
      isSubAdmin: true,
      permissions: { ...ALL_PERMISSIONS_FALSE, can_view_amcs: true },
    }),
    { allowed: true, senderRole: "sub_admin" },
  );

  const deniedSubAdmin = canSubmitStaffAmcProposal({
    isAdmin: false,
    isSubAdmin: true,
    permissions: { ...ALL_PERMISSIONS_TRUE, can_view_amcs: false },
  });
  assert.equal(deniedSubAdmin.allowed, false);

  const deniedCustomer = canSubmitStaffAmcProposal({
    isAdmin: false,
    isSubAdmin: false,
    permissions: ALL_PERMISSIONS_TRUE,
  });
  assert.equal(deniedCustomer.allowed, false);
});

test("upload-security validates real magic bytes and rejects spoofed or oversized files", () => {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pdfHeader = new TextEncoder().encode("%PDF-1.7\n");
  const webpHeader = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const fakePng = new TextEncoder().encode("<script>alert(1)</script>");

  assert.equal(detectUploadedFileType(pngHeader)?.mimeType, "image/png");
  assert.equal(detectUploadedFileType(jpegHeader)?.mimeType, "image/jpeg");
  assert.equal(detectUploadedFileType(pdfHeader)?.mimeType, "application/pdf");
  assert.equal(detectUploadedFileType(webpHeader)?.mimeType, "image/webp");
  assert.equal(detectUploadedFileType(fakePng), null);

  assert.equal(validateUploadedFile(fakePng, { allowedKinds: ["png", "jpeg", "webp"] }).ok, false);
  assert.equal(validateUploadedFile(pdfHeader, { allowedKinds: ["png", "jpeg", "webp"] }).ok, false);
  assert.equal(validateUploadedFile(pdfHeader, { allowedKinds: ["png", "jpeg", "webp", "pdf"] }).ok, true);
  assert.equal(
    validateUploadedFile(pngHeader, { allowedKinds: ["png"], maxBytes: 4 }).ok,
    false,
  );
  assert.equal(sanitizeBaseFileName("../evil name.exe.png", "jpg"), "evil_name_exe.jpg");
});

test("checkRateLimit enforces sliding window limit and recovers after expiry", () => {
  resetRateLimitBucketsForTests();
  const base = 1_000_000;
  assert.equal(checkRateLimit("u1", { maxRequests: 2, windowMs: 1000, now: base }).allowed, true);
  assert.equal(checkRateLimit("u1", { maxRequests: 2, windowMs: 1000, now: base + 100 }).allowed, true);
  const blocked = checkRateLimit("u1", { maxRequests: 2, windowMs: 1000, now: base + 200 });
  assert.equal(blocked.allowed, false);
  assert.equal(checkRateLimit("u1", { maxRequests: 2, windowMs: 1000, now: base + 1200 }).allowed, true);
});
