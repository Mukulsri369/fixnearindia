import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function processAmcLifecycle() {
  const now = new Date().toISOString();
  const { data: expiring } = await supabaseAdmin
    .from("amc_contracts")
    .select("id, customer_id, asset_id, amc_request_id, ends_at, reminder_7d_sent_at, expiry_notice_sent_at")
    .eq("status", "active")
    .lte("ends_at", new Date(Date.now() + 7 * 86400000).toISOString());

  for (const contract of expiring ?? []) {
    if (contract.ends_at <= now) {
      const { data: updated } = await supabaseAdmin
        .from("amc_contracts")
        .update({ status: "expired", expiry_notice_sent_at: now })
        .eq("id", contract.id)
        .eq("status", "active")
        .select("id")
        .maybeSingle();

      if (!updated) continue;

      await supabaseAdmin.from("amc_requests").update({ status: "expired" }).eq("id", contract.amc_request_id);

      if (!contract.expiry_notice_sent_at) {
        await supabaseAdmin.from("notifications").insert({
          user_id: contract.customer_id,
          type: "amc_expired",
          title: "Your AMC has expired",
          body: "Your AMC has ended. New repair requests will be shared with matching technicians until you reactivate it.",
          data: {
            amc_request_id: contract.amc_request_id,
            contract_id: contract.id,
            asset_id: contract.asset_id,
          },
        });
      }
    } else if (!contract.reminder_7d_sent_at) {
      const { data: claimed } = await supabaseAdmin
        .from("amc_contracts")
        .update({ reminder_7d_sent_at: now })
        .eq("id", contract.id)
        .is("reminder_7d_sent_at", null)
        .select("id")
        .maybeSingle();

      if (!claimed) continue;

      await supabaseAdmin.from("notifications").insert({
        user_id: contract.customer_id,
        type: "amc_expiring",
        title: "Your AMC expires soon",
        body: `Your AMC ends on ${new Date(contract.ends_at).toLocaleDateString("en-IN")}. Reactivate it to keep direct technician coverage.`,
        data: {
          amc_request_id: contract.amc_request_id,
          contract_id: contract.id,
          asset_id: contract.asset_id,
        },
      });
    }
  }
}