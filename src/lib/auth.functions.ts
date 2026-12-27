import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

function getPlatformAdminEmail() {
  return (process.env.PLATFORM_ADMIN_EMAIL ?? "").trim().toLowerCase();
}

export const getCurrentUserProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, full_name, phone, avatar_url")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load profile: ${error.message}`);
    }

    return data;
  });

export const getTechnicianRegistrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (profileError) {
      throw new Error(`Failed to load technician status: ${profileError.message}`);
    }

    const { data: onboarding } = await context.supabase
      .from("technician_onboarding")
      .select("id, status, current_step, completion_percent")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!profile) {
      return {
        hasTechnicianApplication: !!onboarding,
        isApproved: false,
        technicianId: null,
        technicianStatus: (onboarding?.status as string | undefined) ?? "none",
      };
    }

    const { data: technician, error: technicianError } = await context.supabase
      .from("technicians")
      .select("id, is_approved, onboarding_status")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (technicianError) {
      throw new Error(`Failed to load technician status: ${technicianError.message}`);
    }

    const rawStatus =
      (technician?.onboarding_status as string | undefined) ||
      (onboarding?.status as string | undefined) ||
      (technician?.is_approved ? "active" : "none");

    return {
      hasTechnicianApplication: !!technician || !!onboarding,
      isApproved: !!technician?.is_approved,
      technicianId: technician?.id ?? null,
      technicianStatus: rawStatus,
    };
  });

type ResolvedAppRole = "admin" | "sub_admin" | "technician" | "customer";
type ResolvedTechnicianStatus =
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

const KNOWN_TECH_STATUSES = new Set<string>([
  "draft",
  "verification_required",
  "submitted",
  "under_review",
  "verified",
  "active",
  "rejected",
  "suspended",
  "inactive",
]);

export const getCurrentUserRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);

    if (error) {
      throw new Error(`Failed to load role: ${error.message}`);
    }

    const roles = (data ?? []).map((r) => r.role as string);

    const [{ data: profile }, { data: onboarding }] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("technician_onboarding")
        .select("id, status, current_step, completion_percent")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);

    const { data: technicianApplication } = profile
      ? await context.supabase
          .from("technicians")
          .select("id, is_approved, onboarding_status, review_notes, avg_rating, total_reviews")
          .eq("profile_id", profile.id)
          .maybeSingle()
      : { data: null };

    const isApprovedTechnician = !!technicianApplication?.is_approved;
    const isAdmin = roles.includes("admin");
    const isSubAdmin = roles.includes("sub_admin");
    const isStaff = isAdmin || isSubAdmin;
    const effectiveRoles =
      isApprovedTechnician && !roles.includes("technician") ? [...roles, "technician"] : roles;

    const { ALL_PERMISSIONS_FALSE, ALL_PERMISSIONS_TRUE } = await import("./request-view-rules");
    const permissions = isAdmin
      ? ALL_PERMISSIONS_TRUE
      : isSubAdmin
        ? await (await import("./staff-permissions.server")).fetchSubAdminPermissionsForUser(
            context.supabase,
            context.userId,
          )
        : ALL_PERMISSIONS_FALSE;

    const role: ResolvedAppRole = isAdmin
      ? "admin"
      : isSubAdmin
        ? "sub_admin"
        : isApprovedTechnician || effectiveRoles.includes("technician")
          ? "technician"
          : "customer";

    let rawStatus = String(
      technicianApplication?.onboarding_status ??
        onboarding?.status ??
        (isApprovedTechnician ? "active" : "none"),
    ).toLowerCase();
    if (rawStatus === "profile_incomplete") rawStatus = "draft";
    if (isApprovedTechnician && rawStatus !== "verified" && rawStatus !== "active") {
      rawStatus = "active";
    }
    const technicianStatus: ResolvedTechnicianStatus = KNOWN_TECH_STATUSES.has(rawStatus)
      ? (rawStatus as ResolvedTechnicianStatus)
      : "none";

    return {
      role,
      roles: effectiveRoles,
      isAdmin,
      isSubAdmin,
      isStaff,
      permissions,
      isTechnician: isApprovedTechnician || effectiveRoles.includes("technician"),
      hasTechnicianApplication: !!technicianApplication || !!onboarding,
      isTechnicianApproved: isApprovedTechnician,
      technicianStatus,
      onboardingStep: onboarding?.current_step ?? null,
      onboardingCompletion:
        technicianApplication?.id != null
          ? (technicianStatus === "verification_required" ? 85 : 100)
          : (onboarding?.completion_percent ?? null),
      reviewNotes: technicianApplication?.review_notes ?? null,
      avgRating: technicianApplication?.avg_rating ?? null,
      totalReviews: technicianApplication?.total_reviews ?? 0,
    };
  });


export const createProfileIfMissing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: existingProfile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!existingProfile) {
      const metadata = ((context.claims as any)?.user_metadata ?? {}) as Record<string, unknown>;
      const fullName = typeof metadata.full_name === "string" && metadata.full_name.trim() ? metadata.full_name.trim() : null;
      const phone = typeof metadata.phone === "string" && metadata.phone.trim() ? metadata.phone.trim() : null;
      const { error: profileError } = await context.supabase
        .from("profiles")
        .upsert(
          { user_id: context.userId, ...(fullName ? { full_name: fullName } : {}), ...(phone ? { phone } : {}) },
          { onConflict: "user_id", ignoreDuplicates: true },
        );
      if (profileError) {
        throw new Error(`Failed to create profile: ${profileError.message}`);
      }

      const { error: roleError } = await context.supabase
        .from("user_roles")
        .upsert({ user_id: context.userId, role: "customer" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (roleError) {
        console.error("Role creation error:", roleError);
      }
    }

    // Optional env-configured bootstrap admin email.
    const platformAdminEmail = getPlatformAdminEmail();
    const email = String((context.claims as any)?.email ?? "").toLowerCase();
    if (platformAdminEmail && email === platformAdminEmail) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: context.userId, role: "admin" }, { onConflict: "user_id, role" });
    }

    return { ok: true };

  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.auth.signOut();
  return { ok: true };
});
