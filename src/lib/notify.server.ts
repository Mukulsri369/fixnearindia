/** Server-only notification helpers (service role: writes rows for other users). */
import { scoreTechnicianJobMatch } from "./request-view-rules";

type NewRequestInfo = {
  requestId: string;
  categoryId: string | null;
  city: string | null;
  district?: string | null;
  state?: string | null;
  pincode: string | null;
  categoryName?: string | null;
  brand?: string | null;
  model?: string | null;
  equipment?: string | null;
  issueDescription?: string | null;
  priority?: string | null;
};

/**
 * Notifies approved technicians in the same category whose service area
 * (city, district, pincode, or pan-India) matches the request, prioritizing
 * equipment/brand capability matches. Sends both in-app notification and email.
 */
export async function notifyMatchingTechnicians(info: NewRequestInfo) {
  if (!info.categoryId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: techs } = await supabaseAdmin
    .from("technicians")
    .select(
      `id, city, district, state, pincode, contact_email, is_approved, is_available, profile_id,
       technician_categories!inner (category_id),
       technician_service_areas (city, district, state, pincode, pan_india),
       technician_capabilities (category, equipment, brand)`,
    )
    .eq("is_approved", true)
    .eq("technician_categories.category_id", info.categoryId);

  if (!techs?.length) return;

  const scored = (techs as any[])
    .map((t) => {
      const match = scoreTechnicianJobMatch({
        base: { city: t.city, district: t.district, pincode: t.pincode, state: t.state },
        serviceAreas: Array.isArray(t.technician_service_areas) ? t.technician_service_areas : [],
        capabilities: Array.isArray(t.technician_capabilities) ? t.technician_capabilities : [],
        target: {
          city: info.city,
          district: info.district,
          pincode: info.pincode,
          state: info.state,
          brand: info.brand,
          equipment: info.equipment,
        },
      });
      return { tech: t, match };
    })
    .filter(({ match }) => match.areaMatched)
    .sort((a, b) => b.match.score - a.match.score);

  if (!scored.length) return;

  const profileIds = scored.map(({ tech }) => tech.profile_id).filter(Boolean);
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, user_id")
    .in("id", profileIds);

  const userByProfile = new Map((profiles ?? []).map((p) => [p.id, p.user_id]));
  const userIds = Array.from(new Set((profiles ?? []).map((p) => p.user_id).filter(Boolean)));
  if (!userIds.length) return;

  const device =
    [info.brand, info.model].filter(Boolean).join(" ") ||
    info.equipment ||
    info.categoryName ||
    "device";

  await supabaseAdmin.from("notifications").insert(
    scored
      .map(({ tech, match }) => {
        const user_id = userByProfile.get(tech.profile_id);
        if (!user_id) return null;
        return {
          user_id,
          type: "new_request",
          title: match.brandMatched || match.equipmentMatched ? "Strong match: new repair job" : "New repair job near you",
          body: `${device} repair needed in ${info.city ?? "your area"}${info.pincode ? ` (${info.pincode})` : ""}.`,
          data: { repair_request_id: info.requestId },
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null),
  );

  // Send email alerts to matched technicians (best effort; safe no-op if Resend unset)
  try {
    const emailSet = new Set<string>();
    for (const { tech } of scored) {
      if (typeof tech.contact_email === "string" && tech.contact_email.trim()) {
        emailSet.add(tech.contact_email.trim().toLowerCase());
      }
    }
    if (emailSet.size < userIds.length) {
      const lookup = await Promise.all(
        userIds.slice(0, 25).map((uid) =>
          supabaseAdmin.auth.admin
            .getUserById(uid)
            .then((res) => res.data?.user?.email?.trim().toLowerCase() ?? "")
            .catch(() => ""),
        ),
      );
      for (const addr of lookup) {
        if (addr) emailSet.add(addr);
      }
    }
    const recipients = Array.from(emailSet).slice(0, 50);
    if (recipients.length > 0) {
      const { sendMatchedJobAlertEmail } = await import("./email-templates.server");
      await sendMatchedJobAlertEmail({
        to: recipients,
        deviceLabel: device,
        city: info.city ?? "your service area",
        pincode: info.pincode,
        issueSummary: info.issueDescription ?? `${device} repair request awaiting a technician.`,
        priority: info.priority ?? null,
      });
    }
  } catch (emailError) {
    console.error("[Email] Matched job alert failed:", emailError);
  }
}

/** Notifies a technician (by technician row id) that the customer picked them. */
export async function notifyTechnicianSelected(technicianId: string, requestId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: tech } = await supabaseAdmin
    .from("technicians")
    .select("profile_id")
    .eq("id", technicianId)
    .maybeSingle();
  if (!tech?.profile_id) return;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("user_id")
    .eq("id", tech.profile_id)
    .maybeSingle();
  if (!profile?.user_id) return;

  await supabaseAdmin.from("notifications").insert({
    user_id: profile.user_id,
    type: "assignment_accepted",
    title: "You've been selected for a repair job",
    body: "The customer accepted your offer. Open your jobs to start the repair.",
    data: { repair_request_id: requestId },
  });
}

export async function notifyAmcOpportunity(info: {
  requestId: string;
  categoryId: string;
  city: string;
  pincode: string;
  assetName: string;
  invitedTechnicianId: string | null;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let query = supabaseAdmin
    .from("technicians")
    .select(
      "id, city, district, pincode, profile_id, technician_categories!inner(category_id), technician_service_areas(city, district, pincode, pan_india)",
    )
    .eq("is_approved", true)
    .eq("technician_categories.category_id", info.categoryId);
  if (info.invitedTechnicianId) query = query.eq("id", info.invitedTechnicianId);
  const { data: technicians } = await query;

  const matches = (technicians ?? []).filter((technician: any) => {
    if (info.invitedTechnicianId) return true;
    const match = scoreTechnicianJobMatch({
      base: { city: technician.city, district: technician.district, pincode: technician.pincode },
      serviceAreas: Array.isArray(technician.technician_service_areas) ? technician.technician_service_areas : [],
      capabilities: [],
      target: { city: info.city, pincode: info.pincode },
    });
    return match.areaMatched;
  });

  if (!matches.length) return;
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, user_id")
    .in("id", matches.map((technician: any) => technician.profile_id));
  if (!profiles?.length) return;
  await supabaseAdmin.from("notifications").insert(
    profiles.map((profile) => ({
      user_id: profile.user_id,
      type: info.invitedTechnicianId ? "amc_invitation" : "new_amc_request",
      title: info.invitedTechnicianId ? "Customer invited you for an AMC" : "New AMC opportunity",
      body: `${info.assetName} needs AMC coverage in ${info.city}.`,
      data: { amc_request_id: info.requestId },
    })),
  );
}
