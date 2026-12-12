import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/field-worker/")({
  beforeLoad: () => {
    throw redirect({ to: "/field-worker/dashboard" });
  },
});
