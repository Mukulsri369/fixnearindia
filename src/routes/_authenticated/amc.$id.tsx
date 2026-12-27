import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, CalendarClock, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AmcChat } from "@/components/AmcChat";
import {
  cancelAmc,
  getAmcDetail,
  payAndActivateAmc,
  postAmcMessage,
  selectAmcOffer,
  staffSendAmcProposal,
} from "@/lib/amc.functions";

const detailQuery = (id: string) =>
  queryOptions({ queryKey: ["amc-detail", id], queryFn: () => getAmcDetail({ data: { requestId: id } }) });

export const Route = createFileRoute("/_authenticated/amc/$id")({
  head: () => ({
    meta: [
      { title: "AMC Details — FixNear India" },
      { name: "description", content: "Review AMC offers, coverage, status, and asset repair history." },
      { property: "og:title", content: "AMC Details — FixNear India" },
      { property: "og:description", content: "Review an asset AMC and its service history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(detailQuery(params.id)),
  component: AmcDetailPage,
  errorComponent: AmcDetailError,
});

function AmcDetailError() {
  return (
    <div className="px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-lg text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-semibold">AMC unavailable</h1>
        <p className="mt-2 text-muted-foreground">
          This AMC request no longer exists, or it is not available to your account.
        </p>
        <Button asChild className="mt-6">
          <Link to="/amcs">View my AMC requests</Link>
        </Button>
      </div>
    </div>
  );
}

function daysLeft(date: string) {
  return Math.max(0, Math.ceil((new Date(date).getTime() - Date.now()) / 86400000));
}

function AmcDetailPage() {
  const { id } = useParams({ from: "/_authenticated/amc/$id" });
  const { data } = useSuspenseQuery(detailQuery(id));
  const client = useQueryClient();
  const select = useServerFn(selectAmcOffer);
  const pay = useServerFn(payAndActivateAmc);
  const cancel = useServerFn(cancelAmc);
  const post = useServerFn(postAmcMessage);
  const sendProposal = useServerFn(staffSendAmcProposal);

  const [busy, setBusy] = useState<string | null>(null);
  const [quoteAmount, setQuoteAmount] = useState(
    data.staffQuote?.amount != null ? String(data.staffQuote.amount) : "",
  );
  const [quoteNotes, setQuoteNotes] = useState(data.staffQuote?.notes ?? "");

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["amc-detail", id] });
    client.invalidateQueries({ queryKey: ["my-amcs"] });
    client.invalidateQueries({ queryKey: ["technician-amcs"] });
  };

  const choose = async (offerId: string) => {
    setBusy(offerId);
    try {
      await select({ data: { requestId: id, offerId } });
      toast.success("Offer selected — complete payment to activate AMC");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not select offer");
    } finally {
      setBusy(null);
    }
  };

  const activate = async () => {
    setBusy("pay");
    try {
      await pay({ data: { requestId: id } });
      toast.success("Payment recorded — AMC is active");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not activate AMC");
    } finally {
      setBusy(null);
    }
  };

  const cancelNow = async () => {
    if (
      !data.contract ||
      !window.confirm("Cancel this AMC immediately? Future repairs will return to the open marketplace.")
    )
      return;
    setBusy("cancel");
    try {
      await cancel({ data: { contractId: data.contract.id, reason: "Cancelled by customer" } });
      toast.success("AMC cancelled");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel AMC");
    } finally {
      setBusy(null);
    }
  };

  const submitStaffQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(quoteAmount);
    if (!Number.isFinite(amount) || amount < 0) return toast.error("Enter a valid quote amount");
    if (quoteNotes.trim().length < 10) return toast.error("Add coverage details (min 10 characters)");
    setBusy("quote");
    try {
      await sendProposal({ data: { requestId: id, amount, notes: quoteNotes.trim() } });
      toast.success("AMC quote proposal sent");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send quote proposal");
    } finally {
      setBusy(null);
    }
  };

  const request: any = data.request;
  const selected = request.amc_offers?.find((offer: any) => offer.id === request.selected_offer_id);
  const canSendAmcMessage =
    data.isCustomer ||
    Boolean(data.isStaff) ||
    Boolean(
      data.technicianId &&
        (data.contract?.technician_id === data.technicianId ||
          request.amc_offers?.some((offer: any) => offer.technician_id === data.technicianId)),
    );

  return (
    <div className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          to={data.isCustomer ? "/amcs" : data.isStaff ? "/admin" : "/technician-amcs"}
          className="mb-6 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> Back
        </Link>

        <Card className="glass-card">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-2xl">{request.customer_assets?.name ?? "AMC"}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[request.customer_assets?.brand, request.customer_assets?.model].filter(Boolean).join(" ")} •{" "}
                  {request.customer_assets?.categories?.name}
                </p>
              </div>
              <Badge className="capitalize">{data.contract?.status ?? request.status}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed">{request.service_notes}</p>
            <p className="text-sm text-muted-foreground">
              {request.city}, {request.state} • requested for {request.requested_days} days
            </p>

            {data.contract ? (
              <div className="glass-card grid gap-3 rounded-xl p-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">Contract remaining</p>
                  <p className="font-semibold tabular-nums">{daysLeft(data.contract.ends_at)} days</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Renewal date</p>
                  <p className="font-semibold">
                    {new Date(data.contract.ends_at).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Response SLA</p>
                  <p className="font-semibold">{data.contract.response_sla_hours ?? 6} hours</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Paid amount</p>
                  <p className="font-semibold tabular-nums">₹{Number(data.contract.price).toFixed(2)}</p>
                </div>
                <div className="text-xs text-muted-foreground sm:col-span-4">
                  Active from {new Date(data.contract.starts_at).toLocaleDateString("en-IN")} to{" "}
                  {new Date(data.contract.ends_at).toLocaleDateString("en-IN")} •{" "}
                  {data.contract.technicians?.profiles?.full_name ?? "Assigned technician"}
                </div>
              </div>
            ) : null}

            {data.staffQuote && (
              <div className="glass-card rounded-xl border-primary/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">Official FixNear AMC Proposal</p>
                  {data.staffQuote.quotedAt && (
                    <span className="text-xs text-muted-foreground">
                      {new Date(data.staffQuote.quotedAt).toLocaleDateString("en-IN")}
                    </span>
                  )}
                </div>
                {data.staffQuote.amount != null && (
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    ₹{data.staffQuote.amount.toFixed(2)}
                  </p>
                )}
                {data.staffQuote.notes && (
                  <p className="mt-1.5 text-sm text-muted-foreground">{data.staffQuote.notes}</p>
                )}
              </div>
            )}

            {data.isStaff && !data.contract && (
              <form
                onSubmit={submitStaffQuote}
                className="glass-card space-y-3 rounded-xl p-4"
              >
                <p className="text-sm font-semibold">Send official quote / proposal</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="staff-quote-amount">Proposed amount (₹)</Label>
                    <Input
                      id="staff-quote-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="4999"
                      value={quoteAmount}
                      onChange={(e) => setQuoteAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="staff-quote-notes">Coverage &amp; renewal terms</Label>
                    <Textarea
                      id="staff-quote-notes"
                      rows={2}
                      placeholder="Includes quarterly preventive visits, filter cleaning, and priority 6-hour breakdown support."
                      value={quoteNotes}
                      onChange={(e) => setQuoteNotes(e.target.value)}
                      minLength={10}
                      required
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={busy === "quote"}>
                  {busy === "quote" ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
                  Send AMC quote
                </Button>
              </form>
            )}

            {data.isCustomer && request.status === "selected" && selected ? (
              <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                <p className="font-medium tabular-nums">
                  Selected offer: ₹{Number(selected.price).toFixed(2)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{selected.coverage_details}</p>
                <Button className="mt-4" disabled={busy === "pay"} onClick={activate}>
                  {busy === "pay" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Pay &amp; activate AMC
                </Button>
              </div>
            ) : null}

            {data.isCustomer && data.contract?.status === "active" ? (
              <Button variant="destructive" disabled={busy === "cancel"} onClick={cancelNow}>
                Cancel AMC now
              </Button>
            ) : null}

            {data.isCustomer && ["expired", "cancelled"].includes(data.contract?.status ?? request.status) ? (
              <Button asChild>
                <Link to="/new-amc" search={{ assetId: request.asset_id }}>
                  Reactivate AMC
                </Link>
              </Button>
            ) : null}

            <AmcChat
              requestId={id}
              canSend={canSendAmcMessage}
              onSend={(body) => post({ data: { requestId: id, body } })}
            />
            {!canSendAmcMessage ? (
              <p className="text-xs text-muted-foreground">Send an AMC offer first to join this conversation.</p>
            ) : null}
          </CardContent>
        </Card>

        {data.isCustomer && request.status === "open" ? (
          <section className="mt-8">
            <h2 className="text-xl font-semibold">Technician offers</h2>
            {request.amc_offers?.length ? (
              <div className="mt-4 space-y-3">
                {request.amc_offers.map((offer: any) => (
                  <Card key={offer.id} className="glass-card">
                    <CardContent className="p-4">
                      <div className="flex flex-wrap justify-between gap-3">
                        <div>
                          <p className="font-semibold">
                            {offer.technicians?.profiles?.full_name ?? offer.technicians?.business_name}
                          </p>
                          <p className="text-2xl font-bold tabular-nums">
                            ₹{Number(offer.price).toFixed(2)}
                          </p>
                          <p className="mt-2 text-sm">{offer.coverage_details}</p>
                          {offer.terms ? (
                            <p className="mt-1 text-sm text-muted-foreground">{offer.terms}</p>
                          ) : null}
                        </div>
                        <Button disabled={busy === offer.id} onClick={() => choose(offer.id)}>
                          {busy === offer.id ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="mr-2 h-4 w-4" />
                          )}
                          Choose offer
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Waiting for technician or team offers.</p>
            )}
          </section>
        ) : null}

        {data.contract || data.repairs.length > 0 ? (
          <section className="mt-8">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <CalendarClock className="h-5 w-5" /> Repair history for this AMC asset
            </h2>
            {data.repairs.length ? (
              <div className="mt-4 space-y-3">
                {data.repairs.map((repair: any) => (
                  <Link
                    key={repair.id}
                    to="/request/$id"
                    params={{ id: repair.id }}
                    className="glass-card flex items-center justify-between gap-3 rounded-xl p-4 transition-all hover:border-primary/40"
                  >
                    <div>
                      <p className="font-medium">{repair.issue_description}</p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(repair.created_at).toLocaleDateString("en-IN")}
                        {repair.response_due_at
                          ? ` • response due ${new Date(repair.response_due_at).toLocaleString("en-IN")}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {repair.amc_contract_id ? <Badge variant="outline">AMC</Badge> : null}
                      <Badge variant="secondary" className="capitalize">
                        {repair.status}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                No repair requests created for this asset yet.
              </p>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}