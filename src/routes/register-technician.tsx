import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, FileUp, KeyRound, Loader2, Mail, Plus, Search, Trash2, Wrench, Zap } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChipPicker } from "@/components/onboarding/ChipPicker";

import { INDIA_STATES, citiesForState } from "@/lib/india-locations";
import {
  ALL_SKILLS,
  AVAILABILITY_OPTIONS,
  BUSINESS_TYPES,
  DOCUMENT_TYPES,
  LEAD_TIME_OPTIONS,
  ONBOARDING_STATUS_LABELS,
  ONBOARDING_STEPS,
  PRICING_MODELS,
  SEGMENTS,
  SERVICES,
  SERVICE_MODES,
  SERVICE_RADIUS_OPTIONS,
  SKILL_LEVELS,
  TECHNICIAN_TYPES,
  WEEK_DAYS,
  WORKSHOP_TOOLS,
  categoriesForSegments,
} from "@/lib/technician-catalog";
import { brandsForCategories } from "@/lib/equipment-brands";
import { searchEquipment } from "@/lib/catalog-search";
import { POPULAR_SERVICES, presetsForSegments, suggestedSkillsForCategories, type TradePreset } from "@/lib/trade-presets";

import {
  createCatalogRequest,
  getOnboardingState,
  saveOnboardingStep,
  submitOnboarding,
  submitVerificationDocuments,
  uploadOnboardingFile,
} from "@/lib/onboarding.functions";
import { createProfileIfMissing } from "@/lib/auth.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/register-technician")({
  head: () => ({
    meta: [
      { title: "Technician Onboarding — FixNear India" },
      {
        name: "description",
        content:
          "Complete the FixNear technician onboarding: skills, equipment, brands, service area, documents and payment details.",
      },
      { property: "og:title", content: "Technician Onboarding — FixNear India" },
      {
        property: "og:description",
        content: "Join FixNear India as a verified technician and receive local repair jobs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegisterTechnicianPage,
});

type EquipmentPick = { segment: string; category: string; equipment: string };
type BrandPick = { segment: string; category: string; brand: string };
type Draft = Record<string, any>;

const RESEND_COOLDOWN_SECONDS = 60;

function normalizeBrands(raw: unknown): BrandPick[] {
  if (!Array.isArray(raw)) return [];
  const result: BrandPick[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === "object" && typeof (entry as any).brand === "string" && (entry as any).brand.trim()) {
      result.push({
        segment: typeof (entry as any).segment === "string" ? (entry as any).segment : "",
        category: typeof (entry as any).category === "string" ? (entry as any).category : "",
        brand: (entry as any).brand.trim(),
      });
    } else if (typeof entry === "string" && entry.trim()) {
      result.push({ segment: "", category: "", brand: entry.trim() });
    }
  }
  return result;
}

function resolveCategorySegment(category: string, equipment: EquipmentPick[], segments: string[]): string {
  const match = equipment.find((p) => p.category === category && p.segment);
  if (match) return match.segment;
  return segments[0] ?? "home";
}

const emptyDraft: Draft = {
  fullName: "",
  phone: "",
  whatsappNumber: "",
  technicianType: "Individual Technician",
  displayName: "",
  headline: "",
  description: "",
  businessName: "",
  experienceYears: "",
  experienceMonths: "0",
  skillLevel: "Intermediate",
  segments: [],
  equipment: [] as EquipmentPick[],
  skills: [],
  brands: [] as BrandPick[],
  services: [],
  qualifications: [],
  certifications: [],
  serviceAreas: [],
  serviceModes: [],
  availability: { days: [], from: "09:00", to: "18:00", options: [], leadTime: "Same Day" },
  pricing: { model: "Per Visit", visitCharge: "", hourlyRate: "", minCharge: "", notes: "" },
  workshop: { hasWorkshop: false, address: "", tools: [] },
  business: { businessType: "Proprietorship", gstNumber: "", udyam: "", registrationNumber: "" },
  documents: [],
  payment: { accountHolderName: "", accountNumber: "", ifsc: "", upiId: "" },
};

const ACTIVE_STEPS = [1, 2, 3, 4, 5, 6, 9, 11, 12, 13, 14, 16];

const STEP_TITLES: Record<number, string> = {
  9: "Service Area & Service Mode",
};

const SEGMENT_DESCRIPTIONS: Record<string, string> = {
  home: "Everyday household work — ACs, fridges, washing machines, kitchen appliances, RO/water purifiers, geysers, inverters, TVs, computers, CCTV, smart home, lighting and fitness machines.",
  commercial:
    "Shops, offices, hotels and restaurants — commercial refrigeration and kitchens, laundry machines, office IT and printers, UPS/generators, central AC and VRF, security systems and building equipment like lifts.",
  industrial:
    "Factories and plants — production machinery, motors and drives, panels and automation, compressors, pumps, boilers, material handling, testing instruments and heavy electricals.",
};

function fileToBase64(file: File) {

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function RegisterTechnicianPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const loadState = useServerFn(getOnboardingState);
  const doSave = useServerFn(saveOnboardingStep);
  const doUpload = useServerFn(uploadOnboardingFile);
  const doSubmit = useServerFn(submitOnboarding);
  const doSubmitDocs = useServerFn(submitVerificationDocuments);
  const doCatalogRequest = useServerFn(createCatalogRequest);
  const ensureProfile = useServerFn(createProfileIfMissing);

  const { data: state, isLoading } = useQuery({
    queryKey: ["onboarding-state"],
    queryFn: () => loadState(),
    enabled: isAuthenticated,
  });

  const [step, setStep] = useState(1);
  const [equipmentTab, setEquipmentTab] = useState<string | null>(null);
  const [brandTab, setBrandTab] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  // Inline Email OTP state for logged-out technician signup
  const [signupEmail, setSignupEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Post-signup verification document upload state
  const [editingAfterSubmit, setEditingAfterSubmit] = useState(false);
  const [postDocs, setPostDocs] = useState<Array<{ documentType: string; filePath: string; fileName: string }>>([]);
  const [uploadingPostDocs, setUploadingPostDocs] = useState(false);

  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stepErrors, setStepErrors] = useState<string[]>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!state || hydrated) return;
    const saved = (state.draft?.data as Draft) ?? {};
    setDraft((prev) => ({
      ...emptyDraft,
      ...saved,
      brands: normalizeBrands(saved.brands),
      fullName: prev.fullName || saved.fullName || state.profile?.full_name || "",
      phone: prev.phone || saved.phone || state.profile?.phone || "",
      whatsappNumber: prev.whatsappNumber || saved.whatsappNumber || "",
      technicianType: prev.technicianType || saved.technicianType || "Individual Technician",
    }));
    const savedStep = state.draft?.current_step ?? 1;
    setStep(ACTIVE_STEPS.includes(savedStep) ? savedStep : ACTIVE_STEPS.find((s) => s >= savedStep) ?? 1);
    setHydrated(true);
  }, [state, hydrated]);

  const stepIndex = Math.max(ACTIVE_STEPS.indexOf(step), 0);

  const set = (patch: Draft) => setDraft((prev) => ({ ...prev, ...patch }));
  const setNested = (key: string, patch: Draft) =>
    setDraft((prev) => ({ ...prev, [key]: { ...(prev[key] ?? {}), ...patch } }));

  const toggleIn = (key: string, value: string) =>
    setDraft((prev) => {
      const list: string[] = prev[key] ?? [];
      return { ...prev, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
    });

  const completion = useMemo(() => {
    const checks = [
      !!draft.fullName && !!draft.phone,
      !!draft.technicianType,
      (draft.segments ?? []).length > 0,
      (draft.equipment ?? []).length > 0,
      (draft.brands ?? []).length > 0,
      (draft.services ?? []).length > 0,
      !!draft.experienceYears,
      (draft.serviceAreas ?? []).length > 0,
      (draft.serviceModes ?? []).length > 0,
      (draft.availability?.days ?? []).length > 0,
      !!draft.pricing?.model,
      !!draft.business?.businessType,
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [draft]);

  const persist = async (nextStep: number, silentIfLoggedOut = false) => {
    if (!isAuthenticated) {
      if (!silentIfLoggedOut) {
        toast.info("Verify your email OTP in Step 1 to save your progress.");
      }
      return;
    }
    setSaving(true);
    try {
      await doSave({ data: { currentStep: nextStep, completionPercent: completion, data: draft } });
    } catch (err: any) {
      toast.error(err.message || "Could not save progress");
    } finally {
      setSaving(false);
    }
  };

  const validateStep = (target: number): string[] => {
    const errs: string[] = [];
    const digits = (v: any) => String(v ?? "").replace(/\D/g, "");

    switch (target) {
      case 1: {
        if (String(draft.fullName ?? "").trim().length < 2) errs.push("Enter your full name (at least 2 characters).");
        if (digits(draft.phone).length !== 10) errs.push("Enter a valid 10-digit phone number.");
        if (draft.whatsappNumber && digits(draft.whatsappNumber).length !== 10)
          errs.push("WhatsApp number must be 10 digits.");
        if (!isAuthenticated) {
          const email = signupEmail.trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.push("Enter a valid email address.");
        }
        if (!draft.technicianType) errs.push("Select your technician type.");
        break;
      }
      case 2: {
        if (String(draft.displayName ?? "").trim().length < 3) errs.push("Add a public display name (min 3 characters).");
        const years = Number(draft.experienceYears);
        if (draft.experienceYears === "" || Number.isNaN(years) || years < 0 || years > 60)
          errs.push("Total experience must be between 0 and 60 years.");
        const months = draft.experienceMonths === "" || draft.experienceMonths === undefined ? 0 : Number(draft.experienceMonths);
        if (Number.isNaN(months) || months < 0 || months > 11) errs.push("Additional months must be between 0 and 11.");
        if (String(draft.headline ?? "").trim().length < 10) errs.push("Write a headline of at least 10 characters.");
        if (!draft.skillLevel) errs.push("Select your overall skill level.");
        break;
      }
      case 3:
        if ((draft.segments ?? []).length === 0) errs.push("Select at least one service segment.");
        break;
      case 4:
        if ((draft.equipment ?? []).length === 0) errs.push("Select at least one equipment you can repair.");
        if ((draft.skills ?? []).length === 0) errs.push("Select at least one technical skill.");
        break;
      case 5:
        if ((draft.brands ?? []).length === 0) errs.push("Select at least one brand you can service.");
        break;
      case 6:
        if ((draft.services ?? []).length === 0) errs.push("Select at least one service you offer.");
        break;
      case 9: {
        const areas = draft.serviceAreas ?? [];
        if (areas.length === 0) errs.push("Add at least one service area.");
        areas.forEach((a: any, i: number) => {
          if (!a?.state) errs.push(`Service area ${i + 1}: select a state.`);
          if (!a?.city) errs.push(`Service area ${i + 1}: select a city.`);
          if (digits(a?.pincode).length !== 6) errs.push(`Service area ${i + 1}: enter a valid 6-digit pincode.`);
        });
        if ((draft.serviceModes ?? []).length === 0) errs.push("Select at least one service mode.");
        break;
      }

      case 11: {
        if ((draft.availability?.days ?? []).length === 0) errs.push("Select your working days.");
        const from = draft.availability?.from;
        const to = draft.availability?.to;
        if (!from || !to) errs.push("Set both your available from and until times.");
        else if (from >= to) errs.push("Available until must be later than available from.");
        if (!draft.availability?.leadTime) errs.push("Select your typical response time.");
        break;
      }
      case 12: {
        if (!draft.pricing?.model) errs.push("Select a pricing model.");
        const nums: [string, any][] = [
          ["Visit charge", draft.pricing?.visitCharge],
          ["Hourly rate", draft.pricing?.hourlyRate],
          ["Minimum charge", draft.pricing?.minCharge],
        ];
        nums.forEach(([label, value]) => {
          if (value !== "" && value !== undefined && value !== null && (Number.isNaN(Number(value)) || Number(value) < 0))
            errs.push(`${label} must be a positive amount.`);
        });
        if (!draft.pricing?.visitCharge && !draft.pricing?.hourlyRate && !draft.pricing?.minCharge)
          errs.push("Add at least one charge (visit, hourly or minimum).");
        break;
      }
      case 13: {
        if (!draft.business?.businessType) errs.push("Select your business type.");
        if (draft.workshop?.hasWorkshop && String(draft.workshop?.address ?? "").trim().length < 10)
          errs.push("Add your workshop address (at least 10 characters).");
        const gst = String(draft.business?.gstNumber ?? "").trim();
        if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9A-Z]{1}[Z]{1}[0-9A-Z]{1}$/.test(gst))
          errs.push("GST number format looks invalid.");
        break;
      }
      case 14: {
        const docs = draft.documents ?? [];
        docs.forEach((d: any, i: number) => {
          if (!d?.documentType) errs.push(`Document ${i + 1}: select the document type.`);
          if (!d?.filePath) errs.push(`Document ${i + 1}: upload the file (or remove the row).`);
        });
        break;
      }
      default:
        break;
    }
    return errs;
  };

  const handleSendTechnicianOtp = async () => {
    const errs = validateStep(1);
    if (errs.length > 0) {
      setStepErrors(errs);
      toast.error(errs[0]!);
      return;
    }
    setStepErrors([]);
    const email = signupEmail.trim().toLowerCase();
    const cleanPhone = String(draft.phone ?? "").replace(/\D/g, "");
    setOtpBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          data: {
            full_name: String(draft.fullName ?? "").trim(),
            phone: cleanPhone,
          },
        },
      });
      if (error) throw error;
      setSignupEmail(email);
      setOtpCode("");
      setOtpSent(true);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("6-digit verification code sent to your email");
    } catch (err: any) {
      const code = String(err?.code ?? "").toLowerCase();
      const msg = String(err?.message ?? "").toLowerCase();
      if (code === "over_email_send_rate_limit" || err?.status === 429 || msg.includes("rate limit")) {
        toast.error("Too many verification emails requested. Please wait a few minutes and try again.");
      } else {
        toast.error(err?.message || "Could not send verification code");
      }
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyTechnicianOtp = async () => {
    const token = otpCode.replace(/\D/g, "");
    if (token.length !== 6) {
      toast.error("Enter the 6-digit code from your email");
      return;
    }
    const email = signupEmail.trim().toLowerCase();
    setOtpBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
      if (error) throw error;
      await ensureProfile({ data: undefined });
      const fetched = await queryClient.fetchQuery({
        queryKey: ["onboarding-state"],
        queryFn: () => loadState(),
      });
      const existingStatus = fetched?.technician?.onboarding_status as string | undefined;
      if (
        existingStatus &&
        !["draft", "profile_incomplete", "verification_required", "rejected"].includes(existingStatus)
      ) {
        setHydrated(true);
        toast.info("Welcome back — your technician application is already on file.");
        return;
      }
      const saved = (fetched?.draft?.data as Draft) ?? {};
      const mergedDraft: Draft = {
        ...emptyDraft,
        ...saved,
        brands: normalizeBrands(saved.brands),
        fullName: draft.fullName || saved.fullName || fetched?.profile?.full_name || "",
        phone: draft.phone || saved.phone || fetched?.profile?.phone || "",
        whatsappNumber: draft.whatsappNumber || saved.whatsappNumber || "",
        technicianType: draft.technicianType || saved.technicianType || "Individual Technician",
      };
      setDraft(mergedDraft);
      setHydrated(true);
      setStep(2);
      setOtpSent(false);
      setStepErrors([]);
      await doSave({ data: { currentStep: 2, completionPercent: completion, data: mergedDraft } });
      toast.success("Email verified — let's finish your technician profile");
    } catch (err: any) {
      toast.error(err.message || "Invalid or expired verification code");
    } finally {
      setOtpBusy(false);
    }
  };

  const goNext = async () => {
    const errs = validateStep(step);
    if (errs.length > 0) {
      setStepErrors(errs);
      toast.error(errs[0]!);
      return;
    }
    if (step === 1 && !isAuthenticated) {
      const msg = otpSent
        ? "Enter the 6-digit OTP sent to your email and click Verify & continue."
        : "Verify your email with a 6-digit OTP to continue.";
      setStepErrors([msg]);
      toast.error(msg);
      return;
    }
    setStepErrors([]);
    const next = ACTIVE_STEPS[Math.min(stepIndex + 1, ACTIVE_STEPS.length - 1)]!;
    setStep(next);
    await persist(next, true);
  };

  const goBack = async () => {
    setStepErrors([]);
    const prev = ACTIVE_STEPS[Math.max(stepIndex - 1, 0)]!;
    setStep(prev);
    await persist(prev, true);
  };

  const handleUpload = async (file: File, kind: string) => {
    const base64 = await fileToBase64(file);
    return doUpload({
      data: { base64, fileName: file.name, contentType: file.type || "application/octet-stream", kind },
    });
  };

  const handleSubmitApplication = async () => {
    if (!isAuthenticated) {
      setStep(1);
      toast.error("Verify your email OTP before submitting your application.");
      return;
    }
    for (const s of ACTIVE_STEPS) {
      if (s === 16) continue;
      const errs = validateStep(s);
      if (errs.length > 0) {
        setStep(s);
        setStepErrors(errs);
        toast.error(errs[0]!);
        return;
      }
    }

    setStepErrors([]);
    const readyDocs = (draft.documents ?? []).filter((d: any) => d?.filePath);
    const payload = { ...draft, documents: readyDocs };
    setSubmitting(true);
    try {
      await doSave({ data: { currentStep: 16, completionPercent: completion, data: payload } });
      const res: any = await doSubmit({ data: { data: payload } });
      await queryClient.invalidateQueries({ queryKey: ["onboarding-state"] });
      await queryClient.invalidateQueries({ queryKey: ["role"] });
      if (res?.alreadySubmitted) {
        toast.success("Your application is already submitted and under review.");
      } else if (res?.needsDocuments) {
        toast.success("Profile saved! Upload Government ID & PAN whenever you're ready to complete verification.");
      } else {
        toast.success("Application submitted — our team will review it shortly.");
      }
      navigate({ to: "/dashboard" });
    } catch (err: any) {
      toast.error(err.message || "Could not submit application");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPostSignupDocs = async () => {
    const readyDocs = postDocs.filter((d) => d.documentType && d.filePath);
    if (readyDocs.length === 0) {
      toast.error("Add and upload at least one verification document first.");
      return;
    }
    setUploadingPostDocs(true);
    try {
      await doSubmitDocs({ data: { documents: readyDocs } });
      await queryClient.invalidateQueries({ queryKey: ["onboarding-state"] });
      await queryClient.invalidateQueries({ queryKey: ["role"] });
      toast.success("Documents submitted — our verification team will review your profile shortly.");
    } catch (err: any) {
      toast.error(err.message || "Could not submit documents");
    } finally {
      setUploadingPostDocs(false);
    }
  };

  if (authLoading || (isAuthenticated && (isLoading || !hydrated))) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const technicianStatus = isAuthenticated ? (state?.technician?.onboarding_status as string | undefined) : undefined;
  const locked =
    !!technicianStatus &&
    !["draft", "profile_incomplete", "verification_required", "rejected"].includes(technicianStatus);

  if (locked) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Wrench className="h-6 w-6" />
            </div>
            <CardTitle className="mt-4 text-2xl">
              {ONBOARDING_STATUS_LABELS[technicianStatus!] ?? "Application submitted"}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {state?.technician?.is_approved
                ? "Your technician profile is live. You can start accepting nearby repair jobs."
                : "Your application has been received and is being reviewed by our verification team."}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {state?.technician?.review_notes ? (
              <p className="rounded-lg bg-muted p-3 text-sm">{state.technician.review_notes}</p>
            ) : null}
            <Link to={state?.technician?.is_approved ? "/available-jobs" : "/dashboard"}>
              <Button className="w-full">
                {state?.technician?.is_approved ? "View nearby repair jobs" : "Back to dashboard"}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isAuthenticated && technicianStatus === "verification_required" && !editingAfterSubmit) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Link to="/dashboard" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <Card>
          <CardHeader>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileUp className="h-5 w-5" />
            </div>
            <CardTitle className="mt-3 text-2xl">Complete verification documents</CardTitle>
            <p className="text-sm text-muted-foreground">
              Your technician profile is saved. Upload your Government ID and PAN (stored privately) so our team can approve your account.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {state?.technician?.review_notes ? (
              <div className="rounded-xl border border-border bg-muted p-4 text-sm">
                <p className="font-medium">Verification note</p>
                <p className="mt-1 text-muted-foreground">{state.technician.review_notes}</p>
              </div>
            ) : null}

            <RowEditor
              items={postDocs}
              onChange={(items) => setPostDocs(items)}
              addLabel="Add document"
              empty={{ documentType: DOCUMENT_TYPES[0], filePath: "", fileName: "" }}
              render={(item, update) => (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Choice value={item.documentType} options={DOCUMENT_TYPES} onChange={(v) => update({ documentType: v })} />
                  <div>
                    <Input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const res = await handleUpload(file, item.documentType || "document");
                          update({ filePath: res.path, fileName: res.fileName });
                          toast.success("Document uploaded");
                        } catch (err: any) {
                          toast.error(err.message || "Upload failed");
                        }
                      }}
                    />
                    {item.filePath ? <p className="mt-1 text-xs text-muted-foreground">{item.fileName} ✓</p> : null}
                  </div>
                </div>
              )}
            />

            <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
              <Button className="flex-1" disabled={uploadingPostDocs} onClick={handleSubmitPostSignupDocs}>
                {uploadingPostDocs ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Submit documents for verification
              </Button>
              <Button variant="outline" onClick={() => setEditingAfterSubmit(true)}>
                Edit profile details
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const equipmentOptions = categoriesForSegments(draft.segments ?? []);
  const activeEquipmentTab =
    equipmentTab && equipmentOptions.some((o) => `${o.segment.id}||${o.category.name}` === equipmentTab)
      ? equipmentTab
      : equipmentOptions.length > 0
        ? `${equipmentOptions[0]!.segment.id}||${equipmentOptions[0]!.category.name}`
        : null;
  const activeEquipmentCategory =
    equipmentOptions.find(({ segment, category }) => `${segment.id}||${category.name}` === activeEquipmentTab) ?? null;

  const selectedEquipmentCategories: string[] = Array.from(
    new Set((draft.equipment ?? []).map((p: EquipmentPick) => String(p.category))),
  );
  const brandGroups = brandsForCategories(selectedEquipmentCategories);
  const activeBrandTab =
    brandTab && brandGroups.some((g) => g.category === brandTab)
      ? brandTab
      : (brandGroups[0]?.category ?? null);
  const activeBrandGroup = brandGroups.find((g) => g.category === activeBrandTab) ?? null;
  const activeBrandSegment = activeBrandGroup
    ? resolveCategorySegment(activeBrandGroup.category, draft.equipment ?? [], draft.segments ?? [])
    : (draft.segments?.[0] ?? "home");

  const brandList: BrandPick[] = normalizeBrands(draft.brands);
  const isBrandSelected = (segment: string, category: string, brand: string) =>
    brandList.some(
      (b) => b.brand === brand && ((b.category === category && (!b.segment || b.segment === segment)) || !b.category),
    );
  const toggleBrand = (segment: string, category: string, brand: string) =>
    setDraft((prev) => {
      const current = normalizeBrands(prev.brands);
      const exists = current.some(
        (b) => b.brand === brand && ((b.category === category && (!b.segment || b.segment === segment)) || !b.category),
      );
      if (exists) {
        return {
          ...prev,
          brands: current.filter(
            (b) => !(b.brand === brand && ((b.category === category && (!b.segment || b.segment === segment)) || !b.category)),
          ),
        };
      }
      return {
        ...prev,
        brands: [...current, { segment, category, brand }],
      };
    });

  const equipmentSearchGroups = searchEquipment(catalogQuery, 80, draft.segments ?? []);
  const tradePresets = presetsForSegments(draft.segments ?? []);

  const toggleSegment = (segmentId: string) =>
    setDraft((prev) => {
      const segments: string[] = prev.segments ?? [];
      const active = segments.includes(segmentId);
      if (!active) return { ...prev, segments: [...segments, segmentId] };
      const nextEquipment: EquipmentPick[] = ((prev.equipment ?? []) as EquipmentPick[]).filter(
        (p) => p.segment !== segmentId,
      );
      const removed = ((prev.equipment ?? []) as EquipmentPick[]).length - nextEquipment.length;
      if (removed > 0) {
        toast.info(`Removed ${removed} equipment item${removed > 1 ? "s" : ""} from that segment.`);
      }
      const remainingCategories = new Set(nextEquipment.map((p) => String(p.category)));
      const allowedBrandNames = new Set(
        brandsForCategories(Array.from(remainingCategories)).flatMap((g) => g.brands),
      );
      return {
        ...prev,
        segments: segments.filter((s) => s !== segmentId),
        equipment: nextEquipment,
        brands: normalizeBrands(prev.brands).filter((b) =>
          b.segment ? b.segment !== segmentId : allowedBrandNames.has(b.brand),
        ),
      };
    });

  const suggestedSkills = suggestedSkillsForCategories(selectedEquipmentCategories);

  const isEquipmentSelected = (segment: string, category: string, equipment: string) =>
    (draft.equipment ?? []).some(
      (p: EquipmentPick) => p.segment === segment && p.category === category && p.equipment === equipment,
    );

  const toggleEquipment = (segment: string, category: string, equipment: string) =>
    setDraft((prev) => {
      const list: EquipmentPick[] = prev.equipment ?? [];
      const exists = list.some((p) => p.segment === segment && p.category === category && p.equipment === equipment);
      const segments: string[] = prev.segments ?? [];
      return {
        ...prev,
        segments: exists || segments.includes(segment) ? segments : [...segments, segment],
        equipment: exists
          ? list.filter((p) => !(p.segment === segment && p.category === category && p.equipment === equipment))
          : [...list, { segment, category, equipment }],
      };
    });

  const addEquipment = (segment: string, category: string, equipment: string) => {
    if (!isEquipmentSelected(segment, category, equipment)) toggleEquipment(segment, category, equipment);
  };

  const addMany = (key: string, values: string[]) =>
    setDraft((prev) => ({ ...prev, [key]: Array.from(new Set([...(prev[key] ?? []), ...values])) }));

  const applyPreset = (preset: TradePreset) => {
    setDraft((prev) => {
      const existing: EquipmentPick[] = prev.equipment ?? [];
      const keyOf = (p: EquipmentPick) => `${p.segment}||${p.category}||${p.equipment}`;
      const seen = new Set(existing.map(keyOf));
      const merged = [...existing];
      for (const pick of preset.equipment) {
        if (!seen.has(keyOf(pick))) {
          seen.add(keyOf(pick));
          merged.push(pick);
        }
      }
      return {
        ...prev,
        segments: Array.from(new Set([...(prev.segments ?? []), ...preset.segments])),
        equipment: merged,
        skills: Array.from(new Set([...(prev.skills ?? []), ...preset.skills])),
        services: Array.from(new Set([...(prev.services ?? []), ...preset.services])),
      };
    });
    toast.success(`${preset.label} selections added — remove anything you don't handle.`);
  };

  const requestCatalog = async (kind: "equipment" | "skill" | "service" | "brand", name: string) => {
    if (!isAuthenticated) {
      toast.info("Verify your email OTP in Step 1 to request a new catalog item.");
      return;
    }
    try {
      await doCatalogRequest({ data: { kind, name } });
      toast.success("Request sent to our catalog team");
    } catch (err: any) {
      toast.error(err.message || "Could not send request");
    }
  };


  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>

        {technicianStatus === "verification_required" && state?.technician?.review_notes ? (
          <div className="mb-6 rounded-xl border border-border bg-muted p-4 text-sm">
            <p className="font-medium">Changes requested by our review team</p>
            <p className="mt-1 text-muted-foreground">{state.technician.review_notes}</p>
          </div>
        ) : null}

        <div className="mb-6">
          <div className="flex items-baseline justify-between">
            <p className="text-sm text-muted-foreground">
              Step {stepIndex + 1} of {ACTIVE_STEPS.length} {saving ? "• saving…" : ""}
            </p>
            <p className="text-sm font-medium">{completion}% complete</p>
          </div>
          <Progress value={((stepIndex + 1) / ACTIVE_STEPS.length) * 100} className="mt-2" />
        </div>

        <motion.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">{STEP_TITLES[step] ?? ONBOARDING_STEPS[step - 1]}</CardTitle>

            </CardHeader>
            <CardContent className="space-y-6">
              {stepErrors.length > 0 && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
                  <p className="font-medium text-destructive">Please fix the following before continuing</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-destructive">
                    {stepErrors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  {!isAuthenticated ? (
                    <div className="rounded-xl border border-border bg-muted/50 p-4 text-sm">
                      <p className="font-medium">Join as a Technician</p>
                      <p className="mt-1 text-muted-foreground">
                        Fill in your details and verify your email with a 6-digit OTP to save your profile and continue.{" "}
                        <Link to="/auth" className="font-medium text-primary hover:underline">
                          Already have an account? Sign in
                        </Link>
                      </p>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Full name">
                      <Input value={draft.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="Rahul Sharma" />
                    </Field>
                    <Field label="Phone">
                      <Input value={draft.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="9876543210" />
                    </Field>
                    <Field label="WhatsApp number (optional)">
                      <Input value={draft.whatsappNumber} onChange={(e) => set({ whatsappNumber: e.target.value })} />
                    </Field>
                    <Field label="Email">
                      {isAuthenticated ? (
                        <Input value={state?.email ?? ""} readOnly disabled />
                      ) : (
                        <Input
                          type="email"
                          value={signupEmail}
                          disabled={otpSent}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                      )}
                    </Field>
                    <Field label="Technician type" className="sm:col-span-2">
                      <Choice
                        value={draft.technicianType}
                        options={[...TECHNICIAN_TYPES]}
                        onChange={(v) => set({ technicianType: v })}
                      />
                    </Field>
                  </div>

                  {!isAuthenticated ? (
                    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
                      {!otpSent ? (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-medium">Verify your email to continue</p>
                            <p className="text-xs text-muted-foreground">
                              We&apos;ll send a 6-digit verification code to create your account and save your progress.
                            </p>
                          </div>
                          <Button type="button" disabled={otpBusy} onClick={handleSendTechnicianOtp} className="shrink-0">
                            {otpBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                            Send 6-digit OTP
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium">Enter the 6-digit code sent to {signupEmail}</p>
                            <button
                              type="button"
                              onClick={() => {
                                setOtpSent(false);
                                setOtpCode("");
                              }}
                              className="text-xs text-muted-foreground hover:text-foreground"
                            >
                              Change email
                            </button>
                          </div>
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <Input
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              placeholder="000000"
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              className="font-mono text-center text-lg tracking-[0.35em] sm:max-w-[200px]"
                            />
                            <Button type="button" disabled={otpBusy || otpCode.length !== 6} onClick={handleVerifyTechnicianOtp}>
                              {otpBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                              Verify & continue
                            </Button>
                            <button
                              type="button"
                              disabled={otpBusy || resendCooldown > 0}
                              onClick={handleSendTechnicianOtp}
                              className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                            >
                              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend OTP"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Public display name">
                      <Input value={draft.displayName} onChange={(e) => set({ displayName: e.target.value })} placeholder="Rahul — AC & Refrigeration" />
                    </Field>
                    <Field label="Business / shop name (optional)">
                      <Input value={draft.businessName} onChange={(e) => set({ businessName: e.target.value })} />
                    </Field>
                    <Field label="Total experience (years)">
                      <Input type="number" min={0} max={60} value={draft.experienceYears} onChange={(e) => set({ experienceYears: e.target.value })} />
                    </Field>
                    <Field label="Additional months">
                      <Input type="number" min={0} max={11} value={draft.experienceMonths} onChange={(e) => set({ experienceMonths: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Headline">
                    <Input value={draft.headline} onChange={(e) => set({ headline: e.target.value })} placeholder="Inverter AC specialist with 8 years of field experience" />
                  </Field>
                  <Field label="About your work">
                    <Textarea rows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
                  </Field>
                  <Field label="Overall skill level">
                    <Choice value={draft.skillLevel} options={[...SKILL_LEVELS]} onChange={(v) => set({ skillLevel: v })} />
                  </Field>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Pick every segment you work in. You can only choose equipment from the segments you select here — if you
                    remove a segment later, its equipment and brands are removed too.
                  </p>
                  {SEGMENTS.map((segment) => {
                    const active = (draft.segments ?? []).includes(segment.id);
                    const picked = (draft.equipment ?? []).filter((p: EquipmentPick) => p.segment === segment.id).length;
                    return (
                      <button
                        key={segment.id}
                        type="button"
                        onClick={() => toggleSegment(segment.id)}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                          active ? "border-primary bg-primary/5" : "border-border hover:bg-muted"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="font-medium">{segment.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {SEGMENT_DESCRIPTIONS[segment.id] ?? ""}
                          </span>
                          <span className="mt-1.5 block text-xs text-muted-foreground">
                            <span className="font-medium text-foreground/80">
                              {segment.categories.length} categories:
                            </span>{" "}
                            {segment.categories.map((c) => c.name).join(" · ")}
                          </span>
                          {active && picked > 0 && (
                            <span className="mt-1.5 block text-xs text-primary">{picked} equipment selected</span>
                          )}
                        </span>
                        {active && <Check className="mt-1 h-4 w-4 shrink-0 text-primary" />}
                      </button>

                    );
                  })}
                </div>
              )}

              {step === 4 && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Quick start — pick your trade</p>
                    <p className="text-xs text-muted-foreground">
                      Suggestions below match the segments you picked. One tap fills the usual equipment, skills and
                      services — you can edit everything afterwards.
                    </p>
                    <div className="grid max-h-80 gap-2 overflow-y-auto rounded-xl border border-border p-2 sm:grid-cols-2">
                      {tradePresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset)}
                          className="rounded-xl border border-border p-3 text-left transition-colors hover:border-primary hover:bg-primary/5"
                        >
                          <span className="flex items-center gap-1.5 text-sm font-medium">
                            <Zap className="h-3.5 w-3.5 text-primary" /> {preset.label}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{preset.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium">Search all equipment</p>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={catalogQuery}
                        onChange={(e) => setCatalogQuery(e.target.value)}
                        placeholder='Try "split ac", "washing machine", "ro", "pcb"…'
                        className="pl-9"
                      />
                    </div>
                    {catalogQuery.trim().length >= 2 && (
                      <div className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-border p-3">
                        {equipmentSearchGroups.length === 0 ? (
                          <div className="space-y-2">
                            <p className="text-sm text-muted-foreground">No equipment matches “{catalogQuery.trim()}”.</p>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                requestCatalog("equipment", catalogQuery.trim());
                                setCatalogQuery("");
                              }}
                            >
                              <Plus className="mr-1 h-3.5 w-3.5" /> Request “{catalogQuery.trim()}”
                            </Button>
                          </div>
                        ) : (
                          equipmentSearchGroups.map((group) => (
                            <div key={`${group.segmentId}||${group.category}`} className="space-y-1.5">
                              <p className="text-xs font-medium text-muted-foreground">
                                {group.segmentLabel} • {group.category}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {group.items.map((item) => {
                                  const active = isEquipmentSelected(item.segmentId, item.category, item.equipment);
                                  return (
                                    <button
                                      key={item.key}
                                      type="button"
                                      onClick={() => toggleEquipment(item.segmentId, item.category, item.equipment)}
                                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                                        active
                                          ? "border-primary bg-primary text-primary-foreground"
                                          : "border-border hover:bg-muted"
                                      }`}
                                    >
                                      {active ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                      {item.equipment}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {equipmentOptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Or select a service segment in the previous step to browse by category.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <p className="text-sm font-medium">Or browse by category</p>
                        <div className="flex flex-wrap gap-1.5">
                          {equipmentOptions.map(({ segment, category }) => {
                            const key = `${segment.id}||${category.name}`;
                            const count = (draft.equipment ?? []).filter(
                              (p: EquipmentPick) => p.segment === segment.id && p.category === category.name,
                            ).length;
                            const active = key === activeEquipmentTab;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setEquipmentTab(key)}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border hover:bg-muted"
                                }`}
                              >
                                {category.name}
                                {count > 0 && (
                                  <span
                                    className={`rounded-full px-1.5 text-[10px] ${
                                      active ? "bg-primary-foreground/20" : "bg-primary/10 text-primary"
                                    }`}
                                  >
                                    {count}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {activeEquipmentCategory ? (
                        <div className="space-y-2">
                          <p className="text-sm font-medium">
                            {activeEquipmentCategory.segment.label} • {activeEquipmentCategory.category.name}
                          </p>
                          <ChipPicker
                            options={activeEquipmentCategory.category.equipment}
                            selected={(draft.equipment ?? [])
                              .filter(
                                (p: EquipmentPick) =>
                                  p.segment === activeEquipmentCategory.segment.id &&
                                  p.category === activeEquipmentCategory.category.name,
                              )
                              .map((p: EquipmentPick) => p.equipment)}
                            placeholder={`Search ${activeEquipmentCategory.category.name} equipment…`}
                            onSelectMany={(values) =>
                              values.forEach((value) =>
                                addEquipment(
                                  activeEquipmentCategory.segment.id,
                                  activeEquipmentCategory.category.name,
                                  value,
                                ),
                              )
                            }
                            onCustomAdd={(name) => requestCatalog("equipment", name)}
                            onToggle={(equipment) =>
                              toggleEquipment(
                                activeEquipmentCategory.segment.id,
                                activeEquipmentCategory.category.name,
                                equipment,
                              )
                            }
                          />
                        </div>
                      ) : null}
                    </>
                  )}

                  <div className="space-y-2">
                    <p className="text-sm font-medium">Technical skills</p>
                    <ChipPicker
                      options={ALL_SKILLS}
                      selected={draft.skills ?? []}
                      placeholder="Search skills…"
                      suggested={suggestedSkills}
                      suggestedLabel="Suggested for your equipment"
                      onSelectMany={(values) => addMany("skills", values)}
                      onClear={() => set({ skills: [] })}
                      onCustomAdd={(name) => requestCatalog("skill", name)}
                      onToggle={(v) => toggleIn("skills", v)}
                    />
                  </div>

                  <MissingItem kind="equipment" onSubmit={doCatalogRequest} />
                </div>
              )}


              {step === 5 && (
                <div className="space-y-5">
                  {brandGroups.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Select your equipment in the previous step to see the brands that make it.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">
                        Brands are matched to the equipment you selected. Pick the ones you can confidently service.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {brandGroups.map((group) => {
                          const active = group.category === activeBrandTab;
                          const groupSeg = resolveCategorySegment(group.category, draft.equipment ?? [], draft.segments ?? []);
                          const count = group.brands.filter((brandName) =>
                            isBrandSelected(groupSeg, group.category, brandName),
                          ).length;
                          return (
                            <button
                              key={group.category}
                              type="button"
                              onClick={() => setBrandTab(group.category)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border hover:bg-muted"
                              }`}
                            >
                              {group.category}
                              {count > 0 && (
                                <span
                                  className={`rounded-full px-1.5 text-[10px] ${
                                    active ? "bg-primary-foreground/20" : "bg-primary/10 text-primary"
                                  }`}
                                >
                                  {count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {activeBrandGroup ? (
                        <div className="space-y-2">
                          <p className="text-sm font-medium">{activeBrandGroup.category} brands</p>
                          <ChipPicker
                            options={activeBrandGroup.brands}
                            selected={activeBrandGroup.brands.filter((brandName) =>
                              isBrandSelected(activeBrandSegment, activeBrandGroup.category, brandName),
                            )}
                            placeholder={`Search ${activeBrandGroup.category} brands…`}
                            onToggle={(brandName) =>
                              toggleBrand(activeBrandSegment, activeBrandGroup.category, brandName)
                            }
                          />
                        </div>
                      ) : null}

                      {brandList.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {brandList.length} brand(s) selected in total.
                        </p>
                      )}
                    </>
                  )}
                  <MissingItem kind="brand" onSubmit={doCatalogRequest} />
                </div>
              )}


              {step === 6 && (
                <ChipPicker
                  options={SERVICES}
                  selected={draft.services ?? []}
                  placeholder="Search services…"
                  suggested={POPULAR_SERVICES}
                  suggestedLabel="Most offered services"
                  onSelectMany={(values) => addMany("services", values)}
                  onClear={() => set({ services: [] })}
                  onCustomAdd={(name) => requestCatalog("service", name)}
                  onToggle={(v) => toggleIn("services", v)}
                />
              )}


              {step === 9 && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <Label>Service areas</Label>
                    <RowEditor
                      items={draft.serviceAreas ?? []}
                      onChange={(items) => set({ serviceAreas: items })}
                      addLabel="Add service area"
                      empty={{ state: "", city: "", district: "", pincode: "", locality: "", radiusKm: 10, panIndia: false }}
                      render={(item, update) => (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Choice
                            value={item.state}
                            options={INDIA_STATES}
                            placeholder="Select state"
                            onChange={(v) => update({ state: v, city: "" })}
                          />
                          <Choice
                            value={item.city}
                            options={citiesForState(item.state)}
                            placeholder={item.state ? "Select city" : "Select a state first"}
                            onChange={(v) => update({ city: v })}
                          />
                          <Input placeholder="District (optional)" value={item.district} onChange={(e) => update({ district: e.target.value })} />
                          <Input placeholder="Pincode" value={item.pincode} onChange={(e) => update({ pincode: e.target.value })} />
                          <Input placeholder="Locality (optional)" value={item.locality} onChange={(e) => update({ locality: e.target.value })} />
                          <Choice
                            value={String(item.radiusKm)}
                            options={SERVICE_RADIUS_OPTIONS.map((r) => String(r))}
                            onChange={(v) => update({ radiusKm: Number(v) })}
                          />
                          <label className="flex items-center gap-2 text-sm sm:col-span-2">
                            <Switch checked={!!item.panIndia} onCheckedChange={(v) => update({ panIndia: v })} />
                            Available pan-India for this expertise
                          </label>
                        </div>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>How do you serve customers?</Label>
                    {SERVICE_MODES.map((mode) => (
                      <label key={mode} className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
                        <Checkbox
                          checked={(draft.serviceModes ?? []).includes(mode)}
                          onCheckedChange={() => toggleIn("serviceModes", mode)}
                        />
                        {mode}
                      </label>
                    ))}
                  </div>
                </div>
              )}


              {step === 11 && (
                <div className="space-y-5">
                  <Field label="Working days">
                    <div className="flex flex-wrap gap-2">
                      {WEEK_DAYS.map((day) => {
                        const active = (draft.availability?.days ?? []).includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() =>
                              setNested("availability", {
                                days: active
                                  ? (draft.availability?.days ?? []).filter((d: string) => d !== day)
                                  : [...(draft.availability?.days ?? []), day],
                              })
                            }
                            className={`rounded-full border px-3 py-1.5 text-xs ${
                              active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"
                            }`}
                          >
                            {day.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Available from">
                      <Input type="time" value={draft.availability?.from ?? ""} onChange={(e) => setNested("availability", { from: e.target.value })} />
                    </Field>
                    <Field label="Available until">
                      <Input type="time" value={draft.availability?.to ?? ""} onChange={(e) => setNested("availability", { to: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Service options">
                    <div className="flex flex-wrap gap-2">
                      {AVAILABILITY_OPTIONS.map((option) => {
                        const active = (draft.availability?.options ?? []).includes(option);
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() =>
                              setNested("availability", {
                                options: active
                                  ? (draft.availability?.options ?? []).filter((o: string) => o !== option)
                                  : [...(draft.availability?.options ?? []), option],
                              })
                            }
                            className={`rounded-full border px-3 py-1.5 text-xs ${
                              active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"
                            }`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  <Field label="Typical response time">
                    <Choice
                      value={draft.availability?.leadTime}
                      options={[...LEAD_TIME_OPTIONS]}
                      onChange={(v) => setNested("availability", { leadTime: v })}
                    />
                  </Field>
                </div>
              )}

              {step === 12 && (
                <div className="space-y-4">
                  <Field label="Pricing model">
                    <Choice value={draft.pricing?.model} options={[...PRICING_MODELS]} onChange={(v) => setNested("pricing", { model: v })} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Visit charge (₹)">
                      <Input type="number" min={0} value={draft.pricing?.visitCharge ?? ""} onChange={(e) => setNested("pricing", { visitCharge: e.target.value })} />
                    </Field>
                    <Field label="Hourly rate (₹)">
                      <Input type="number" min={0} value={draft.pricing?.hourlyRate ?? ""} onChange={(e) => setNested("pricing", { hourlyRate: e.target.value })} />
                    </Field>
                    <Field label="Minimum charge (₹)">
                      <Input type="number" min={0} value={draft.pricing?.minCharge ?? ""} onChange={(e) => setNested("pricing", { minCharge: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Pricing notes">
                    <Textarea rows={3} value={draft.pricing?.notes ?? ""} onChange={(e) => setNested("pricing", { notes: e.target.value })} />
                  </Field>
                </div>
              )}

              {step === 13 && (
                <div className="space-y-5">
                  <label className="flex items-center gap-3 text-sm">
                    <Switch checked={!!draft.workshop?.hasWorkshop} onCheckedChange={(v) => setNested("workshop", { hasWorkshop: v })} />
                    I have a workshop / service centre
                  </label>
                  {draft.workshop?.hasWorkshop ? (
                    <>
                      <Field label="Workshop address">
                        <Textarea rows={3} value={draft.workshop?.address ?? ""} onChange={(e) => setNested("workshop", { address: e.target.value })} />
                      </Field>
                      <Field label="Tools & equipment available">
                        <div className="flex flex-wrap gap-2">
                          {WORKSHOP_TOOLS.map((tool) => {
                            const active = (draft.workshop?.tools ?? []).includes(tool);
                            return (
                              <button
                                key={tool}
                                type="button"
                                onClick={() =>
                                  setNested("workshop", {
                                    tools: active
                                      ? (draft.workshop?.tools ?? []).filter((t: string) => t !== tool)
                                      : [...(draft.workshop?.tools ?? []), tool],
                                  })
                                }
                                className={`rounded-full border px-3 py-1.5 text-xs ${
                                  active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"
                                }`}
                              >
                                {tool}
                              </button>
                            );
                          })}
                        </div>
                      </Field>
                    </>
                  ) : null}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Business type">
                      <Choice value={draft.business?.businessType} options={[...BUSINESS_TYPES]} onChange={(v) => setNested("business", { businessType: v })} />
                    </Field>
                    <Field label="GST number (optional)">
                      <Input value={draft.business?.gstNumber ?? ""} onChange={(e) => setNested("business", { gstNumber: e.target.value.toUpperCase() })} />
                    </Field>
                    <Field label="Udyam number (optional)">
                      <Input value={draft.business?.udyam ?? ""} onChange={(e) => setNested("business", { udyam: e.target.value })} />
                    </Field>
                    <Field label="Registration number (optional)">
                      <Input value={draft.business?.registrationNumber ?? ""} onChange={(e) => setNested("business", { registrationNumber: e.target.value })} />
                    </Field>
                  </div>
                </div>
              )}

              {step === 14 && (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Optional now — you can upload Government ID &amp; PAN after signup from your dashboard to speed up admin approval. Documents are stored privately and only visible to you and our verification team.
                  </p>
                  <RowEditor
                    items={draft.documents ?? []}
                    onChange={(items) => set({ documents: items })}
                    addLabel="Add document"
                    empty={{ documentType: DOCUMENT_TYPES[0], filePath: "", fileName: "" }}
                    render={(item, update) => (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Choice value={item.documentType} options={DOCUMENT_TYPES} onChange={(v) => update({ documentType: v })} />
                        <div>
                          <Input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const res = await handleUpload(file, item.documentType || "document");
                                update({ filePath: res.path, fileName: res.fileName });
                                toast.success("Document uploaded");
                              } catch (err: any) {
                                toast.error(err.message || "Upload failed");
                              }
                            }}
                          />
                          {item.filePath ? <p className="mt-1 text-xs text-muted-foreground">{item.fileName} ✓</p> : null}
                        </div>
                      </div>
                    )}
                  />
                </div>
              )}




              {step === 16 && (
                <div className="space-y-4">
                  <Review label="Name" value={draft.fullName} onEdit={() => setStep(1)} />
                  <Review label="Phone" value={draft.phone} onEdit={() => setStep(1)} />
                  <Review label="Technician type" value={draft.technicianType} onEdit={() => setStep(1)} />
                  <Review label="Experience" value={`${draft.experienceYears || 0} years`} onEdit={() => setStep(2)} />
                  <Review
                    label="Segments"
                    value={(draft.segments ?? []).map((s: string) => SEGMENTS.find((x) => x.id === s)?.label ?? s).join(", ")}
                    onEdit={() => setStep(3)}
                  />
                  <Review label="Equipment" value={`${(draft.equipment ?? []).length} items`} onEdit={() => setStep(4)} />
                  <Review label="Skills" value={`${(draft.skills ?? []).length} selected`} onEdit={() => setStep(4)} />
                  <Review label="Brands" value={`${(draft.brands ?? []).length} selected`} onEdit={() => setStep(5)} />
                  <Review label="Services" value={(draft.services ?? []).join(", ")} onEdit={() => setStep(6)} />
                  <Review
                    label="Service areas"
                    value={(draft.serviceAreas ?? []).map((a: any) => `${a.city}, ${a.state}`).join(" • ")}
                    onEdit={() => setStep(9)}
                  />
                  <Review label="Service modes" value={(draft.serviceModes ?? []).join(", ")} onEdit={() => setStep(9)} />
                  <Review label="Availability" value={(draft.availability?.days ?? []).join(", ")} onEdit={() => setStep(11)} />
                  <Review label="Pricing" value={draft.pricing?.model} onEdit={() => setStep(12)} />
                  <Review label="Business" value={draft.business?.businessType} onEdit={() => setStep(13)} />
                  <Review
                    label="Documents"
                    value={
                      (draft.documents ?? []).length > 0
                        ? `${(draft.documents ?? []).length} uploaded`
                        : "Optional — can upload later"
                    }
                    onEdit={() => setStep(14)}
                  />


                  <Button className="w-full" size="lg" disabled={submitting} onClick={handleSubmitApplication}>
                    {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {(draft.documents ?? []).length > 0
                      ? "Submit application for verification"
                      : "Finish signup (upload documents later)"}
                  </Button>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-border pt-5">
                <Button variant="outline" onClick={goBack} disabled={stepIndex === 0}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Back
                </Button>
                <div className="flex items-center gap-2">
                  {isAuthenticated ? (
                    <Button variant="ghost" onClick={() => persist(step)} disabled={saving}>
                      Save & finish later
                    </Button>
                  ) : null}
                  {step < 16 ? (
                    <Button onClick={goNext} disabled={step === 1 && !isAuthenticated}>
                      Next <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Choice({
  value,
  options,
  onChange,
  placeholder = "Select…",
}: {
  value?: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RowEditor({
  items,
  onChange,
  render,
  empty,
  addLabel,
}: {
  items: any[];
  onChange: (items: any[]) => void;
  render: (item: any, update: (patch: any) => void) => React.ReactNode;
  empty: any;
  addLabel: string;
}) {
  return (
    <div className="space-y-4">
      {items.map((item, index) => (
        <div key={index} className="rounded-xl border border-border p-4">
          {render(item, (patch) => onChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it))))}
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 text-destructive"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <Trash2 className="mr-2 h-3.5 w-3.5" /> Remove
          </Button>
        </div>
      ))}
      <Button variant="outline" onClick={() => onChange([...items, { ...empty }])}>
        <Plus className="mr-2 h-4 w-4" /> {addLabel}
      </Button>
    </div>
  );
}

function Review({ label, value, onEdit }: { label: string; value?: string; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border pb-3 text-sm">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-muted-foreground">{value || "—"}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={onEdit}>
        Edit
      </Button>
    </div>
  );
}

function MissingItem({
  kind,
  onSubmit,
}: {
  kind: "equipment" | "brand" | "skill" | "service" | "category";
  onSubmit: (args: { data: any }) => Promise<any>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Can&apos;t find your {kind}? Request it
      </Button>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border p-4">
      <p className="text-sm font-medium">Request a new {kind}</p>
      <Input placeholder={`${kind} name`} value={name} onChange={(e) => setName(e.target.value)} />
      <Textarea rows={2} placeholder="Details (model number, maker, etc.)" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={busy || name.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            try {
              await onSubmit({ data: { kind, name: name.trim(), description } });
              toast.success("Request sent to our catalog team");
              setOpen(false);
              setName("");
              setDescription("");
            } catch (err: any) {
              toast.error(err.message || "Could not send request");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
          Send request
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <Badge variant="outline">Reviewed manually within 48 hours</Badge>
    </div>
  );
}
