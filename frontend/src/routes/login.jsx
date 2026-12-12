import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { AuthLayout } from "@/components/forms/AuthLayout";
import { TextField } from "@/components/forms/TextField";
import { PasswordField } from "@/components/forms/PasswordField";
import { useAuth } from "@/auth/AuthContext";
import { portalDestination } from "@/auth/roles";
import { loginSchema, validate } from "@/auth/validation";
import { ApiError } from "@/lib/api";
import streetImage from "@/assets/hero-mumbai-street.jpg";

export const Route = createFileRoute("/login")({
  // ?redirect=/citizen/dashboard returns the user to the page they tried to open
  validateSearch: (search) =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  head: () => ({
    meta: [
      { title: "Log in — Urban Affairs" },
      { name: "description", content: "Log in to Urban Affairs to report and track civic issues." },
      { property: "og:title", content: "Log in — Urban Affairs" },
      { property: "og:description", content: "Log in to report and track civic issues." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { ready, signIn } = useAuth();
  const [form, setForm] = useState({ email: "", password: "", remember: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm({ ...form, [field]: value });
    setErrors({ ...errors, [field]: undefined });
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!ready || submitting) return;
    const { data, errors: fieldErrors } = validate(loginSchema, form);
    if (fieldErrors) return setErrors(fieldErrors);
    setSubmitting(true);
    setFormError("");
    try {
      const user = await signIn({ ...data, remember_me: form.remember });
      await navigate({ href: portalDestination(user.role, redirect), replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const messages = Object.fromEntries(
          ["email", "password"].flatMap((field) => {
            const value = error.data?.[field];
            const message = Array.isArray(value) ? value[0] : value;
            return typeof message === "string" ? [[field, message]] : [];
          }),
        );
        setErrors(messages);
        if (!Object.keys(messages).length) setFormError(error.message);
      } else {
        setFormError("Sign-in is temporarily unavailable. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      label="Log in"
      title={
        <>
          Welcome <em className="font-normal">back.</em>
        </>
      }
      intro="Log in to report issues, follow your complaints and, for staff, manage the work in your portal."
      image={streetImage}
      imageAlt="Evening traffic on a heritage street in Mumbai"
      caption={
        <>
          <em className="font-serif text-charcoal">Fort, Mumbai.</em> One account follows every
          report you make, from filing to closure.
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {formError && (
          <p role="alert" className="border-l-4 border-destructive bg-card p-4 text-base">
            {formError}
          </p>
        )}
        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={update("email")}
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          value={form.password}
          onChange={update("password")}
          error={errors.password}
        />
        <div className="flex items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-base">
            <input
              type="checkbox"
              checked={form.remember}
              onChange={update("remember")}
              className="h-4 w-4 accent-charcoal"
            />
            Remember me
          </label>
          <Link
            to="/forgot-password"
            className="text-base font-semibold underline underline-offset-4"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" disabled={!ready || submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </Button>
        <p className="text-center text-base text-charcoal/80">
          New to Urban Affairs?{" "}
          <Link to="/register" className="font-semibold underline underline-offset-4">
            Create a citizen account
          </Link>
        </p>
        <p className="text-center text-base text-charcoal/80">
          <Link
            to="/register"
            search={{ step: "staff-invite" }}
            className="font-semibold underline underline-offset-4"
          >
            Accept a staff invitation
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
