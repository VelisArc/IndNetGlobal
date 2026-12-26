"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Check,
  Crown,
  Package,
  Users,
  Database,
  CreditCard,
  ShieldCheck,
  Download,
} from "lucide-react";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Toaster, toast } from "sonner";
import { COUNTRY_CODES } from "@/lib/country-codes";
import { canUseSubscriptionPayU } from "@/lib/subscription-payment-policy";

interface Plan {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: "monthly" | "yearly";
  features: string[];
  limits: Record<string, number>;
  is_active?: boolean;
  /** Negotiated plans are contact-only and never self-serve purchasable. */
  contact_only?: boolean;
}

interface Subscription {
  plan: string;
  status: string;
  end_date?: string;
  billing?: {
    amount?: number;
    interval?: string;
    next_billing_date?: string;
    purchased_at?: string;
    current_period_start?: string;
    current_period_end?: string;
    paid_until?: string;
    cancel_at_period_end?: boolean;
    last_payment?: {
      paid_at?: string;
      payment_id?: string;
      order_id?: string;
    };
  };
}

interface RazorpayCheckout {
  provider: "razorpay";
  key_id: string;
  order_id: string;
  amount: number;
  display_amount: number;
  currency: string;
  name: string;
  description: string;
  plan: { id: string; name: string; interval: "monthly" | "yearly" };
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", handler: (response: { error?: { description?: string } }) => void) => void;
}

interface PaymentHistoryItem {
  id: string;
  order_id: string;
  created_at?: string;
  provider: string;
  payment_id?: string;
  metadata?: { captured_payment_id?: string; txnid?: string };
  amount: number | string;
  currency?: string;
  status: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { contact?: string; email?: string; name?: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal: { ondismiss: () => void };
  theme: { color: string };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

interface UsageResponse {
  usage: Record<string, number>;
  limits: Record<string, number>;
  utilization: Record<string, number>;
}

const usageLabels: Record<string, { label: string; icon: React.ElementType }> =
  {
    products: { label: "Products", icon: Package },
    inquiries: { label: "Monthly Inquiries", icon: BarChart3 },
    team_members: { label: "Team Members", icon: Users },
    storage_mb: { label: "Storage", icon: Database },
  };

const readable = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const limitText = (key: string, value: number) =>
  value === -1
    ? "Unlimited"
    : key === "max_storage_mb"
      ? `${value} MB`
      : String(value);
const getErrorMessage = apiErrorMessage;
const checkoutAmount = (plan: Plan, interval: "monthly" | "yearly") => {
  const amount = interval === "yearly" ? Math.round(Number(plan.price) * 10) : Number(plan.price);
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: plan.currency || "INR" }).format(amount);
  } catch {
    return `${amount.toLocaleString("en-IN")} ${plan.currency}`;
  }
};
const formatDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};
const getPurchaseDate = (subscription?: Subscription | null) =>
  subscription?.billing?.purchased_at ||
  subscription?.billing?.last_payment?.paid_at;
const getExpiryDate = (subscription?: Subscription | null) =>
  subscription?.billing?.current_period_end ||
  subscription?.billing?.paid_until ||
  subscription?.end_date ||
  subscription?.billing?.next_billing_date;
const hasPaidBilling = (subscription?: Subscription | null) =>
  !!subscription &&
  subscription.plan !== "free" &&
  Number(subscription.billing?.amount || 0) > 0 &&
  Boolean(getPurchaseDate(subscription)) &&
  Boolean(getExpiryDate(subscription));

const loadRazorpayScript = () =>
  new Promise<void>((resolve, reject) => {
    if (typeof window === "undefined")
      return reject(new Error("Checkout is unavailable"));
    if (window.Razorpay) return resolve();
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => reject(new Error("Razorpay Checkout failed to load")),
        { once: true },
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error("Razorpay Checkout failed to load"));
    document.body.appendChild(script);
  });

export default function SubscriptionsPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState("");
  const [selectedPlanForPayment, setSelectedPlanForPayment] = useState<Plan | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<"payu" | "razorpay">("razorpay");
  const [payuAvailableHere, setPayuAvailableHere] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<{ payu: boolean; razorpay: boolean } | null>(null);
  const [customerPhone, setCustomerPhone] = useState("");
  const [countryDialCode, setCountryDialCode] = useState("+91");
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>([]);
  const [historyOffset, setHistoryOffset] = useState<number | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [downloadingReceipt, setDownloadingReceipt] = useState<string | null>(null);

  const downloadReceipt = async (id: string) => {
    if (downloadingReceipt) return;
    setDownloadingReceipt(id);
    try {
      const r = await apiGet<{
        id: string; organization_id: string; provider: string; order_id: string;
        payment_id: string; plan_id: string; interval: string; amount: string;
        currency: string; status: string; period_start: string; period_end: string; recorded_at: string;
      }>(`/subscription/payment-history/${encodeURIComponent(id)}/receipt`);
      const lines = [
        'IndNetGlobal subscription payment receipt', '',
        `Receipt reference: ${r.id}`, `Workspace: ${r.organization_id}`,
        `Plan: ${r.plan_id} (${r.interval})`, `Amount: ${r.currency} ${r.amount}`,
        `Status: ${r.status}`, `Gateway: ${r.provider}`, `Order: ${r.order_id}`,
        `Payment: ${r.payment_id}`, `Service period: ${r.period_start} to ${r.period_end}`,
        `Recorded at: ${r.recorded_at}`, '', 'Payment record. This is not a tax invoice.',
      ];
      const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `subscription-receipt-${r.id}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to download payment receipt'));
    } finally {
      setDownloadingReceipt(null);
    }
  };

  const loadMoreHistory = async () => {
    if (historyOffset === null || loadingHistory) return;
    setLoadingHistory(true);
    setHistoryError("");
    try {
      const page = await apiGet<{ payments: PaymentHistoryItem[]; next_offset: number | null }>(
        `/subscription/payment-history?offset=${historyOffset}`,
      );
      setPaymentHistory(current => {
        const seen = new Set(current.map(item => item.order_id));
        return [...current, ...page.payments.filter(item => !seen.has(item.order_id))];
      });
      setHistoryOffset(page.next_offset);
    } catch (error) {
      setHistoryError(getErrorMessage(error, "Unable to load more payment receipts"));
    } finally {
      setLoadingHistory(false);
    }
  };

  const loadBilling = async () => {
    setLoading(true);
    setHistoryError("");
    try {
      const [sub, planData, usageData, historyData] = await Promise.all([
        apiGet<Subscription>("/subscription"),
        apiGet<{ plans: Plan[] }>("/plans"),
        apiGet<UsageResponse>("/subscription/usage"),
        apiGet<{ payments: PaymentHistoryItem[]; next_offset: number | null }>("/subscription/payment-history")
          .catch(error => {
            setHistoryError(error?.response?.status === 403
              ? "Payment receipts are available to workspace administrators."
              : getErrorMessage(error, "Unable to load payment receipts"));
            return { payments: [], next_offset: null };
          }),
      ]);
      void apiGet<{ payu: boolean; razorpay: boolean }>("/subscription/payment-methods", undefined, { silentStatuses: [403] })
        .then(setPaymentMethods)
        .catch(() => setPaymentMethods({ payu: false, razorpay: false }));
      setSubscription(sub);
      // Inactive plans stay visible in the admin console, but tenants must
      // never be offered a plan that has been disabled.
      setPlans((planData.plans || []).filter((plan: Plan) => plan.is_active !== false));
      setUsage(usageData);
      setPaymentHistory(historyData?.payments || []);
      setHistoryOffset(historyData?.next_offset ?? null);
      setInterval((sub.billing?.interval as "monthly" | "yearly") || "monthly");
    } catch {
      toast.error("Failed to load billing ecosystem");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBilling();

    if (typeof window !== "undefined") {
      const available = canUseSubscriptionPayU(window.location, process.env.NODE_ENV !== "production");
      setPayuAvailableHere(available);
      if (available) setSelectedGateway("payu");
      const params = new URLSearchParams(window.location.search);
      const paymentStatus = params.get("payment");
      const provider = params.get("provider");
      if (paymentStatus === "success" || paymentStatus === "processing") {
        if (paymentStatus === "success") {
          toast.info("Payment return received. Checking your subscription status.");
        } else {
          toast.info(
            provider === "payu"
              ? "Payment received. Confirming PayU's signed response — your plan will activate automatically."
              : "Payment received. Confirming activation…",
          );
        }
        // The gateway webhook activates the plan asynchronously. Refresh once
        // so the page reflects the confirmed state instead of guessing.
        window.setTimeout(() => {
          void loadBilling();
        }, 2500);
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (paymentStatus === "failed") {
        toast.error("Payment could not be completed or was cancelled.");
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  useEffect(() => {
    if (paymentMethods) {
      setSelectedGateway(payuAvailableHere && paymentMethods.payu ? "payu" : "razorpay");
    }
  }, [payuAvailableHere, paymentMethods]);

  const runAction = async (
    name: string,
    url: string,
    body?: unknown,
    success?: string,
  ) => {
    setActing(name);
    try {
      await apiPost(url, body);
      toast.success(success || "Subscription updated");
      await loadBilling();
    } catch (error) {
      toast.error(getErrorMessage(error, "Subscription action failed"));
    } finally {
      setActing("");
    }
  };

  const startPayUCheckout = async (plan: Plan) => {
    setActing(plan.id);
    try {
      const rawDigits = customerPhone.replace(/\D/g, "");
      const formattedPhone = rawDigits
        ? (countryDialCode === "+91" ? rawDigits.slice(-10) : `${countryDialCode}${rawDigits}`)
        : undefined;

      const checkout = await apiPost<{
        provider: string;
        order_id: string;
        action_url: string;
        params: Record<string, string>;
      }>("/subscription/checkout/payu", {
        plan_id: plan.id,
        interval,
        customer_phone: formattedPhone,
      });

      if (!checkout?.action_url || !checkout?.params) {
        throw new Error("PayU checkout parameters could not be generated");
      }

      toast.info("Redirecting to PayU Secure Gateway...");

      const form = document.createElement("form");
      form.method = "POST";
      form.action = checkout.action_url;
      for (const [key, value] of Object.entries(checkout.params)) {
        if (value !== undefined && value !== null) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = key;
          input.value = String(value);
          form.appendChild(input);
        }
      }
      document.body.appendChild(form);
      form.submit();
      setTimeout(() => {
        form.remove();
        setActing("");
      }, 4000);
    } catch (error) {
      toast.error(getErrorMessage(error, "PayU checkout failed to initiate"));
      setActing("");
    }
  };

  const startRazorpayCheckout = async (plan: Plan) => {
    setActing(plan.id);
    try {
      const checkout = await apiPost<RazorpayCheckout>(
        "/subscription/checkout/razorpay",
        {
          plan_id: plan.id,
          interval,
        },
      );

      await loadRazorpayScript();
      const RazorpayConstructor = window.Razorpay;
      if (!RazorpayConstructor)
        throw new Error("Razorpay Checkout failed to load");

      const rawDigits = customerPhone.replace(/\D/g, "");
      const formattedPhone = rawDigits
        ? (countryDialCode === "+91" ? rawDigits.slice(-10) : `${countryDialCode}${rawDigits}`)
        : undefined;

      await new Promise<void>((resolve, reject) => {
        const razorpay = new RazorpayConstructor({
          key: checkout.key_id,
          amount: checkout.amount,
          currency: checkout.currency,
          name: checkout.name,
          description: checkout.description,
          order_id: checkout.order_id,
          prefill: formattedPhone
            ? { contact: formattedPhone }
            : undefined,
          handler: async (response) => {
            try {
              await apiPost("/subscription/checkout/razorpay/verify", response);
              toast.success(`${plan.name} activated`);
              await loadBilling();
              resolve();
            } catch (error) {
              reject(error);
            }
          },
          modal: {
            ondismiss: () => reject(new Error("Payment cancelled")),
          },
          theme: { color: "#0f172a" },
        });
        razorpay.on("payment.failed", (response) => {
          reject(
            new Error(
              response?.error?.description || "Razorpay payment failed",
            ),
          );
        });
        razorpay.open();
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Payment could not be completed"));
    } finally {
      setActing("");
    }
  };

  const paidBillingActive = hasPaidBilling(subscription);
  const displayPlan = subscription
    ? paidBillingActive
      ? subscription.plan
      : "free"
    : "free";
  const displayStatus = paidBillingActive
    ? subscription?.status || "active"
    : "active";
  const purchaseDate = getPurchaseDate(subscription);
  const expiryDate = getExpiryDate(subscription);
  const currentPlanId = paidBillingActive ? subscription?.plan : "free";

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">
            Subscription & Billing
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Manage plan lifecycle, utilization and billing controls.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-success-600" /> PayU & Razorpay
            secured
          </div>
          <div className="flex rounded-md border border-border bg-white p-1">
            {(["monthly", "yearly"] as const).map((value) => (
              <button
                key={value}
                onClick={() => setInterval(value)}
                className={`rounded px-3 py-1.5 text-xs font-semibold capitalize ${interval === value ? "bg-primary-600 text-white" : "text-text-muted"}`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!loading && subscription && (
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary-50">
                <Crown className="h-6 w-6 text-primary-700" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold capitalize text-text">
                    {displayPlan} Plan
                  </h3>
                  <Badge variant="success">{displayStatus}</Badge>
                </div>
                {paidBillingActive ? (
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
                    <span>Purchased: {formatDate(purchaseDate)}</span>
                    <span>Expires: {formatDate(expiryDate)}</span>
                  </div>
                ) : (
                  <p className="text-sm text-text-muted">
                    No paid billing cycle is active.
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              {paidBillingActive &&
                !subscription.billing?.cancel_at_period_end && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      runAction(
                        "cancel",
                        "/subscription/cancel",
                        { immediately: false },
                        "Cancellation scheduled",
                      )
                    }
                    disabled={acting === "cancel"}
                  >
                    Cancel at period end
                  </Button>
                )}
              {paidBillingActive && subscription.billing?.cancel_at_period_end && (
                <Button
                  onClick={() =>
                    runAction(
                      "resume",
                      "/subscription/resume",
                      {},
                      "Subscription resumed",
                    )
                  }
                  disabled={acting === "resume"}
                >
                  Resume Subscription
                </Button>
              )}
            </div>
          </div>
          {paidBillingActive && subscription.billing?.cancel_at_period_end && (
            <p className="mt-4 rounded-md bg-warning-50 px-3 py-2 text-xs font-medium text-warning-700">
              Your subscription will remain active until{" "}
              {formatDate(expiryDate) || "the current billing period ends"}.
            </p>
          )}
        </Card>
      )}

      {usage && (
        <div>
          <h3 className="mb-3 text-lg font-bold text-text">Live Usage</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.keys(usageLabels).map((key) => {
              const item = usageLabels[key];
              const Icon = item.icon;
              const current = usage.usage[key] || 0;
              const limit = usage.limits[`max_${key}`];
              const percent =
                limit === -1 ? 0 : Math.min(usage.utilization[key] || 0, 100);
              return (
                <Card key={key}>
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-primary-700" />
                    <p className="text-xs font-semibold text-text-muted">
                      {item.label}
                    </p>
                  </div>
                  <p className="mt-2 text-xl font-bold text-text">
                    {key === "storage_mb" ? `${current} MB` : current}{" "}
                    <span className="text-xs font-medium text-text-light">
                      / {limitText(`max_${key}`, limit)}
                    </span>
                  </p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-active">
                    <div
                      className="h-full rounded-full bg-primary-600"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-4 text-lg font-bold text-text">Available Plans</h3>
        <div className="grid gap-5 md:grid-cols-3">
          {plans.map((plan) => {
            const active = currentPlanId === plan.id;
            const contactOnly = plan.contact_only === true;
            const price =
              interval === "yearly" ? Math.round(plan.price * 10) : plan.price;
            const paid = price > 0 && !contactOnly;
            return (
              <Card
                key={plan.id}
                className={
                  plan.id === "premium" ? "border-2 border-primary-500" : ""
                }
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-lg font-bold text-text">{plan.name}</h4>
                    <p className="mt-1 text-2xl font-bold text-text">
                      {contactOnly
                        ? "Custom"
                        : `${plan.currency} ${price.toLocaleString()}`}
                      <span className="text-xs font-medium text-text-muted">
                        {contactOnly ? " pricing" : ` / ${interval}`}
                      </span>
                    </p>
                  </div>
                  {active && <Badge variant="success">Current</Badge>}
                </div>
                <div className="mt-5 space-y-2">
                  {plan.features.map((feature) => (
                    <div
                      key={feature}
                      className="flex gap-2 text-sm text-text-muted"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-500" />
                      <span>{readable(feature)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 border-t border-border-light pt-4 text-xs text-text-muted">
                  {Object.entries(plan.limits).map(([key, value]) => (
                    <p key={key}>
                      {readable(key.replace("max_", ""))}:{" "}
                      <strong className="text-text">
                        {limitText(key, value)}
                      </strong>
                    </p>
                  ))}
                </div>
                {contactOnly && !active ? (
                  <Link
                    href="/contact"
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900"
                  >
                    Contact Sales
                  </Link>
                ) : (
                  <Button
                    className="mt-5 w-full"
                    variant={active ? "outline" : "primary"}
                    disabled={active || acting === plan.id}
                    isLoading={acting === plan.id}
                    leftIcon={
                      !active && paid ? (
                        <CreditCard className="h-4 w-4" />
                      ) : undefined
                    }
                    onClick={() =>
                      paid
                        ? setSelectedPlanForPayment(plan)
                        : runAction(
                            plan.id,
                            "/subscription/switch-plan",
                            { plan_id: plan.id, interval },
                            `Switched to ${plan.name}`,
                          )
                    }
                  >
                    {active
                      ? "Current Plan"
                      : paid
                        ? `Pay & Choose ${plan.name}`
                        : `Choose ${plan.name}`}
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* Payment History & Invoices */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Subscription payment receipts</h3>
            <p className="text-xs text-slate-500">
              Successfully applied subscription payments and their gateway references.
            </p>
          </div>
          <Badge variant="info">
            {paymentHistory.length} Record{paymentHistory.length === 1 ? "" : "s"}
          </Badge>
        </div>

        {paymentHistory.length === 0 ? (
          <Card className="text-center py-8">
            <CreditCard className="mx-auto h-8 w-8 text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No payment records yet</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Applied subscription payments will appear here.
            </p>
          </Card>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Transaction / Order ID</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Payment ID / Ref</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paymentHistory.map((item) => (
                  <tr key={item.order_id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                      {item.order_id}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                          item.provider === "payu"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : "bg-blue-100 text-blue-800 border border-blue-200"
                        }`}
                      >
                        {item.provider}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {item.payment_id || item.metadata?.captured_payment_id || item.metadata?.txnid || "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      {Number(item.amount || 0).toLocaleString("en-IN", {
                        style: "currency", currency: item.currency || "INR",
                      })}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge
                        variant={
                          item.status === "captured" || item.status === "verified"
                            ? "success"
                            : item.status === "created" || item.status === "pending"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {item.status === "captured"
                          ? "Successful"
                          : item.status === "created"
                            ? "Pending"
                            : item.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <button type="button" disabled={Boolean(downloadingReceipt)} onClick={() => void downloadReceipt(item.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-50">
                        <Download className="h-3.5 w-3.5" /> {downloadingReceipt === item.id ? 'Downloading…' : 'Download'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {historyError && <p role="alert" className="text-sm text-red-700">{historyError}</p>}
        {historyOffset !== null && (
          <Button variant="outline" disabled={loadingHistory} onClick={loadMoreHistory}>
            {loadingHistory ? "Loading…" : "Load older receipts"}
          </Button>
        )}
      </div>

      {/* Payment Gateway Selector Modal */}
      <Modal
        isOpen={Boolean(selectedPlanForPayment)}
        onClose={() => setSelectedPlanForPayment(null)}
        title="Select Payment Method"
        size="md"
      >
        {selectedPlanForPayment && (
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
              <div className="flex justify-between items-center">
                <div>
                  <h4 className="font-semibold text-slate-900 text-base">
                    {selectedPlanForPayment.name} Plan
                  </h4>
                  <p className="text-xs text-slate-500 capitalize">
                    {interval} billing cycle
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xl font-bold text-slate-900">
                    {checkoutAmount(selectedPlanForPayment, interval)}
                  </span>
                  <span className="block text-xs text-slate-500">Total payable</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
                Choose Payment Gateway
              </label>

              {/* PayU returns to the India site for signed verification. */}
              {payuAvailableHere && paymentMethods?.payu ? (
              <button
                type="button"
                aria-pressed={selectedGateway === "payu"}
                onClick={() => setSelectedGateway("payu")}
                className={`flex w-full text-left items-center justify-between p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedGateway === "payu"
                    ? "border-emerald-600 bg-emerald-50/50 shadow-sm ring-1 ring-emerald-600/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                      selectedGateway === "payu"
                        ? "border-emerald-600 bg-emerald-600"
                        : "border-slate-300"
                    }`}
                  >
                    {selectedGateway === "payu" && (
                      <div className="w-2 h-2 rounded-full bg-white" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">PayU</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        Instant Checkout
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      UPI, Credit/Debit Cards and NetBanking
                    </p>
                  </div>
                </div>
                <Badge variant="success">Recommended</Badge>
              </button>
              ) : !payuAvailableHere ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <p>PayU checkout is available on indnet.in.</p>
                  <a className="font-semibold text-primary-700 underline" href="https://indnet.in/workspace/subscriptions">
                    Switch to indnet.in for PayU
                  </a>
                  <p className="text-xs text-slate-500">You may need to sign in again on the India site.</p>
                </div>
              ) : <p className="text-sm text-slate-600">PayU is currently unavailable.</p>}

              {/* Razorpay Option */}
              <button
                type="button"
                aria-pressed={selectedGateway === "razorpay"}
                disabled={!paymentMethods?.razorpay}
                onClick={() => setSelectedGateway("razorpay")}
                className={`flex w-full text-left items-center justify-between p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedGateway === "razorpay"
                    ? "border-blue-600 bg-blue-50/50 shadow-sm ring-1 ring-blue-600/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                      selectedGateway === "razorpay"
                        ? "border-blue-600 bg-blue-600"
                        : "border-slate-300"
                    }`}
                  >
                    {selectedGateway === "razorpay" && (
                      <div className="w-2 h-2 rounded-full bg-white" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">Razorpay</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                        Live Gateway
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      UPI, Cards, NetBanking, QR & Wallets
                    </p>
                  </div>
                </div>
                <Badge variant="info">{paymentMethods?.razorpay ? "Active" : "Unavailable"}</Badge>
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Contact Mobile Number (for payment OTP & invoice)
              </label>
              <div className="flex rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-slate-900 focus-within:border-transparent bg-white">
                <select
                  value={countryDialCode}
                  onChange={(e) => setCountryDialCode(e.target.value)}
                  className="bg-slate-50 text-slate-700 px-2.5 py-2 text-xs border-r border-slate-300 font-medium outline-none max-w-[145px] cursor-pointer"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={`${c.iso}-${c.code}`} value={c.code}>
                      {c.flag} {c.code} ({c.name})
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  maxLength={15}
                  placeholder={countryDialCode === "+91" ? "Enter 10-digit mobile number" : "Enter mobile number"}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ""))}
                  className="w-full px-3 py-2 text-sm outline-none bg-transparent"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setSelectedPlanForPayment(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                disabled={Boolean(acting) || !paymentMethods?.[selectedGateway] || (selectedGateway === "payu" && !payuAvailableHere)}
                isLoading={Boolean(acting)}
                onClick={() => {
                  const targetPlan = selectedPlanForPayment;
                  setSelectedPlanForPayment(null);
                  if (selectedGateway === "payu") {
                    startPayUCheckout(targetPlan);
                  } else {
                    startRazorpayCheckout(targetPlan);
                  }
                }}
              >
                Proceed with {selectedGateway === "payu" ? "PayU" : "Razorpay"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
