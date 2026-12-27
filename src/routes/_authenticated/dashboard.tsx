import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Box,
  Briefcase,
  ClipboardCheck,
  FileUp,
  Inbox,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Send,
  ShieldCheck,
  Star,
  User,
  Users,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserProfile, getCurrentUserRole } from "@/lib/auth.functions";
import { getMyRepairRequests } from "@/lib/repairs.functions";
import { AdminRequestOverview } from "@/components/AdminRequestOverview";
import {
  ALL_PERMISSIONS_FALSE,
  ALL_PERMISSIONS_TRUE,
  type AppRole,
  type SubAdminPermissions,
  type TechnicianAccountStatus,
  canViewDashboardRating,
  resolveDashboardRoleLabel,
} from "@/lib/request-view-rules";

const profileQueryOptions = () =>
  queryOptions({
    queryKey: ["profile"],
    queryFn: () => getCurrentUserProfile(),
  });

const roleQueryOptions = () =>
  queryOptions({
    queryKey: ["role"],
    queryFn: async () => {
      const roleData = await getCurrentUserRole();
      return (
        roleData ?? {
          role: "customer" as AppRole,
          roles: ["customer"],
          isAdmin: false,
          isSubAdmin: false,
          isStaff: false,
          permissions: ALL_PERMISSIONS_FALSE,
          isTechnician: false,
          hasTechnicianApplication: false,
          isTechnicianApproved: false,
          technicianStatus: "none" as TechnicianAccountStatus,
          onboardingStep: null,
          onboardingCompletion: null,
          reviewNotes: null,
          avgRating: null,
          totalReviews: 0,
        }
      );
    },
  });

const myRequestsQueryOptions = () =>
  queryOptions({
    queryKey: ["my-repair-requests"],
    queryFn: () => getMyRepairRequests(),
  });

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — FixNear India" },
      { name: "description", content: "Manage your repair requests, technician profile, or staff tools on FixNear India." },
      { property: "og:title", content: "Dashboard — FixNear India" },
      { property: "og:description", content: "Manage your repair requests, technician profile, or staff tools on FixNear India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(profileQueryOptions()),
      context.queryClient.ensureQueryData(roleQueryOptions()),
      context.queryClient.ensureQueryData(myRequestsQueryOptions()),
    ]),
  component: DashboardPage,
});

function DashboardPage() {
  const { data: profile } = useSuspenseQuery(profileQueryOptions());
  const { data: roleData } = useSuspenseQuery(roleQueryOptions());
  const { data: myRequests } = useSuspenseQuery(myRequestsQueryOptions());

  const role = (roleData?.role ?? "customer") as AppRole;
  const isAdmin = !!roleData?.isAdmin;
  const isSubAdmin = !!roleData?.isSubAdmin;
  const isStaff = !!roleData?.isStaff || isAdmin || isSubAdmin;
  const permissions: SubAdminPermissions = isAdmin
    ? ALL_PERMISSIONS_TRUE
    : (roleData?.permissions ?? ALL_PERMISSIONS_FALSE);
  const canSeeRequestOverview =
    isAdmin || permissions.can_view_repairs || permissions.can_view_amcs;
  const isTechnicianApproved = !!roleData?.isTechnicianApproved;
  const isTechnician = !!roleData?.isTechnician || isTechnicianApproved;
  const technicianStatus = (roleData?.technicianStatus ?? "none") as TechnicianAccountStatus;
  const onboardingCompletion = roleData?.onboardingCompletion ?? null;
  const reviewNotes = roleData?.reviewNotes ?? null;

  const { label: roleDisplayLabel, isPendingTechnician } = resolveDashboardRoleLabel({
    role,
    technicianStatus,
    isTechnicianApproved,
  });

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
    toast.success("Signed out");
    setIsSigningOut(false);
  };

  const showTechnicianView = isTechnicianApproved && !isStaff;
  const showPendingTechView = isPendingTechnician && !isStaff;
  const showCustomerView = !isStaff && !isTechnicianApproved && !isPendingTechnician;

  const pendingBannerCopy =
    technicianStatus === "draft"
      ? {
          title: "Finish your technician registration",
          body: "Your application is still a draft. Complete your trade, service area, and profile details to submit for verification.",
          cta: "Continue Registration",
        }
      : technicianStatus === "verification_required"
        ? {
            title: "Verification documents needed",
            body: reviewNotes || "Upload your Government ID and PAN so our team can approve your technician account.",
            cta: "Upload Documents",
          }
        : technicianStatus === "rejected"
          ? {
              title: "Application needs changes",
              body: reviewNotes || "Our review team requested updates before approving your profile.",
              cta: "Update & Resubmit",
            }
          : technicianStatus === "suspended"
            ? {
                title: "Technician account suspended",
                body: reviewNotes || "Contact support to review your account status.",
                cta: "View Status",
              }
            : {
                title: "Technician verification in progress",
                body: "Our team is reviewing your profile and documents. You'll receive a notification as soon as you're approved to accept jobs.",
                cta: "Verification Status",
              };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
              <p className="text-muted-foreground">
                Welcome back, {profile?.full_name ?? "User"}
              </p>
            </div>
            <Button variant="outline" onClick={handleSignOut} disabled={isSigningOut}>
              {isSigningOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
              Sign out
            </Button>
          </div>

          {showPendingTechView ? (
            <div className="mt-6 flex flex-col gap-4 rounded-xl border border-primary/30 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{roleDisplayLabel}</Badge>
                  {onboardingCompletion != null ? (
                    <span className="text-xs text-muted-foreground">{onboardingCompletion}% complete</span>
                  ) : null}
                </div>
                <p className="font-semibold">{pendingBannerCopy.title}</p>
                <p className="text-sm text-muted-foreground">{pendingBannerCopy.body}</p>
              </div>
              <Link to="/register-technician" className="shrink-0">
                <Button className="w-full sm:w-auto">
                  {technicianStatus === "verification_required" ? (
                    <FileUp className="mr-2 h-4 w-4" />
                  ) : (
                    <Wrench className="mr-2 h-4 w-4" />
                  )}
                  {pendingBannerCopy.cta}
                </Button>
              </Link>
            </div>
          ) : null}

          <div
            className={`mt-8 grid gap-4 sm:grid-cols-2 ${
              showTechnicianView ? "lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            <Card className="surface-elevated card-interactive">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Role</CardTitle>
                <User className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold">{roleDisplayLabel}</div>
              </CardContent>
            </Card>
            <Card className="surface-elevated card-interactive">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Phone</CardTitle>
                <MapPin className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{profile?.phone ?? "—"}</div>
              </CardContent>
            </Card>
            {showPendingTechView ? (
              <Card className="surface-elevated card-interactive">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Application Progress</CardTitle>
                  <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {onboardingCompletion != null ? `${onboardingCompletion}%` : "In progress"}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="surface-elevated card-interactive">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Requests</CardTitle>
                  <Wrench className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{myRequests.length}</div>
                </CardContent>
              </Card>
            )}
            {showTechnicianView && canViewDashboardRating(isTechnician) ? (
              <Card className="surface-elevated card-interactive">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Rating</CardTitle>
                  <Star className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  {roleData?.totalReviews > 0 && roleData?.avgRating != null ? (
                    <div>
                      <div className="text-2xl font-bold">
                        {Number(roleData.avgRating).toFixed(1)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {roleData.totalReviews} review{roleData.totalReviews === 1 ? "" : "s"}
                      </p>
                    </div>
                  ) : (
                    <div className="text-2xl font-bold">—</div>
                  )}
                </CardContent>
              </Card>
            ) : null}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="surface-elevated h-full">
                <CardHeader>
                  <CardTitle>
                    {showPendingTechView
                      ? "Onboarding Status"
                      : showTechnicianView
                        ? "Job & Activity Overview"
                        : isStaff
                          ? "Staff Workspace"
                          : "Recent Activity"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {showPendingTechView ? (
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>
                        Your account is registered as a technician applicant and will unlock nearby repair jobs and AMC offers once approved by our team.
                      </p>
                      <div className="rounded-lg border border-border bg-muted/50 p-4">
                        <p className="font-medium text-foreground">Current status</p>
                        <p className="mt-1">{roleDisplayLabel}</p>
                        {reviewNotes ? <p className="mt-2 text-xs">{reviewNotes}</p> : null}
                      </div>
                    </div>
                  ) : isStaff ? (
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>
                        {isAdmin
                          ? "You have full Admin access: approve technicians, monitor repair and AMC requests, configure Sub-Admin limits, respond to escalations, and manage roles."
                          : "You have Sub-Admin access. Only the modules enabled by your Admin appear in your console and quick actions."}
                      </p>
                      <p>
                        {canSeeRequestOverview
                          ? "Use the paginated request overview below or jump straight to a tab in the console."
                          : "Jump straight to your enabled modules or message Admin if you need additional access."}
                      </p>
                    </div>
                  ) : showTechnicianView ? (
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>
                        Your technician profile is verified and live. Browse nearby repair jobs, manage assigned requests, or submit offers on open AMC contracts.
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <Link to="/available-jobs">
                          <Button>Find Nearby Jobs</Button>
                        </Link>
                        <Link to="/technician-requests">
                          <Button variant="outline">My Assigned Requests</Button>
                        </Link>
                      </div>
                    </div>
                  ) : myRequests.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      You haven't created any repair requests yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {myRequests.slice(0, 3).map((request) => (
                        <Link
                          key={request.id}
                          to="/request/$id"
                          params={{ id: request.id }}
                          className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3 transition-colors hover:border-primary/40"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {[request.brand, request.model].filter(Boolean).join(" ") ||
                                request.categories?.name ||
                                "Repair request"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {request.categories?.name ? `${request.categories.name} • ` : ""}
                              {new Date(request.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <Badge variant="secondary" className="capitalize">
                            {request.status ?? "open"}
                          </Badge>
                        </Link>
                      ))}
                      <Link to="/requests" className="inline-block">
                        <Button variant="link" className="h-auto p-0 text-sm">
                          View all requests
                        </Button>
                      </Link>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div>
              <Card className="surface-elevated h-full">
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {isStaff ? (
                    <>
                      {isAdmin || permissions.can_manage_technicians ? (
                        <Link to="/admin" search={{ tab: "applications" }}>
                          <Button className="w-full justify-start">
                            <ClipboardCheck className="mr-2 h-4 w-4" /> Technician Approvals
                          </Button>
                        </Link>
                      ) : null}
                      {canSeeRequestOverview ? (
                        <Link to="/admin" search={{ tab: "requests" }}>
                          <Button variant="outline" className="w-full justify-start">
                            <Wrench className="mr-2 h-4 w-4" /> Requests Overview
                          </Button>
                        </Link>
                      ) : null}
                      {isAdmin || permissions.can_manage_contacts ? (
                        <Link to="/admin" search={{ tab: "contacts" }}>
                          <Button variant="outline" className="w-full justify-start">
                            <Mail className="mr-2 h-4 w-4" /> Contact Messages
                          </Button>
                        </Link>
                      ) : null}
                      {isAdmin || permissions.can_view_users ? (
                        <Link to="/admin" search={{ tab: "users" }}>
                          <Button variant="outline" className="w-full justify-start">
                            <Users className="mr-2 h-4 w-4" /> User Directory
                          </Button>
                        </Link>
                      ) : null}
                      {isAdmin ? (
                        <Link to="/admin" search={{ tab: "roles" }}>
                          <Button variant="outline" className="w-full justify-start">
                            <ShieldCheck className="mr-2 h-4 w-4" /> Role Management
                          </Button>
                        </Link>
                      ) : null}
                      <Link to="/admin" search={{ tab: "inbox" }}>
                        <Button variant="outline" className="w-full justify-start">
                          {isAdmin ? (
                            <>
                              <Inbox className="mr-2 h-4 w-4" /> Admin Inbox
                            </>
                          ) : (
                            <>
                              <Send className="mr-2 h-4 w-4" /> Message Admin
                            </>
                          )}
                        </Button>
                      </Link>
                      <Link to="/profile">
                        <Button variant="outline" className="w-full justify-start">
                          <User className="mr-2 h-4 w-4" /> Edit Profile
                        </Button>
                      </Link>
                    </>
                  ) : null}

                  {showPendingTechView ? (
                    <>
                      <Link to="/register-technician">
                        <Button className="w-full justify-start">
                          {technicianStatus === "verification_required" ? (
                            <FileUp className="mr-2 h-4 w-4" />
                          ) : (
                            <Wrench className="mr-2 h-4 w-4" />
                          )}
                          {pendingBannerCopy.cta}
                        </Button>
                      </Link>
                      <Link to="/register-technician">
                        <Button variant="outline" className="w-full justify-start">
                          <ClipboardCheck className="mr-2 h-4 w-4" /> Verification Status
                        </Button>
                      </Link>
                      <Link to="/profile">
                        <Button variant="outline" className="w-full justify-start">
                          <User className="mr-2 h-4 w-4" /> Edit Profile
                        </Button>
                      </Link>
                    </>
                  ) : null}

                  {showTechnicianView ? (
                    <>
                      <Link to="/available-jobs">
                        <Button className="w-full justify-start">
                          <Briefcase className="mr-2 h-4 w-4" /> Available Jobs
                        </Button>
                      </Link>
                      <Link to="/technician-requests">
                        <Button variant="outline" className="w-full justify-start">
                          <Wrench className="mr-2 h-4 w-4" /> My Assigned Requests
                        </Button>
                      </Link>
                      <Link to="/technician-amcs">
                        <Button variant="outline" className="w-full justify-start">
                          <ShieldCheck className="mr-2 h-4 w-4" /> AMC Offers
                        </Button>
                      </Link>
                      <Link to="/register-technician">
                        <Button variant="outline" className="w-full justify-start">
                          <ClipboardCheck className="mr-2 h-4 w-4" /> Profile / Verification
                        </Button>
                      </Link>
                      <Link to="/profile">
                        <Button variant="outline" className="w-full justify-start">
                          <User className="mr-2 h-4 w-4" /> Edit Profile
                        </Button>
                      </Link>
                    </>
                  ) : null}

                  {showCustomerView ? (
                    <>
                      <Link to="/assets">
                        <Button variant="outline" className="w-full">
                          <Box className="mr-2 h-4 w-4" /> My Assets
                        </Button>
                      </Link>
                      <Link to="/new-request">
                        <Button className="w-full">Book a Repair</Button>
                      </Link>
                      <Link to="/requests">
                        <Button variant="outline" className="w-full">My Requests</Button>
                      </Link>
                      <Link to="/amcs">
                        <Button variant="outline" className="w-full">
                          <ShieldCheck className="mr-2 h-4 w-4" /> My AMC
                        </Button>
                      </Link>
                      <Link to="/register-technician">
                        <Button variant="outline" className="w-full">Become a Technician</Button>
                      </Link>
                      <Link to="/profile">
                        <Button variant="outline" className="w-full">Edit Profile</Button>
                      </Link>
                    </>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </div>

          {isStaff && canSeeRequestOverview ? (
            <div className="mt-10 border-t border-border pt-8">
              <AdminRequestOverview />
            </div>
          ) : null}
        </motion.div>
      </div>
    </div>
  );
}
