import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/common/Button";
import { AuthLayout } from "@/components/forms/AuthLayout";
import { TextField } from "@/components/forms/TextField";
import { forgotPasswordSchema, validate } from "@/auth/validation";
import { apiRequest } from "@/lib/api";
import { fieldError } from "@/lib/citizenApi";
import streetlightsImage from "@/assets/streetlights-night.jpg";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Forgot password — Urban Affairs" },
      { name: "description", content: "Recover access to your Urban Affairs account." },
      { property: "og:title", content: "Forgot password — Urban Affairs" },
      { property: "og:description", content: "Recover access to your Urban Affairs account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [acknowledgement, setAcknowledgement] = useState("");
  const [sending, setSending] = useState(false);
  const pending = useRef(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    const { data, errors } = validate(forgotPasswordSchema, { email });
    setProblem("");
    if (errors) return setError(errors.email);
    pending.current = true;
    setSending(true);
    try {
      const response = await apiRequest("auth/password-reset/", {
        method: "POST",
        body: data,
        notifyExpiry: false,
      });
      if (typeof response?.detail !== "string" || !response.detail) throw new Error();
      setAcknowledgement(response.detail);
      setEmail("");
    } catch (failure) {
      const validation = fieldError(failure.data?.email);
      if (validation) setError(validation);
      else
        setProblem(
          failure.status === 429
            ? "Too many requests. Try again later."
            : "Could not request reset instructions. Try again.",
        );
    } finally {
      pending.current = false;
      setSending(false);
    }
  };

  return (
    <AuthLayout
      label="Account recovery"
      title={
        acknowledgement ? (
          <>
            Request <em className="font-normal">noted.</em>
          </>
        ) : (
          <>
            Forgot your <em className="font-normal">password?</em>
          </>
        )
      }
      intro={
        acknowledgement
          ? undefined
          : "Enter the email address on your account and we'll explain how to reset your password."
      }
      image={streetlightsImage}
      imageAlt="Streetlights along a quiet road in Pune at night"
      caption={
        <>
          <em className="font-serif text-charcoal">Baner, Pune.</em> We'll help you find your way
          back in.
        </>
      }
    >
      {acknowledgement ? (
        <div role="status" className="space-y-6">
          <p className="border-l-4 border-sage bg-card p-4">{acknowledgement}</p>
          <p className="text-lg text-charcoal/80">
            Use the account ID and one-time token from the email to set a new password.
          </p>
          <Button to="/reset-password" className="w-full">
            Enter reset token
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {problem && (
            <p role="alert" className="border-l-4 border-destructive bg-card p-4">
              {problem}
            </p>
          )}
          <TextField
            id="email"
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
              setProblem("");
            }}
            error={error}
            required
            maxLength={254}
            disabled={sending}
          />
          <Button type="submit" className="w-full" disabled={sending}>
            {sending ? "Requesting instructions…" : "Send reset instructions"}
          </Button>
        </form>
      )}
      {!acknowledgement && (
        <Link to="/reset-password" className="mt-6 block text-sm font-semibold underline">
          I already have a reset token
        </Link>
      )}
      <Link
        to="/login"
        className="mt-8 inline-flex items-center gap-2 text-base font-semibold hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to login
      </Link>
    </AuthLayout>
  );
}
