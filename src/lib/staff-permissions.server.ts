import {
  ALL_PERMISSIONS_FALSE,
  ALL_PERMISSIONS_TRUE,
  DEFAULT_SUB_ADMIN_PERMISSIONS,
  type SubAdminPermissions,
  canManagePrivilegedRoles,
  isStaffRole,
  normalizeSubAdminPermissions,
} from "./request-view-rules";

export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = String(error.message ?? "");
  return /does not exist|schema cache/i.test(msg);
}

export async function fetchSubAdminPermissionsForUser(
  supabase: any,
  userId: string,
): Promise<SubAdminPermissions> {
  const { data, error } = await supabase
    .from("sub_admin_permissions")
    .select(
      "can_manage_technicians, can_view_repairs, can_view_amcs, can_manage_contacts, can_manage_catalog, can_view_users",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return DEFAULT_SUB_ADMIN_PERMISSIONS;
    }
    throw new Error(`Failed to load sub-admin permissions: ${error.message}`);
  }

  return normalizeSubAdminPermissions(data);
}

export interface StaffAccessContext {
  roles: string[];
  isAdmin: boolean;
  isSubAdmin: boolean;
  isStaff: boolean;
  permissions: SubAdminPermissions;
}

export async function getStaffAccess(context: {
  supabase: any;
  userId: string;
}): Promise<StaffAccessContext> {
  const { data, error } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId);

  if (error) {
    throw new Error(`Failed to verify role access: ${error.message}`);
  }

  const roles = (data ?? []).map((r: { role: string }) => String(r.role));
  const isAdmin = canManagePrivilegedRoles(roles);
  const isSubAdmin = roles.includes("sub_admin");
  const isStaff = isStaffRole(roles);

  const permissions = isAdmin
    ? ALL_PERMISSIONS_TRUE
    : isSubAdmin
      ? await fetchSubAdminPermissionsForUser(context.supabase, context.userId)
      : ALL_PERMISSIONS_FALSE;

  return { roles, isAdmin, isSubAdmin, isStaff, permissions };
}

export async function assertAdminAccess(context: {
  supabase: any;
  userId: string;
}): Promise<StaffAccessContext> {
  const access = await getStaffAccess(context);
  if (!access.isAdmin) {
    throw new Error("Admin access required");
  }
  return access;
}

export async function assertStaffAccess(context: {
  supabase: any;
  userId: string;
}): Promise<StaffAccessContext> {
  const access = await getStaffAccess(context);
  if (!access.isStaff) {
    throw new Error("Staff access required");
  }
  return access;
}

const PERMISSION_LABELS: Record<keyof SubAdminPermissions, string> = {
  can_manage_technicians: "Technician Approvals",
  can_view_repairs: "Repair Requests",
  can_view_amcs: "AMC Requests",
  can_manage_contacts: "Contact Messages",
  can_manage_catalog: "Catalog Requests",
  can_view_users: "User Directory",
};

export async function assertStaffPermission(
  context: { supabase: any; userId: string },
  permission: keyof SubAdminPermissions,
): Promise<StaffAccessContext> {
  const access = await assertStaffAccess(context);
  if (!access.isAdmin && !access.permissions[permission]) {
    throw new Error(`You do not have access to ${PERMISSION_LABELS[permission]}. Ask an Admin to enable it.`);
  }
  return access;
}
