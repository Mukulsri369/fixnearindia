import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { motion } from "framer-motion";
import { z } from "zod";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  History,
  Inbox,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  UserMinus,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  getCatalogRequests,
  getOnboardingApplications,
  getTechnicianDocumentUrl,
  setCatalogRequestStatus,
  setOnboardingStatus,
} from "@/lib/onboarding.functions";
import {
  getAdminAnalytics,
  grantStaffRoleByEmail,
  listAdminAuditLogs,
  listAdminEscalations,
  listAdmins,
  listContactMessages,
  listDirectoryUsers,
  listSubAdminPermissions,
  revokeStaffRole,
  sendAdminEscalation,
  setUserPrimaryRole,
  updateAdminEscalationStatus,
  updateContactMessageStatus,
  updateSubAdminPermissions,
} from "@/lib/admin-users.functions";
import {
  ALL_PERMISSIONS_TRUE,
  type AdminTabKey,
  DEFAULT_SUB_ADMIN_PERMISSIONS,
  type SubAdminPermissions,
  getAllowedAdminTabs,
} from "@/lib/request-view-rules";
import { AdminRequestOverview } from "@/components/AdminRequestOverview";
import { AdminConsoleSkeleton, RouteErrorState } from "@/components/RouteStates";
import { ONBOARDING_STATUS_LABELS, SEGMENTS } from "@/lib/technician-catalog";

const searchSchema = z.object({
  tab: z
    .enum(["applications", "requests", "contacts", "catalog", "users", "roles", "audit", "inbox"])
    .optional()
    .catch(undefined),
});

const applicationsQueryOptions = () =>
  queryOptions({
    queryKey: ["admin-onboarding"],
    queryFn: () => getOnboardingApplications(),
    retry: false,
  });

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Staff Console — FixNear India" },
      {
        name: "description",
        content:
          "Review technicians, monitor requests, respond to contact messages, and manage roles on FixNear India.",
      },
      { property: "og:title", content: "Staff Console — FixNear India" },
      {
        property: "og:description",
        content: "Review and verify technician onboarding applications on FixNear India.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
  errorComponent: AdminRouteError,
  notFoundComponent: () => <div className="px-4 py-20 text-center">Page not found</div>,
});

function AdminRouteError({ error, reset }: { error: unknown; reset: () => void }) {
  const queryClient = useQueryClient();
  return (
    <RouteErrorState
      title="Staff access required"
      description={
        error instanceof Error
          ? error.message
          : "This page is only available to admins and sub-admins."
      }
      onRetry={() => {
        queryClient.invalidateQueries({ queryKey: ["admin-onboarding"] });
        reset();
      }}
    />
  );
}

const STATUS_FILTERS = [
  "all",
  "submitted",
  "under_review",
  "verification_required",
  "verified",
  "active",
  "suspended",
  "rejected",
] as const;

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  sub_admin: "Sub-Admin",
  technician: "Technician",
  customer: "Customer",
};

const PERMISSION_TOGGLES: Array<{
  key: keyof SubAdminPermissions;
  label: string;
  description: string;
}> = [
  {
    key: "can_manage_technicians",
    label: "Technician Approvals",
    description: "Review applications, open verification documents, and approve or suspend technicians.",
  },
  {
    key: "can_view_repairs",
    label: "Repair Requests",
    description: "View paginated customer repair requests across the platform.",
  },
  {
    key: "can_view_amcs",
    label: "AMC Requests",
    description: "View customer annual maintenance contract requests.",
  },
  {
    key: "can_manage_contacts",
    label: "Contact Messages",
    description: "Read incoming contact form messages and update their status.",
  },
  {
    key: "can_manage_catalog",
    label: "Catalog Requests",
    description: "Approve or reject custom equipment, brand, skill, and service requests.",
  },
  {
    key: "can_view_users",
    label: "User Directory",
    description: "Browse registered accounts in read-only mode (role changes stay Admin-only).",
  },
];

function AdminPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery(applicationsQueryOptions());
  const applications = data?.applications ?? [];
  const isAdmin = !!data?.isAdmin;
  const isSubAdmin = !!data?.isSubAdmin;
  const permissions: SubAdminPermissions = isAdmin
    ? ALL_PERMISSIONS_TRUE
    : (data?.permissions ?? DEFAULT_SUB_ADMIN_PERMISSIONS);
  const allowedTabs = getAllowedAdminTabs({ isAdmin, isSubAdmin, permissions });

  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<string>("all");

  if (isLoading) {
    return <AdminConsoleSkeleton />;
  }

  if (data && !data.authorized) {
    return (
      <RouteErrorState
        title="Staff access required"
        description="This page is only available to admins and sub-admins."
      />
    );
  }

  if (error) {
    return (
      <RouteErrorState
        title="Couldn't load staff console"
        description={(error as Error).message}
        onRetry={() => queryClient.invalidateQueries({ queryKey: ["admin-onboarding"] })}
      />
    );
  }

  const activeTab: AdminTabKey =
    search.tab && allowedTabs.includes(search.tab) ? search.tab : (allowedTabs[0] ?? "inbox");

  const filtered =
    filter === "all" ? applications : applications.filter((a: any) => a.onboarding_status === filter);

  return (
    <div className="px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="glass-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl px-5 py-4 sm:px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {isAdmin ? "Admin Console" : "Staff Console"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin
                ? "Full system control: assign roles, configure Sub-Admin access limits, review escalations, and monitor operations."
                : "Your active workspace shows only the modules enabled by your Admin. Need more access? Use Message Admin."}
            </p>
          </div>
          <Badge variant={isAdmin ? "default" : "secondary"} className="px-3 py-1 text-xs font-semibold">
            {isAdmin ? "Admin" : "Sub-Admin"}
          </Badge>
        </div>

        <AdminAnalyticsRow />

        <Tabs
          value={activeTab}
          onValueChange={(value) =>
            navigate({
              to: "/admin",
              search: { tab: value as AdminTabKey },
              replace: true,
            })
          }
        >
          <div className="scroll-fade-x overflow-x-auto pb-1">
            <TabsList className="glass-card inline-flex h-auto w-max min-w-full flex-nowrap justify-start gap-1 rounded-xl p-1.5 md:w-full md:flex-wrap">
              {(
                [
                  { key: "applications", label: `Applications (${applications.length})` },
                  { key: "requests", label: "Repair & AMC requests" },
                  { key: "contacts", label: "Contact Messages" },
                  { key: "catalog", label: "Catalog requests" },
                  { key: "users", label: "User Directory" },
                  { key: "roles", label: "Role Management" },
                  { key: "audit", label: "Audit Log" },
                  { key: "inbox", label: isAdmin ? "Admin Inbox" : "Message Admin" },
                ] as Array<{ key: AdminTabKey; label: string }>
              )
                .filter((tab) => allowedTabs.includes(tab.key))
                .map((tab) => {
                  const isActive = activeTab === tab.key;
                  return (
                    <TabsTrigger
                      key={tab.key}
                      value={tab.key}
                      className="relative shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                    >
                      {isActive && (
                        <motion.span
                          layoutId="admin-active-tab"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-lg border border-primary/25 bg-background/85 shadow-sm dark:bg-primary/20"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </TabsTrigger>
                  );
                })}
            </TabsList>
          </div>

          {allowedTabs.includes("applications") ? (
            <TabsContent value="applications" className="mt-6 space-y-4">
              <div className="w-56">
                <Select value={filter} onValueChange={setFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_FILTERS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s === "all" ? "All statuses" : (ONBOARDING_STATUS_LABELS[s] ?? s)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground">No applications in this status.</p>
              ) : (
                filtered.map((application: any) => (
                  <ApplicationCard
                    key={application.id}
                    application={application}
                    onChanged={() => {
                      queryClient.invalidateQueries({ queryKey: ["admin-onboarding"] });
                      queryClient.invalidateQueries({ queryKey: ["admin-analytics"] });
                      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
                      queryClient.invalidateQueries({ queryKey: ["role"] });
                    }}
                  />
                ))
              )}
            </TabsContent>
          ) : null}

          {allowedTabs.includes("requests") ? (
            <TabsContent value="requests" className="mt-6">
              <Card className="surface-elevated">
                <CardContent className="pt-6">
                  <AdminRequestOverview />
                </CardContent>
              </Card>
            </TabsContent>
          ) : null}

          {allowedTabs.includes("contacts") ? (
            <TabsContent value="contacts" className="mt-6">
              <ContactMessagesSection />
            </TabsContent>
          ) : null}

          {allowedTabs.includes("catalog") ? (
            <TabsContent value="catalog" className="mt-6">
              <CatalogRequests />
            </TabsContent>
          ) : null}

          {allowedTabs.includes("users") ? (
            <TabsContent value="users" className="mt-6">
              <UserDirectorySection isAdmin={isAdmin} />
            </TabsContent>
          ) : null}

          {allowedTabs.includes("roles") ? (
            <TabsContent value="roles" className="mt-6">
              <StaffRolesSection isAdmin={isAdmin} />
            </TabsContent>
          ) : null}

          {allowedTabs.includes("audit") ? (
            <TabsContent value="audit" className="mt-6">
              <AuditLogSection />
            </TabsContent>
          ) : null}

          {allowedTabs.includes("inbox") ? (
            <TabsContent value="inbox" className="mt-6">
              <EscalationInboxSection isAdmin={isAdmin} />
            </TabsContent>
          ) : null}
        </Tabs>
      </div>
    </div>
  );
}

function ApplicationCard({ application, onChanged }: { application: any; onChanged: () => void }) {
  const doStatus = useServerFn(setOnboardingStatus);
  const doDocUrl = useServerFn(getTechnicianDocumentUrl);
  const [notes, setNotes] = useState<string>(application.review_notes ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const capabilities = application.technician_capabilities ?? [];
  const equipment = capabilities.filter((c: any) => c.equipment);
  const skills = capabilities.filter((c: any) => c.skill);
  const brands = capabilities.filter((c: any) => c.brand);
  const services = capabilities.filter((c: any) => c.service);

  const queryClient = useQueryClient();
  const act = async (status: string) => {
    setBusy(status);
    const queryKey = ["admin-onboarding"] as const;
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<any>(queryKey);
    const isApproved = status === "verified" || status === "active";

    queryClient.setQueryData(queryKey, (old: any) => {
      if (!old?.applications) return old;
      return {
        ...old,
        applications: old.applications.map((item: any) =>
          item.id === application.id
            ? {
                ...item,
                onboarding_status: status,
                is_approved: isApproved,
                review_notes: notes || item.review_notes,
              }
            : item,
        ),
      };
    });

    try {
      await doStatus({ data: { technicianId: application.id, status: status as any, notes: notes || null } });
      toast.success(`Marked as ${ONBOARDING_STATUS_LABELS[status] ?? status}`);
      onChanged();
    } catch (err: any) {
      if (previous !== undefined) queryClient.setQueryData(queryKey, previous);
      toast.error(err.message || "Could not update application");
    } finally {
      setBusy(null);
    }
  };

  const openDoc = async (path: string) => {
    try {
      const { url } = await doDocUrl({ data: { path } });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      toast.error(err.message || "Could not open document");
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="surface-elevated">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-lg">
                {application.display_name || application.profiles?.full_name || "Unnamed technician"}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {application.technician_type ? `${application.technician_type} • ` : ""}
                {application.city}
                {application.state ? `, ${application.state}` : ""} • {application.experience_years ?? 0} yrs
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {application.contact_phone ?? application.profiles?.phone ?? "—"} • {application.contact_email ?? "—"}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Badge variant={application.is_approved ? "default" : "secondary"}>
                {ONBOARDING_STATUS_LABELS[application.onboarding_status] ?? application.onboarding_status}
              </Badge>
              <span className="text-xs text-muted-foreground">{application.completion_percent ?? 0}% complete</span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(application.segments ?? []).map((segment: string) => (
              <Badge key={segment} variant="outline">
                {SEGMENTS.find((s) => s.id === segment)?.label ?? segment}
              </Badge>
            ))}
          </div>

          <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Hide details" : "View full application"}
          </Button>

          {expanded && (
            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4 text-sm">
              <Detail label="Headline" value={application.headline} />
              <Detail label="Service modes" value={(application.service_modes ?? []).join(", ")} />
              <Detail
                label="Service areas"
                value={(application.technician_service_areas ?? [])
                  .map((a: any) => `${a.city}, ${a.state}${a.pan_india ? " (pan-India)" : ""}`)
                  .join(" • ")}
              />
              <Detail label="Equipment" value={equipment.map((e: any) => e.equipment).join(", ")} />
              <Detail label="Skills" value={skills.map((s: any) => s.skill).join(", ")} />
              <Detail
                label="Brands"
                value={brands
                  .map((b: any) => (b.category ? `${b.brand} (${b.category})` : b.brand))
                  .join(", ")}
              />
              <Detail label="Services" value={services.map((s: any) => s.service).join(", ")} />
              <Detail
                label="Qualifications"
                value={(application.technician_qualifications ?? [])
                  .map((q: any) => [q.qualification, q.institute, q.year].filter(Boolean).join(" — "))
                  .join(" • ")}
              />
              <Detail
                label="Certifications"
                value={(application.technician_certifications ?? [])
                  .map((c: any) => `${c.name}${c.issuing_organization ? ` (${c.issuing_organization})` : ""}`)
                  .join(" • ")}
              />
              <Detail label="Availability" value={(application.availability?.days ?? []).join(", ")} />
              <Detail label="Pricing" value={application.pricing?.model} />
              <Detail label="Business type" value={application.business?.businessType} />
              <Detail label="GST" value={application.business?.gstNumber} />

              <div>
                <p className="font-medium">Documents</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(application.technician_documents ?? []).length === 0 ? (
                    <span className="text-muted-foreground">No documents uploaded</span>
                  ) : (
                    application.technician_documents.map((doc: any) => (
                      <Button key={doc.id} size="sm" variant="outline" onClick={() => openDoc(doc.file_path)}>
                        <FileText className="mr-2 h-3.5 w-3.5" />
                        {doc.document_type}
                      </Button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          <Textarea
            rows={2}
            placeholder="Review notes (shared with the technician when requesting changes or rejecting)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex flex-wrap gap-2">
            {[
              { status: "under_review", label: "Mark under review", variant: "outline" as const },
              { status: "verification_required", label: "Request changes", variant: "outline" as const },
              { status: "active", label: "Approve & activate", variant: "default" as const },
              { status: "suspended", label: "Suspend", variant: "outline" as const },
              { status: "rejected", label: "Reject", variant: "outline" as const },
              { status: "inactive", label: "Deactivate", variant: "ghost" as const },
            ].map((action) => (
              <Button
                key={action.status}
                size="sm"
                variant={action.variant}
                disabled={!!busy}
                onClick={() => act(action.status)}
              >
                {busy === action.status ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
                {action.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="font-medium">{label}</p>
      <p className="text-muted-foreground">{value || "—"}</p>
    </div>
  );
}

function ContactMessagesSection() {
  const load = useServerFn(listContactMessages);
  const updateStatus = useServerFn(updateContactMessageStatus);
  const queryClient = useQueryClient();
  const { data: messages, isLoading } = useQuery({
    queryKey: ["admin-contact-messages"],
    queryFn: () => load(),
    retry: false,
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  const setStatus = async (messageId: string, status: "new" | "read" | "resolved") => {
    setBusyId(messageId);
    try {
      await updateStatus({ data: { messageId, status } });
      toast.success(`Message marked as ${status}`);
      queryClient.invalidateQueries({ queryKey: ["admin-contact-messages"] });
    } catch (err: any) {
      toast.error(err.message || "Could not update message");
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
  if (!messages || messages.length === 0) {
    return <p className="text-sm text-muted-foreground">No contact messages yet.</p>;
  }

  return (
    <div className="space-y-3">
      {messages.map((msg: any) => (
        <Card key={msg.id} className="surface-elevated">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  {msg.subject}
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {msg.name} • {msg.email} • {new Date(msg.created_at).toLocaleString("en-IN")}
                </p>
              </div>
              <Badge variant={msg.status === "resolved" ? "default" : "secondary"} className="capitalize">
                {msg.status}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{msg.message}</p>
            <div className="flex flex-wrap gap-2">
              {(["new", "read", "resolved"] as const).map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={msg.status === status ? "default" : "outline"}
                  disabled={busyId === msg.id || msg.status === status}
                  onClick={() => setStatus(msg.id, status)}
                  className="capitalize"
                >
                  {status}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function CatalogRequests() {
  const load = useServerFn(getCatalogRequests);
  const update = useServerFn(setCatalogRequestStatus);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-catalog-requests"],
    queryFn: () => load(),
    retry: false,
  });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (requestId: string, status: "approved" | "rejected") => {
    setBusy(requestId);
    try {
      await update({ data: { requestId, status } });
      toast.success(`Request ${status}`);
      queryClient.invalidateQueries({ queryKey: ["admin-catalog-requests"] });
    } catch (err: any) {
      toast.error(err.message || "Could not update request");
    } finally {
      setBusy(null);
    }
  };

  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
  if (!data || data.length === 0) return <p className="text-sm text-muted-foreground">No catalog requests.</p>;

  return (
    <div className="space-y-3">
      {data.map((request: any) => (
        <Card key={request.id} className="surface-elevated">
          <CardContent className="flex flex-wrap items-start justify-between gap-4 pt-6">
            <div>
              <p className="font-medium">
                {request.name} <Badge variant="outline">{request.kind}</Badge>
              </p>
              <p className="text-sm text-muted-foreground">{request.description || "No details provided"}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={request.status === "approved" ? "default" : "secondary"}>{request.status}</Badge>
              <Button size="sm" disabled={busy === request.id} onClick={() => act(request.id, "approved")}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === request.id}
                onClick={() => act(request.id, "rejected")}
              >
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function UserDirectorySection({ isAdmin }: { isAdmin: boolean }) {
  const load = useServerFn(listDirectoryUsers);
  const changeRole = useServerFn(setUserPrimaryRole);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-directory-users"],
    queryFn: () => load(),
    retry: false,
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const users = data?.users ?? [];
  const filtered = users.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const handleRoleChange = async (
    userId: string,
    nextRole: "admin" | "sub_admin" | "technician" | "customer",
  ) => {
    setBusyId(userId);
    try {
      await changeRole({ data: { userId, role: nextRole } });
      toast.success(`Role updated to ${ROLE_LABEL[nextRole]}`);
      queryClient.invalidateQueries({ queryKey: ["admin-directory-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-sub-admin-permissions"] });
      queryClient.invalidateQueries({ queryKey: ["admin-onboarding"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    } catch (err: any) {
      toast.error(err.message || "Could not update role");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="surface-elevated">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5" /> User Directory ({users.length})
          </CardTitle>
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, email, phone, or role…"
            className="sm:w-72"
          />
        </div>
        {!isAdmin ? (
          <p className="text-xs text-muted-foreground">
            Read-only view — only full Admins can promote or demote roles.
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No matching users found.</p>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((user) => (
              <div key={user.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span>{user.fullName || "Unnamed user"}</span>
                    {user.isSelf ? <Badge variant="secondary">You</Badge> : null}
                    {!user.isTechnicianApproved && user.technicianStatus !== "none" ? (
                      <Badge variant="outline" className="text-xs">
                        Tech: {ONBOARDING_STATUS_LABELS[user.technicianStatus] ?? user.technicianStatus}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {user.email || "No email"}
                    {user.phone ? ` • ${user.phone}` : ""}
                  </p>
                </div>

                {isAdmin && data?.canManageRoles && !user.isSelf ? (
                  <div className="w-40">
                    <Select
                      value={user.role}
                      disabled={busyId === user.userId}
                      onValueChange={(value) =>
                        handleRoleChange(
                          user.userId,
                          value as "admin" | "sub_admin" | "technician" | "customer",
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="customer">Customer</SelectItem>
                        <SelectItem value="technician">Technician</SelectItem>
                        <SelectItem value="sub_admin">Sub-Admin</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                    {ROLE_LABEL[user.role] ?? user.role}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StaffRolesSection({ isAdmin }: { isAdmin: boolean }) {
  const load = useServerFn(listAdmins);
  const grant = useServerFn(grantStaffRoleByEmail);
  const revoke = useServerFn(revokeStaffRole);
  const queryClient = useQueryClient();
  const { data: staff, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => load(),
    enabled: isAdmin,
    retry: false,
  });
  const [email, setEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<"sub_admin" | "admin">("sub_admin");
  const [busy, setBusy] = useState(false);
  const [revokingKey, setRevokingKey] = useState<string | null>(null);

  const add = async () => {
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await grant({ data: { email: trimmed, role: selectedRole } });
      toast.success(`${trimmed} is now a ${ROLE_LABEL[selectedRole]}`);
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-directory-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-sub-admin-permissions"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    } catch (err: any) {
      toast.error(err.message || "Could not grant role");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (userId: string, role: "admin" | "sub_admin", staffEmail: string) => {
    setRevokingKey(`${userId}:${role}`);
    try {
      await revoke({ data: { userId, role } });
      toast.success(`${ROLE_LABEL[role]} access removed for ${staffEmail}`);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-directory-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-sub-admin-permissions"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    } catch (err: any) {
      toast.error(err.message || "Could not revoke role");
    } finally {
      setRevokingKey(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
        Only full Admins can manage staff roles and access limits.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5" /> Assign Admin or Sub-Admin
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              placeholder="their-email@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              className="flex-1"
            />
            <div className="sm:w-40">
              <Select
                value={selectedRole}
                onValueChange={(v) => setSelectedRole(v as "sub_admin" | "admin")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sub_admin">Sub-Admin</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={add} disabled={busy || !email.trim()}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Grant role
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            The person must already have a FixNear account. Customize each Sub-Admin&apos;s module access limits below.
          </p>
        </CardContent>
      </Card>

      <SubAdminPermissionsCard />

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5" /> Current Admins &amp; Sub-Admins
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : !staff || staff.length === 0 ? (
            <p className="text-sm text-muted-foreground">No staff accounts found.</p>
          ) : (
            <div className="divide-y divide-border">
              {staff.map((member: any) => {
                const key = `${member.userId}:${member.role}`;
                const canRevoke = !(member.isSelf && member.role === "admin");
                return (
                  <div key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        <span>{member.fullName || "Unnamed user"}</span>
                        <Badge variant={member.role === "admin" ? "default" : "secondary"}>
                          {ROLE_LABEL[member.role] ?? member.role}
                        </Badge>
                        {member.isSelf && <Badge variant="outline">You</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {member.email} • since {new Date(member.since).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    {canRevoke && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={revokingKey === key}
                        onClick={() => remove(member.userId, member.role, member.email)}
                      >
                        {revokingKey === key ? (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserMinus className="mr-2 h-3.5 w-3.5" />
                        )}
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SubAdminPermissionsCard() {
  const load = useServerFn(listSubAdminPermissions);
  const save = useServerFn(updateSubAdminPermissions);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-sub-admin-permissions"],
    queryFn: () => load(),
    retry: false,
  });
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const items = data?.items ?? [];

  const handleToggle = async (
    userId: string,
    current: SubAdminPermissions,
    field: keyof SubAdminPermissions,
    nextValue: boolean,
  ) => {
    const next: SubAdminPermissions = { ...current, [field]: nextValue };
    setSavingKey(`${userId}:${field}`);
    const queryKey = ["admin-sub-admin-permissions"] as const;
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<any>(queryKey);

    queryClient.setQueryData(queryKey, (old: any) => {
      if (!old?.items) return old;
      return {
        ...old,
        items: old.items.map((member: any) =>
          member.userId === userId ? { ...member, permissions: next } : member,
        ),
      };
    });

    try {
      await save({ data: { userId, ...next } });
      toast.success("Sub-Admin access updated");
      await queryClient.invalidateQueries({ queryKey: ["admin-sub-admin-permissions"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      await queryClient.invalidateQueries({ queryKey: ["role"] });
    } catch (err: any) {
      if (previous !== undefined) queryClient.setQueryData(queryKey, previous);
      toast.error(err.message || "Could not update access limit");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <Card className="surface-elevated">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <SlidersHorizontal className="h-5 w-5" /> Sub-Admin Access Limits
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Control which console tabs and server actions each Sub-Admin can use. Changes take effect immediately.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {data?.migrationPending ? (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
            Run <code className="font-mono text-xs">supabase/migrations/20261226030000_sub_admin_permissions.sql</code> in Supabase SQL Editor to persist custom Sub-Admin limits.
          </div>
        ) : null}

        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No Sub-Admin accounts yet. Grant the Sub-Admin role above to configure module permissions.
          </p>
        ) : (
          <div className="space-y-4">
            {items.map((member) => (
              <div
                key={member.userId}
                className="rounded-xl border border-border bg-muted/20 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-sm">{member.fullName || "Sub-Admin"}</p>
                    <p className="text-xs text-muted-foreground">{member.email}</p>
                  </div>
                  <Badge variant="secondary">Sub-Admin</Badge>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {PERMISSION_TOGGLES.map((perm) => {
                    const checked = member.permissions[perm.key];
                    const busy = savingKey === `${member.userId}:${perm.key}`;
                    return (
                      <div
                        key={perm.key}
                        className="glass-card flex items-start justify-between gap-3 rounded-xl p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-tight">{perm.label}</p>
                          <p className="mt-1 text-xs text-muted-foreground leading-snug">
                            {perm.description}
                          </p>
                        </div>
                        <Switch
                          checked={checked}
                          disabled={busy || data?.migrationPending}
                          aria-label={`${perm.label} for ${member.email}`}
                          onCheckedChange={(val) =>
                            handleToggle(member.userId, member.permissions, perm.key, val)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EscalationInboxSection({ isAdmin }: { isAdmin: boolean }) {
  const load = useServerFn(listAdminEscalations);
  const send = useServerFn(sendAdminEscalation);
  const updateStatus = useServerFn(updateAdminEscalationStatus);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-escalations"],
    queryFn: () => load(),
    retry: false,
  });

  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const items = data?.items ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 5) {
      toast.error("Please enter a subject and message for Admin.");
      return;
    }
    setSending(true);
    try {
      await send({ data: { subject: subject.trim(), message: message.trim() } });
      toast.success("Sent to Admin");
      setSubject("");
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["admin-escalations"] });
    } catch (err: any) {
      toast.error(err.message || "Could not send message");
    } finally {
      setSending(false);
    }
  };

  const handleStatus = async (escalationId: string, status: "open" | "acknowledged" | "resolved") => {
    setBusyId(escalationId);
    try {
      await updateStatus({ data: { escalationId, status } });
      toast.success(`Marked as ${status}`);
      queryClient.invalidateQueries({ queryKey: ["admin-escalations"] });
    } catch (err: any) {
      toast.error(err.message || "Could not update status");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {data?.migrationPending ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
          Run <code className="font-mono text-xs">supabase/migrations/20261226030000_sub_admin_permissions.sql</code> in Supabase SQL Editor to enable the Admin Inbox.
        </div>
      ) : null}

      {!isAdmin ? (
        <Card className="surface-elevated">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Send className="h-5 w-5" /> Message / Request Admin
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Send an escalation note, flag an issue, or request access to an additional module.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                placeholder="Subject (e.g. Request User Directory access)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
              />
              <Textarea
                rows={4}
                placeholder="Describe what you need from Admin..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
              <Button type="submit" disabled={sending || data?.migrationPending}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Send to Admin
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Inbox className="h-5 w-5" /> {isAdmin ? `Admin Inbox (${items.length})` : "Sent Requests"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isAdmin ? "No escalation requests from Sub-Admins yet." : "You haven't sent any requests to Admin yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm">{item.subject}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {isAdmin
                          ? `${item.senderName || "Sub-Admin"}${item.senderEmail ? ` (${item.senderEmail})` : ""} • `
                          : ""}
                        {new Date(item.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <Badge
                      variant={item.status === "resolved" ? "default" : "secondary"}
                      className="capitalize"
                    >
                      {item.status}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.message}</p>
                  {isAdmin ? (
                    <div className="flex flex-wrap gap-2">
                      {(["open", "acknowledged", "resolved"] as const).map((status) => (
                        <Button
                          key={status}
                          size="sm"
                          variant={item.status === status ? "default" : "outline"}
                          disabled={busyId === item.id || item.status === status}
                          onClick={() => handleStatus(item.id, status)}
                          className="capitalize"
                        >
                          {status}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AdminAnalyticsRow() {
  const load = useServerFn(getAdminAnalytics);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: () => load(),
    retry: false,
  });

  const stats = [
    {
      label: "Pending Technician Approvals",
      value: data?.pendingTechnicianApprovals ?? 0,
      icon: Clock,
    },
    {
      label: "Active Jobs",
      value: data?.activeJobs ?? 0,
      icon: Wrench,
    },
    {
      label: "Completed Repairs This Week",
      value: data?.completedRepairsThisWeek ?? 0,
      icon: CheckCircle2,
    },
    {
      label: "Open AMC Requests",
      value: data?.openAmcRequests ?? 0,
      icon: ClipboardList,
    },
  ];

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.label} className="glass-card">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">
                  {isLoading ? "—" : stat.value}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "technician.active": "Approved & activated technician",
  "technician.verified": "Verified technician",
  "technician.rejected": "Rejected technician",
  "technician.suspended": "Suspended technician",
  "technician.verification_required": "Requested KYC changes",
  "technician.under_review": "Marked application under review",
  "technician.inactive": "Deactivated technician",
  "technician.approved": "Approved technician",
  "technician.unapproved": "Removed technician approval",
  "role.granted.admin": "Granted Admin role",
  "role.granted.sub_admin": "Granted Sub-Admin role",
  "role.revoked.admin": "Revoked Admin role",
  "role.revoked.sub_admin": "Revoked Sub-Admin role",
  "permissions.updated": "Updated Sub-Admin permissions",
  "amc.quoted": "Sent AMC quote proposal",
};

function AuditLogSection() {
  const load = useServerFn(listAdminAuditLogs);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () => load(),
    retry: false,
  });

  const items = data?.items ?? [];

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <History className="h-5 w-5" /> Audit Log
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Tracks technician approvals, rejections, suspensions, role changes, and permission updates.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {data?.migrationPending ? (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
            Run <code className="font-mono text-xs">supabase/migrations/20261226040000_audit_log_and_lifecycle.sql</code> in Supabase SQL Editor to enable the Audit Log.
          </div>
        ) : null}

        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-border/70">
            {items.map((item) => {
              const label =
                AUDIT_ACTION_LABELS[item.action] ??
                item.action.replace(/^role\.set\./, "Changed role to ").replace(/\./g, " ");
              return (
                <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{label}</span>
                      <Badge variant="outline" className="text-[11px] capitalize">
                        {item.actorRole.replace("_", "-")}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      By {item.actorName || item.actorEmail || "Staff"}
                      {item.targetLabel ? ` • Target: ${item.targetLabel}` : item.targetId ? ` • ID: ${item.targetId.slice(0, 8)}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
