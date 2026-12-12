import { createContext, useContext, useState } from "react";
import { WORKER_NOTIFICATIONS, WORKER_PROFILE, WORKER_TASKS, emptyDraft } from "@/data/fieldWorker";

const FieldWorkerContext = createContext(null);

// In-memory task state for one Field Worker session; lost on reload.
// Each action notes the Django endpoint it will call later. Photos are local browser previews only.
export function FieldWorkerProvider({ children }) {
  const [tasks, setTasks] = useState(WORKER_TASKS);
  const [notifications, setNotifications] = useState(WORKER_NOTIFICATIONS);
  const [drafts, setDrafts] = useState({}); // unsent resolution drafts, keyed by task id
  const me = WORKER_PROFILE.name;
  const now = () => new Date().toISOString().slice(0, 19);
  const event = (type, note) => ({ date: now(), actor: me, type, note });

  const update = (id, change) =>
    setTasks((list) =>
      list.map((t) => {
        if (t.id !== id) return t;
        const { events = [], ...fields } = change(t); // events are appended, never replaced
        return { ...t, ...fields, history: [...t.history, ...events] };
      }),
    );

  // POST /api/field-worker/tasks/:id/accept/
  const accept = (id) =>
    update(id, () => ({ status: "Accepted", events: [event("accepted", "Assignment accepted.")] }));

  // POST /api/field-worker/tasks/:id/decline/  — returns the task to the officer for reassignment
  const decline = (id, reason) =>
    update(id, () => ({
      status: "Declined",
      declineReason: reason,
      events: [
        event("declined", `Assignment declined: ${reason}`),
        {
          date: now(),
          actor: "System",
          type: "notified",
          note: "Officer notified to reassign (simulated).",
        },
      ],
    }));

  // POST /api/field-worker/tasks/:id/start/
  const start = (id) =>
    update(id, () => ({
      status: "In Progress",
      startedOn: now(),
      events: [event("started", "Work started on site.")],
    }));

  // POST /api/field-worker/tasks/:id/resume/  (after a rework request)
  const resume = (id) =>
    update(id, () => ({
      status: "In Progress",
      events: [event("resumed", "Work resumed after rework request.")],
    }));

  // POST /api/field-worker/tasks/:id/progress/
  const addProgress = (id, { type, note, photos }) =>
    update(id, (t) => ({
      progress: [...t.progress, { date: now(), type, note, photos }],
      events: [
        event(
          "progress",
          `${note}${photos.length ? ` (${photos.length} photo${photos.length > 1 ? "s" : ""})` : ""}`,
        ),
      ],
    }));

  const saveDraft = (id, draft) => setDrafts((all) => ({ ...all, [id]: draft }));
  const getDraft = (id) => drafts[id] ?? emptyDraft();

  // POST /api/field-worker/tasks/:id/submit-resolution/  — adds a new submission; earlier ones stay in history.
  // This does NOT resolve the grievance: the officer must verify, then the citizen must confirm.
  function submitResolution(id, before) {
    const draft = getDraft(id);
    update(id, (t) => {
      const number = t.submissions.length + 1;
      return {
        status: "Submitted for Verification",
        submissions: [
          ...t.submissions,
          {
            id: `S${number}`,
            date: now(),
            beforePhotos: before,
            afterPhotos: draft.afterPhotos,
            workPerformed: draft.workPerformed,
            resolution: draft.resolution,
            materials: draft.materials,
            completionDate: draft.completionDate,
            remarks: draft.remarks,
            outcome: "pending",
          },
        ],
        events: [
          event(
            "submitted",
            `${number > 1 ? "Revised resolution" : "Resolution"} submitted for officer verification (submission ${number}).`,
          ),
          {
            date: now(),
            actor: "System",
            type: "notified",
            note: "Officer notified to verify the evidence (simulated).",
          },
        ],
      };
    });
    setDrafts((all) => ({ ...all, [id]: undefined }));
  }

  const markRead = (id) =>
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
  const markAllRead = () => setNotifications((list) => list.map((n) => ({ ...n, read: true })));

  const value = {
    profile: WORKER_PROFILE,
    tasks,
    getTask: (id) => tasks.find((t) => t.id === id),
    accept,
    decline,
    start,
    resume,
    addProgress,
    getDraft,
    saveDraft,
    submitResolution,
    notifications,
    markRead,
    markAllRead,
    unreadCount: notifications.filter((n) => !n.read).length,
  };
  return <FieldWorkerContext.Provider value={value}>{children}</FieldWorkerContext.Provider>;
}

export const useFieldWorker = () => useContext(FieldWorkerContext);
