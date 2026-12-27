/**
 * Server-only audit log helper.
 * Always call ONLY after verifying staff/admin access on the server.
 * Gracefully warns (never throws) if the additive migration has not been run yet.
 */

export interface RecordAuditLogInput {
  actorId: string;
  actorRole: "admin" | "sub_admin" | "system";
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(input: RecordAuditLogInput): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any).from("admin_audit_logs").insert({
      actor_id: input.actorId,
      actor_role: input.actorRole,
      action: input.action.slice(0, 100),
      target_type: input.targetType.slice(0, 60),
      target_id: input.targetId ?? null,
      target_label: input.targetLabel ? input.targetLabel.slice(0, 200) : null,
      metadata: input.metadata ?? {},
    });

    if (error) {
      const msg = String(error.message ?? "");
      if (error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(msg)) {
        console.info("[AuditLog] admin_audit_logs table missing; run migration 20261226040000_audit_log_and_lifecycle.sql.");
        return;
      }
      console.error("[AuditLog] Failed to insert audit log:", msg);
    }
  } catch (err) {
    console.error("[AuditLog] Unexpected error:", err instanceof Error ? err.message : err);
  }
}
