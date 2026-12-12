import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import {
  WorkerFeedback,
  WorkerPhotoList,
  WorkerPhotoUpload,
  WorkerWriteFeedback,
} from "@/components/fieldworker/FieldWorkerLive";
import { assignmentPath, taskRoute, useWorkerQuery, useWorkerWrite } from "@/lib/fieldWorkerApi";

export const Route = createFileRoute("/field-worker/tasks/$id_/submit-resolution")({
  head: () => ({
    meta: [
      { title: "Submit resolution — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SubmitResolution,
});

function SubmitResolution() {
  const { id } = Route.useParams();
  return <Submission key={id} reference={id} />;
}

function Submission({ reference }) {
  const task = useWorkerQuery(assignmentPath(reference));
  const write = useWorkerWrite();
  if (write.data?.status === "submitted")
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6">
        <Panel title="Submitted for verification">
          <div className="space-y-4 p-6">
            <CheckCircle2 aria-hidden="true" className="h-8 w-8" />
            <p role="status">
              The Officer received your completion notes and selected photos for review.
            </p>
            <Button to="/field-worker/tasks">Back to assigned tasks</Button>
          </div>
        </Panel>
      </div>
    );
  return (
    <>
      <Link
        to={taskRoute}
        params={{ id: reference }}
        className="text-sm underline underline-offset-4"
      >
        Back to task
      </Link>
      <PortalHeading eyebrow="Field Worker" title="Submit Resolution">
        Select saved before and after photos and include a completion note for the Officer.
      </PortalHeading>
      <WorkerFeedback query={task} label="assignment" />
      {task.isSuccess &&
        (task.data.status === "in_progress" ? (
          <CompletionEditor reference={reference} title={task.data.title} write={write} />
        ) : (
          <p className="text-sm text-muted-foreground">Start work before submitting completion.</p>
        ))}
      <WorkerWriteFeedback write={write} />
    </>
  );
}

function CompletionEditor({ reference, title, write }) {
  const query = useWorkerQuery(assignmentPath(reference, "evidence/"), { mode: "all" });
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState([]);
  const [review, setReview] = useState(false);
  const [validation, setValidation] = useState("");
  const before = query.isSuccess ? query.data.filter((photo) => photo.stage === "before") : [];
  const after = query.isSuccess ? query.data.filter((photo) => photo.stage === "after") : [];
  const chosen = (rows) =>
    rows.filter((row) => selected.includes(row.reference)).map((row) => row.reference);
  const beforePhotos = chosen(before);
  const afterPhotos = chosen(after);
  const ready = note.trim() && beforePhotos.length && afterPhotos.length;
  const toggle = (photo) =>
    setSelected((rows) =>
      rows.includes(photo) ? rows.filter((row) => row !== photo) : [...rows, photo],
    );

  return (
    <div className="space-y-6">
      <Panel title={review ? "Review submission" : title}>
        <div className="space-y-5 p-5">
          <WorkerFeedback query={query} label="work evidence" />
          {query.isSuccess &&
            (review ? (
              <>
                <p>
                  {beforePhotos.length} before and {afterPhotos.length} after photos selected.
                </p>
                <p className="whitespace-pre-wrap break-words text-sm">{note.trim()}</p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    disabled={write.isPending}
                    onClick={() => setReview(false)}
                  >
                    Edit submission
                  </Button>
                  <Button
                    disabled={!ready || write.isPending}
                    onClick={() =>
                      void write.send(assignmentPath(reference, "submit/"), {
                        note: note.trim(),
                        before_photos: beforePhotos,
                        after_photos: afterPhotos,
                      })
                    }
                  >
                    Submit for verification
                  </Button>
                </div>
              </>
            ) : (
              <form
                className="space-y-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!ready) {
                    setValidation(
                      "Select at least one saved before and after photo and enter a completion note.",
                    );
                    return;
                  }
                  setValidation("");
                  setReview(true);
                }}
              >
                <WorkerPhotoList
                  reference={reference}
                  stage="before"
                  photos={before}
                  selected={selected}
                  onToggle={toggle}
                />
                <WorkerPhotoList
                  reference={reference}
                  stage="after"
                  photos={after}
                  selected={selected}
                  onToggle={toggle}
                />
                <WorkerPhotoUpload reference={reference} stage="after" count={after.length} />
                <TextField
                  as="textarea"
                  id="completion-note"
                  label="Completion notes"
                  rows={5}
                  maxLength={2000}
                  required
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                {validation && (
                  <p role="alert" className="text-sm text-destructive">
                    {validation}
                  </p>
                )}
                <Button type="submit">Review submission</Button>
              </form>
            ))}
        </div>
      </Panel>
    </div>
  );
}
