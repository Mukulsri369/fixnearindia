export type AppRole = "admin" | "sub_admin" | "technician" | "customer";

export type TechnicianAccountStatus =
  | "none"
  | "draft"
  | "verification_required"
  | "submitted"
  | "under_review"
  | "verified"
  | "active"
  | "rejected"
  | "suspended"
  | "inactive";

export interface SubAdminPermissions {
  can_manage_technicians: boolean;
  can_view_repairs: boolean;
  can_view_amcs: boolean;
  can_manage_contacts: boolean;
  can_manage_catalog: boolean;
  can_view_users: boolean;
}

export const ALL_PERMISSIONS_TRUE: SubAdminPermissions = {
  can_manage_technicians: true,
  can_view_repairs: true,
  can_view_amcs: true,
  can_manage_contacts: true,
  can_manage_catalog: true,
  can_view_users: true,
};

export const ALL_PERMISSIONS_FALSE: SubAdminPermissions = {
  can_manage_technicians: false,
  can_view_repairs: false,
  can_view_amcs: false,
  can_manage_contacts: false,
  can_manage_catalog: false,
  can_view_users: false,
};

export const DEFAULT_SUB_ADMIN_PERMISSIONS: SubAdminPermissions = {
  can_manage_technicians: true,
  can_view_repairs: true,
  can_view_amcs: true,
  can_manage_contacts: true,
  can_manage_catalog: true,
  can_view_users: false,
};

export function normalizeSubAdminPermissions(
  row?: Partial<SubAdminPermissions> | null,
): SubAdminPermissions {
  return {
    can_manage_technicians: row?.can_manage_technicians ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_manage_technicians,
    can_view_repairs: row?.can_view_repairs ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_view_repairs,
    can_view_amcs: row?.can_view_amcs ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_view_amcs,
    can_manage_contacts: row?.can_manage_contacts ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_manage_contacts,
    can_manage_catalog: row?.can_manage_catalog ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_manage_catalog,
    can_view_users: row?.can_view_users ?? DEFAULT_SUB_ADMIN_PERMISSIONS.can_view_users,
  };
}

export type AdminTabKey =
  | "applications"
  | "requests"
  | "contacts"
  | "catalog"
  | "users"
  | "roles"
  | "audit"
  | "inbox";

export function getAllowedAdminTabs(input: {
  isAdmin: boolean;
  isSubAdmin: boolean;
  permissions: SubAdminPermissions;
}): AdminTabKey[] {
  if (input.isAdmin) {
    return ["applications", "requests", "contacts", "catalog", "users", "roles", "audit", "inbox"];
  }
  if (!input.isSubAdmin) return [];
  const tabs: AdminTabKey[] = [];
  if (input.permissions.can_manage_technicians) tabs.push("applications");
  if (input.permissions.can_view_repairs || input.permissions.can_view_amcs) tabs.push("requests");
  if (input.permissions.can_manage_contacts) tabs.push("contacts");
  if (input.permissions.can_manage_catalog) tabs.push("catalog");
  if (input.permissions.can_view_users) tabs.push("users");
  // Sub-admins can always message Admin or request extra access
  tabs.push("inbox");
  return tabs;
}

export function isStaffRole(roles: readonly string[]) {
  return roles.includes("admin") || roles.includes("sub_admin");
}

export function canViewAllRequests(roles: readonly string[]) {
  return isStaffRole(roles);
}

export function canManagePrivilegedRoles(roles: readonly string[]) {
  return roles.includes("admin");
}

export function canViewDashboardRating(isTechnician: boolean) {
  return isTechnician;
}

export function isPendingTechnicianStatus(status: TechnicianAccountStatus) {
  return status !== "none" && status !== "verified" && status !== "active";
}

export function resolveDashboardRoleLabel(input: {
  role: AppRole;
  technicianStatus: TechnicianAccountStatus;
  isTechnicianApproved: boolean;
}): { label: string; isPendingTechnician: boolean } {
  if (input.role === "admin") {
    return { label: "Admin", isPendingTechnician: false };
  }
  if (input.role === "sub_admin") {
    return { label: "Sub-Admin", isPendingTechnician: false };
  }
  if (input.role === "technician" || input.isTechnicianApproved) {
    return { label: "Technician", isPendingTechnician: false };
  }
  if (isPendingTechnicianStatus(input.technicianStatus)) {
    if (input.technicianStatus === "draft") {
      return { label: "Technician (Draft)", isPendingTechnician: true };
    }
    if (input.technicianStatus === "rejected") {
      return { label: "Technician (Rejected)", isPendingTechnician: true };
    }
    if (input.technicianStatus === "suspended") {
      return { label: "Technician (Suspended)", isPendingTechnician: true };
    }
    if (input.technicianStatus === "inactive") {
      return { label: "Technician (Inactive)", isPendingTechnician: true };
    }
    return { label: "Technician (Pending Verification)", isPendingTechnician: true };
  }
  return { label: "Customer", isPendingTechnician: false };
}

export function matchesRequestLocation(
  request: { state?: string | null; city?: string | null },
  state?: string | null,
  city?: string | null,
) {
  const selectedState = state?.trim();
  const selectedCity = city?.trim();
  return (
    (!selectedState || request.state === selectedState) &&
    (!selectedCity || (request.city ?? "").toLowerCase() === selectedCity.toLowerCase())
  );
}

export interface TechnicianAreaCandidate {
  city?: string | null;
  district?: string | null;
  pincode?: string | null;
  state?: string | null;
  pan_india?: boolean | null;
}

export interface TechnicianCapabilityCandidate {
  category?: string | null;
  equipment?: string | null;
  brand?: string | null;
}

export interface JobLocationTarget {
  city?: string | null;
  district?: string | null;
  pincode?: string | null;
  state?: string | null;
  brand?: string | null;
  equipment?: string | null;
}

export function evaluateTechnicianAreaMatch(
  base: { city?: string | null; district?: string | null; pincode?: string | null; state?: string | null },
  serviceAreas: readonly TechnicianAreaCandidate[],
  target: JobLocationTarget,
): { matched: boolean; reason: "pincode" | "city" | "district" | "pan_india" | null } {
  const targetPin = (target.pincode ?? "").trim();
  const targetPinPrefix = targetPin.length >= 3 ? targetPin.slice(0, 3) : "";
  const targetCity = (target.city ?? "").trim().toLowerCase();
  const targetDistrict = (target.district ?? "").trim().toLowerCase();

  const candidates: TechnicianAreaCandidate[] = [
    { city: base.city, district: base.district, pincode: base.pincode, state: base.state, pan_india: false },
    ...serviceAreas,
  ];

  // Priority order: pincode -> city -> district -> pan-India
  for (const area of candidates) {
    const pin = (area.pincode ?? "").trim();
    if (targetPin && pin && (pin === targetPin || (targetPinPrefix && pin.startsWith(targetPinPrefix)))) {
      return { matched: true, reason: "pincode" };
    }
  }
  for (const area of candidates) {
    const city = (area.city ?? "").trim().toLowerCase();
    if (targetCity && city && city === targetCity) {
      return { matched: true, reason: "city" };
    }
  }
  for (const area of candidates) {
    const district = (area.district ?? "").trim().toLowerCase();
    if (targetDistrict && district && district === targetDistrict) {
      return { matched: true, reason: "district" };
    }
    if (targetCity && district && district === targetCity) {
      return { matched: true, reason: "district" };
    }
  }
  for (const area of candidates) {
    if (area.pan_india) {
      return { matched: true, reason: "pan_india" };
    }
  }
  return { matched: false, reason: null };
}

export function scoreTechnicianJobMatch(input: {
  base: { city?: string | null; district?: string | null; pincode?: string | null; state?: string | null };
  serviceAreas: readonly TechnicianAreaCandidate[];
  capabilities: readonly TechnicianCapabilityCandidate[];
  target: JobLocationTarget;
}): {
  areaMatched: boolean;
  areaReason: "pincode" | "city" | "district" | "pan_india" | null;
  brandMatched: boolean;
  equipmentMatched: boolean;
  score: number;
} {
  const area = evaluateTechnicianAreaMatch(input.base, input.serviceAreas, input.target);
  const targetBrand = (input.target.brand ?? "").trim().toLowerCase();
  const targetEquipment = (input.target.equipment ?? "").trim().toLowerCase();

  const brandMatched =
    !!targetBrand &&
    input.capabilities.some((cap) => (cap.brand ?? "").trim().toLowerCase() === targetBrand);
  const equipmentMatched =
    !!targetEquipment &&
    input.capabilities.some((cap) => {
      const eq = (cap.equipment ?? "").trim().toLowerCase();
      return !!eq && (eq === targetEquipment || targetEquipment.includes(eq) || eq.includes(targetEquipment));
    });

  let score = 0;
  if (area.reason === "pincode") score += 40;
  else if (area.reason === "city") score += 35;
  else if (area.reason === "district") score += 25;
  else if (area.reason === "pan_india") score += 10;
  if (brandMatched) score += 20;
  if (equipmentMatched) score += 20;

  return {
    areaMatched: area.matched,
    areaReason: area.reason,
    brandMatched,
    equipmentMatched,
    score,
  };
}

export type JobClaimDecision =
  | { ok: true }
  | {
      ok: false;
      reason: "not_found" | "amc_reserved" | "self_accept" | "category_mismatch" | "already_claimed";
      message: string;
    };

export function resolveJobClaimOutcome(input: {
  exists: boolean;
  amcContractId?: string | null;
  customerId?: string | null;
  actorUserId: string;
  categoryId?: string | null;
  technicianCategoryIds: readonly string[];
  currentStatus?: string | null;
  claimedRowExists?: boolean;
}): JobClaimDecision {
  if (!input.exists) {
    return { ok: false, reason: "not_found", message: "Repair request not found" };
  }
  if (input.amcContractId) {
    return {
      ok: false,
      reason: "amc_reserved",
      message: "This repair is reserved under an AMC contract",
    };
  }
  if (input.customerId && input.customerId === input.actorUserId) {
    return {
      ok: false,
      reason: "self_accept",
      message: "You cannot accept your own repair request",
    };
  }
  if (input.categoryId && !input.technicianCategoryIds.includes(input.categoryId)) {
    return {
      ok: false,
      reason: "category_mismatch",
      message: "This repair category does not match your technician profile",
    };
  }
  if (input.currentStatus && input.currentStatus !== "open") {
    return {
      ok: false,
      reason: "already_claimed",
      message: "This job has already been claimed by another technician.",
    };
  }
  if (input.claimedRowExists === false) {
    return {
      ok: false,
      reason: "already_claimed",
      message: "This job has already been claimed by another technician.",
    };
  }
  return { ok: true };
}

export function canSubmitStaffAmcProposal(access: {
  isAdmin: boolean;
  isSubAdmin: boolean;
  permissions?: Partial<SubAdminPermissions> | null;
}): { allowed: true; senderRole: "admin" | "sub_admin" } | { allowed: false; message: string } {
  if (access.isAdmin) {
    return { allowed: true, senderRole: "admin" };
  }
  if (access.isSubAdmin && access.permissions?.can_view_amcs === true) {
    return { allowed: true, senderRole: "sub_admin" };
  }
  return {
    allowed: false,
    message: "You do not have permission to send AMC quote proposals.",
  };
}