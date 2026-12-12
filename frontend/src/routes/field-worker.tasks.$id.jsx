import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import {
  WorkerFeedback,
  WorkerPhotoList,
  WorkerPhotoUpload,
  WorkerWriteFeedback,
} from "@/components/fieldworker/FieldWorkerLive";
import { formatDateTime } from "@/data/citizenPortal";
import {
  assignmentPath,
  useWorkerQuery,
  useWorkerWrite,
  workerLocation,
  workerStatus,
} from "@/lib/fieldWorkerApi";

export const Route = createFileRoute("/field-worker/tasks/$id")({
  head: () => ({
    meta: [
      { title: "Task Details — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TaskDetail,
});

function TaskDetail() {
  const { id } = Route.useParams();
  return <Assignment key={id} reference={id} />;
}

function Assignment({ reference }) {
  const query = useWorkerQuery(assignmentPath(reference));
  const write = useWorkerWrite();
  const [success, setSuccess] = useState("");
  const task = query.isSuccess ? query.data : null;
  const offered = task?.status === "offered";
  const accepted = task?.status === "accepted";
  const working = task?.status === "in_progress";
  const photos = useWorkerQuery(assignmentPath(reference, "evidence/"), {
    mode: "all",
    enabled: accepted || working,
  });
  const before = photos.isSuccess ? photos.data.filter((photo) => photo.stage === "before") : [];
  const after = photos.isSuccess ? photos.data.filter((photo) => photo.stage === "after") : [];
  const act = async (action, body, message) => {
    setSuccess("");
    const saved = await write.send(assignmentPath(reference, action), body);
    if (saved) setSuccess(message);
    return saved;
  };

  return (
    <>
      <Link to="/field-worker/tasks" className="text-sm underline underline-offset-4">
        Back to assigned tasks
      </Link>
      {write.data?.status === "declined" ? (
        <Panel title="Assignment declined">
          <p role="status" className="p-5">
            Your reason was sent to the responsible Officer.
          </p>
        </Panel>
      ) : (
        <>
          <WorkerFeedback query={query} label="assignment" />
          {task && (
            <>
              <PortalHeading eyebrow="Assigned tasks" title={task.title}>
                <span className="break-all font-mono text-sm">{task.reference}</span>
              </PortalHeading>
              <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="space-y-6">
                  <Panel title="Grievance details">
                    <div className="space-y-4 p-5">
                      <p>
                        {offered
                          ? "Full grievance details are available after acceptance."
                          : task.description}
                      </p>
                      <dl className="space-y-2 text-sm">
                        <div>
                          <dt className="eyebrow">Category</dt>
                          <dd>Category #{task.category}</dd>
                        </div>
                        <div>
                          <dt className="eyebrow">Location</dt>
                          <dd>
                            {offered ? "Available after acceptance" : workerLocation(task)}
                            {!offered &&
                              task.location?.latitude != null &&
                              task.location?.longitude != null && (
                                <span className="block text-muted-foreground">
                                  {task.location.latitude}, {task.location.longitude}
                                </span>
                              )}
                          </dd>
                        </div>
                        <div>
                          <dt className="eyebrow">Service area</dt>
                          <dd>#{task.service_area}</dd>
                        </div>
                      </dl>
                    </div>
                  </Panel>
                  {(accepted || working) && (
                    <Panel title="Private work evidence">
                      <div className="space-y-5 p-5">
                        <WorkerFeedback query={photos} label="work evidence" />
                        {photos.isSuccess && (
                          <>
                            <WorkerPhotoList reference={reference} stage="before" photos={before} />
                            {accepted && (
                              <WorkerPhotoUpload
                                reference={reference}
                                stage="before"
                                count={before.length}
                              />
                            )}
                            {working && (
                              <>
                                <WorkerPhotoList
                                  reference={reference}
                                  stage="after"
                                  photos={after}
                                />
                                <WorkerPhotoUpload
                                  reference={reference}
                                  stage="after"
                                  count={after.length}
                                />
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </Panel>
                  )}
                  {working && (
                    <Panel title="Progress">
                      <div className="p-5">
                        <WorkerNote
                          id="note"
                          label="Progress note"
                          maxLength={2000}
                          actionLabel="Save progress"
                          busy={write.isPending}
                          onSave={(note) => act("progress/", { note }, "Progress update saved.")}
                        />
                      </div>
                    </Panel>
                  )}
                </div>
                <Panel title="Assignment status">
                  <div className="space-y-4 p-5">
                    <StatusBadge status={workerStatus(task.status)} />
                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="eyebrow">Offered</dt>
                        <dd>{formatDateTime(task.offered_at)}</dd>
                      </div>
                      {task.accepted_at && (
                        <div>
                          <dt className="eyebrow">Accepted</dt>
                          <dd>{formatDateTime(task.accepted_at)}</dd>
                        </div>
                      )}
                      {task.started_at && (
                        <div>
                          <dt className="eyebrow">Started</dt>
                          <dd>{formatDateTime(task.started_at)}</dd>
                        </div>
                      )}
                    </dl>
                    <p className="text-sm text-muted-foreground">
                      No deadline is supplied for this assignment.
                    </p>
                    {offered && (
                      <>
                        <Button
                          disabled={write.isPending}
                          onClick={() => void act("accept/", {}, "Assignment accepted.")}
                        >
                          Accept assignment
                        </Button>
                        <WorkerNote
                          id="reason"
                          label="Decline reason"
                          maxLength={1000}
                          actionLabel="Decline assignment"
                          busy={write.isPending}
                          onSave={(reason) => act("decline/", { reason })}
                        />
                      </>
                    )}
                    {accepted && (
                      <>
                        {!before.length && (
                          <p className="text-sm">Upload at least one before photo to start work.</p>
                        )}
                        <Button
                          disabled={!before.length || write.isPending}
                          onClick={() => void act("start/", {}, "Work started.")}
                        >
                          Start work
                        </Button>
                      </>
                    )}
                    {working && (
                      <Button
                        to="/field-worker/tasks/$id/submit-resolution"
                        params={{ id: reference }}
                      >
                        Submit resolution
                      </Button>
                    )}
                    <WorkerWriteFeedback write={write} success={success} />
                  </div>
                </Panel>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

function WorkerNote({ id, label, maxLength, actionLabel, busy, onSave }) {
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        const field = form.elements.namedItem(id);
        const value = field.value.trim();
        if (!value) {
          field.setCustomValidity(`Enter a ${label.toLowerCase()}.`);
          field.reportValidity();
          return;
        }
        void onSave(value).then((saved) => {
          if (saved) form.reset();
        });
      }}
    >
      <TextField
        as="textarea"
        id={id}
        label={label}
        rows={3}
        required
        maxLength={maxLength}
        onInput={(event) => event.currentTarget.setCustomValidity("")}
      />
      <Button type="submit" variant="secondary" disabled={busy}>
        {actionLabel}
      </Button>
    </form>
  );
}
