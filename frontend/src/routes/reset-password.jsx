import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/common/Button";
import { AuthLayout } from "@/components/forms/AuthLayout";
import { PasswordField } from "@/components/forms/PasswordField";
import { TextField } from "@/components/forms/TextField";
import { tokenPasswordSchema, validate } from "@/auth/validation";
import { apiRequest } from "@/lib/api";
import { fieldError } from "@/lib/citizenApi";
import streetlightsImage from "@/assets/streetlights-night.jpg";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Urban Affairs" },
      { name: "description", content: "Choose a new password for your Urban Affairs account." },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Set a new password — Urban Affairs" },
      {
        property: "og:description",
        content: "Choose a new password for your Urban Affairs account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { refreshSession } = useAuth();
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);
  const pending = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const { data, errors: invalid } = validate(
      tokenPasswordSchema,
      Object.fromEntries(new FormData(form)),
    );
    setErrors(invalid ?? {});
    setProblem("");
    if (invalid) return;
    pending.current = true;
    setSaving(true);
    try {
      const result = await apiRequest("auth/password-reset/confirm/", {
        method: "POST",
        body: { uid: data.uid, token: data.token, password: data.password },
        notifyExpiry: false,
      });
      if (result !== null) throw new Error();
      form.reset();
      await refreshSession();
      setComplete(true);
    } catch (failure) {
      const messages = Object.fromEntries(
        ["uid", "token", "password"].map((field) => [field, fieldError(failure.data?.[field])]),
      );
      setErrors(messages);
      if (!Object.values(messages).some(Boolean)) {
        setProblem(
          failure.status === 429
            ? "Too many attempts. Try again later."
            : "Could not reset your password. Try again.",
        );
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <AuthLayout
      label="Account recovery"
      title={
        <>
          Set a new <em className="font-normal">password.</em>
        </>
      }
      intro={
        complete ? undefined : "Enter the account ID and one-time token from your reset email."
      }
      image={streetlightsImage}
      imageAlt="Streetlights along a quiet road in Pune at night"
      caption={
        <>
          <em className="font-serif text-charcoal">Baner, Pune.</em> Choose something only you would
          know.
        </>
      }
    >
      {complete ? (
        <div className="space-y-6">
          <p role="status" className="border-l-4 border-sage bg-card p-4">
            Your password has been reset. Sign in with your new password.
          </p>
          <Button to="/login" className="w-full">
            Back to login
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-6"
          onChange={(event) => {
            setErrors((current) => ({ ...current, [event.target.name]: undefined }));
            setProblem("");
          }}
        >
          {problem && (
            <p role="alert" className="border-l-4 border-destructive bg-card p-4">
              {problem}
            </p>
          )}
          <TextField
            id="uid"
            label="Account ID"
            maxLength={32}
            required
            autoComplete="off"
            spellCheck={false}
            error={errors.uid}
            disabled={saving}
          />
          <TextField
            id="token"
            label="One-time token"
            type="password"
            maxLength={128}
            required
            autoComplete="off"
            error={errors.token}
            disabled={saving}
          />
          <PasswordField
            id="password"
            label="New password"
            autoComplete="new-password"
            required
            maxLength={1024}
            error={errors.password}
            hint="Use at least 8 characters."
            disabled={saving}
          />
          <PasswordField
            id="confirmPassword"
            label="Confirm new password"
            autoComplete="new-password"
            required
            maxLength={1024}
            error={errors.confirmPassword}
            disabled={saving}
          />
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? "Saving password…" : "Save new password"}
          </Button>
          <div className="flex flex-wrap justify-between gap-3 text-sm font-semibold underline">
            <Link to="/forgot-password">Request new reset instructions</Link>
            <Link to="/login">Back to login</Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
