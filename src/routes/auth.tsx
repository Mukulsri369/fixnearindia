import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Chrome,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  User,
  Wrench,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { createProfileIfMissing } from "@/lib/auth.functions";
import { useServerFn } from "@tanstack/react-start";

const searchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
  mode: z.enum(["login", "signup"]).optional().catch(undefined),
});

function safeRedirectPath(raw?: string): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/dashboard";
  return raw;
}

function getOtpSendErrorMessage(err: any): string {
  const code = String(err?.code ?? "").toLowerCase();
  const msg = String(err?.message ?? "").toLowerCase();
  if (code === "over_email_send_rate_limit" || err?.status === 429 || msg.includes("rate limit")) {
    return "Too many verification emails requested. Please wait a few minutes and try again.";
  }
  if (msg.includes("signups not allowed") || msg.includes("user not found")) {
    return "No account found for this email. Switch to Sign Up to create one.";
  }
  return err?.message || "Could not send verification code";
}

const RESEND_COOLDOWN_SECONDS = 60;

export const Route = createFileRoute("/auth")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Sign In — FixNear India" },
      { name: "description", content: "Sign in with Email OTP, Password, or Google, or create a Customer or Technician account on FixNear India." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const ensureProfile = useServerFn(createProfileIfMissing);
  const redirectTo = safeRedirectPath(search.redirect);

  const [mode, setMode] = useState<"login" | "signup">(search.mode ?? "login");
  const [loginMethod, setLoginMethod] = useState<"otp" | "password">("otp");
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [signupStep, setSignupStep] = useState<"choose" | "customer-email" | "customer-otp">("choose");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [form, setForm] = useState({
    email: "",
    password: "",
    fullName: "",
    otp: "",
  });

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const navigateAfterAuth = () => {
    navigate({ to: redirectTo as "/dashboard" });
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      if (error) {
        if (error.message.toLowerCase().includes("invalid login credentials")) {
          throw new Error(
            "Email or password is incorrect. Try \"Sign in with OTP\" or click \"Set / Reset Password\".",
          );
        }
        throw error;
      }
      await ensureProfile({ data: undefined });
      toast.success("Signed in successfully");
      navigateAfterAuth();
    } catch (err: any) {
      toast.error(err?.message || "Authentication failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendLoginOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!email) {
      toast.error("Enter your email address first");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
        },
      });
      if (error) throw error;
      setForm((prev) => ({ ...prev, email, otp: "" }));
      setLoginOtpSent(true);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("6-digit verification code sent to your email");
    } catch (err: any) {
      toast.error(getOtpSendErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = form.otp.replace(/\D/g, "");
    if (token.length !== 6) {
      toast.error("Enter the 6-digit code from your email");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: form.email.trim().toLowerCase(),
        token,
        type: "email",
      });
      if (error) throw error;
      await ensureProfile({ data: undefined });
      toast.success("Signed in successfully");
      navigateAfterAuth();
    } catch (err: any) {
      toast.error(err?.message || "Invalid or expired verification code");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendCustomerOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!email) {
      toast.error("Enter your email address first");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          data: form.fullName.trim() ? { full_name: form.fullName.trim() } : undefined,
        },
      });
      if (error) throw error;
      setForm((prev) => ({ ...prev, email, otp: "" }));
      setSignupStep("customer-otp");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("6-digit verification code sent to your email");
    } catch (err: any) {
      toast.error(getOtpSendErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCustomerOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = form.otp.replace(/\D/g, "");
    if (token.length !== 6) {
      toast.error("Enter the 6-digit code from your email");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: form.email.trim().toLowerCase(),
        token,
        type: "email",
      });
      if (error) throw error;
      await ensureProfile({ data: undefined });
      toast.success("Email verified — you're signed in");
      navigateAfterAuth();
    } catch (err: any) {
      toast.error(err?.message || "Invalid or expired verification code");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const email = form.email.trim().toLowerCase();
    if (!email) {
      toast.error("Enter your email address first");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Password reset link sent. Check your inbox.");
    } catch (err: any) {
      toast.error(getOtpSendErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}${redirectTo}`,
        },
      });
      if (error) throw new Error(error.message);
    } catch (err: any) {
      toast.error(err?.message || "Google sign-in failed");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:py-16">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg"
      >
        <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>

        <Card className="surface-elevated">
          <CardHeader className="space-y-1.5 pb-4 text-center">
            <CardTitle className="text-2xl tracking-tight">
              {mode === "login" ? "Welcome back" : "Create an account"}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {mode === "login"
                ? loginMethod === "otp"
                  ? loginOtpSent
                    ? `Enter the 6-digit code sent to ${form.email}`
                    : "Sign in instantly with a 6-digit code sent to your email"
                  : "Sign in with your email and password"
                : signupStep === "choose"
                  ? "Choose how you want to use FixNear India"
                  : signupStep === "customer-email"
                    ? "We'll email you a 6-digit verification code"
                    : `Enter the 6-digit code sent to ${form.email}`}
            </p>
          </CardHeader>
          <CardContent>
            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as "login" | "signup");
                if (v === "signup") setSignupStep("choose");
                if (v === "login") setLoginOtpSent(false);
              }}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Sign In</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-6 space-y-5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border/60 bg-muted/55 p-1 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("otp");
                      setLoginOtpSent(false);
                    }}
                    className={`rounded-lg px-3 py-2 text-xs font-medium transition-all sm:text-sm ${
                      loginMethod === "otp"
                        ? "bg-card/90 text-foreground shadow-sm ring-1 ring-white/40 dark:ring-white/12"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Sign in with OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginMethod("password")}
                    className={`rounded-lg px-3 py-2 text-xs font-medium transition-all sm:text-sm ${
                      loginMethod === "password"
                        ? "bg-card/90 text-foreground shadow-sm ring-1 ring-white/40 dark:ring-white/12"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Sign in with Password
                  </button>
                </div>

                {loginMethod === "otp" ? (
                  !loginOtpSent ? (
                    <form onSubmit={handleSendLoginOtp} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="login-otp-email">Email</Label>
                        <Input
                          id="login-otp-email"
                          type="email"
                          placeholder="you@example.com"
                          required
                          value={form.email}
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Mail className="mr-2 h-4 w-4" />
                        )}
                        Send 6-digit OTP
                      </Button>
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-muted-foreground">Prefer a password?</span>
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          className="font-medium text-primary hover:underline"
                        >
                          Set / Reset Password
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setLoginOtpSent(false)}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Change email
                      </button>
                      <div className="space-y-2">
                        <Label htmlFor="login-otp-code">Verification code</Label>
                        <Input
                          id="login-otp-code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          placeholder="000000"
                          required
                          value={form.otp}
                          onChange={(e) =>
                            setForm({ ...form, otp: e.target.value.replace(/\D/g, "").slice(0, 6) })
                          }
                          className="text-center font-mono text-lg tracking-[0.4em]"
                        />
                      </div>
                      <Button
                        type="submit"
                        className="w-full"
                        disabled={isLoading || form.otp.length !== 6}
                      >
                        {isLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <KeyRound className="mr-2 h-4 w-4" />
                        )}
                        Verify &amp; sign in
                      </Button>
                      <div className="text-center">
                        <button
                          type="button"
                          disabled={isLoading || resendCooldown > 0}
                          onClick={() => void handleSendLoginOtp()}
                          className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                        >
                          {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend OTP"}
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={handlePasswordLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email</Label>
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="you@example.com"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="login-password">Password</Label>
                      <div className="relative">
                        <Input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          placeholder="••••••••"
                          required
                          minLength={6}
                          value={form.password}
                          onChange={(e) => setForm({ ...form, password: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Set / Reset Password
                      </button>
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Sign In
                    </Button>
                  </form>
                )}
              </TabsContent>

              <TabsContent value="signup" className="mt-6">
                {signupStep === "choose" ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setSignupStep("customer-email")}
                      className="glass-card card-interactive group flex flex-col items-start rounded-2xl p-5 text-left"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border/50 bg-secondary/80 text-secondary-foreground transition-all duration-200 group-hover:scale-105 group-hover:bg-primary group-hover:text-primary-foreground">
                        <User className="h-5 w-5" />
                      </div>
                      <p className="mt-4 text-base font-semibold">I'm a Customer</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Book repairs, track devices, and manage AMC plans with quick email OTP login.
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
                        Continue with email OTP <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>

                    <Link
                      to="/register-technician"
                      className="glass-card card-interactive group flex flex-col items-start rounded-2xl p-5 text-left"
                    >
                      <div className="brand-badge flex h-11 w-11 items-center justify-center rounded-xl text-primary-foreground transition-transform duration-200 group-hover:scale-105">
                        <Wrench className="h-5 w-5" />
                      </div>
                      <p className="mt-4 text-base font-semibold">I'm a Technician</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Register your trade, equipment, services, and brands to receive nearby jobs.
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
                        Start technician signup <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  </div>
                ) : signupStep === "customer-email" ? (
                  <form onSubmit={handleSendCustomerOtp} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setSignupStep("choose")}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Choose a different account type
                    </button>
                    <div className="space-y-2">
                      <Label htmlFor="customer-name">Full name (optional)</Label>
                      <Input
                        id="customer-name"
                        placeholder="Rahul Sharma"
                        maxLength={120}
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customer-email">Email</Label>
                      <Input
                        id="customer-email"
                        type="email"
                        placeholder="you@example.com"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Mail className="mr-2 h-4 w-4" />
                      )}
                      Send 6-digit OTP
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyCustomerOtp} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setSignupStep("customer-email")}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Change email
                    </button>
                    <div className="space-y-2">
                      <Label htmlFor="customer-otp">Verification code</Label>
                      <Input
                        id="customer-otp"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        required
                        value={form.otp}
                        onChange={(e) =>
                          setForm({ ...form, otp: e.target.value.replace(/\D/g, "").slice(0, 6) })
                        }
                        className="text-center font-mono text-lg tracking-[0.4em]"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={isLoading || form.otp.length !== 6}
                    >
                      {isLoading ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <KeyRound className="mr-2 h-4 w-4" />
                      )}
                      Verify &amp; continue
                    </Button>
                    <div className="text-center">
                      <button
                        type="button"
                        disabled={isLoading || resendCooldown > 0}
                        onClick={() => void handleSendCustomerOtp()}
                        className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                      >
                        {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend OTP"}
                      </button>
                    </div>
                  </form>
                )}
              </TabsContent>
            </Tabs>

            <div className="my-6 flex items-center gap-3 text-xs uppercase text-muted-foreground">
              <span className="h-px flex-1 bg-border/80" />
              <span className="shrink-0">Or continue with</span>
              <span className="h-px flex-1 bg-border/80" />
            </div>

            <Button
              variant="outline"
              className="w-full"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
            >
              <Chrome className="mr-2 h-4 w-4" />
              Google
            </Button>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              Want to offer repair services?{" "}
              <Link to="/register-technician" className="font-medium text-primary hover:underline">
                Register as a technician
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
