"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { useSyncExternalStore, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import {
  ArrowLeft,
  ArrowRight,
  ChartNoAxesCombined,
  CheckCircle2,
  ClipboardList,
  CookingPot,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Alert, Button, Field, Input, InputGroup } from "@restaurant-pos/ui";
import {
  confirmPasswordResetSchema,
  loginSchema,
  requestPasswordResetSchema,
  type ConfirmPasswordResetInput,
  type LoginInput,
  type RequestPasswordResetInput,
} from "@restaurant-pos/validation";
import { getRememberMe, resolveLandingRoute, setRememberMe } from "@/components/auth/session";
import { requestAuthMe } from "@/hooks/useAuthMe";
import ThemeToggle from "@/components/layout/ThemeToggle";
import BrandLogo from "@/components/shared/BrandLogo";
import BrandMark from "@/components/shared/BrandMark";
import api from "@/lib/api";
import { isDesktopTerminalRequest } from "@/lib/desktopTerminal";
import { buildLoginRequest, readLoginSession } from "@/lib/auth/loginRequest";
import { refreshSocketAuth } from "@/lib/socket";
import { useRouter } from "@/i18n/navigation";
import { useAuthStore } from "@/store/authStore";

type ResetStep = "request" | "verify" | "done";

const subscribeRemember = () => () => {};
const getRememberServerSnapshot = () => false;

export default function LoginPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);
  const storedRemember = useSyncExternalStore(
    subscribeRemember,
    getRememberMe,
    getRememberServerSnapshot,
  );
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(null);
  const remember = rememberOverride ?? storedRemember;
  const [formError, setFormError] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetStep, setResetStep] = useState<ResetStep | null>(null);
  const [resetError, setResetError] = useState("");
  const [resetNotice, setResetNotice] = useState("");
  const [requestedEmail, setRequestedEmail] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });
  // react-hook-form clears isSubmitting as soon as the async handler resolves,
  // which can happen before the post-login navigation finishes. Keep the busy
  // state until the route actually changes so the user always sees progress.
  const signInBusy = isSubmitting || isSigningIn;

  const {
    register: registerRequest,
    handleSubmit: handleRequestSubmit,
    formState: { errors: requestErrors, isSubmitting: isRequesting },
  } = useForm<RequestPasswordResetInput>({
    resolver: zodResolver(requestPasswordResetSchema),
    defaultValues: { email: "" },
  });

  const {
    register: registerConfirm,
    handleSubmit: handleConfirmSubmit,
    setValue,
    formState: { errors: confirmErrors, isSubmitting: isConfirming },
  } = useForm<ConfirmPasswordResetInput>({
    resolver: zodResolver(confirmPasswordResetSchema),
    defaultValues: { email: "", otp: "", newPassword: "" },
  });

  const apiError = (error: unknown, fallback: string) => {
    if (!axios.isAxiosError(error)) return fallback;
    if ((error.response?.status ?? 0) >= 500) return t("auth.serverError");
    const message = (error.response?.data as { message?: unknown } | undefined)?.message;
    if (typeof message !== "string") return fallback;
    if (message.startsWith("validation.")) {
      try {
        return t(message);
      } catch {
        return fallback;
      }
    }
    return fallback;
  };

  const onSubmit = async (values: LoginInput) => {
    setFormError("");
    setIsSigningIn(true);
    let tokenArmed = false;
    try {
      const response = await api.post("/auth/login", buildLoginRequest(values));
      const session = readLoginSession(response.data);
      if (!session) throw new Error("Invalid login response");

      // The single bearer token must be in the store before /auth/me can use it.
      useAuthStore.getState().setTokens(session.token, "");
      tokenArmed = true;

      const me = await requestAuthMe();
      const user = {
        ...me,
        branchId: me.branchId ?? undefined,
        branchName: me.branchName ?? undefined,
      };
      const landing = resolveLandingRoute(user);
      if (!landing) {
        useAuthStore.getState().logout();
        tokenArmed = false;
        setFormError(t("auth.invalid"));
        setIsSigningIn(false);
        return;
      }

      const terminalLanding =
        isDesktopTerminalRequest() &&
        (user.role === "Super Admin" || user.permissions?.some((p) => p === "*" || p === "orders.view"))
          ? "/pos?terminal=1"
          : landing;

      setRememberMe(remember);
      setAuth(user, session.token, "");
      refreshSocketAuth();
      // Leave the busy state on: the destination route will unmount this page.
      router.replace(terminalLanding);
    } catch (error) {
      if (tokenArmed) useAuthStore.getState().logout();
      setFormError(apiError(error, t("auth.invalid")));
      setIsSigningIn(false);
    }
  };

  const onRequestCode = async (values: RequestPasswordResetInput) => {
    setResetError("");
    try {
      await api.post("/auth/password-reset/request", { email: values.email });
      setValue("email", values.email);
      setRequestedEmail(values.email);
      setResetNotice(t("auth.codeSent"));
      setResetStep("verify");
    } catch (error) {
      setResetError(apiError(error, t("auth.resetFailed")));
    }
  };

  const onConfirmReset = async (values: ConfirmPasswordResetInput) => {
    setResetError("");
    try {
      await api.post("/auth/password-reset/confirm", values);
      setResetNotice(t("auth.resetDone"));
      setResetStep("done");
    } catch (error) {
      setResetError(apiError(error, t("auth.invalidCode")));
    }
  };

  const backToLogin = () => {
    setResetStep(null);
    setResetError("");
    setResetNotice("");
  };

  const highlights = [
    { icon: CookingPot, label: t("nav.pos"), tint: "bg-primary-light text-primary" },
    { icon: ClipboardList, label: t("nav.orders"), tint: "bg-success-bg text-success" },
    { icon: ChartNoAxesCombined, label: t("nav.reports"), tint: "bg-info-bg text-info" },
  ];

  const isReset = resetStep !== null;
  const rememberLabel = locale.startsWith("ta")
    ? "என்னை நினைவில் கொள்ளவும்"
    : "Remember me";

  const fieldShell = (invalid: boolean) =>
    `flex h-12 items-center rounded-[var(--radius-md)] border bg-card transition-colors ${
      invalid
        ? "border-danger bg-danger-bg focus-within:border-danger focus-within:ring-2 focus-within:ring-danger/15"
        : "border-border hover:border-primary focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"
    }`;

  const fieldInput =
    "h-12 border-0 bg-transparent text-sm font-medium text-foreground placeholder:text-muted focus:outline-none focus-visible:ring-0";

  const iconButton =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-muted outline-none transition-colors hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30";

  const primaryButton =
    "h-11 w-full rounded-[var(--radius-md)] text-sm font-semibold text-primary-contrast transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary/25";

  return (
    <div className="relative grid min-h-dvh place-items-center bg-background text-foreground">
      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <main className="relative mx-auto grid w-full max-w-[var(--layout-auth-max-width)] items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14 lg:px-12 xl:px-16">
        <section className="hidden flex-col lg:flex">
          <div className="flex items-center gap-4">
            <BrandLogo
              width={104}
              loading="eager"
              alt={`${t("app.name")} — ${t("app.shell.tagline")}`}
            />
            <div className="min-w-0">
              <p className="text-base font-semibold tracking-tight text-foreground">{t("app.name")}</p>
              <p className="text-xs font-medium text-muted">{t("app.shell.tagline")}</p>
            </div>
          </div>

          <div className="mt-12 max-w-xl">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-caption font-semibold uppercase tracking-[var(--tracking-label)] text-muted">
              <ShieldCheck size={13} aria-hidden />
              {t("app.shell.tagline")}
            </span>
            <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-foreground xl:text-4xl">
              {t("app.tagline")}
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-6 text-muted">{t("auth.subtitle")}</p>
          </div>

          <ul className="mt-10 grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {highlights.map(({ icon: Icon, label, tint }) => (
              <li
                key={label}
                className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-card p-3"
              >
                <span className={`grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)] ${tint}`}>
                  <Icon size={17} aria-hidden />
                </span>
                <span className="text-sm font-medium text-foreground">{label}</span>
                <ArrowRight size={14} className="ml-auto shrink-0 text-muted" aria-hidden />
              </li>
            ))}
          </ul>

          <div className="mt-8 flex items-center gap-2 border-t border-line pt-4 text-xs font-medium text-muted">
            <ShieldCheck size={14} className="text-primary" aria-hidden />
            {t("app.name")}
          </div>
        </section>

        <section role="main" className="w-full">
          <div className="mx-auto w-full max-w-[var(--layout-auth-form-max-width)]">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <BrandLogo
                width={92}
                loading="eager"
                alt={`${t("app.name")} — ${t("app.shell.tagline")}`}
              />
              <div className="min-w-0">
                <p className="text-base font-semibold tracking-tight text-foreground">{t("app.name")}</p>
                <p className="text-xs font-medium text-muted">{t("app.shell.tagline")}</p>
              </div>
            </div>

            <header className="mb-6">
              <p className="text-caption font-semibold uppercase tracking-[var(--tracking-label)] text-primary">
                {isReset ? t("auth.resetPassword") : t("auth.signIn")}
              </p>
              <h2 className="mt-2 text-2xl font-semibold leading-tight tracking-tight text-foreground">
                {isReset ? t("auth.resetTitle") : t("auth.title")}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                {isReset ? t("auth.resetSubtitle") : t("auth.subtitle")}
              </p>
            </header>

            <div className="rounded-[var(--radius-lg)] border border-line bg-card shadow-card">
              {resetStep === "done" ? (
                <div className="p-6 sm:p-8">
                  <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-success-bg text-success">
                    <CheckCircle2 size={24} aria-hidden />
                  </div>
                  <Alert
                    role="status"
                    tone="success"
                    title={resetNotice || t("auth.resetDone")}
                    className="rounded-2xl"
                  />
                  <Button type="button" onClick={backToLogin} className={`${primaryButton} mt-6`}>
                    <LogIn size={17} aria-hidden />
                    {t("auth.backToSignIn")}
                  </Button>
                </div>
              ) : resetStep === "request" ? (
                <form onSubmit={handleRequestSubmit(onRequestCode)} className="p-6 sm:p-8">
                  <div className="space-y-5">
                    <button
                      type="button"
                      onClick={backToLogin}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-bold text-muted transition hover:bg-surface hover:text-foreground"
                    >
                      <ArrowLeft size={14} aria-hidden />
                      {t("auth.backToSignIn")}
                    </button>

                    {resetError ? (
                      <Alert role="alert" tone="danger" title={resetError} className="rounded-2xl" />
                    ) : null}
                    {resetNotice ? (
                      <Alert role="status" tone="success" title={resetNotice} className="rounded-2xl" />
                    ) : null}

                    <Field
                      label={t("auth.email")}
                      htmlFor="reset-email"
                      error={requestErrors.email ? t(requestErrors.email.message || "validation.email.invalid") : undefined}
                      className="gap-2"
                    >
                      <InputGroup start={<Mail size={18} aria-hidden />} invalid={Boolean(requestErrors.email)} className={fieldShell(Boolean(requestErrors.email))}>
                        <Input
                          {...registerRequest("email")}
                          id="reset-email"
                          type="email"
                          placeholder="name@restaurant.com"
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          className={fieldInput}
                          invalid={Boolean(requestErrors.email)}
                        />
                      </InputGroup>
                    </Field>

                    <Button type="submit" disabled={isRequesting} className={primaryButton}>
                      {isRequesting ? (
                        <>
                          <LoaderCircle size={17} className="animate-spin" aria-hidden />
                          {t("auth.sendingCode")}
                        </>
                      ) : (
                        <>
                          <Send size={17} aria-hidden />
                          {t("auth.sendCode")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              ) : resetStep === "verify" ? (
                <form onSubmit={handleConfirmSubmit(onConfirmReset)} className="p-6 sm:p-8">
                  <div className="space-y-5">
                    <button
                      type="button"
                      onClick={backToLogin}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-bold text-muted transition hover:bg-surface hover:text-foreground"
                    >
                      <ArrowLeft size={14} aria-hidden />
                      {t("auth.backToSignIn")}
                    </button>

                    {resetError ? (
                      <Alert role="alert" tone="danger" title={resetError} className="rounded-2xl" />
                    ) : null}
                    {resetNotice ? (
                      <Alert role="status" tone="success" title={resetNotice} className="rounded-2xl" />
                    ) : null}

                    <p className="rounded-xl border border-border/70 bg-surface/70 px-3 py-2.5 text-xs font-medium leading-5 text-muted">
                      {t("auth.codeHint", { email: requestedEmail })}
                    </p>

                    <Field
                      label={t("auth.code")}
                      htmlFor="reset-otp"
                      error={confirmErrors.otp ? t(confirmErrors.otp.message || "validation.otp.invalid") : undefined}
                      className="gap-2"
                    >
                      <InputGroup start={<KeyRound size={18} aria-hidden />} invalid={Boolean(confirmErrors.otp)} className={fieldShell(Boolean(confirmErrors.otp))}>
                        <Input
                          {...registerConfirm("otp")}
                          id="reset-otp"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          placeholder="123456"
                          className={`${fieldInput} tracking-[var(--tracking-code)]`}
                          invalid={Boolean(confirmErrors.otp)}
                        />
                      </InputGroup>
                    </Field>

                    <Field
                      label={t("auth.newPassword")}
                      htmlFor="new-password"
                      error={confirmErrors.newPassword ? t(confirmErrors.newPassword.message || "validation.password.min") : undefined}
                      className="gap-2"
                    >
                      <InputGroup
                        start={<LockKeyhole size={18} aria-hidden />}
                        end={
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((value) => !value)}
                            className={iconButton}
                            aria-label={showNewPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                            aria-pressed={showNewPassword}
                          >
                            {showNewPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
                          </button>
                        }
                        invalid={Boolean(confirmErrors.newPassword)}
                        className={fieldShell(Boolean(confirmErrors.newPassword))}
                      >
                        <Input
                          {...registerConfirm("newPassword")}
                          id="new-password"
                          type={showNewPassword ? "text" : "password"}
                          placeholder="••••••••"
                          autoComplete="new-password"
                          className={fieldInput}
                          invalid={Boolean(confirmErrors.newPassword)}
                        />
                      </InputGroup>
                    </Field>

                    <Button type="submit" disabled={isConfirming} className={primaryButton}>
                      {isConfirming ? (
                        <>
                          <LoaderCircle size={17} className="animate-spin" aria-hidden />
                          {t("auth.resetting")}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={17} aria-hidden />
                          {t("auth.resetPassword")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmit(onSubmit)} noValidate className="p-6 sm:p-8">
                  <div className="space-y-5">
                    {formError ? (
                      <Alert role="alert" tone="danger" title={formError} className="rounded-2xl" />
                    ) : null}

                    <Field
                      label={t("auth.identifier")}
                      htmlFor="identifier"
                      required
                      description={<span className="block h-4 leading-4" aria-hidden="true" />}
                      error={errors.identifier ? t(errors.identifier.message || "validation.identifier.required") : undefined}
                      className="gap-2"
                    >
                      <InputGroup start={<Mail size={18} aria-hidden />} invalid={Boolean(errors.identifier)} className={fieldShell(Boolean(errors.identifier))}>
                        <Input
                          {...register("identifier")}
                          id="identifier"
                          type="text"
                          required
                          placeholder={t("auth.identifier")}
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          aria-describedby={errors.identifier ? "identifier-error" : undefined}
                          className={fieldInput}
                          invalid={Boolean(errors.identifier)}
                        />
                      </InputGroup>
                    </Field>

                    <Field
                      label={t("auth.password")}
                      htmlFor="password"
                      required
                      description={<span className="block h-4 leading-4" aria-hidden="true" />}
                      error={errors.password ? t(errors.password.message || "validation.password.min") : undefined}
                      className="gap-2"
                    >
                      <InputGroup
                        start={<LockKeyhole size={18} aria-hidden />}
                        end={
                          <button
                            type="button"
                            onClick={() => setShowPassword((value) => !value)}
                            className={iconButton}
                            aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                            aria-pressed={showPassword}
                          >
                            {showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
                          </button>
                        }
                        invalid={Boolean(errors.password)}
                        className={fieldShell(Boolean(errors.password))}
                      >
                        <Input
                          {...register("password")}
                          id="password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          aria-describedby={errors.password ? "password-error" : undefined}
                          className={fieldInput}
                          invalid={Boolean(errors.password)}
                        />
                      </InputGroup>
                    </Field>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label
                        htmlFor="remember-me"
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-muted"
                      >
                        <input
                          id="remember-me"
                          type="checkbox"
                          checked={remember}
                          onChange={(event) => {
                            setRememberOverride(event.target.checked);
                            setRememberMe(event.target.checked);
                          }}
                          className="size-4 accent-primary"
                        />
                        {rememberLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetStep("request");
                          setResetError("");
                          setResetNotice("");
                        }}
                        className="inline-flex min-h-11 items-center rounded-full border border-border bg-background/60 px-3 text-xs font-bold text-primary transition hover:border-primary/40 hover:bg-primary/10"
                      >
                        {t("auth.forgotPassword")}
                      </button>
                    </div>

                    <Button
                      type="submit"
                      disabled={signInBusy}
                      loading={signInBusy}
                      className={primaryButton}
                    >
                      {signInBusy
                        ? t("auth.signingIn")
                        : (
                          <>
                            <LogIn size={17} aria-hidden />
                            {t("auth.signIn")}
                          </>
                        )}
                    </Button>
                  </div>
                </form>
              )}
            </div>

            <p className="mt-6 text-center text-xs font-medium text-muted">
              © {new Date().getFullYear()} {t("app.name")}
            </p>
          </div>
        </section>
      </main>

      {signInBusy ? (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="fixed inset-0 z-[var(--z-dialog,10000)] flex items-center justify-center bg-background/85 px-6 backdrop-blur-md motion-safe:animate-[loginOverlayIn_180ms_ease-out]"
        >
          <div className="flex w-full max-w-sm flex-col items-center text-center">
            <div className="relative grid size-24 place-items-center">
              <span
                className="absolute inset-2 rounded-full bg-primary/10 blur-xl motion-safe:animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              <BrandMark
                size={68}
                surface="auto"
                alt=""
                loading="eager"
                className="relative motion-safe:animate-pulse motion-reduce:animate-none"
              />
              <span
                className="absolute inset-0 rounded-full border-[3px] border-primary/15 border-t-primary motion-safe:animate-spin motion-reduce:hidden"
                aria-hidden="true"
              />
            </div>
            <p className="mt-7 text-lg font-semibold tracking-tight text-foreground">
              {isSigningIn && !isSubmitting
                ? t("auth.openingWorkspace")
                : t("auth.signingIn")}
            </p>
            <p className="mt-2 text-sm font-medium text-muted">{t("auth.pleaseWait")}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
