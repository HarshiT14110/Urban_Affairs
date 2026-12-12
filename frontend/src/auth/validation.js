import { z } from "zod";

// Shared form rules. The Django API must enforce the same rules on the server.
const email = z
  .string()
  .trim()
  .min(1, "Please enter your email address.")
  .email("Please enter a valid email address.")
  .max(255);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Please enter your password."),
});

export const registerSchema = z.object({
  email: email.max(254, "Use at most 254 characters."),
});
export const forgotPasswordSchema = registerSchema;

export const tokenPasswordSchema = z
  .object({
    uid: z.string().trim().min(1, "Enter the account ID from your email.").max(32),
    token: z.string().trim().min(1, "Enter the one-time token from your email.").max(128),
    password: z.string().min(8, "Use at least 8 characters.").max(1024),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });
export const verifyEmailSchema = tokenPasswordSchema;

// Runs a schema and returns { data } or { errors: { field: firstMessage } }.
export function validate(schema, values) {
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data };
  const errors = {};
  for (const issue of result.error.issues) errors[issue.path[0]] ??= issue.message;
  return { errors };
}
