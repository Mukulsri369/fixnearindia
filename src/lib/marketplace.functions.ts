import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scoreTechnicianJobMatch } from "./request-view-rules";

/* ------------------------------------------------------------------ */
/* Technician context                                                  */
/* ------------------------------------------------------------------ */

export const getTechnicianContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!profile) return { isTechnician: false, isApproved: false, technicianId: null, categoryIds: [] as string[] };

    const { data: technician } = await context.supabase
      .from("technicians")
      .select("id, is_approved, is_available, city, pincode, technician_categories (category_id)")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (!technician) return { isTechnician: false, isApproved: false, technicianId: null, categoryIds: [] as string[] };

    return {
      isTechnician: true,
      isApproved: !!technician.is_approved,
      technicianId: technician.id,
      city: technician.city,
      pincode: technician.pincode,
      categoryIds: (technician.technician_categories ?? []).map((c: { category_id: string }) => c.category_id),
    };
  });

/* ------------------------------------------------------------------ */
/* Technician: nearby open requests + express interest                 */
/* ------------------------------------------------------------------ */

export const getAvailableRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        state: z.string().max(100).nullable().optional(),
        city: z.string().max(100).nullable().optional(),
      })
      .parse(input ?? {})
  )
  .handler(async ({ data, context }) => {
    const empty = {
      isTechnician: false,
      isApproved: false,
      requests: [] as any[],
      states: [] as string[],
      cities: [] as string[],
    };

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!profile) return empty;

    const { data: technician } = await context.supabase
      .from("technicians")
      .select(
        `id, is_approved, city, district, state, pincode,
         technician_categories (category_id),
         technician_service_areas (city, district, state, pincode, pan_india),
         technician_capabilities (category, equipment, brand)`,
      )
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (!technician) return empty;
    if (!technician.is_approved) return { ...empty, isTechnician: true };

    const categoryIds = (technician.technician_categories ?? []).map((c: { category_id: string }) => c.category_id);
    if (categoryIds.length === 0) return { ...empty, isTechnician: true, isApproved: true };

    // All open requests limited to the technician's repair categories
    const { data: allRequests, error } = await context.supabase
      .from("repair_requests")
      .select(
        `id, brand, model, issue_description, priority, city, state, pincode, address,
         preferred_visit_time, status, created_at, categories (name), customer_assets (name)`,
      )
      .eq("status", "open")
      .is("amc_contract_id", null)
      .in("category_id", categoryIds)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) throw new Error(`Failed to load nearby requests: ${error.message}`);

    const rows = allRequests ?? [];

    const states = Array.from(new Set(rows.map((r) => r.state).filter(Boolean) as string[])).sort();
    const selectedState = data.state?.trim() || null;
    const selectedCity = data.city?.trim() || null;

    const cities = Array.from(
      new Set(
        rows
          .filter((r) => !selectedState || r.state === selectedState)
          .map((r) => r.city)
          .filter(Boolean) as string[],
      ),
    ).sort();

    let filtered = rows;
    if (selectedState) filtered = filtered.filter((r) => r.state === selectedState);
    if (selectedCity) filtered = filtered.filter((r) => (r.city ?? "").toLowerCase() === selectedCity.toLowerCase());

    const ids = filtered.map((r) => r.id);
    let interestedIds: string[] = [];
    if (ids.length) {
      const { data: mine } = await context.supabase
        .from("request_assignments")
        .select("repair_request_id")
        .eq("technician_id", technician.id)
        .in("repair_request_id", ids);
      interestedIds = (mine ?? []).map((m) => m.repair_request_id);
    }

    const techAreas = Array.isArray((technician as any).technician_service_areas)
      ? (technician as any).technician_service_areas
      : [];
    const techCaps = Array.isArray((technician as any).technician_capabilities)
      ? (technician as any).technician_capabilities
      : [];

    const scored = filtered.map((r: any) => {
      const assetObj = Array.isArray(r.customer_assets) ? r.customer_assets[0] : r.customer_assets;
      const match = scoreTechnicianJobMatch({
        base: {
          city: technician.city,
          district: (technician as any).district ?? null,
          pincode: technician.pincode,
          state: technician.state,
        },
        serviceAreas: techAreas,
        capabilities: techCaps,
        target: {
          city: r.city,
          state: r.state,
          pincode: r.pincode,
          brand: r.brand,
          equipment: r.equipment_type ?? assetObj?.name ?? null,
        },
      });
      return {
        ...r,
        alreadyInterested: interestedIds.includes(r.id),
        isNearby: match.areaMatched,
        areaReason: match.areaReason,
        brandMatched: match.brandMatched,
        equipmentMatched: match.equipmentMatched,
        matchScore: match.score,
      };
    });
    scored.sort((a, b) => b.matchScore - a.matchScore);

    return { isTechnician: true, isApproved: true, requests: scored, states, cities };
  });

export const expressInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ requestId: z.string().uuid(), message: z.string().min(5).max(1000) }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!profile) throw new Error("You are not registered as a technician");

    const { data: technician } = await context.supabase
      .from("technicians")
      .select("id, is_approved")
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (!technician) throw new Error("You are not registered as a technician");
    if (!technician.is_approved) throw new Error("Your technician account is awaiting admin approval");

    const { data: existing } = await context.supabase
      .from("request_assignments")
      .select("id, status")
      .eq("repair_request_id", data.requestId)
      .eq("technician_id", technician.id)
      .maybeSingle();

    if (!existing) {
      const { error } = await context.supabase.from("request_assignments").insert({
        repair_request_id: data.requestId,
        technician_id: technician.id,
        status: "interested",
      });
      if (error) throw new Error(`Failed to submit interest: ${error.message}`);
    }

    const { error: msgError } = await context.supabase.from("request_messages").insert({
      repair_request_id: data.requestId,
      technician_id: technician.id,
      sender_id: context.userId,
      sender_role: "technician",
      body: data.message,
    });
    if (msgError) throw new Error(`Failed to post message: ${msgError.message}`);

    return { ok: true };
  });

/**
 * Direct job accept with atomic status lock so two technicians cannot double-claim
 * the same open repair request.
 */
export const acceptOpenJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id, full_name")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!profile) throw new Error("You are not registered as a technician");

    const { data: technician } = await context.supabase
      .from("technicians")
      .select("id, is_approved, display_name, technician_categories (category_id)")
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (!technician) throw new Error("You are not registered as a technician");
    if (!technician.is_approved) throw new Error("Your technician account is awaiting admin approval");

    const categoryIds = (technician.technician_categories ?? []).map((c: { category_id: string }) => c.category_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { resolveJobClaimOutcome } = await import("./request-view-rules");

    // Verify request exists and belongs to technician's categories before claiming
    const { data: target, error: loadErr } = await supabaseAdmin
      .from("repair_requests")
      .select("id, customer_id, category_id, status, amc_contract_id")
      .eq("id", data.requestId)
      .maybeSingle();

    const preCheck = resolveJobClaimOutcome({
      exists: !loadErr && Boolean(target),
      amcContractId: target?.amc_contract_id,
      customerId: target?.customer_id,
      actorUserId: context.userId,
      categoryId: target?.category_id,
      technicianCategoryIds: categoryIds,
      currentStatus: target?.status,
    });
    if (!preCheck.ok) throw new Error(preCheck.message);

    // Atomic conditional lock: only succeeds if status is still 'open'
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("repair_requests")
      .update({ status: "assigned" })
      .eq("id", data.requestId)
      .eq("status", "open")
      .is("amc_contract_id", null)
      .select("id, customer_id")
      .maybeSingle();

    if (claimErr) throw new Error(`Failed to claim job: ${claimErr.message}`);
    const postCheck = resolveJobClaimOutcome({
      exists: true,
      actorUserId: context.userId,
      technicianCategoryIds: categoryIds,
      claimedRowExists: Boolean(claimed),
    });
    if (!postCheck.ok || !claimed) {
      throw new Error(postCheck.ok ? "This job has already been claimed by another technician." : postCheck.message);
    }

    const now = new Date().toISOString();
    const { error: assignErr } = await supabaseAdmin.from("request_assignments").upsert(
      {
        repair_request_id: data.requestId,
        technician_id: technician.id,
        status: "accepted",
        accepted_at: now,
      },
      { onConflict: "repair_request_id,technician_id" },
    );
    if (assignErr) {
      // Roll back the lock cleanly if assignment upsert fails
      await supabaseAdmin.from("repair_requests").update({ status: "open" }).eq("id", data.requestId).eq("status", "assigned");
      throw new Error(`Failed to assign job: ${assignErr.message}`);
    }

    // Reject any other competing interested offers on the locked request
    await supabaseAdmin
      .from("request_assignments")
      .update({ status: "rejected" })
      .eq("repair_request_id", data.requestId)
      .neq("technician_id", technician.id);

    // Notify the customer
    try {
      const techLabel = (technician as any).display_name || (profile as any).full_name || "A verified technician";
      await supabaseAdmin.from("notifications").insert({
        user_id: claimed.customer_id,
        type: "assignment_accepted",
        title: "Technician accepted your repair",
        body: `${techLabel} accepted your request and is assigned to this job.`,
        data: { repair_request_id: data.requestId },
      });
    } catch (notifyErr) {
      console.error("Failed to notify customer of accepted job", notifyErr);
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

export const getRequestMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: messages, error } = await context.supabase
      .from("request_messages")
      .select("id, body, sender_role, technician_id, sender_id, created_at")
      .eq("repair_request_id", data.requestId)
      .order("created_at", { ascending: true });

    if (error) throw new Error(`Failed to load messages: ${error.message}`);

    const rows = messages ?? [];
    const techIds = Array.from(
      new Set(rows.map((m) => m.technician_id).filter(Boolean) as string[]),
    );

    const techLabels = new Map<string, string>();
    if (techIds.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: techs } = await (supabaseAdmin.from("technicians") as any)
        .select("id, display_name, business_name, profiles(full_name)")
        .in("id", techIds);

      for (const tech of (techs ?? []) as any[]) {
        const profile = Array.isArray(tech.profiles) ? tech.profiles[0] : tech.profiles;
        const label =
          (tech.display_name as string)?.trim() ||
          (profile?.full_name as string)?.trim() ||
          (tech.business_name as string)?.trim() ||
          "Technician";
        techLabels.set(tech.id as string, label);
      }
    }

    return rows.map((m) => ({
      ...m,
      sender_label:
        m.sender_role === "customer"
          ? "Customer"
          : (m.technician_id ? techLabels.get(m.technician_id) : null) || "Technician",
    }));
  });

export const postRequestMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        requestId: z.string().uuid(),
        technicianId: z.string().uuid().nullable().optional(),
        body: z.string().min(1).max(1000),
      })
      .parse(input)
  )
  .handler(async ({ data, context }) => {
    const { data: request } = await context.supabase
      .from("repair_requests")
      .select("customer_id")
      .eq("id", data.requestId)
      .maybeSingle();

    const isCustomer = request?.customer_id === context.userId;
    let technicianId = data.technicianId ?? null;

    if (!isCustomer) {
      const { data: profile } = await context.supabase
        .from("profiles")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle();
      const { data: technician } = profile
        ? await context.supabase.from("technicians").select("id").eq("profile_id", profile.id).maybeSingle()
        : { data: null };
      if (!technician) throw new Error("You cannot post on this request");
      technicianId = technician.id;
    }

    const { error } = await context.supabase.from("request_messages").insert({
      repair_request_id: data.requestId,
      technician_id: technicianId,
      sender_id: context.userId,
      sender_role: isCustomer ? "customer" : "technician",
      body: data.body,
    });

    if (error) throw new Error(`Failed to send message: ${error.message}`);
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Customer: interested technicians + selection                        */
/* ------------------------------------------------------------------ */

export const getRequestInterests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: interests, error } = await context.supabase
      .from("request_assignments")
      .select(
        `id, technician_id, status, created_at, accepted_at, completed_at, amount, repair_notes, parts_replaced,
         technicians (id, business_name, experience_years, city, avg_rating, total_reviews, profiles (full_name, phone))`
      )
      .eq("repair_request_id", data.requestId)
      .order("created_at", { ascending: true });

    if (error) throw new Error(`Failed to load technicians: ${error.message}`);
    return interests ?? [];
  });

export const selectTechnician = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ requestId: z.string().uuid(), assignmentId: z.string().uuid() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const { data: request } = await context.supabase
      .from("repair_requests")
      .select("customer_id, status")
      .eq("id", data.requestId)
      .maybeSingle();

    if (!request) throw new Error("Repair request not found");
    if (request.customer_id !== context.userId) throw new Error("You can only assign your own requests");
    if (request.status !== "open") throw new Error("This request already has an assigned technician");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Atomically lock request from open -> assigned to prevent double-assignment races
    const { data: locked, error: statusError } = await supabaseAdmin
      .from("repair_requests")
      .update({ status: "assigned" })
      .eq("id", data.requestId)
      .eq("status", "open")
      .eq("customer_id", context.userId)
      .select("id")
      .maybeSingle();
    if (statusError) throw new Error(`Failed to update request: ${statusError.message}`);
    if (!locked) throw new Error("This request already has an assigned technician");

    const { data: accepted, error: acceptError } = await supabaseAdmin
      .from("request_assignments")
      .update({ status: "accepted", accepted_at: new Date().toISOString() })
      .eq("id", data.assignmentId)
      .eq("repair_request_id", data.requestId)
      .select("technician_id")
      .maybeSingle();
    if (acceptError || !accepted) {
      await supabaseAdmin.from("repair_requests").update({ status: "open" }).eq("id", data.requestId);
      throw new Error(`Failed to assign technician: ${acceptError?.message ?? "offer not found"}`);
    }

    await supabaseAdmin
      .from("request_assignments")
      .update({ status: "rejected" })
      .eq("repair_request_id", data.requestId)
      .neq("id", data.assignmentId);

    if (accepted.technician_id) {
      try {
        const { notifyTechnicianSelected } = await import("./notify.server");
        await notifyTechnicianSelected(accepted.technician_id, data.requestId);
      } catch (notifyError) {
        console.error("Failed to notify technician", notifyError);
      }
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Technician: jobs, work log, completion + invoice                    */
/* ------------------------------------------------------------------ */

export const startJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: assignment, error } = await context.supabase
      .from("request_assignments")
      .update({ status: "in_progress" })
      .eq("id", data.assignmentId)
      .select("repair_request_id")
      .maybeSingle();

    if (error || !assignment) throw new Error(`Failed to start job: ${error?.message ?? "not found"}`);

    await context.supabase
      .from("repair_requests")
      .update({ status: "in_progress" })
      .eq("id", assignment.repair_request_id);

    return { ok: true };
  });

export const completeJobWithInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        assignmentId: z.string().uuid(),
        repairNotes: z.string().max(2000).optional(),
        partsReplaced: z.string().max(2000).optional(),
        amount: z.number().min(0).max(1000000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: assignment, error: loadError } = await context.supabase
      .from("request_assignments")
      .select("id, technician_id, repair_request_id, status")
      .eq("id", data.assignmentId)
      .maybeSingle();

    if (loadError || !assignment) throw new Error("Assignment not found");

    const { data: request } = await context.supabase
      .from("repair_requests")
      .select("customer_id")
      .eq("id", assignment.repair_request_id)
      .maybeSingle();
    if (!request) throw new Error("Repair request not found");

    const notes = data.repairNotes?.trim() || "Repair completed.";
    const amount = typeof data.amount === "number" && Number.isFinite(data.amount) ? data.amount : 0;
    const completedAt = new Date().toISOString();

    const { error: updateError } = await context.supabase
      .from("request_assignments")
      .update({
        status: "completed",
        completed_at: completedAt,
        repair_notes: notes,
        parts_replaced: data.partsReplaced?.trim() || null,
        amount,
      })
      .eq("id", data.assignmentId);
    if (updateError) throw new Error(`Failed to complete job: ${updateError.message}`);

    const { error: invoiceError } = await context.supabase.from("invoices").upsert(
      {
        assignment_id: assignment.id,
        repair_request_id: assignment.repair_request_id,
        technician_id: assignment.technician_id,
        customer_id: request.customer_id,
        amount,
        repair_notes: notes,
        parts_replaced: data.partsReplaced?.trim() || null,
        status: "issued",
      },
      { onConflict: "assignment_id" },
    );
    if (invoiceError) throw new Error(`Failed to generate invoice: ${invoiceError.message}`);

    const { error: extErr } = await (context.supabase.from("repair_requests") as any)
      .update({
        status: "completed",
        completion_notes: notes,
        final_cost: amount,
        completed_at: completedAt,
      })
      .eq("id", assignment.repair_request_id);

    if (extErr && (extErr.code === "42703" || extErr.code === "PGRST204" || /column/i.test(String(extErr.message)))) {
      await context.supabase
        .from("repair_requests")
        .update({ status: "completed" })
        .eq("id", assignment.repair_request_id);
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Invoices                                                            */
/* ------------------------------------------------------------------ */

export const getInvoiceForRequest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: invoice, error } = await context.supabase
      .from("invoices")
      .select(
        `id, amount, repair_notes, parts_replaced, status, approved_at, paid_at, created_at,
         technicians (id, business_name, profiles (full_name, phone))`
      )
      .eq("repair_request_id", data.requestId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load invoice: ${error.message}`);
    return invoice;
  });

export const updateInvoiceStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ invoiceId: z.string().uuid(), action: z.enum(["approve", "pay"]) }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const { data: invoice, error: loadError } = await context.supabase
      .from("invoices")
      .select("id, customer_id, repair_request_id, status")
      .eq("id", data.invoiceId)
      .maybeSingle();

    if (loadError || !invoice) throw new Error("Invoice not found");
    if (invoice.customer_id !== context.userId) throw new Error("Only the customer can approve or pay this invoice");

    const now = new Date().toISOString();
    const updates =
      data.action === "approve"
        ? { status: "approved", approved_at: now }
        : { status: "paid", paid_at: now };

    const { error } = await context.supabase.from("invoices").update(updates).eq("id", data.invoiceId);
    if (error) throw new Error(`Failed to update invoice: ${error.message}`);

    if (data.action === "pay") {
      await context.supabase
        .from("repair_requests")
        .update({ status: "closed" })
        .eq("id", invoice.repair_request_id);
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Reviews                                                             */
/* ------------------------------------------------------------------ */

export const getReviewForRequest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: assignment } = await context.supabase
      .from("request_assignments")
      .select("id")
      .eq("repair_request_id", data.requestId)
      .eq("status", "completed")
      .maybeSingle();

    if (!assignment) return null;

    const { data: review, error } = await context.supabase
      .from("reviews")
      .select("id, assignment_id, rating, comment, created_at")
      .eq("assignment_id", assignment.id)
      .eq("reviewer_id", context.userId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load review: ${error.message}`);
    return review;
  });

export const submitReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        requestId: z.string().uuid(),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: request } = await context.supabase
      .from("repair_requests")
      .select("id, customer_id")
      .eq("id", data.requestId)
      .maybeSingle();

    if (!request) throw new Error("Repair request not found");
    if (request.customer_id !== context.userId) {
      throw new Error("Only the customer can review this repair");
    }

    const { data: assignment, error: assignmentError } = await context.supabase
      .from("request_assignments")
      .select("id, status, technicians(profiles(user_id))")
      .eq("repair_request_id", data.requestId)
      .eq("status", "completed")
      .maybeSingle();

    if (assignmentError || !assignment) {
      throw new Error("You can only review a completed repair");
    }

    const tech: any = Array.isArray((assignment as any).technicians)
      ? (assignment as any).technicians[0]
      : (assignment as any).technicians;
    const profile: any = Array.isArray(tech?.profiles) ? tech.profiles[0] : tech?.profiles;
    const revieweeId = profile?.user_id as string | undefined;

    if (!revieweeId) {
      throw new Error("Could not identify the technician to review");
    }
    if (revieweeId === context.userId) {
      throw new Error("You cannot review yourself");
    }

    const { data: review, error } = await context.supabase
      .from("reviews")
      .insert({
        assignment_id: assignment.id,
        reviewer_id: context.userId,
        reviewee_id: revieweeId,
        rating: data.rating,
        comment: data.comment?.trim() ? data.comment.trim() : null,
      })
      .select("id, assignment_id, rating, comment, created_at")
      .single();

    if (error) {
      if ((error as any).code === "23505") {
        throw new Error("You have already reviewed this repair.");
      }
      throw new Error(`Failed to submit review: ${error.message}`);
    }

    return review;
  });

/* ------------------------------------------------------------------ */
/* Admin: technician approvals                                         */
/* ------------------------------------------------------------------ */

const loadStaffHelpers = () => import("./staff-permissions.server");

export const getAdminTechnicians = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_technicians");

    const { data, error } = await context.supabase
      .from("technicians")
      .select(
        `id, business_name, experience_years, city, state, pincode, is_approved, is_available,
         avg_rating, total_reviews, created_at,
         profiles (full_name, phone),
         technician_categories (categories (name))`
      )
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to load technicians: ${error.message}`);
    return data ?? [];
  });

export const setTechnicianApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ technicianId: z.string().uuid(), approve: z.boolean() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    const access = await assertStaffPermission(context, "can_manage_technicians");

    const { data: technician, error: technicianLoadError } = await context.supabase
      .from("technicians")
      .select("id, profile_id, display_name, contact_email")
      .eq("id", data.technicianId)
      .maybeSingle();

    if (technicianLoadError || !technician) {
      throw new Error(`Failed to load technician: ${technicianLoadError?.message ?? "not found"}`);
    }

    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("id", technician.profile_id)
      .maybeSingle();

    if (profileError || !profile) {
      throw new Error(`Failed to load technician profile: ${profileError?.message ?? "not found"}`);
    }

    const { error } = await context.supabase
      .from("technicians")
      .update({ is_approved: data.approve })
      .eq("id", data.technicianId);

    if (error) throw new Error(`Failed to update technician: ${error.message}`);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.approve) {
      const { error: roleError } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: profile.user_id, role: "technician" }, { onConflict: "user_id, role" });

      if (roleError) throw new Error(`Failed to update technician role: ${roleError.message}`);
    } else {
      const { error: roleError } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", profile.user_id)
        .eq("role", "technician");

      if (roleError) throw new Error(`Failed to update technician role: ${roleError.message}`);
    }

    try {
      let recipientEmail = (technician as any).contact_email?.trim() || "";
      if (!recipientEmail) {
        const authLookup = await supabaseAdmin.auth.admin.getUserById(profile.user_id).catch(() => null);
        recipientEmail = authLookup?.data?.user?.email?.trim() || "";
      }
      if (recipientEmail) {
        const { sendTechnicianStatusEmail } = await import("./email-templates.server");
        await sendTechnicianStatusEmail({
          to: recipientEmail,
          technicianName: (technician as any).display_name || (profile as any).full_name || "Technician",
          status: data.approve ? "active" : "rejected",
        });
      }
    } catch (emailErr) {
      console.error("[Email] Technician approval email failed:", emailErr);
    }

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: access.isAdmin ? "admin" : "sub_admin",
      action: data.approve ? "technician.approved" : "technician.unapproved",
      targetType: "technician",
      targetId: data.technicianId,
      targetLabel: (technician as any).display_name || (profile as any).full_name || data.technicianId,
      metadata: { approve: data.approve },
    });

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Customer: browse nearby technicians                                 */
/* ------------------------------------------------------------------ */

export const getNearbyTechnicians = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        city: z.string().max(100).optional(),
        state: z.string().max(100).optional(),
        categoryId: z.string().uuid().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let query = (supabaseAdmin.from("technicians") as any)
      .select(
        "id, business_name, city, state, pincode, experience_years, avg_rating, total_reviews, is_available, contact_email, contact_phone, profiles!inner(full_name, phone), technician_categories(category_id, categories(name))",
      )
      .eq("is_approved", true)
      .order("avg_rating", { ascending: false });

    if (data.city?.trim()) query = query.ilike("city", `%${data.city.trim()}%`);
    if (data.state?.trim()) query = query.ilike("state", `%${data.state.trim()}%`);

    const { data: rows, error } = await query;
    if (error) throw new Error(`Failed to load technicians: ${error.message}`);

    const technicians = ((rows ?? []) as any[])
      .map((t) => {
        const profile = Array.isArray(t.profiles) ? t.profiles[0] : t.profiles;
        const links = (t.technician_categories ?? []) as any[];
        return {
          id: t.id as string,
          name: (profile?.full_name as string) ?? (t.business_name as string) ?? "Technician",
          businessName: (t.business_name as string) ?? null,
          city: (t.city as string) ?? null,
          state: (t.state as string) ?? null,
          pincode: (t.pincode as string) ?? null,
          experienceYears: (t.experience_years as number) ?? 0,
          rating: Number(t.avg_rating ?? 0),
          totalReviews: (t.total_reviews as number) ?? 0,
          isAvailable: !!t.is_available,
          phone: (t.contact_phone as string) ?? (profile?.phone as string) ?? null,
          email: (t.contact_email as string) ?? null,
          categoryIds: links.map((l) => l.category_id as string),
          categoryNames: links
            .map((l) => (Array.isArray(l.categories) ? l.categories[0]?.name : l.categories?.name))
            .filter(Boolean) as string[],
        };
      })
      .filter((t) => (data.categoryId ? t.categoryIds.includes(data.categoryId) : true));

    const cities = Array.from(
      new Set(((rows ?? []) as any[]).map((t) => t.city).filter(Boolean) as string[]),
    ).sort();

    return { technicians, cities };
  });
