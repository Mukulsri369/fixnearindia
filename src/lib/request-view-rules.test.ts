import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import {
  DEFAULT_SUB_ADMIN_PERMISSIONS,
  canManagePrivilegedRoles,
  canViewAllRequests,
  canViewDashboardRating,
  evaluateTechnicianAreaMatch,
  getAllowedAdminTabs,
  isStaffRole,
  matchesRequestLocation,
  normalizeSubAdminPermissions,
  resolveDashboardRoleLabel,
  scoreTechnicianJobMatch,
} from "./request-view-rules.ts";

describe("request dashboard rules", () => {
  test("admins and sub_admins can see all repair and AMC requests", () => {
    assert.equal(canViewAllRequests(["admin", "customer"]), true);
    assert.equal(canViewAllRequests(["sub_admin", "customer"]), true);
    assert.equal(canViewAllRequests(["customer", "technician"]), false);
  });
  test("only admins can manage privileged roles", () => {
    assert.equal(canManagePrivilegedRoles(["admin"]), true);
    assert.equal(canManagePrivilegedRoles(["sub_admin", "customer"]), false);
    assert.equal(canManagePrivilegedRoles(["technician"]), false);
  });
  test("sub_admin allowed tabs respect assigned permissions and always include inbox", () => {
    const restricted = normalizeSubAdminPermissions({
      can_manage_technicians: true,
      can_view_repairs: false,
      can_view_amcs: false,
      can_manage_contacts: false,
      can_manage_catalog: false,
      can_view_users: false,
    });
    assert.deepEqual(
      getAllowedAdminTabs({ isAdmin: false, isSubAdmin: true, permissions: restricted }),
      ["applications", "inbox"],
    );
    assert.deepEqual(
      getAllowedAdminTabs({ isAdmin: true, isSubAdmin: false, permissions: DEFAULT_SUB_ADMIN_PERMISSIONS }),
      ["applications", "requests", "contacts", "catalog", "users", "roles", "audit", "inbox"],
    );
    assert.deepEqual(
      getAllowedAdminTabs({ isAdmin: false, isSubAdmin: false, permissions: DEFAULT_SUB_ADMIN_PERMISSIONS }),
      [],
    );
  });
  test("isStaffRole covers admin and sub_admin only", () => {
    assert.equal(isStaffRole(["admin"]), true);
    assert.equal(isStaffRole(["sub_admin"]), true);
    assert.equal(isStaffRole(["technician"]), false);
    assert.equal(isStaffRole(["customer"]), false);
  });
  test("pending and draft technicians are never displayed as Customer", () => {
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "customer", technicianStatus: "draft", isTechnicianApproved: false }),
      { label: "Technician (Draft)", isPendingTechnician: true },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "customer", technicianStatus: "submitted", isTechnicianApproved: false }),
      { label: "Technician (Pending Verification)", isPendingTechnician: true },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "customer", technicianStatus: "verification_required", isTechnicianApproved: false }),
      { label: "Technician (Pending Verification)", isPendingTechnician: true },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "customer", technicianStatus: "rejected", isTechnicianApproved: false }),
      { label: "Technician (Rejected)", isPendingTechnician: true },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "technician", technicianStatus: "active", isTechnicianApproved: true }),
      { label: "Technician", isPendingTechnician: false },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "sub_admin", technicianStatus: "none", isTechnicianApproved: false }),
      { label: "Sub-Admin", isPendingTechnician: false },
    );
    assert.deepEqual(
      resolveDashboardRoleLabel({ role: "customer", technicianStatus: "none", isTechnicianApproved: false }),
      { label: "Customer", isPendingTechnician: false },
    );
  });
  test("customer dashboards do not show a rating tile", () => {
    assert.equal(canViewDashboardRating(false), false);
    assert.equal(canViewDashboardRating(true), true);
  });
  test("AMC state filtering excludes requests in another state", () => {
    assert.equal(matchesRequestLocation({ state: "Delhi", city: "New Delhi" }, "Delhi"), true);
    assert.equal(matchesRequestLocation({ state: "Haryana", city: "Gurugram" }, "Delhi"), false);
  });
  test("AMC city filtering narrows requests inside the selected state", () => {
    assert.equal(matchesRequestLocation({ state: "Uttar Pradesh", city: "Noida" }, "Uttar Pradesh", "noida"), true);
    assert.equal(matchesRequestLocation({ state: "Uttar Pradesh", city: "Lucknow" }, "Uttar Pradesh", "Noida"), false);
  });
  test("clearing location filters restores matching requests from all locations", () => {
    assert.equal(matchesRequestLocation({ state: "Delhi", city: "New Delhi" }, null, null), true);
    assert.equal(matchesRequestLocation({ state: "Haryana", city: "Gurugram" }, null, null), true);
  });
  test("smart area matching checks pincode, city, district, and pan-India service areas", () => {
    assert.deepEqual(
      evaluateTechnicianAreaMatch(
        { city: "Lucknow", pincode: "226001" },
        [{ city: "Noida", district: "Gautam Buddha Nagar", pincode: "201301" }],
        { city: "Noida", pincode: "201305" },
      ),
      { matched: true, reason: "pincode" },
    );
    assert.deepEqual(
      evaluateTechnicianAreaMatch(
        { city: "Lucknow", pincode: "226001" },
        [{ city: "Jaipur", district: "Jaipur" }],
        { city: "jaipur", pincode: "302001" },
      ),
      { matched: true, reason: "city" },
    );
    assert.deepEqual(
      evaluateTechnicianAreaMatch(
        { city: "Pune", pincode: "411001" },
        [{ city: "Delhi", district: "New Delhi", pan_india: true }],
        { city: "Guwahati", pincode: "781001" },
      ),
      { matched: true, reason: "pan_india" },
    );
    assert.deepEqual(
      evaluateTechnicianAreaMatch(
        { city: "Pune", pincode: "411001" },
        [],
        { city: "Guwahati", pincode: "781001" },
      ),
      { matched: false, reason: null },
    );
  });
  test("smart job match score boosts brand and equipment capability matches", () => {
    const strong = scoreTechnicianJobMatch({
      base: { city: "Noida", pincode: "201301" },
      serviceAreas: [],
      capabilities: [{ brand: "Daikin", equipment: "Split AC" }],
      target: { city: "Noida", pincode: "201301", brand: "Daikin", equipment: "Split AC" },
    });
    const weak = scoreTechnicianJobMatch({
      base: { city: "Mumbai", pincode: "400001" },
      serviceAreas: [{ pan_india: true }],
      capabilities: [],
      target: { city: "Noida", pincode: "201301", brand: "Daikin", equipment: "Split AC" },
    });
    assert.equal(strong.brandMatched, true);
    assert.equal(strong.equipmentMatched, true);
    assert.ok(strong.score > weak.score);
  });
});