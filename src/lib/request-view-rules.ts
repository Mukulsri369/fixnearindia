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
  | "inbox";

export function getAllowedAdminTabs(input: {
  isAdmin: boolean;
  isSubAdmin: boolean;
  permissions: SubAdminPermissions;
}): AdminTabKey[] {
  if (input.isAdmin) {
    return ["applications", "requests", "contacts", "catalog", "users", "roles", "inbox"];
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