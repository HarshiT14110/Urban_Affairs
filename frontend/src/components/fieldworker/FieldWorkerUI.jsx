import { useEffect, useRef } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import { Bell, ClipboardList, History, LayoutGrid, UserRound } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { PortalShell, RoleGate } from "@/components/portal/PortalShell";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { formatDateTime } from "@/data/citizenPortal";
import { taskRoute, useWorkerPage, workerLocation, workerStatus } from "@/lib/fieldWorkerApi";

const LINKS = [
  { label: "Dashboard", to: "/field-worker/dashboard", icon: LayoutGrid },
  { label: "Assigned Tasks", to: "/field-worker/tasks", icon: ClipboardList },
  { label: "Work History", to: "/field-worker/history", icon: History },
  { label: "Notifications", to: "/field-worker/notifications", icon: Bell },
  { label: "Profile", to: "/field-worker/profile", icon: UserRound },
];

export function FieldWorkerLayout() {
  const { user, ready, sessionError } = useAuth();
  const requestedPath = useRouterState({
    select: ({ location }) => (location.pathname === "/login" ? null : location.href),
  });
  if (ready && !user && !sessionError) {
    return requestedPath ? (
      <Navigate to="/login" search={{ redirect: requestedPath }} replace />
    ) : null;
  }
  return (
    <RoleGate role="field_worker">
      <Shell key={user?.id} />
    </RoleGate>
  );
}

function Shell() {
  const inbox = useWorkerPage("notifications/");
  const unread =
    inbox.isSuccess && !inbox.data.next
      ? inbox.data.results.filter((notification) => !notification.read_at).length
      : 0;
  return (
    <PortalShell
      portalLabel="Field Worker"
      links={LINKS}
      notificationsTo="/field-worker/notifications"
      unreadCount={unread}
    />
  );
}

export function TaskList({ tasks, empty = "No active assignments." }) {
  if (!tasks.length) return <p className="px-5 py-10 text-center text-muted-foreground">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-border lg:hidden">
        {tasks.map((task) => (
          <li key={task.reference}>
            <Link
              to={taskRoute}
              params={{ id: task.reference }}
              className="block px-5 py-4 hover:bg-sage/15"
            >
              <p className="break-all font-mono text-xs text-muted-foreground">{task.reference}</p>
              <p className="mt-1.5 font-semibold">{task.title}</p>
              <p className="mt-1 text-sm text-charcoal/70">
                {workerLocation(task)} · Offered {formatDateTime(task.offered_at)}
              </p>
              <div className="mt-2">
                <StatusBadge status={workerStatus(task.status)} />
              </div>
              <span className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">
                View Task
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              {["Task", "Issue", "Category", "Location", "Offered", "Status"].map((label) => (
                <th key={label} scope="col" className="px-4 py-3 font-semibold">
                  {label}
                </th>
              ))}
              <th scope="col">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tasks.map((task) => (
              <tr key={task.reference} className="align-top">
                <td className="break-all px-4 py-3 font-mono text-xs">{task.reference}</td>
                <td className="max-w-[16rem] px-4 py-3 font-medium">{task.title}</td>
                <td className="px-4 py-3">Category #{task.category}</td>
                <td className="px-4 py-3">{workerLocation(task)}</td>
                <td className="whitespace-nowrap px-4 py-3">{formatDateTime(task.offered_at)}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={workerStatus(task.status)} />
                </td>
                <td className="px-4 py-3">
                  <Link
                    to={taskRoute}
                    params={{ id: task.reference }}
                    className="whitespace-nowrap font-semibold underline underline-offset-4"
                  >
                    View Task
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// Modal confirmation for important actions. `children` can hold extra fields (e.g. a reason).
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
  confirmDisabled = false,
}) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-charcoal/50 sm:items-center sm:p-6">
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-t-sm border-t-4 border-charcoal bg-ivory p-6 outline-hidden sm:rounded-sm"
      >
        <h2 className="text-2xl">{title}</h2>
        <div className="mt-3 space-y-4 text-charcoal/85">{children}</div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-sm border border-charcoal px-5 py-3 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className="rounded-sm bg-charcoal px-5 py-3 text-sm font-semibold text-ivory disabled:opacity-40"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
