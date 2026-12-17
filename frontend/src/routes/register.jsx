import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { AuthLayout } from "@/components/forms/AuthLayout";
import { TextField } from "@/components/forms/TextField";
import { PasswordField } from "@/components/forms/PasswordField";
import { registerSchema, validate, verifyEmailSchema } from "@/auth/validation";
import { ApiError, apiRequest } from "@/lib/api";
import citizenImage from "@/assets/citizen-reporting.jpg";

export const Route = createFileRoute("/register")({
  validateSearch: (search) => {
    const uid = typeof search.uid === "string" ? search.uid : undefined;
    const token = typeof search.token === "string" ? search.token : undefined;
    if (search.step === "staff-invite") return { step: "staff-invite", uid, token };
    return search.step === "verify" || uid !== undefined || token !== undefined
      ? { step: "verify", uid, token }
      : {};
  },
  head: () => ({
    meta: [
      { title: "Create a citizen account — Urban Affairs" },
      {
        name: "description",
        content: "Register as a citizen to report civic issues and follow them to resolution.",
      },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Create a citizen account — Urban Affairs" },
      {
        property: "og:description",
        content: "Register as a citizen to report civic issues and follow them to resolution.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: RegisterPage,
});

const layout = {
  image: citizenImage,
  imageAlt: "A resident photographs a broken streetlight in Bengaluru",
  caption: (
    <>
      <em className="font-serif text-charcoal">Ward 125, Bengaluru.</em> Residents are the city's
      first inspectors.
    </>
  ),
};

function RegisterPage() {
  const { step, uid, token } = Route.useSearch();
  const navigate = useNavigate();

  useEffect(() => {
    if (uid !== undefined || token !== undefined) {
      void navigate({ to: "/register", search: { step }, replace: true });
    }
  }, [navigate, step, token, uid]);

  return (
    <OnboardingForm
      key={step ?? "register"}
      verifying={step === "verify" || step === "staff-invite"}
      invitation={step === "staff-invite"}
      uid={uid}
      token={token}
    />
  );
}

function fieldMessages(error, fields) {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = error.data?.[field];
      const messages = (Array.isArray(value) ? value : [value]).filter(
        (item) => typeof item === "string",
      );
      return messages.length ? [[field, messages.join(" ")]] : [];
    }),
  );
}

function OnboardingForm({ verifying, invitation, uid, token }) {
  // Keep optional link parameters in memory while the router removes them from the address bar.
  const [prefill, setPrefill] = useState({ uid, token });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const requestPending = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (requestPending.current) return;
    const form = event.currentTarget;
    const { data, errors: fieldErrors } = validate(
      verifying ? verifyEmailSchema : registerSchema,
      Object.fromEntries(new FormData(form)),
    );
    setFormError("");
    setErrors(fieldErrors ?? {});
    if (fieldErrors) {
      form.elements.namedItem(Object.keys(fieldErrors)[0])?.focus();
      return;
    }
    requestPending.current = true;
    setSubmitting(true);
    try {
      const endpoint = invitation
        ? "auth/invitations/accept/"
        : verifying
          ? "auth/verify-email/"
          : "auth/register/";
      const response = await apiRequest(endpoint, {
        method: "POST",
        body: verifying ? { uid: data.uid, token: data.token, password: data.password } : data,
        notifyExpiry: false,
      });
      if (verifying ? response !== null : typeof response?.detail !== "string") {
        throw new Error("Unexpected account API response.");
      }
      form.reset();
      setPrefill({});
      setComplete(true);
    } catch (error) {
      const messages = fieldMessages(error, verifying ? ["uid", "token", "password"] : ["email"]);
      setErrors(messages);
      if (!Object.keys(messages).length) {
        setFormError(
          error instanceof ApiError && error.status < 500
            ? error.message
            : "The request could not be completed. Please try again.",
        );
      }
    } finally {
      requestPending.current = false;
      setSubmitting(false);
    }
  }

  function clearError(event) {
    const name = event.target.name;
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFormError("");
  }

  const title = invitation ? (
    complete ? (
      "Invitation accepted."
    ) : (
      "Accept staff invitation."
    )
  ) : verifying ? (
    complete ? (
      "Email verified."
    ) : (
      "Verify your email."
    )
  ) : complete ? (
    "Check your email."
  ) : (
    <>
      Join your <em className="font-normal">city's record.</em>
    </>
  );

  return (
    <AuthLayout
      {...layout}
      label={
        invitation ? "Staff account" : verifying ? "Email verification" : "Citizen registration"
      }
      title={title}
      intro={
        !complete &&
        (verifying
          ? "Enter the account ID and one-time token from your email, then choose a password."
          : "Create a citizen account to report issues and follow them to resolution. Start with your email address.")
      }
    >
      {complete ? (
        <div className="space-y-5">
          <p role="status" className="border-l-4 border-sage bg-card p-4">
            {invitation
              ? "Your staff account is active. Log in with the password you just set."
              : verifying
                ? "Your email is verified. Log in with the password you just set."
                : "If the address is eligible, an email will be sent. Use the account ID and one-time token in that email to verify your address."}
          </p>
          <Button
            to={verifying ? "/login" : "/register"}
            search={verifying ? {} : { step: "verify" }}
            className="w-full"
          >
            {verifying ? "Go to login" : "Verify my email"}
          </Button>
          {!verifying && <LoginLink />}
        </div>
      ) : (
        <form onSubmit={handleSubmit} onChange={clearError} noValidate className="space-y-6">
          {formError && (
            <p role="alert" className="border-l-4 border-destructive bg-card p-4">
              {formError}
            </p>
          )}
          {verifying ? (
            <>
              <TextField
                id="uid"
                label="Account ID"
                defaultValue={prefill.uid}
                error={errors.uid}
                required
                maxLength={32}
                autoComplete="off"
                spellCheck={false}
                disabled={submitting}
              />
              <TextField
                id="token"
                label="One-time token"
                type="password"
                defaultValue={prefill.token}
                error={errors.token}
                required
                maxLength={128}
                autoComplete="off"
                disabled={submitting}
              />
              <PasswordField
                id="password"
                label="Password"
                autoComplete="new-password"
                required
                maxLength={1024}
                error={errors.password}
                hint="Use at least 8 characters."
                disabled={submitting}
              />
              <PasswordField
                id="confirmPassword"
                label="Confirm password"
                autoComplete="new-password"
                required
                maxLength={1024}
                error={errors.confirmPassword}
                disabled={submitting}
              />
              {(errors.token || errors.uid) && (
                <p className="text-sm text-charcoal/80">
                  {invitation
                    ? "If the invitation expired, contact your Administrator. If you already accepted it, log in."
                    : "If the link expired or the token has already been used, request another email or log in if you have already verified your address."}
                </p>
              )}
            </>
          ) : (
            <TextField
              id="email"
              label="Email address"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              error={errors.email}
              disabled={submitting}
            />
          )}
          <Button type="submit" className="w-full" disabled={submitting}>
            {invitation
              ? submitting
                ? "Accepting…"
                : "Accept invitation"
              : verifying
                ? submitting
                  ? "Verifying…"
                  : "Verify email"
                : submitting
                  ? "Submitting…"
                  : "Create citizen account"}
          </Button>
          <div className="space-y-2 text-center text-base text-charcoal/80">
            {verifying && !invitation && (
              <p>
                <Link
                  to="/register"
                  search={{ step: "staff-invite" }}
                  className="font-semibold underline underline-offset-4"
                >
                  Accept a staff invitation
                </Link>
              </p>
            )}
            {!invitation && (
              <Link
                to="/register"
                search={verifying ? {} : { step: "verify" }}
                className="font-semibold underline underline-offset-4"
              >
                {verifying ? "Request a verification email" : "I have a verification token"}
              </Link>
            )}
            <LoginLink />
          </div>
        </form>
      )}
    </AuthLayout>
  );
}

function LoginLink() {
  return (
    <p className="text-center text-base text-charcoal/80">
      Already registered?{" "}
      <Link to="/login" className="font-semibold underline underline-offset-4">
        Log in
      </Link>
    </p>
  );
}
