import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Box, Loader2, LogOut, User, Wrench, MapPin, Star, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserProfile, getCurrentUserRole } from "@/lib/auth.functions";
import { getMyRepairRequests } from "@/lib/repairs.functions";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { AdminRequestOverview } from "@/components/AdminRequestOverview";
import { canViewDashboardRating } from "@/lib/request-view-rules";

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
      return roleData ?? {
        role: "customer",
        roles: ["customer"],
        isAdmin: false,
        isTechnician: false,
        hasTechnicianApplication: false,
        isTechnicianApproved: false,
        avgRating: null,
        totalReviews: 0,
      };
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
      { name: "description", content: "Manage your repair requests and technician profile on FixNear India." },
      { property: "og:title", content: "Dashboard — FixNear India" },
      { property: "og:description", content: "Manage your repair requests and technician profile on FixNear India." },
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
  const role = roleData?.role ?? "customer";
  const isTechnician = (roleData as any)?.isTechnician ?? role === "technician";
  const isAdmin = (roleData as any)?.isAdmin ?? false;
  const hasTechnicianApplication = (roleData as any)?.hasTechnicianApplication ?? isTechnician;
  const isTechnicianApproved = (roleData as any)?.isTechnicianApproved ?? isTechnician;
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

          <div className={`mt-8 grid gap-4 sm:grid-cols-2 ${isTechnician ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            <Card className="card-interactive">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Role</CardTitle>
                <User className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold capitalize">{role}</div>
              </CardContent>
            </Card>
            <Card className="card-interactive">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Phone</CardTitle>
                <MapPin className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{profile?.phone ?? "—"}</div>
              </CardContent>
            </Card>
            <Card className="card-interactive">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Requests</CardTitle>
                <Wrench className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{myRequests.length}</div>
              </CardContent>
            </Card>
            {canViewDashboardRating(isTechnician) ? (
              <Card className="card-interactive">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Rating</CardTitle>
                  <Star className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  {(roleData as any)?.totalReviews > 0 && (roleData as any)?.avgRating != null ? (
                    <div>
                      <div className="text-2xl font-bold">
                        {Number((roleData as any).avgRating).toFixed(1)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {(roleData as any).totalReviews} review{(roleData as any).totalReviews === 1 ? "" : "s"}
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
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  {myRequests.length === 0 ? (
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
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Link to="/assets">
                    <Button variant="outline" className="w-full"><Box className="mr-2 h-4 w-4" /> My Assets</Button>
                  </Link>
                  <Link to="/new-request">
                    <Button className="w-full">Book a Repair</Button>
                  </Link>
                  <Link to="/requests">
                    <Button variant="outline" className="w-full">My Requests</Button>
                  </Link>
                  <Link to="/amcs">
                    <Button variant="outline" className="w-full"><ShieldCheck className="mr-2 h-4 w-4" /> My AMC</Button>
                  </Link>
                  {!isTechnicianApproved && !hasTechnicianApplication ? (
                    <Link to="/register-technician">
                      <Button variant="outline" className="w-full">Become a Technician</Button>
                    </Link>
                  ) : null}
                  {!isTechnicianApproved && hasTechnicianApplication ? (
                    <div className="space-y-2 rounded-md border border-border bg-muted px-3 py-2.5 text-sm text-muted-foreground">
                      <p>Technician application pending approval.</p>
                      <Link to="/register-technician">
                        <Button variant="outline" size="sm" className="w-full">
                          Upload documents / view status
                        </Button>
                      </Link>
                    </div>
                  ) : null}
                  {isTechnicianApproved ? (
                    <>
                      <Link to="/available-jobs">
                        <Button className="w-full">Find Nearby Jobs</Button>
                      </Link>
                      <Link to="/technician-requests">
                        <Button variant="outline" className="w-full">My Jobs</Button>
                      </Link>
                      <Link to="/technician-amcs">
                        <Button variant="outline" className="w-full">Find Nearby AMC</Button>
                      </Link>
                    </>
                  ) : null}
                  {isAdmin ? (
                    <Link to="/admin">
                      <Button variant="outline" className="w-full">Admin Dashboard</Button>
                    </Link>
                  ) : null}
                  <Link to="/profile">
                    <Button variant="outline" className="w-full">Edit Profile</Button>
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
          {isAdmin ? <div className="mt-10 border-t border-border pt-8"><AdminRequestOverview /></div> : null}
        </motion.div>
      </div>
    </div>
  );
}
