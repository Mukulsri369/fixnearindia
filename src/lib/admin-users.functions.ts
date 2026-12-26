import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canViewAllRequests } from "./request-view-rules";

async function isCurrentUserAdmin(context: any) {
  const { data } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  return canViewAllRequests(data ? [data.role] : []);
}

async function listAllAuthUsers(supabaseAdmin: any) {
  const users: Array<{ id: string; email?: string }> = [];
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
    if (!(await isCurrentUserAdmin(context))) {
      return { authorized: false, repairRequests: [], amcRequests: [], repairCount: 0, amcCount: 0 };
    }

    const offset = (data.page - 1) * 100;
    const [repairsResult, amcsResult] = await Promise.all([
      context.supabase
        .from("repair_requests")
        .select("id, brand, model, issue_description, city, state, status, created_at, categories(name), customer_assets(name)", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 99),
      context.supabase
        .from("amc_requests")
        .select("id, requested_days, service_notes, city, state, status, created_at, customer_assets(name, brand, model, categories(name))", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 99),
    ]);

    if (repairsResult.error) throw new Error(`Failed to load repair requests: ${repairsResult.error.message}`);
    if (amcsResult.error) throw new Error(`Failed to load AMC requests: ${amcsResult.error.message}`);
    return {
      authorized: true,
      repairRequests: repairsResult.data ?? [],
      amcRequests: amcsResult.data ?? [],
      repairCount: repairsResult.count ?? 0,
      amcCount: amcsResult.count ?? 0,
    };
  });

export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!isAdmin) throw new Error("Admin access required");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, created_at")
      .eq("role", "admin")
      .order("created_at", { ascending: true });
    if (error) throw new Error(`Failed to load admins: ${error.message}`);

    const users = await listAllAuthUsers(supabaseAdmin);
    const emailById = new Map(users.map((u) => [u.id, u.email ?? ""]));

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("user_id, full_name")
      .in("user_id", (roles ?? []).map((r) => r.user_id));
    const nameById = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name ?? ""]));

    return (roles ?? []).map((r) => ({
      userId: r.user_id,
      email: emailById.get(r.user_id) ?? "Unknown account",
      fullName: nameById.get(r.user_id) ?? "",
      since: r.created_at,
      isSelf: r.user_id === context.userId,
    }));
  });

export const grantAdminByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ email: z.string().email().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!isAdmin) throw new Error("Admin access required");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();

    const users = await listAllAuthUsers(supabaseAdmin);
    const target = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (!target) throw new Error("No account exists with that email. Ask them to sign up first.");

    const { error } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: target.id, role: "admin" }, { onConflict: "user_id,role" });
    if (error) throw new Error(`Could not grant admin: ${error.message}`);

    return { ok: true, email: target.email ?? email };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!isAdmin) throw new Error("Admin access required");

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

    return { ok: true };
  });
