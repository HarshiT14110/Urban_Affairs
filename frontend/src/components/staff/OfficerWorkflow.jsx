import { useState } from "react";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { PrivateAttachment } from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import {
  OfficerActionFeedback,
  OfficerFeedback,
  OfficerFieldError,
} from "@/components/staff/OfficerOperationsUI";
import { formatDateTime } from "@/data/citizenPortal";
import {
  assignmentMode,
  casePath,
  eventLabel,
  evidencePath,
  useOfficerQuery,
  useOfficerWrite,
} from "@/lib/officerApi";

const date = (value) => (value ? formatDateTime(value) : "—");
const field = (form, name) => String(form.get(name) ?? "").trim();
const clearValidity = (event) => event.target.setCustomValidity("");

function requiredText(form, name, message) {
  const input = form.elements.namedItem(name);
  const value = input.value.trim();
  if (!value) {
    input.setCustomValidity(message);
    input.reportValidity();
  }
  return value;
}

export function OfficerIntake({ grievance }) {
  const { reference, status } = grievance;
  const eligible = ["intake_queued", "intake_reviewed"].includes(status);
  const options = useOfficerQuery(casePath(reference, "rejection-options/"), {
    mode: "all",
    enabled: eligible,
  });
  const write = useOfficerWrite();
  const [rejecting, setRejecting] = useState(false);
  if (!eligible && !write.isSuccess) return null;
  const accepted = write.variables?.path === casePath(reference, "intake-review/");
  return (
    <Panel title="Review and validation">
      <div className="space-y-4 p-5">
        <OfficerActionFeedback
          write={write}
          success={accepted ? "Grievance accepted for processing." : "Grievance rejected."}
        />
        {eligible && (
          <>
            {status === "intake_queued" && (
              <Button
                disabled={write.isPending}
                onClick={() => write.submit(casePath(reference, "intake-review/"), {})}
              >
                Accept for processing
              </Button>
            )}
            <OfficerFeedback query={options} label="rejection options" />
            {options.isSuccess &&
              (options.data.length ? (
                rejecting ? (
                  <form
                    className="space-y-3 border-t border-border pt-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      const rule = field(data, "rejection_rule");
                      const explanation = requiredText(
                        event.currentTarget,
                        "explanation",
                        "Enter a rejection explanation.",
                      );
                      if (rule && explanation)
                        write.submit(casePath(reference, "intake-rejection/"), {
                          rejection_rule: Number(rule),
                          explanation,
                        });
                    }}
                  >
                    <TextField
                      as="select"
                      id="rejection_rule"
                      label="Rejection rule"
                      required
                      defaultValue=""
                    >
                      <option value="">Choose an eligible rule</option>
                      {options.data.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </TextField>
                    <OfficerFieldError write={write} name="rejection_rule" />
                    <TextField
                      as="textarea"
                      rows={3}
                      id="explanation"
                      label="Rejection explanation"
                      required
                      maxLength={1000}
                      onInput={clearValidity}
                    />
                    <OfficerFieldError write={write} name="explanation" />
                    <Button type="submit" disabled={write.isPending}>
                      Reject grievance
                    </Button>
                  </form>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={write.isPending}
                    className="ml-2"
                    onClick={() => setRejecting(true)}
                  >
                    Reject intake
                  </Button>
                )
              ) : (
                <p className="text-sm text-muted-foreground">
                  No eligible rejection rules are configured for this stage.
                </p>
              ))}
          </>
        )}
      </div>
    </Panel>
  );
}

function AssignmentForm({ grievance, mode, write }) {
  const { reference, fieldwork_anchor: anchor } = grievance;
  const workers = useOfficerQuery(
    `officer/grievances/${encodeURIComponent(reference)}/eligible-field-workers/`,
    { mode: "all" },
  );
  return (
    <form
      className="space-y-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const worker = field(data, "worker_id");
        const reason =
          mode === "reassign"
            ? requiredText(
                event.currentTarget,
                "reassignment-reason",
                "Enter a reassignment reason.",
              )
            : "";
        if (!worker || (mode === "reassign" && !reason)) return;
        const body = { worker_id: Number(worker) };
        if (mode === "reassign") Object.assign(body, { expected_assignment: anchor, reason });
        write.submit(
          casePath(reference, mode === "reassign" ? "assignments/reassign/" : "assignments/"),
          body,
        );
      }}
    >
      <OfficerFeedback query={workers} label="eligible Field Workers" />
      {workers.isSuccess &&
        (workers.data.length ? (
          <>
            <TextField
              as="select"
              id="worker_id"
              label="Eligible Field Worker"
              required
              defaultValue=""
            >
              <option value="">Choose a Field Worker</option>
              {workers.data.map((worker) => (
                <option key={worker.id} value={worker.id}>
                  {[worker.first_name, worker.last_name].filter(Boolean).join(" ") ||
                    `Field Worker #${worker.id}`}{" "}
                  · #{worker.id}
                </option>
              ))}
            </TextField>
            <OfficerFieldError write={write} name="worker_id" />
            {mode === "reassign" && (
              <>
                <TextField
                  as="textarea"
                  id="reassignment-reason"
                  label="Reassignment reason"
                  rows={3}
                  required
                  maxLength={1000}
                  onInput={clearValidity}
                />
                <OfficerFieldError write={write} name="reason" />
              </>
            )}
            <Button type="submit" disabled={write.isPending}>
              {mode === "reassign" ? "Reassign Field Worker" : "Assign Field Worker"}
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No Field Workers are currently eligible for this grievance.
          </p>
        ))}
    </form>
  );
}

export function OfficerAssignment({ grievance, department }) {
  const attempts = useOfficerQuery(casePath(grievance.reference, "assignments/"), { mode: "all" });
  const write = useOfficerWrite();
  const eligible = attempts.isSuccess ? assignmentMode(grievance, attempts.data.at(-1)) : null;
  return (
    <Panel title="Assignment and SLA">
      <div className="space-y-4 p-5">
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <Fact label="Department">{department}</Fact>
          {grievance.sla ? (
            <>
              <Fact label="Response deadline">{date(grievance.sla.response_due_at)}</Fact>
              <Fact label="Resolution deadline">{date(grievance.sla.resolution_due_at)}</Fact>
            </>
          ) : (
            <Fact label="SLA policy">
              {grievance.sla_review_required
                ? "Unconfigured · Administrator review"
                : "No deadlines recorded"}
            </Fact>
          )}
        </dl>
        <OfficerFeedback query={attempts} label="assignment history" />
        <OfficerActionFeedback write={write} success="Assignment offered." />
        {attempts.isSuccess &&
          (attempts.data.length ? (
            <ol
              aria-label="Assignment history"
              className="divide-y divide-border border-y border-border text-sm"
            >
              {[...attempts.data].reverse().map((attempt) => (
                <li key={attempt.reference} className="space-y-1 py-3">
                  <p className="font-semibold">
                    {eventLabel(attempt.status)} ·{" "}
                    {attempt.worker_name || `Field Worker #${attempt.worker}`}
                  </p>
                  <p className="break-all font-mono text-xs text-muted-foreground">
                    {attempt.reference}
                  </p>
                  <p>
                    Offered {date(attempt.offered_at)}
                    {attempt.ended_at && ` · Ended ${date(attempt.ended_at)}`}
                  </p>
                  {attempt.previous && (
                    <p className="break-all text-xs">Previous attempt {attempt.previous}</p>
                  )}
                  {attempt.completion && (
                    <details className="space-y-2">
                      <summary className="cursor-pointer font-semibold">
                        Submitted {date(attempt.completion.submitted_at)}
                      </summary>
                      <p className="whitespace-pre-wrap">{attempt.completion.note}</p>
                      {attempt.completion.photos.map((photo, index) => (
                        <a
                          key={photo.reference}
                          className="mr-3 underline underline-offset-4"
                          href={evidencePath(photo.reference)}
                        >
                          Download {photo.stage} photo {index + 1}
                        </a>
                      ))}
                    </details>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">
              No assignment attempts are available in this department.
            </p>
          ))}
        {eligible && (
          <AssignmentForm
            key={grievance.fieldwork_anchor ?? "initial"}
            grievance={grievance}
            mode={eligible}
            write={write}
          />
        )}
      </div>
    </Panel>
  );
}

const checklistFields = [
  ["notes_reviewed", "I reviewed the completion notes"],
  ["evidence_reviewed", "I reviewed the before and after evidence"],
  ["addresses_grievance", "The work addresses the grievance"],
];

function CompletionForm({ reference, completion, attachments, active }) {
  const [correction, setCorrection] = useState(false);
  const write = useOfficerWrite();
  return (
    <div className="space-y-4">
      <OfficerActionFeedback
        write={write}
        success={
          correction
            ? "Correction requested. The grievance returned to assignment triage."
            : "Completion approved and sent to the Citizen for confirmation."
        }
      />
      <p className="text-xs text-muted-foreground">Submitted {date(completion.submitted_at)}</p>
      <p className="whitespace-pre-wrap text-sm">{completion.note}</p>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!active) return;
          const data = new FormData(event.currentTarget);
          const expected_completion = completion.id;
          if (correction) {
            const reason = requiredText(
              event.currentTarget,
              "reason",
              "Enter a correction reason.",
            );
            if (reason)
              write.submit(casePath(reference, "assignments/request-correction/"), {
                expected_completion,
                reason,
              });
            return;
          }
          const summary = requiredText(
            event.currentTarget,
            "summary",
            "Enter a resolution summary.",
          );
          const checklist = Object.fromEntries(
            checklistFields.map(([name]) => [name, data.has(name)]),
          );
          if (!summary || !Object.values(checklist).every(Boolean)) return;
          write.submit(casePath(reference, "verification/approve/"), {
            expected_completion,
            summary,
            checklist,
            photo_refs: data.getAll("photo_refs"),
          });
        }}
      >
        {active && !correction && completion.photos.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Selected photos will be shared with the Citizen. Check each image for private details
            before selecting it.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {completion.photos.map((photo, index) => (
            <div key={photo.reference} className="space-y-2 rounded-sm border border-border p-3">
              <PrivateAttachment
                path={evidencePath(photo.reference)}
                mediaType={
                  attachments.find((item) => item.reference === photo.reference)?.media_type
                }
                label={`View ${photo.stage} photo ${index + 1}`}
              />
              {active && !correction && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="photo_refs" value={photo.reference} />
                  Share {photo.stage} photo {index + 1}
                </label>
              )}
            </div>
          ))}
        </div>
        {active && (
          <>
            {correction ? (
              <>
                <TextField
                  as="textarea"
                  id="reason"
                  label="Correction reason"
                  rows={3}
                  required
                  maxLength={1000}
                  onInput={clearValidity}
                />
                <OfficerFieldError write={write} name="reason" />
              </>
            ) : (
              <>
                <fieldset className="space-y-2">
                  <legend className="eyebrow mb-2">Verification checklist</legend>
                  {checklistFields.map(([name, label]) => (
                    <label className="flex items-center gap-2 text-sm" key={name}>
                      <input type="checkbox" required name={name} />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <OfficerFieldError write={write} name="checklist" />
                <OfficerFieldError write={write} name="photo_refs" />
                <TextField
                  as="textarea"
                  id="summary"
                  label="Citizen-visible resolution summary"
                  rows={3}
                  required
                  maxLength={2000}
                  onInput={clearValidity}
                />
                <OfficerFieldError write={write} name="summary" />
              </>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={write.isPending}>
                {correction ? "Send correction request" : "Approve completion"}
              </Button>
              <Button
                variant="secondary"
                disabled={write.isPending}
                onClick={() => {
                  write.reset();
                  setCorrection(!correction);
                }}
              >
                {correction ? "Back to approval" : "Request correction"}
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

export function OfficerVerification({ grievance }) {
  const { reference } = grievance;
  const verification = useOfficerQuery(casePath(reference, "verification/"));
  const metadata = useOfficerQuery(casePath(reference, "evidence/"), { mode: "all" });
  const result = verification.isSuccess ? verification.data : null;
  return (
    <Panel title="Resolution evidence">
      <OfficerFeedback query={verification} label="completion and verification" />
      {result && (
        <div className="space-y-4 p-5">
          {result.completion ? (
            <>
              <OfficerFeedback query={metadata} label="completion evidence metadata" />
              <CompletionForm
                key={result.completion.id}
                reference={reference}
                completion={result.completion}
                attachments={metadata.isSuccess ? metadata.data : []}
                active={
                  metadata.isSuccess &&
                  grievance.status === "awaiting_verification" &&
                  !result.verification
                }
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No current completion is available in this department.
            </p>
          )}
          {result.verification && (
            <div className="space-y-2 border-l-4 border-charcoal bg-sage/30 p-4 text-sm">
              <p className="font-semibold">
                Verification {eventLabel(result.verification.outcome).toLowerCase()} ·{" "}
                {date(result.verification.decided_at)}
              </p>
              {result.verification.summary && <p>{result.verification.summary}</p>}
              {result.verification.correction_reason && (
                <p>{result.verification.correction_reason}</p>
              )}
              {result.response && (
                <p>
                  Citizen response: {eventLabel(result.response.outcome)} ·{" "}
                  {date(result.response.decided_at)}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

export function Fact({ label, children }) {
  return (
    <div>
      <dt className="eyebrow text-[0.7rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
