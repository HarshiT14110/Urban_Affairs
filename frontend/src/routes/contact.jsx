import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Container } from "@/components/common/Container";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/common/Button";

// Client-side validation rules. The Django API must repeat these checks when it is connected.
const enquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name.")
    .max(100, "Name must be under 100 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(255, "Email must be under 255 characters."),
  subject: z
    .string()
    .trim()
    .min(3, "Please add a short subject.")
    .max(150, "Subject must be under 150 characters."),
  message: z
    .string()
    .trim()
    .min(20, "Please write at least 20 characters.")
    .max(2000, "Message must be under 2000 characters."),
});

const EMPTY_FORM = { name: "", email: "", subject: "", message: "" };

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — Urban Affairs" },
      {
        name: "description",
        content: "Send the Urban Affairs team a question, suggestion or partnership enquiry.",
      },
      { property: "og:title", content: "Contact Urban Affairs" },
      {
        property: "og:description",
        content: "Send the Urban Affairs team a question or suggestion.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [checked, setChecked] = useState(false);

  const update = (field) => (event) => {
    setForm({ ...form, [field]: event.target.value });
    setErrors({ ...errors, [field]: undefined });
    setChecked(false);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const result = enquirySchema.safeParse(form);
    if (!result.success) {
      // Keep the first message for each field
      const fieldErrors = {};
      for (const issue of result.error.issues) fieldErrors[issue.path[0]] ??= issue.message;
      setErrors(fieldErrors);
      return;
    }
    // No backend yet: the form is validated but nothing is sent or stored.
    setErrors({});
    setChecked(true);
    setForm(EMPTY_FORM);
  };

  return (
    <>
      <PageHeader
        label="Contact"
        title={
          <>
            Write to <em className="font-normal">the desk.</em>
          </>
        }
        intro="Questions about the platform, suggestions for new categories or feedback on the process: we read every message."
      />
      <Container className="pb-24">
        <div className="grid gap-12 border-t border-charcoal pt-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
          <aside className="space-y-8 text-lg text-charcoal/80">
            <div>
              <p className="eyebrow text-muted-foreground">Reporting a civic issue?</p>
              <p className="mt-2">
                Please use Report an Issue instead, so it reaches the right department with a
                tracking number.
              </p>
            </div>
            <div className="border-t border-border pt-8">
              <p className="eyebrow text-muted-foreground">Response time</p>
              <p className="mt-2">We aim to reply to enquiries within three working days.</p>
            </div>
          </aside>

          <form onSubmit={handleSubmit} noValidate className="grid gap-6 sm:grid-cols-2">
            <Field label="Name" error={errors.name}>
              <input
                value={form.name}
                onChange={update("name")}
                autoComplete="name"
                maxLength={100}
                {...fieldProps("name", errors)}
              />
            </Field>
            <Field label="Email" error={errors.email}>
              <input
                type="email"
                value={form.email}
                onChange={update("email")}
                autoComplete="email"
                maxLength={255}
                {...fieldProps("email", errors)}
              />
            </Field>
            <Field label="Subject" error={errors.subject} wide>
              <input
                value={form.subject}
                onChange={update("subject")}
                maxLength={150}
                {...fieldProps("subject", errors)}
              />
            </Field>
            <Field label="Message" error={errors.message} wide>
              <textarea
                rows={7}
                value={form.message}
                onChange={update("message")}
                maxLength={2000}
                {...fieldProps("message", errors)}
              />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit">Send enquiry</Button>
              {checked && (
                <p
                  role="status"
                  className="mt-6 border-l-4 border-chartreuse bg-card p-5 text-base"
                >
                  <strong className="font-semibold">Your enquiry looks good.</strong> This is a
                  preview of the contact form: messages are not sent or stored yet. Sending will be
                  switched on in a later release.
                </p>
              )}
            </div>
          </form>
        </div>
      </Container>
    </>
  );
}

// Shared input attributes: id, error linkage and styling.
function fieldProps(name, errors) {
  return {
    id: name,
    name,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: `w-full rounded-sm border bg-card px-4 py-3 text-base outline-hidden focus:border-charcoal ${errors[name] ? "border-destructive" : "border-input"}`,
  };
}

function Field({ label, error, wide, children }) {
  const id = label.toLowerCase();
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className="eyebrow mb-2 block text-charcoal/80">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
