import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { categorySlugsForCatalogCategories } from "@/lib/category-mapping";
import { z } from "zod";

const draftSchema = z.record(z.string(), z.unknown());

const fileSchema = z.object({
  base64: z.string().min(10),
  fileName: z.string().min(1).max(200),
  contentType: z.string().min(3).max(120),
  kind: z.string().min(1).max(60),
});

/* ------------------------------------------------------------------ */
/* Draft: load / save                                                  */
/* ------------------------------------------------------------------ */

export const getOnboardingState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, phone")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: draft } = await supabase
      .from("technician_onboarding")
      .select("id, current_step, completion_percent, status, data, submitted_at")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: technician } = profile
      ? await supabase
          .from("technicians")
          .select("id, onboarding_status, completion_percent, review_notes, is_approved, submitted_at")
          .eq("profile_id", profile.id)
          .maybeSingle()
      : { data: null };

    return {
      email: String((context.claims as any)?.email ?? ""),
      profile: profile ?? null,
      draft: draft ?? null,
      technician: technician ?? null,
    };
  });

export const saveOnboardingStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        currentStep: z.number().int().min(1).max(16),
        completionPercent: z.number().int().min(0).max(100),
        data: draftSchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: existing } = await supabase
      .from("technician_onboarding")
      .select("id, data")
      .eq("user_id", userId)
      .maybeSingle();

    const merged = { ...(((existing?.data as any) ?? {}) as object), ...data.data };

    if (existing) {
      const { error } = await supabase
        .from("technician_onboarding")
        .update({
          current_step: data.currentStep,
          completion_percent: data.completionPercent,
          data: merged as any,
        })
        .eq("id", existing.id);
      if (error) throw new Error(`Failed to save progress: ${error.message}`);
      return { ok: true, id: existing.id };
    }

    const { data: created, error } = await supabase
      .from("technician_onboarding")
      .insert({
        user_id: userId,
        current_step: data.currentStep,
        completion_percent: data.completionPercent,
        status: "draft",
        data: merged as any,
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(`Failed to save progress: ${error?.message ?? "unknown"}`);
    return { ok: true, id: created.id };
  });

/* ------------------------------------------------------------------ */
/* Secure document upload                                              */
/* ------------------------------------------------------------------ */

export const uploadOnboardingFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => fileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { checkRateLimit, sanitizeBaseFileName, validateUploadedFile } = await import(
      "./upload-security"
    );
    const rate = checkRateLimit(`upload:kyc:${context.userId}`, {
      maxRequests: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) {
      throw new Error(`Too many uploads. Please wait ${rate.retryAfterSec}s and try again.`);
    }

    const raw = data.base64.includes(",") ? data.base64.split(",")[1] : data.base64;
    if (!raw) throw new Error("Invalid file");
    const buffer = Buffer.from(raw, "base64");
    const check = validateUploadedFile(buffer, {
      allowedKinds: ["png", "jpeg", "webp", "pdf"],
      maxBytes: 8 * 1024 * 1024,
    });
    if (!check.ok) throw new Error(check.error);

    const safeKind = data.kind.replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeName = sanitizeBaseFileName(data.fileName, check.fileType.extension);
    const path = `${context.userId}/${safeKind}_${Date.now()}_${safeName}`;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage
      .from("technician-docs")
      .upload(path, buffer, { contentType: check.fileType.mimeType, upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);

    return { path, fileName: safeName };
  });

/* ------------------------------------------------------------------ */
/* Custom catalog requests                                             */
/* ------------------------------------------------------------------ */

export const createCatalogRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        kind: z.enum(["equipment", "brand", "skill", "service", "category"]),
        name: z.string().min(2).max(120),
        segment: z.string().max(60).optional().nullable(),
        category: z.string().max(120).optional().nullable(),
        brand: z.string().max(120).optional().nullable(),
        modelNumber: z.string().max(120).optional().nullable(),
        description: z.string().max(1000).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("custom_catalog_requests").insert({
      user_id: context.userId,
      kind: data.kind,
      name: data.name,
      segment: data.segment ?? null,
      category: data.category ?? null,
      brand: data.brand ?? null,
      model_number: data.modelNumber ?? null,
      description: data.description ?? null,
      status: "pending",
    });
    if (error) throw new Error(`Failed to submit request: ${error.message}`);
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Submit the onboarding application                                   */
/* ------------------------------------------------------------------ */

type Draft = Record<string, any>;

export const submitOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ data: draftSchema.optional() }).parse(input ?? {}))
  .handler(async ({ data: input, context }) => {
    const { supabase, userId } = context;
    const email = String((context.claims as any)?.email ?? "").trim().toLowerCase();

    const { data: draftRow } = await supabase
      .from("technician_onboarding")
      .select("id, data")
      .eq("user_id", userId)
      .maybeSingle();

    const draft = { ...(((draftRow?.data as Draft) ?? {}) as Draft), ...((input.data as Draft) ?? {}) } as Draft;

    if (draftRow && input.data) {
      await supabase
        .from("technician_onboarding")
        .update({ data: draft as any, current_step: 16, completion_percent: 100 })
        .eq("id", draftRow.id);
    }

    // keep only documents that actually finished uploading
    draft.documents = (Array.isArray(draft.documents) ? draft.documents : []).filter(
      (d: any) => d && typeof d.filePath === "string" && d.filePath.length > 0,
    );

    const hasDocuments = draft.documents.length > 0;
    const nextStatus = hasDocuments ? "submitted" : "verification_required";

    if (!draft.fullName || String(draft.fullName).trim().length < 2) throw new Error("Full name is required");
    if (!draft.phone || String(draft.phone).replace(/\D/g, "").length < 10) throw new Error("A valid phone number is required");
    if (!Array.isArray(draft.segments) || draft.segments.length === 0) throw new Error("Select at least one service segment");
    if (!Array.isArray(draft.equipment) || draft.equipment.length === 0) throw new Error("Select at least one equipment item you service");
    if (!Array.isArray(draft.services) || draft.services.length === 0) throw new Error("Select at least one service offered");
    if (!Array.isArray(draft.serviceAreas) || draft.serviceAreas.length === 0) throw new Error("Add at least one service area");
    if (!Array.isArray(draft.serviceModes) || draft.serviceModes.length === 0) throw new Error("Select at least one service mode");


    const normalizedPhone = String(draft.phone).replace(/\D/g, "");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    /* profile -------------------------------------------------------- */
    let { data: profile } = await supabase.from("profiles").select("id").eq("user_id", userId).maybeSingle();

    if (!profile) {
      const { data: created, error } = await supabase
        .from("profiles")
        .insert({ user_id: userId, full_name: draft.fullName, phone: draft.phone })
        .select("id")
        .single();
      if (error || !created) throw new Error(`Failed to create profile: ${error?.message ?? "unknown"}`);
      profile = created;
    } else {
      await supabase.from("profiles").update({ full_name: draft.fullName, phone: draft.phone }).eq("id", profile.id);
    }

    /* duplicate guard ------------------------------------------------ */
    const { data: existingTechnician } = await supabaseAdmin
      .from("technicians")
      .select("id, onboarding_status")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (existingTechnician && !["draft", "profile_incomplete", "verification_required", "rejected"].includes(String(existingTechnician.onboarding_status))) {
      // Already submitted (e.g. duplicate submit / retry) — treat as success.
      return { ok: true, alreadySubmitted: true, technicianId: existingTechnician.id };
    }


    const { data: others } = await supabaseAdmin
      .from("technicians")
      .select("id, profile_id, contact_email, contact_phone");

    const duplicate = ((others ?? []) as any[]).find((t) => {
      if (t.profile_id === profile!.id) return false;
      const otherEmail = String(t.contact_email ?? "").trim().toLowerCase();
      const otherPhone = String(t.contact_phone ?? "").replace(/\D/g, "");
      return (!!email && otherEmail === email) || (!!normalizedPhone && otherPhone === normalizedPhone);
    });
    if (duplicate) throw new Error("This email address or phone number is already registered as a technician.");

    /* technician row ------------------------------------------------- */
    const area0 = draft.serviceAreas[0] ?? {};
    const workshop = draft.workshop ?? {};
    const business = draft.business ?? {};

    const technicianPayload = {
      profile_id: profile.id,
      display_name: draft.displayName ?? draft.fullName,
      headline: draft.headline ?? null,
      description: draft.description ?? null,
      business_name: draft.businessName ?? null,
      technician_type: draft.technicianType ?? null,
      contact_email: email || null,
      contact_phone: draft.phone,
      whatsapp_number: draft.whatsappNumber ?? null,
      experience_years: Number(draft.experienceYears ?? 0),
      experience_months: Number(draft.experienceMonths ?? 0),
      segments: draft.segments,
      service_modes: draft.serviceModes,
      availability: draft.availability ?? {},
      pricing: draft.pricing ?? {},
      workshop,
      business,
      gst_number: business.gstNumber ? String(business.gstNumber).toUpperCase() : null,
      state: area0.state ?? null,
      city: area0.city ?? null,
      district: area0.district ?? null,
      pincode: area0.pincode ?? null,
      service_radius_km: Number(area0.radiusKm ?? 10),
      address: workshop.address ?? null,
      onboarding_status: nextStatus,
      completion_percent: hasDocuments ? 100 : 85,
      submitted_at: new Date().toISOString(),
      review_notes: hasDocuments ? null : "Upload Government ID and PAN to complete verification.",
      is_approved: false,
      is_available: true,
    } as any;

    let technicianId: string;
    if (existingTechnician) {
      const { error } = await supabase.from("technicians").update(technicianPayload).eq("id", existingTechnician.id);
      if (error) throw new Error(`Failed to submit application: ${error.message}`);
      technicianId = existingTechnician.id;
      await supabase.from("technician_capabilities").delete().eq("technician_id", technicianId);
      await supabase.from("technician_qualifications").delete().eq("technician_id", technicianId);
      await supabase.from("technician_certifications").delete().eq("technician_id", technicianId);
      await supabase.from("technician_documents").delete().eq("technician_id", technicianId);
      await supabase.from("technician_service_areas").delete().eq("technician_id", technicianId);
      await supabase.from("technician_categories").delete().eq("technician_id", technicianId);
    } else {
      const { data: created, error } = await supabase
        .from("technicians")
        .insert(technicianPayload)
        .select("id")
        .single();
      if (error || !created) throw new Error(`Failed to submit application: ${error?.message ?? "unknown"}`);
      technicianId = created.id;
    }

    /* capabilities --------------------------------------------------- */
    const capabilities = (draft.equipment as any[]).map((item) => ({
      technician_id: technicianId,
      segment: item.segment,
      category: item.category,
      equipment: item.equipment,
      experience_years: Number(draft.experienceYears ?? 0),
      skill_level: draft.skillLevel ?? "Intermediate",
      verification_status: "pending",
    }));

    const skillRows = ((draft.skills as string[]) ?? []).map((skill) => ({
      technician_id: technicianId,
      segment: draft.segments[0],
      skill,
      experience_years: Number(draft.experienceYears ?? 0),
      skill_level: draft.skillLevel ?? "Intermediate",
      verification_status: "pending",
    }));

    const rawBrands = Array.isArray(draft.brands) ? draft.brands : [];
    const brandRows = rawBrands
      .map((entry: any) => {
        if (entry && typeof entry === "object" && typeof entry.brand === "string" && entry.brand.trim()) {
          return {
            technician_id: technicianId,
            segment: typeof entry.segment === "string" && entry.segment ? entry.segment : draft.segments[0],
            category: typeof entry.category === "string" && entry.category ? entry.category : null,
            brand: entry.brand.trim(),
            experience_years: Number(draft.experienceYears ?? 0),
            verification_status: "pending",
          };
        }
        if (typeof entry === "string" && entry.trim()) {
          return {
            technician_id: technicianId,
            segment: draft.segments[0],
            category: null,
            brand: entry.trim(),
            experience_years: Number(draft.experienceYears ?? 0),
            verification_status: "pending",
          };
        }
        return null;
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const serviceRows = ((draft.services as string[]) ?? []).map((service) => ({
      technician_id: technicianId,
      segment: draft.segments[0],
      service,
      experience_years: Number(draft.experienceYears ?? 0),
      verification_status: "pending",
    }));

    const allCapabilities = [...capabilities, ...skillRows, ...brandRows, ...serviceRows];
    if (allCapabilities.length) {
      const { error } = await supabase.from("technician_capabilities").insert(allCapabilities as any);
      if (error) console.error("capabilities insert", error);
    }

    /* service areas -------------------------------------------------- */
    const areaRows = (draft.serviceAreas as any[]).map((area) => ({
      technician_id: technicianId,
      state: area.state,
      city: area.city,
      district: area.district ?? null,
      pincode: area.pincode ?? null,
      locality: area.locality ?? null,
      radius_km: Number(area.radiusKm ?? 10),
      pan_india: !!area.panIndia,
    }));
    if (areaRows.length) {
      const { error } = await supabase.from("technician_service_areas").insert(areaRows as any);
      if (error) console.error("service areas insert", error);
    }

    /* qualifications / certifications -------------------------------- */
    const qualificationRows = ((draft.qualifications as any[]) ?? [])
      .filter((q) => q?.qualification)
      .map((q) => ({
        technician_id: technicianId,
        qualification: q.qualification,
        institute: q.institute ?? null,
        year: q.year ? Number(q.year) : null,
      }));
    if (qualificationRows.length) {
      const { error } = await supabase.from("technician_qualifications").insert(qualificationRows as any);
      if (error) console.error("qualifications insert", error);
    }

    const certificationRows = ((draft.certifications as any[]) ?? [])
      .filter((c) => c?.name)
      .map((c) => ({
        technician_id: technicianId,
        name: c.name,
        issuing_organization: c.issuingOrganization ?? null,
        certificate_number: c.certificateNumber ?? null,
        issue_date: c.issueDate || null,
        expiry_date: c.expiryDate || null,
        certificate_url: c.filePath ?? null,
        verification_status: "pending",
      }));
    if (certificationRows.length) {
      const { error } = await supabase.from("technician_certifications").insert(certificationRows as any);
      if (error) console.error("certifications insert", error);
    }

    /* documents ------------------------------------------------------ */
    const documentRows = (draft.documents as any[]).map((doc) => ({
      technician_id: technicianId,
      document_type: doc.documentType,
      file_path: doc.filePath,
      verification_status: "pending",
    }));
    if (documentRows.length) {
      const { error } = await supabase.from("technician_documents").insert(documentRows as any);
      if (error) console.error("documents insert", error);
    }

    /* payment details ------------------------------------------------ */
    const payment = draft.payment ?? {};
    if (payment.accountNumber || payment.upiId) {
      await supabase.from("technician_payment_details").upsert(
        {
          technician_id: technicianId,
          account_holder_name: payment.accountHolderName ?? null,
          account_number: payment.accountNumber ?? null,
          ifsc: payment.ifsc ? String(payment.ifsc).toUpperCase() : null,
          upi_id: payment.upiId ?? null,
        } as any,
        { onConflict: "technician_id" } as any,
      );
    }

    /* deterministic 53 -> 15 category links for accurate job matching */
    const categoryNames = Array.from(new Set((draft.equipment as any[]).map((e) => String(e.category))));
    const mappedSlugs = categorySlugsForCatalogCategories(categoryNames);
    const { data: categoryRows } = await supabaseAdmin
      .from("categories")
      .select("id, slug")
      .in("slug", mappedSlugs);
    if (categoryRows?.length) {
      await supabase
        .from("technician_categories")
        .insert(categoryRows.map((c) => ({ technician_id: technicianId, category_id: c.id })) as any);
    }

    /* mark draft submitted / awaiting documents ---------------------- */
    if (draftRow) {
      await supabase
        .from("technician_onboarding")
        .update({
          technician_id: technicianId,
          status: nextStatus,
          current_step: 16,
          completion_percent: hasDocuments ? 100 : 85,
          submitted_at: new Date().toISOString(),
        })
        .eq("id", draftRow.id);
    }

    return { ok: true, alreadySubmitted: false, technicianId, needsDocuments: !hasDocuments };
  });

export const submitVerificationDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        documents: z
          .array(
            z.object({
              documentType: z.string().min(2).max(120),
              filePath: z.string().min(3).max(500),
              fileName: z.string().max(250).optional(),
            }),
          )
          .min(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!profile) throw new Error("Profile not found");

    const { data: technician } = await supabase
      .from("technicians")
      .select("id, onboarding_status")
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (!technician) throw new Error("Complete your technician signup first");

    // Ensure every uploaded document path belongs to the authenticated caller.
    for (const doc of data.documents) {
      if (!doc.filePath.startsWith(`${userId}/`)) {
        throw new Error("Invalid document path");
      }
    }

    await supabase.from("technician_documents").delete().eq("technician_id", technician.id);
    const { error: insertError } = await supabase.from("technician_documents").insert(
      data.documents.map((doc) => ({
        technician_id: technician.id,
        document_type: doc.documentType,
        file_path: doc.filePath,
        verification_status: "pending",
      })) as any,
    );
    if (insertError) throw new Error(`Failed to save documents: ${insertError.message}`);

    const { error: updateError } = await supabase
      .from("technicians")
      .update({
        onboarding_status: "submitted",
        completion_percent: 100,
        review_notes: null,
        submitted_at: new Date().toISOString(),
      } as any)
      .eq("id", technician.id);
    if (updateError) throw new Error(`Failed to update verification status: ${updateError.message}`);

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Admin review                                                        */
/* ------------------------------------------------------------------ */

const loadStaffHelpers = () => import("./staff-permissions.server");

export const getOnboardingApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getStaffAccess } = await loadStaffHelpers();
    const access = await getStaffAccess(context);
    if (!access.isStaff) {
      return {
        authorized: false as const,
        isAdmin: false,
        isSubAdmin: false,
        permissions: access.permissions,
        applications: [],
      };
    }

    if (!access.isAdmin && !access.permissions.can_manage_technicians) {
      return {
        authorized: true as const,
        isAdmin: access.isAdmin,
        isSubAdmin: access.isSubAdmin,
        permissions: access.permissions,
        applications: [],
      };
    }

    const { data, error } = await context.supabase
      .from("technicians")
      .select(
        `id, display_name, business_name, technician_type, headline, contact_email, contact_phone,
         experience_years, city, state, pincode, segments, service_modes, availability, pricing,
         workshop, business, onboarding_status, completion_percent, review_notes, is_approved,
         submitted_at, created_at,
         profiles (full_name, phone),
         technician_capabilities (segment, category, equipment, skill, brand, service, skill_level, verification_status),
         technician_documents (id, document_type, file_path, verification_status),
         technician_certifications (name, issuing_organization, verification_status),
         technician_qualifications (qualification, institute, year),
         technician_service_areas (state, city, district, pincode, radius_km, pan_india)`,
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load applications: ${error.message}`);
    return {
      authorized: true as const,
      isAdmin: access.isAdmin,
      isSubAdmin: access.isSubAdmin,
      permissions: access.permissions,
      applications: data ?? [],
    };
  });

export const setOnboardingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        technicianId: z.string().uuid(),
        status: z.enum([
          "under_review",
          "verification_required",
          "verified",
          "active",
          "suspended",
          "rejected",
          "inactive",
        ]),
        notes: z.string().max(2000).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    const access = await assertStaffPermission(context, "can_manage_technicians");

    const { data: technician, error: loadError } = await context.supabase
      .from("technicians")
      .select("id, profile_id, display_name, contact_email, onboarding_status")
      .eq("id", data.technicianId)
      .maybeSingle();
    if (loadError || !technician) throw new Error("Technician not found");

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("id", technician.profile_id)
      .maybeSingle();

    const approved = data.status === "active" || data.status === "verified";

    const { error } = await context.supabase
      .from("technicians")
      .update({
        onboarding_status: data.status,
        review_notes: data.notes ?? null,
        reviewed_at: new Date().toISOString(),
        is_approved: approved,
      } as any)
      .eq("id", data.technicianId);
    if (error) throw new Error(`Failed to update application: ${error.message}`);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (profile) {
      // Use service role strictly for the 'technician' role sync after staff check passes.
      // sub_admin never gains direct write access to public.user_roles (admin/sub_admin stay admin-only).
      if (approved) {
        await supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: profile.user_id, role: "technician" }, { onConflict: "user_id, role" });
      } else {
        await supabaseAdmin
          .from("user_roles")
          .delete()
          .eq("user_id", profile.user_id)
          .eq("role", "technician");
      }

      const titles: Record<string, string> = {
        under_review: "Your application is under review",
        verification_required: "Changes requested on your application",
        verified: "Your technician profile is verified",
        active: "You are live on FixNear",
        suspended: "Your technician account is suspended",
        rejected: "Your technician application was rejected",
        inactive: "Your technician account is inactive",
      };
      await context.supabase.from("notifications").insert({
        user_id: profile.user_id,
        type: "onboarding",
        title: titles[data.status] ?? "Application updated",
        body: data.notes ?? null,
        data: { technicianId: data.technicianId, status: data.status } as any,
      } as any);

      // Outbound Resend email alert (safe no-op if RESEND_API_KEY unset)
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
            status: data.status,
            notes: data.notes ?? null,
          });
        }
      } catch (emailErr) {
        console.error("[Email] Failed to send technician status email:", emailErr);
      }
    }

    const { recordAuditLog } = await import("./audit.server");
    await recordAuditLog({
      actorId: context.userId,
      actorRole: access.isAdmin ? "admin" : "sub_admin",
      action: `technician.${data.status}`,
      targetType: "technician",
      targetId: data.technicianId,
      targetLabel: (technician as any).display_name || (profile as any)?.full_name || (technician as any).contact_email || data.technicianId,
      metadata: {
        previousStatus: (technician as any).onboarding_status ?? null,
        newStatus: data.status,
        approved,
        notes: data.notes ?? null,
      },
    });

    return { ok: true };
  });

export const getCatalogRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_catalog");
    const { data, error } = await context.supabase
      .from("custom_catalog_requests")
      .select("id, kind, name, segment, category, brand, model_number, description, status, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load catalog requests: ${error.message}`);
    return data ?? [];
  });

export const setCatalogRequestStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ requestId: z.string().uuid(), status: z.enum(["pending", "approved", "rejected"]) })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_catalog");
    const { error } = await context.supabase
      .from("custom_catalog_requests")
      .update({ status: data.status })
      .eq("id", data.requestId);
    if (error) throw new Error(`Failed to update request: ${error.message}`);
    return { ok: true };
  });

export const getTechnicianDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ path: z.string().min(3).max(500) }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertStaffPermission } = await loadStaffHelpers();
    await assertStaffPermission(context, "can_manage_technicians");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage
      .from("technician-docs")
      .createSignedUrl(data.path, 300);
    if (error || !signed) throw new Error(`Failed to open document: ${error?.message ?? "unknown"}`);
    return { url: signed.signedUrl };
  });
