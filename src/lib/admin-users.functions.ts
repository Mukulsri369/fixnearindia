import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { normalizeSubAdminPermissions } from "./request-view-rules";

const loadStaffHelpers = () => import("./staff-permissions.server");

async function listAllAuthUsers(supabaseAdmin: any) {
  const users: Array<{ id: string; email?: string; created_at?: string }> = [];
  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error("Failed to load user accounts");
    const batch = data?.users ?? [];
    users.push(...batch);
    if (batch.length < perPage) break;
  }
  return users;
}

export const getAdminRequestOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ page: z.number().int().min(1).default(1) }).parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { getStaffAccess } = await loadStaffHelpers();
    const access = await getStaffAccess(context);
    if (!access.isStaff) {
      return {
        authorized: false,
        canViewRepairs: false,
        canViewAmcs: false,
        repairRequests: [],
        amcRequests: [],
        repairCount: 0,
        amcCount: 0,
      };
    }

    const canViewRepairs = access.isAdmin || access.permissions.can_view_repairs;
    const canViewAmcs = access.isAdmin || access.permissions.can_view_amcs;
    const offset = (data.page - 1) * 100;

    const [repairsResult, amcsResult] = await Promise.all([
      canViewRepairs
        ? context.supabase
            .from("repair_requests")
            .select(
              "id, brand, model, issue_description, city, state, status, created_at, categories(name), customer_assets(name)",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id")
            .range(offset, offset + 99)
        : Promise.resolve({ data: [], count: 0, error: null }),
      canViewAmcs
        ? context.supabase
            .from("amc_requests")
            .select(
              "id, requested_days, service_notes, city, state, status, created_at, customer_assets(name, brand, model, categories(name))",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id")
            .range(offset, offset + 99)
        : Promise.resolve({ data: [], count: 0, error: null }),
    ]);

    if (repairsResult.error) throw new Error(`Failed to load repair requests: ${repairsResult.error.message}`);
    if (amcsResult.error) throw new Error(`Failed to load AMC requests: ${amcsResult.error.message}`);
    return {
      authorized: true,
      canViewRepairs,
      canViewAmcs,
      repairRequests: repairsResult.data ?? [],
      amcRequests: amcsResult.data ?? [],
      repairCount: repairsResult.count ?? 0,
      amcCount: amcsResult.count ?? 0,
    };
  });

export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role, created_at")
      .in("role", ["admin", "sub_admin"] as any)
      .order("created_at", { ascending: true });
    if (error) throw new Error(`Failed to load staff accounts: ${error.message}`);

    const users = await listAllAuthUsers(supabaseAdmin);
    const emailById = new Map(users.map((u) => [u.id, u.email ?? ""]));
    const userIds = Array.from(new Set((roles ?? []).map((r) => r.user_id)));

    const { data: profiles } = userIds.length
      ? await supabaseAdmin.from("profiles").select("user_id, full_name").in("user_id", userIds)
      : { data: [] };
    const nameById = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name ?? ""]));

    return (roles ?? []).map((r) => ({
      userId: r.user_id,
      role: String(r.role) as "admin" | "sub_admin",
      email: emailById.get(r.user_id) ?? "Unknown account",
      fullName: nameById.get(r.user_id) ?? "",
      since: r.created_at,
      isSelf: r.user_id === context.userId,
    }));
  });

export const listDirectoryUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    const { isAdmin } = await assertStaffPermission(context, "can_view_users");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [users, rolesRes, profilesRes, techsRes, onboardingRes] = await Promise.all([
      listAllAuthUsers(supabaseAdmin),
      supabaseAdmin.from("user_roles").select("user_id, role"),
      supabaseAdmin.from("profiles").select("id, user_id, full_name, phone"),
      supabaseAdmin.from("technicians").select("profile_id, is_approved, onboarding_status"),
      supabaseAdmin.from("technician_onboarding").select("user_id, status"),
    ]);

    const rolesByUser = new Map<string, string[]>();
    for (const row of rolesRes.data ?? []) {
      const list = rolesByUser.get(row.user_id) ?? [];
      list.push(String(row.role));
      rolesByUser.set(row.user_id, list);
    }

    const profileByUser = new Map((profilesRes.data ?? []).map((p) => [p.user_id, p]));
    const techByProfile = new Map((techsRes.data ?? []).map((t) => [t.profile_id, t]));
    const onboardingByUser = new Map((onboardingRes.data ?? []).map((o) => [o.user_id, o]));

    const directory = users.map((u) => {
      const profile = profileByUser.get(u.id);
      const tech = profile ? techByProfile.get(profile.id) : undefined;
      const onboarding = onboardingByUser.get(u.id);
      const roles = rolesByUser.get(u.id) ?? [];
      const primaryRole = roles.includes("admin")
        ? "admin"
        : roles.includes("sub_admin")
          ? "sub_admin"
          : tech?.is_approved || roles.includes("technician")
            ? "technician"
            : "customer";

      return {
        userId: u.id,
        email: u.email ?? "",
        fullName: profile?.full_name ?? "",
        phone: profile?.phone ?? "",
        role: primaryRole as "admin" | "sub_admin" | "technician" | "customer",
        roles,
        technicianStatus: tech?.onboarding_status ?? onboarding?.status ?? (tech?.is_approved ? "active" : "none"),
        isTechnicianApproved: !!tech?.is_approved,
        createdAt: u.created_at ?? null,
        isSelf: u.id === context.userId,
      };
    });

    return { canManageRoles: isAdmin, users: directory };
  });

export const grantStaffRoleByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        email: z.string().email().max(200),
        role: z.enum(["admin", "sub_admin"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();

    const users = await listAllAuthUsers(supabaseAdmin);
    const target = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (!target) throw new Error("No account exists with that email. Ask them to sign up first.");

    const { error } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: target.id, role: data.role as any }, { onConflict: "user_id,role" });
    if (error) throw new Error(`Could not grant ${data.role}: ${error.message}`);

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: `role.granted.${data.role}`,
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email ?? email,
      metadata: { role: data.role },
    });

    return { ok: true, email: target.email ?? email, role: data.role };
  });

export const revokeStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        userId: z.string().uuid(),
        role: z.enum(["admin", "sub_admin"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);

    if (data.userId === context.userId && data.role === "admin") {
      throw new Error("You cannot remove your own admin access.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("role", data.role as any);
    if (error) throw new Error(`Could not revoke ${data.role}: ${error.message}`);

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: `role.revoked.${data.role}`,
      targetType: "user",
      targetId: data.userId,
      metadata: { role: data.role },
    });

    return { ok: true };
  });

export const setUserPrimaryRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        userId: z.string().uuid(),
        role: z.enum(["admin", "sub_admin", "technician", "customer"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);

    if (data.userId === context.userId && data.role !== "admin") {
      throw new Error("You cannot demote your own admin account.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Ensure baseline customer role always exists
    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: data.userId, role: "customer" }, { onConflict: "user_id,role" });

    // Remove elevated roles other than the target role
    for (const candidate of ["admin", "sub_admin", "technician"] as const) {
      if (candidate !== data.role) {
        await supabaseAdmin
          .from("user_roles")
          .delete()
          .eq("user_id", data.userId)
          .eq("role", candidate as any);
      }
    }

    if (data.role !== "customer") {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: data.role as any }, { onConflict: "user_id,role" });
      if (error) throw new Error(`Could not assign ${data.role}: ${error.message}`);
    }

    // Keep technicians.is_approved aligned when promoting/demoting technician directly
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (profile) {
      if (data.role === "technician") {
        await supabaseAdmin
          .from("technicians")
          .update({ is_approved: true, onboarding_status: "active" } as any)
          .eq("profile_id", profile.id);
      } else {
        await supabaseAdmin
          .from("technicians")
          .update({ is_approved: false } as any)
          .eq("profile_id", profile.id);
      }
    }

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: `role.set.${data.role}`,
      targetType: "user",
      targetId: data.userId,
      metadata: { role: data.role },
    });

    return { ok: true };
  });

export const grantAdminByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ email: z.string().email().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();
    const users = await listAllAuthUsers(supabaseAdmin);
    const target = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (!target) throw new Error("No account exists with that email. Ask them to sign up first.");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: target.id, role: "admin" }, { onConflict: "user_id,role" });
    if (error) throw new Error(`Could not grant admin: ${error.message}`);
    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: "role.granted.admin",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email ?? email,
      metadata: { role: "admin" },
    });

    return { ok: true, email: target.email ?? email };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdminAccess } = await loadStaffHelpers();
    await assertAdminAccess(context);
    if (data.userId === context.userId) {
      throw new Error("You cannot remove your own admin access.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("role", "admin");
    if (error) throw new Error(`Could not revoke admin: ${error.message}`);
    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: "role.revoked.admin",
      targetType: "user",
      targetId: data.userId,
      metadata: { role: "admin" },
    });

    return { ok: true };
  });

export const listContactMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_contacts");
    const { data, error } = await context.supabase
      .from("contact_messages")
      .select("id, name, email, subject, message, status, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(`Failed to load contact messages: ${error.message}`);
    return data ?? [];
  });

export const updateContactMessageStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        messageId: z.string().uuid(),
        status: z.enum(["new", "read", "resolved"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_contacts");
    const { error } = await context.supabase
      .from("contact_messages")
      .update({ status: data.status })
      .eq("id", data.messageId);
    if (error) throw new Error(`Failed to update message status: ${error.message}`);
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Sub-Admin Permissions & Escalations (Admin <-> Sub-Admin)           */
/* ------------------------------------------------------------------ */

export const listSubAdminPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminAccess, isMissingTableError } = await loadStaffHelpers();
    await assertAdminAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: subRoles, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, created_at")
      .eq("role", "sub_admin" as any)
      .order("created_at", { ascending: true });
    if (roleError) throw new Error(`Failed to load sub-admins: ${roleError.message}`);

    const userIds = Array.from(new Set((subRoles ?? []).map((r) => r.user_id)));
    if (userIds.length === 0) {
      return { migrationPending: false, items: [] };
    }

    const [users, profilesRes, permsRes] = await Promise.all([
      listAllAuthUsers(supabaseAdmin),
      supabaseAdmin.from("profiles").select("user_id, full_name").in("user_id", userIds),
      (supabaseAdmin as any)
        .from("sub_admin_permissions")
        .select(
          "user_id, can_manage_technicians, can_view_repairs, can_view_amcs, can_manage_contacts, can_manage_catalog, can_view_users, updated_at",
        )
        .in("user_id", userIds),
    ]);

    const migrationPending = isMissingTableError(permsRes.error);
    if (permsRes.error && !migrationPending) {
      throw new Error(`Failed to load sub-admin permissions: ${permsRes.error.message}`);
    }

    const emailById = new Map(users.map((u) => [u.id, u.email ?? ""]));
    const nameById = new Map((profilesRes.data ?? []).map((p) => [p.user_id, p.full_name ?? ""]));
    const permsById = new Map<string, any>(
      ((permsRes.data ?? []) as any[]).map((row) => [row.user_id, row]),
    );

    return {
      migrationPending,
      items: (subRoles ?? []).map((r) => {
        const permRow = permsById.get(r.user_id);
        return {
          userId: r.user_id,
          email: emailById.get(r.user_id) ?? "Unknown account",
          fullName: nameById.get(r.user_id) ?? "",
          since: r.created_at,
          updatedAt: permRow?.updated_at ?? null,
          permissions: normalizeSubAdminPermissions(permRow),
        };
      }),
    };
  });

export const updateSubAdminPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        userId: z.string().uuid(),
        can_manage_technicians: z.boolean(),
        can_view_repairs: z.boolean(),
        can_view_amcs: z.boolean(),
        can_manage_contacts: z.boolean(),
        can_manage_catalog: z.boolean(),
        can_view_users: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdminAccess, isMissingTableError } = await loadStaffHelpers();
    await assertAdminAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await (supabaseAdmin as any).from("sub_admin_permissions").upsert(
      {
        user_id: data.userId,
        can_manage_technicians: data.can_manage_technicians,
        can_view_repairs: data.can_view_repairs,
        can_view_amcs: data.can_view_amcs,
        can_manage_contacts: data.can_manage_contacts,
        can_manage_catalog: data.can_manage_catalog,
        can_view_users: data.can_view_users,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    if (error) {
      if (isMissingTableError(error)) {
        throw new Error("Please run migration 20261226030000_sub_admin_permissions.sql in Supabase first.");
      }
      throw new Error(`Could not save permissions: ${error.message}`);
    }

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: "admin",
      action: "permissions.updated",
      targetType: "sub_admin",
      targetId: data.userId,
      metadata: {
        can_manage_technicians: data.can_manage_technicians,
        can_view_repairs: data.can_view_repairs,
        can_view_amcs: data.can_view_amcs,
        can_manage_contacts: data.can_manage_contacts,
        can_manage_catalog: data.can_manage_catalog,
        can_view_users: data.can_view_users,
      },
    });

    return { ok: true };
  });

export const sendAdminEscalation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        subject: z.string().trim().min(3).max(160),
        message: z.string().trim().min(5).max(2000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertStaffAccess, isMissingTableError } = await loadStaffHelpers();
    await assertStaffAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: created, error } = await (supabaseAdmin as any)
      .from("admin_escalations")
      .insert({
        sender_id: context.userId,
        subject: data.subject,
        message: data.message,
        status: "open",
      })
      .select("id")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        throw new Error("Please run migration 20261226030000_sub_admin_permissions.sql in Supabase first.");
      }
      throw new Error(`Could not send message to Admin: ${error.message}`);
    }

    // Notify all Admins in-app so the escalation appears immediately in NotificationBell
    const { data: admins } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");

    const adminIds = Array.from(
      new Set((admins ?? []).map((a) => a.user_id).filter((id) => id !== context.userId)),
    );
    if (adminIds.length > 0) {
      await supabaseAdmin.from("notifications").insert(
        adminIds.map((adminId) => ({
          user_id: adminId,
          type: "admin_escalation",
          title: `Sub-Admin request: ${data.subject}`,
          body: data.message.slice(0, 180),
          data: { tab: "inbox", escalation_id: created?.id ?? null } as any,
        })),
      );

      // Email all admins via Resend (safe no-op if RESEND_API_KEY unset)
      try {
        const [{ data: senderProfile }, adminAuthLookups] = await Promise.all([
          supabaseAdmin.from("profiles").select("full_name").eq("user_id", context.userId).maybeSingle(),
          Promise.all(
            adminIds.map((adminId) =>
              supabaseAdmin.auth.admin
                .getUserById(adminId)
                .then((res) => res.data?.user?.email?.trim() || "")
                .catch(() => ""),
            ),
          ),
        ]);
        const adminEmails = Array.from(new Set(adminAuthLookups.filter(Boolean)));
        const senderEmail = String((context.claims as any)?.email ?? "").trim() || null;
        if (adminEmails.length > 0) {
          const { sendAdminEscalationEmail } = await import("./email-templates.server");
          await sendAdminEscalationEmail({
            to: adminEmails,
            senderName: senderProfile?.full_name || "Sub-Admin",
            senderEmail,
            subject: data.subject,
            message: data.message,
          });
        }
      } catch (emailErr) {
        console.error("[Email] Admin escalation email failed:", emailErr);
      }
    }

    return { ok: true, id: created?.id ?? null };
  });

export const listAdminEscalations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffAccess, isMissingTableError } = await loadStaffHelpers();
    const access = await assertStaffAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let query = (supabaseAdmin as any)
      .from("admin_escalations")
      .select("id, sender_id, subject, message, status, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (!access.isAdmin) {
      query = query.eq("sender_id", context.userId);
    }

    const { data: rows, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        return { migrationPending: true, items: [] };
      }
      throw new Error(`Failed to load escalations: ${error.message}`);
    }

    const senderIds = Array.from(new Set(((rows ?? []) as any[]).map((r) => r.sender_id as string)));
    const [users, profilesRes] = await Promise.all([
      senderIds.length ? listAllAuthUsers(supabaseAdmin) : Promise.resolve([]),
      senderIds.length
        ? supabaseAdmin.from("profiles").select("user_id, full_name").in("user_id", senderIds)
        : Promise.resolve({ data: [] }),
    ]);

    const emailById = new Map(users.map((u) => [u.id, u.email ?? ""]));
    const nameById = new Map(((profilesRes.data ?? []) as any[]).map((p) => [p.user_id, p.full_name ?? ""]));

    return {
      migrationPending: false,
      items: ((rows ?? []) as any[]).map((r) => ({
        id: r.id as string,
        senderId: r.sender_id as string,
        senderEmail: emailById.get(r.sender_id) ?? "",
        senderName: nameById.get(r.sender_id) ?? "",
        subject: r.subject as string,
        message: r.message as string,
        status: r.status as "open" | "acknowledged" | "resolved",
        createdAt: r.created_at as string,
        updatedAt: r.updated_at as string,
      })),
    };
  });

export const updateAdminEscalationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        escalationId: z.string().uuid(),
        status: z.enum(["open", "acknowledged", "resolved"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdminAccess, isMissingTableError } = await loadStaffHelpers();
    await assertAdminAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await (supabaseAdmin as any)
      .from("admin_escalations")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.escalationId);

    if (error) {
      if (isMissingTableError(error)) {
        throw new Error("Please run migration 20261226030000_sub_admin_permissions.sql in Supabase first.");
      }
      throw new Error(`Could not update request status: ${error.message}`);
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Admin Analytics Summary & Audit Trail                               */
/* ------------------------------------------------------------------ */

export const getAdminAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffAccess } = await loadStaffHelpers();
    await assertStaffAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [pendingTechs, activeJobs, completedThisWeek, openAmcs] = await Promise.all([
      supabaseAdmin
        .from("technicians")
        .select("id", { count: "exact", head: true })
        .in("onboarding_status", ["submitted", "under_review", "verification_required"]),
      supabaseAdmin
        .from("repair_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["open", "assigned", "in_progress"]),
      supabaseAdmin
        .from("request_assignments")
        .select("id", { count: "exact", head: true })
        .eq("status", "completed")
        .gte("completed_at", weekAgoIso),
      supabaseAdmin
        .from("amc_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["open", "selected"]),
    ]);

    return {
      pendingTechnicianApprovals: pendingTechs.count ?? 0,
      activeJobs: activeJobs.count ?? 0,
      completedRepairsThisWeek: completedThisWeek.count ?? 0,
      openAmcRequests: openAmcs.count ?? 0,
    };
  });

export const listAdminAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminAccess, isMissingTableError } = await loadStaffHelpers();
    await assertAdminAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: logs, error } = await (supabaseAdmin as any)
      .from("admin_audit_logs")
      .select("id, actor_id, actor_role, action, target_type, target_id, target_label, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      if (isMissingTableError(error)) {
        return { migrationPending: true, items: [] };
      }
      throw new Error(`Failed to load audit logs: ${error.message}`);
    }

    const rows = (logs ?? []) as any[];
    const actorIds = Array.from(new Set(rows.map((r) => r.actor_id).filter(Boolean) as string[]));

    const [users, profilesRes] = await Promise.all([
      actorIds.length ? listAllAuthUsers(supabaseAdmin) : Promise.resolve([]),
      actorIds.length
        ? supabaseAdmin.from("profiles").select("user_id, full_name").in("user_id", actorIds)
        : Promise.resolve({ data: [] }),
    ]);

    const emailById = new Map(users.map((u) => [u.id, u.email ?? ""]));
    const nameById = new Map(((profilesRes.data ?? []) as any[]).map((p) => [p.user_id, p.full_name ?? ""]));

    return {
      migrationPending: false,
      items: rows.map((r) => ({
        id: r.id as string,
        actorId: (r.actor_id as string | null) ?? null,
        actorRole: r.actor_role as "admin" | "sub_admin" | "system",
        actorName: (r.actor_id ? nameById.get(r.actor_id) : "") || "",
        actorEmail: (r.actor_id ? emailById.get(r.actor_id) : "") || "",
        action: r.action as string,
        targetType: r.target_type as string,
        targetId: (r.target_id as string | null) ?? null,
        targetLabel: (r.target_label as string | null) ?? null,
        metadataJson: r.metadata ? JSON.stringify(r.metadata) : "{}",
        createdAt: r.created_at as string,
      })),
    };
  });
