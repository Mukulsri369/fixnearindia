import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, MapPin, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { RequestChat } from "@/components/RequestChat";
import { JobsListSkeleton, RouteErrorState } from "@/components/RouteStates";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INDIA_STATES, citiesForState } from "@/lib/india-locations";
import {
  acceptOpenJob,
  expressInterest,
  getAvailableRequests,
  postRequestMessage,
} from "@/lib/marketplace.functions";

const ALL = "__all__";

const availableQueryOptions = (state?: string | null, city?: string | null) =>
  queryOptions({
    queryKey: ["available-requests", state ?? null, city ?? null],
    queryFn: () => getAvailableRequests({ data: { state: state ?? null, city: city ?? null } }),
  });

export const Route = createFileRoute("/_authenticated/available-jobs")({
  head: () => ({
    meta: [
      { title: "Nearby Repair Jobs — FixNear India" },
      { name: "description", content: "Browse open repair requests near you in your service categories." },
      { property: "og:title", content: "Nearby Repair Jobs — FixNear India" },
      { property: "og:description", content: "Browse open repair requests near you in your service categories." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(availableQueryOptions(null, null)),
  pendingComponent: JobsListSkeleton,
  errorComponent: AvailableJobsError,
  component: AvailableJobsPage,
});

function AvailableJobsError({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  return (
    <RouteErrorState
      title="Couldn't load nearby jobs"
      description={error instanceof Error ? error.message : "Please try again in a moment."}
      onRetry={() => {
        router.invalidate();
        reset();
      }}
    />
  );
}

const AREA_REASON_LABEL: Record<string, string> = {
  pincode: "Pincode match",
  city: "Near you",
  district: "District match",
  pan_india: "Pan-India",
};

function AvailableJobsPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const { data } = useSuspenseQuery(availableQueryOptions(state, city));
  const queryClient = useQueryClient();
  const doInterest = useServerFn(expressInterest);
  const doAccept = useServerFn(acceptOpenJob);
  const sendMessage = useServerFn(postRequestMessage);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const handleSubmit = async (requestId: string) => {
    setSubmitting(true);
    try {
      await doInterest({ data: { requestId, message } });
      toast.success("Your offer was sent to the customer");
      setOpenId(null);
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["available-requests"] });
      queryClient.invalidateQueries({ queryKey: ["request-messages", requestId] });
    } catch (err: any) {
      toast.error(err.message || "Failed to send offer");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (requestId: string) => {
    setAcceptingId(requestId);
    try {
      await doAccept({ data: { requestId } });
      toast.success("Job accepted and locked to your account");
      await queryClient.invalidateQueries({ queryKey: ["available-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["technician-assignments"] });
      navigate({ to: "/technician-requests" });
    } catch (err: any) {
      toast.error(err.message || "Could not accept job");
      await queryClient.invalidateQueries({ queryKey: ["available-requests"] });
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Nearby repair jobs</h1>
          <p className="mt-1 text-muted-foreground">
            Smart-matched open requests in your categories and service areas. Accept directly to lock a job or send an offer first.
          </p>
        </div>

        {data.isTechnician && data.isApproved && (
          <div className="glass-card mb-6 flex flex-wrap items-end gap-3 rounded-xl p-4">
            <div className="min-w-40 flex-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">State</label>
              <Select
                value={state ?? ALL}
                onValueChange={(v) => {
                  setState(v === ALL ? null : v);
                  setCity(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All states" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All states</SelectItem>
                  {INDIA_STATES.map((s: string) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-40 flex-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">City</label>
              <Select value={city ?? ALL} onValueChange={(v) => setCity(v === ALL ? null : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="All cities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All cities</SelectItem>
                  {citiesForState(state).map((c: string) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {(state || city) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setState(null);
                  setCity(null);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        )}

        {!data.isTechnician ? (
          <EmptyState
            title="You're not registered as a technician"
            description="Register your repair business to start receiving jobs."
            action={
              <Button asChild className="mt-6">
                <Link to="/register-technician">Register as a technician</Link>
              </Button>
            }
          />
        ) : !data.isApproved ? (
          <EmptyState
            title="Approval pending"
            description="Your technician application is waiting for admin approval. You'll see jobs here once approved."
          />
        ) : data.requests.length === 0 ? (
          <EmptyState
            title="No open jobs in this location"
            description="Try a different state or city — new requests in your categories will show up here."
          />
        ) : (
          <div className="space-y-4">
            {data.requests.map((req: any) => (
              <Card key={req.id} className="glass-card card-interactive">
                <CardHeader className="p-4 pb-1.5 sm:p-6 sm:pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
                    <div>
                      <CardTitle className="text-lg">
                        {[req.brand, req.model].filter(Boolean).join(" ") ||
                          req.customer_assets?.name ||
                          "Device"}
                      </CardTitle>
                      <p className="text-sm text-muted-foreground">
                        {req.categories?.name} • {req.city} • {req.pincode}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5 sm:gap-2">
                      {req.isNearby && (
                        <Badge>{AREA_REASON_LABEL[req.areaReason] ?? "Near you"}</Badge>
                      )}
                      {(req.brandMatched || req.equipmentMatched) && (
                        <Badge variant="secondary" className="gap-1">
                          <Sparkles className="h-3 w-3" />
                          {req.brandMatched ? "Brand match" : "Skill match"}
                        </Badge>
                      )}
                      <Badge variant="outline" className="capitalize">
                        {req.priority}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-2 sm:p-6 sm:pt-2">
                  <p className="text-sm leading-relaxed">{req.issue_description}</p>
                  <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4" /> {req.address || "Address shared after assignment"}
                  </p>

                  {req.alreadyInterested ? (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <p className="text-sm font-medium text-primary">
                        Your offer was sent — continue chatting below or accept directly.
                      </p>
                      <Button
                        size="sm"
                        disabled={acceptingId === req.id}
                        onClick={() => handleAccept(req.id)}
                      >
                        {acceptingId === req.id ? (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                        )}
                        Accept job
                      </Button>
                    </div>
                  ) : openId === req.id ? (
                    <div className="mt-4 space-y-3">
                      <Textarea
                        rows={4}
                        placeholder="Describe how you'll repair this, your estimated cost and when you can visit."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          disabled={submitting || message.trim().length < 5}
                          onClick={() => handleSubmit(req.id)}
                        >
                          {submitting ? (
                            <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="mr-2 h-3 w-3" />
                          )}
                          Send offer
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setOpenId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={acceptingId === req.id}
                        onClick={() => handleAccept(req.id)}
                      >
                        {acceptingId === req.id ? (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                        )}
                        Accept job
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setOpenId(req.id);
                          setMessage("");
                        }}
                      >
                        Send offer
                      </Button>
                    </div>
                  )}

                  <div className="mt-4">
                    <RequestChat
                      requestId={req.id}
                      title="Offers & messages"
                      canSend={req.alreadyInterested}
                      onSend={(body) => sendMessage({ data: { requestId: req.id, body } })}
                    />
                    {!req.alreadyInterested && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Accept the job or send your offer first to join this conversation.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-xl p-12 text-center"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      {action}
    </motion.div>
  );
}
