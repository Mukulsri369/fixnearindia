import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const createRepairRequestSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().min(5).max(120),
  issueDescription: z.string().min(20).max(2000),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  segment: z.string().max(60).optional(),
  equipmentType: z.string().max(120).optional(),
  categoryId: z.string().uuid(),
  pincode: z.string().min(6).max(10),
  city: z.string().min(2).max(100),
  district: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  address: z.string().max(500).optional(),
  preferredVisitTime: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
});

export const createRepairRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => createRepairRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: asset, error: assetError } = await context.supabase
      .from("customer_assets")
      .select("id, name, category_id, brand, model, categories(name)")
      .eq("id", data.assetId)
      .eq("customer_id", context.userId)
      .single();

    if (assetError || !asset) {
      throw new Error("Select an asset registered to your account");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { processAmcLifecycle } = await import("./amc-lifecycle.server");
    await processAmcLifecycle();
    const { data: activeAmc } = await supabaseAdmin
      .from("amc_contracts")
      .select("id, technician_id, response_sla_hours")
      .eq("asset_id", asset.id)
      .eq("customer_id", context.userId)
      .eq("status", "active")
      .gt("ends_at", new Date().toISOString())
      .maybeSingle();
    const responseDueAt = activeAmc
      ? new Date(Date.now() + activeAmc.response_sla_hours * 60 * 60 * 1000).toISOString()
      : null;

    const categoryObj: any = Array.isArray((asset as any).categories)
      ? (asset as any).categories[0]
      : (asset as any).categories;
    const categoryName = (categoryObj?.name as string | undefined) ?? null;

    const baseInsert = {
      customer_id: context.userId,
      asset_id: asset.id,
      brand: data.brand?.trim() || asset.brand,
      model: data.model?.trim() || asset.model,
      category_id: asset.category_id,
      pincode: data.pincode,
      city: data.city,
      state: data.state,
      address: data.address,
      issue_description: data.issueDescription,
      preferred_visit_time: data.preferredVisitTime || null,
      priority: data.priority,
      status: activeAmc ? "assigned" : "open",
      amc_contract_id: activeAmc?.id ?? null,
      response_due_at: responseDueAt,
    };

    const extendedInsert = {
      ...baseInsert,
      title: data.title,
      district: data.district?.trim() || null,
      segment: data.segment?.trim() || null,
      equipment_type: data.equipmentType?.trim() || null,
    };

    let { data: request, error } = await (supabaseAdmin.from("repair_requests") as any)
      .insert(extendedInsert)
      .select("id")
      .single();

    // Graceful fallback if additive migration 20261226040000 hasn't been applied yet
    if (error && (error.code === "42703" || error.code === "PGRST204" || /column/i.test(String(error.message)))) {
      const retry = await supabaseAdmin.from("repair_requests").insert(baseInsert).select("id").single();
      request = retry.data;
      error = retry.error;
    }

    if (error || !request) {
      throw new Error(`Failed to create repair request: ${error?.message ?? "unknown"}`);
    }

    const deviceLabel =
      [baseInsert.brand, baseInsert.model].filter(Boolean).join(" ") ||
      data.equipmentType?.trim() ||
      (asset as any).name ||
      categoryName ||
      "Equipment";

    // Send booking confirmation email to customer (best effort)
    try {
      const customerEmail = String((context.claims as any)?.email ?? "").trim();
      const { data: customerProfile } = await context.supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (customerEmail) {
        const { sendRepairBookingConfirmationEmail } = await import("./email-templates.server");
        await sendRepairBookingConfirmationEmail({
          to: customerEmail,
          customerName: customerProfile?.full_name ?? "Customer",
          deviceLabel,
          city: data.city,
          pincode: data.pincode,
          preferredVisitTime: data.preferredVisitTime || null,
          requestId: request.id,
          amcAssigned: Boolean(activeAmc),
        });
      }
    } catch (emailError) {
      console.error("[Email] Customer booking confirmation failed:", emailError);
    }

    if (activeAmc) {
      const { error: assignmentError } = await supabaseAdmin.from("request_assignments").insert({
        repair_request_id: request.id,
        technician_id: activeAmc.technician_id,
        status: "accepted",
        accepted_at: new Date().toISOString(),
      });
      if (assignmentError) throw new Error(`Failed to assign your AMC technician: ${assignmentError.message}`);
      try {
        const { notifyTechnicianSelected } = await import("./notify.server");
        await notifyTechnicianSelected(activeAmc.technician_id, request.id);
      } catch (notifyError) {
        console.error("Failed to notify AMC technician", notifyError);
      }
      return { requestId: request.id, amcAssigned: true };
    }

    try {
      const { notifyMatchingTechnicians } = await import("./notify.server");
      await notifyMatchingTechnicians({
        requestId: request.id,
        categoryId: asset.category_id,
        categoryName,
        city: data.city,
        district: data.district?.trim() || null,
        state: data.state ?? null,
        pincode: data.pincode,
        brand: baseInsert.brand,
        model: baseInsert.model,
        equipment: data.equipmentType?.trim() || (asset as any).name || null,
        issueDescription: data.issueDescription,
        priority: data.priority,
      });
    } catch (notifyError) {
      console.error("Failed to notify technicians", notifyError);
    }

    return { requestId: request.id, amcAssigned: false };
  });

export const getMyRepairRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("repair_requests")
      .select(
        `id, brand, model, issue_description, status, priority, city, pincode, preferred_visit_time, created_at, updated_at,
        categories (name), customer_assets (id, name, serial_number),
        request_assignments (id, status, technicians (id, profiles (full_name)))`
      )
      .eq("customer_id", context.userId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to load requests: ${error.message}`);
    }

    return data ?? [];
  });

export const getRepairRequest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: request, error } = await context.supabase
      .from("repair_requests")
      .select(
        `id, asset_id, amc_contract_id, response_due_at, brand, model, issue_description, status, priority, city, pincode, address, state, preferred_visit_time, created_at, updated_at, customer_id,
        categories (name), customer_assets (id, name, serial_number),
        request_assignments (id, status, accepted_at, completed_at, technicians (id, experience_years, service_radius_km, profiles (full_name, phone)))`
      )
      .eq("id", data.requestId)
      .single();

    if (error || !request) {
      throw new Error("Repair request not found");
    }

    return request;
  });

export const findMatchingTechnicians = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: request, error: requestError } = await context.supabase
      .from("repair_requests")
      .select("category_id, pincode, city, customer_id, status")
      .eq("id", data.requestId)
      .single();

    if (requestError || !request) {
      throw new Error("Repair request not found");
    }

    if (request.customer_id !== context.userId) {
      throw new Error("You can only match technicians for your own requests");
    }

    if (request.status !== "open") {
      throw new Error("This request is no longer open for matching");
    }

    if (!request.pincode || !request.city || !request.category_id) {
      throw new Error("Request location or category is missing");
    }

    const { data: technicians, error } = await context.supabase
      .from("technicians")
      .select(
        `id, experience_years, service_radius_km, pincode, city, is_approved, is_available, profiles (full_name, phone, avatar_url),
        technician_categories!inner (category_id)`
      )
      .eq("is_approved", true)
      .eq("is_available", true)
      .eq("technician_categories.category_id", request.category_id)
      .or(`city.eq.${request.city},pincode.like.${request.pincode.slice(0, 3)}%`);

    if (error) {
      throw new Error(`Failed to find technicians: ${error.message}`);
    }

    return technicians ?? [];
  });

export const requestAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid(), technicianId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: request, error: requestError } = await context.supabase
      .from("repair_requests")
      .select("customer_id, status")
      .eq("id", data.requestId)
      .single();

    if (requestError || !request) {
      throw new Error("Repair request not found");
    }

    if (request.customer_id !== context.userId) {
      throw new Error("You can only request assignments for your own requests");
    }

    if (request.status !== "open") {
      throw new Error("This request is no longer open");
    }

    const { data: existing, error: existingError } = await context.supabase
      .from("request_assignments")
      .select("id, status")
      .eq("repair_request_id", data.requestId)
      .eq("technician_id", data.technicianId)
      .maybeSingle();

    if (existingError) {
      throw new Error("Failed to check existing assignment");
    }

    if (existing && existing.status !== "rejected") {
      throw new Error("An assignment already exists for this technician");
    }

    const { data: assignment, error } = await context.supabase
      .from("request_assignments")
      .insert({
        repair_request_id: data.requestId,
        technician_id: data.technicianId,
        status: "pending",
      })
      .select("id")
      .single();

    if (error || !assignment) {
      throw new Error(`Failed to request assignment: ${error?.message ?? "unknown"}`);
    }

    return { assignmentId: assignment.id };
  });

export const getTechnicianAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!profile) return { isTechnician: false, assignments: [] };

    const { data: technician } = await context.supabase
      .from("technicians")
      .select("id")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (!technician) return { isTechnician: false, assignments: [] };

    const { data, error } = await context.supabase
      .from("request_assignments")
      .select(
        `id, status, accepted_at, completed_at, created_at, repair_notes, parts_replaced, amount,
        repair_requests (id, customer_id, asset_id, amc_contract_id, response_due_at, brand, model, issue_description, priority, city, pincode, address, preferred_visit_time, status, categories (name), customer_assets(name))`
      )
      .eq("technician_id", technician.id)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to load assignments: ${error.message}`);
    }

    const rows = data ?? [];
    const customerIds = [
      ...new Set(rows.map((r) => r.repair_requests?.customer_id).filter(Boolean) as string[]),
    ];

    let customerMap: Record<string, { full_name: string | null; phone: string | null }> = {};
    if (customerIds.length > 0) {
      const { data: customers } = await context.supabase
        .from("profiles")
        .select("user_id, full_name, phone")
        .in("user_id", customerIds);
      customerMap = Object.fromEntries(
        (customers ?? []).map((c) => [c.user_id, { full_name: c.full_name, phone: c.phone }])
      );
    }

    const assignments = rows.map((r) => ({
      ...r,
      repair_requests: r.repair_requests
        ? {
            ...r.repair_requests,
            profiles: customerMap[r.repair_requests.customer_id] ?? null,
          }
        : null,
    }));

    return { isTechnician: true, assignments };
  });


export const updateAssignmentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid(), status: z.enum(["accepted", "rejected", "completed"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();

    const { data: technician } = profile
      ? await context.supabase
          .from("technicians")
          .select("id")
          .eq("profile_id", profile.id)
          .maybeSingle()
      : { data: null };

    if (!technician) {
      throw new Error("You are not registered as a technician");
    }


    const { data: assignment, error: assignmentError } = await context.supabase
      .from("request_assignments")
      .select("id, technician_id, repair_request_id, status")
      .eq("id", data.assignmentId)
      .single();

    if (assignmentError || !assignment) {
      throw new Error("Assignment not found");
    }

    if (assignment.technician_id !== technician.id) {
      throw new Error("You can only manage your own assignments");
    }

    const updates: { status: string; accepted_at?: string | null; completed_at?: string | null } = { status: data.status };
    if (data.status === "accepted") {
      updates.accepted_at = new Date().toISOString();
    }
    if (data.status === "completed") {
      updates.completed_at = new Date().toISOString();
    }
    if (data.status === "rejected") {
      updates.accepted_at = null;
    }

    const { error } = await context.supabase
      .from("request_assignments")
      .update(updates)
      .eq("id", data.assignmentId);

    if (error) {
      throw new Error(`Failed to update assignment: ${error.message}`);
    }

    if (data.status === "accepted") {
      await context.supabase.from("repair_requests").update({ status: "assigned" }).eq("id", assignment.repair_request_id);
    } else if (data.status === "completed") {
      await context.supabase.from("repair_requests").update({ status: "completed" }).eq("id", assignment.repair_request_id);
    } else if (data.status === "rejected") {
      await context.supabase.from("repair_requests").update({ status: "open" }).eq("id", assignment.repair_request_id);
    }

    return { ok: true };
  });

const uploadImageSchema = z.object({
  requestId: z.string().uuid(),
  base64Image: z.string().min(1),
  fileName: z.string().min(1),
  contentType: z.string().min(1),
});

export const uploadRepairImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => uploadImageSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: request, error: requestError } = await context.supabase
      .from("repair_requests")
      .select("customer_id")
      .eq("id", data.requestId)
      .single();

    if (requestError || !request) {
      throw new Error("Repair request not found");
    }

    if (request.customer_id !== context.userId) {
      throw new Error("You can only upload images to your own requests");
    }

    const { checkRateLimit, sanitizeBaseFileName, validateUploadedFile } = await import(
      "./upload-security"
    );
    const rate = checkRateLimit(`upload:repair:${context.userId}`, {
      maxRequests: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) {
      throw new Error(`Too many uploads. Please wait ${rate.retryAfterSec}s and try again.`);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const base64 = data.base64Image.includes(",")
      ? data.base64Image.split(",")[1]
      : data.base64Image;
    if (!base64) throw new Error("Invalid image data");
    const buffer = Buffer.from(base64, "base64");
    const check = validateUploadedFile(buffer, {
      allowedKinds: ["png", "jpeg", "webp"],
      maxBytes: 8 * 1024 * 1024,
    });
    if (!check.ok) throw new Error(check.error);

    const safeName = sanitizeBaseFileName(data.fileName, check.fileType.extension);
    const path = `${data.requestId}/${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("repair-images")
      .upload(path, buffer, {
        contentType: check.fileType.mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`);
    }

    const { data: publicUrl } = supabaseAdmin.storage.from("repair-images").getPublicUrl(path);

    const { error: insertError } = await context.supabase.from("repair_request_images").insert({
      repair_request_id: data.requestId,
      url: publicUrl.publicUrl,
    });

    if (insertError) {
      throw new Error(`Failed to save image record: ${insertError.message}`);
    }

    return { url: publicUrl.publicUrl };
  });
