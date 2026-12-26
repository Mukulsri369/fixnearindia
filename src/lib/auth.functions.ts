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

    if (!profile) {
      return { hasTechnicianApplication: false, isApproved: false, technicianId: null };
    }

    const { data: technician, error: technicianError } = await context.supabase
      .from("technicians")
      .select("id, is_approved")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (technicianError) {
      throw new Error(`Failed to load technician status: ${technicianError.message}`);
    }

    return {
      hasTechnicianApplication: !!technician,
      isApproved: !!technician?.is_approved,
      technicianId: technician?.id ?? null,
    };
  });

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

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    const { data: technicianApplication } = profile
      ? await context.supabase
          .from("technicians")
          .select("id, is_approved, avg_rating, total_reviews")
          .eq("profile_id", profile.id)
          .maybeSingle()
      : { data: null };

    const isApprovedTechnician = !!technicianApplication?.is_approved;
    const effectiveRoles = isApprovedTechnician && !roles.includes("technician") ? [...roles, "technician"] : roles;
    const role = roles.includes("admin")
      ? "admin"
      : effectiveRoles.includes("technician")
        ? "technician"
        : (effectiveRoles[0] ?? null);

    return {
      role,
      roles: effectiveRoles,
      isAdmin: roles.includes("admin"),
      isTechnician: effectiveRoles.includes("technician"),
      hasTechnicianApplication: !!technicianApplication,
      isTechnicianApproved: isApprovedTechnician,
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
