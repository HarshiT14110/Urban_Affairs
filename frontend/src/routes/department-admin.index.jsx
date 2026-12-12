import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/department-admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/department-admin/dashboard" });
  },
});
