import { useState } from "react";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { DemoNote } from "@/components/portal/PortalUI";
import { ResolutionEvidence } from "@/components/portal/ResolutionReview";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import {
  DEPARTMENTS,
  ESCALATION_AUTHORITIES,
  ESCALATION_REASONS,
  LOCALITIES,
  OFFICERS,
  PRIORITIES,
  WORKERS,
  departmentForCategory,
  personName,
} from "@/data/staffPortal";
import { PORTAL_CATEGORIES, formatDateTime } from "@/data/citizenPortal";

// Forms for staff workflow actions. Each calls a StaffPortalContext action (in-memory demo).

// Admin: approve (confirm category, priority, department) or reject with a required reason
export function ReviewDecision({ grievance }) {
  const { approve, reject } = useStaffPortal();
  const [mode, setMode] = useState("choose"); // choose | approve | reject | confirmReject
  const [category, setCategory] = useState(grievance.category);
  const [priority, setPriority] = useState(grievance.systemPriority || "Medium");
  const [department, setDepartment] = useState(
    grievance.department || departmentForCategory(grievance.category),
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  if (mode === "choose") {
    return (
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => setMode("approve")}>Approve Grievance</Button>
        <Button variant="secondary" onClick={() => setMode("reject")}>
          Reject Grievance
        </Button>
      </div>
    );
  }
  if (mode === "approve") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          approve(grievance.id, { category, priority, department });
        }}
        className="space-y-4"
      >
        <p className="text-sm text-charcoal/80">
          Confirm the report is valid and check the classification before it moves to assignment.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="approve-category"
            label="Category"
            as="select"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setDepartment(departmentForCategory(e.target.value));
            }}
          >
            {PORTAL_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </TextField>
          <TextField
            id="approve-priority"
            label="Priority"
            as="select"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </TextField>
          <TextField
            id="approve-department"
            label="Department"
            as="select"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </TextField>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit">Confirm approval</Button>
          <Button variant="secondary" onClick={() => setMode("choose")}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  if (mode === "reject") {
    return (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length < 10)
            return setError(
              "Enter a rejection reason of at least 10 characters. The citizen will see it.",
            );
          setMode("confirmReject");
        }}
        className="space-y-4"
      >
        <TextField
          id="reject-reason"
          label="Rejection reason"
          as="textarea"
          rows={3}
          value={reason}
          error={error}
          hint="Shown to the citizen in their notification."
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit">Continue</Button>
          <Button variant="secondary" onClick={() => setMode("choose")}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div
      className="space-y-4 border-l-4 border-destructive bg-rose/40 p-4"
      role="alertdialog"
      aria-labelledby="confirm-reject"
    >
      <p id="confirm-reject" className="font-semibold">
        Reject {grievance.id}? This cannot be undone from this screen.
      </p>
      <p className="text-sm">Reason: {reason.trim()}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => reject(grievance.id, reason.trim())}>Yes, reject grievance</Button>
        <Button variant="secondary" onClick={() => setMode("reject")}>
          Go back
        </Button>
      </div>
    </div>
  );
}

// Admin: assign or reassign department, officer and worker. Officer: reassign the worker only.
export function AssignmentForm({ grievance, onDone, workerOnly = false }) {
  const { assign } = useStaffPortal();
  const [values, setValues] = useState({
    department: grievance.department || departmentForCategory(grievance.category),
    officerId: grievance.officerId ?? "",
    workerId: grievance.workerId ?? "",
    area: grievance.locality,
    date: "",
    notes: "",
  });
  const [errors, setErrors] = useState({});
  const set = (field, value) => {
    setValues((v) => ({
      ...v,
      [field]: value,
      ...(field === "department" ? { officerId: "", workerId: "" } : {}),
    }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const officers = OFFICERS.filter((o) => o.department === values.department);
  const workers = WORKERS.filter((w) => w.department === values.department);
  const reassign = Boolean(grievance.officerId);

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!values.officerId) found.officerId = "Choose an officer.";
    if (!values.workerId) found.workerId = "Choose a field worker.";
    if (reassign && values.notes.trim().length < 5)
      found.notes = "Add a note explaining the reassignment.";
    if (Object.keys(found).length) return setErrors(found);
    assign(grievance.id, { ...values, notes: values.notes.trim() });
    onDone?.();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="assign-department"
          label="Department"
          as="select"
          value={values.department}
          disabled={workerOnly}
          onChange={(e) => set("department", e.target.value)}
        >
          {DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </TextField>
        <TextField
          id="assign-officer"
          label="Officer"
          as="select"
          value={values.officerId}
          error={errors.officerId}
          disabled={workerOnly}
          onChange={(e) => set("officerId", e.target.value)}
        >
          <option value="">Choose an officer</option>
          {officers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.areas.join(", ")}
            </option>
          ))}
        </TextField>
        <TextField
          id="assign-worker"
          label="Field worker"
          as="select"
          value={values.workerId}
          error={errors.workerId}
          onChange={(e) => set("workerId", e.target.value)}
        >
          <option value="">Choose a field worker</option>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} · {w.area}
            </option>
          ))}
        </TextField>
        <TextField
          id="assign-area"
          label="Area / locality"
          as="select"
          value={values.area}
          disabled={workerOnly}
          onChange={(e) => set("area", e.target.value)}
        >
          {LOCALITIES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </TextField>
        {!reassign && (
          <TextField
            id="assign-date"
            label="Assignment date"
            type="datetime-local"
            value={values.date}
            hint="Leave empty to use the current time. The SLA starts here."
            onChange={(e) => set("date", e.target.value)}
          />
        )}
      </div>
      <TextField
        id="assign-notes"
        label={reassign ? "Reason for reassignment" : "Assignment notes (optional)"}
        as="textarea"
        rows={2}
        value={values.notes}
        error={errors.notes}
        onChange={(e) => set("notes", e.target.value)}
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit">{reassign ? "Reassign grievance" : "Assign grievance"}</Button>
        {onDone && (
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

// Admin: escalate a grievance to a higher authority
export function EscalationForm({ grievance, onDone }) {
  const { escalate } = useStaffPortal();
  const [values, setValues] = useState({ reason: "", remarks: "", to: ESCALATION_AUTHORITIES[0] });
  const [errors, setErrors] = useState({});
  const [confirming, setConfirming] = useState(false);
  const set = (field) => (e) => {
    setValues({ ...values, [field]: e.target.value });
    setErrors({ ...errors, [field]: undefined });
  };

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!values.reason) found.reason = "Choose an escalation reason.";
    if (values.remarks.trim().length < 10) found.remarks = "Add remarks of at least 10 characters.";
    if (Object.keys(found).length) return setErrors(found);
    setConfirming(true);
  }

  if (confirming) {
    return (
      <div
        className="space-y-4 border-l-4 border-charcoal bg-chartreuse/40 p-4"
        role="alertdialog"
        aria-labelledby="confirm-escalation"
      >
        <p id="confirm-escalation" className="font-semibold">
          Escalate {grievance.id} to {values.to}?
        </p>
        <p className="text-sm">
          {values.reason} — {values.remarks.trim()}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            onClick={() => {
              escalate(grievance.id, { ...values, remarks: values.remarks.trim() });
              onDone?.();
            }}
          >
            Confirm escalation
          </Button>
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            Go back
          </Button>
        </div>
        <DemoNote>No message is actually sent to the authority.</DemoNote>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField
        id="escalation-reason"
        label="Escalation reason"
        as="select"
        value={values.reason}
        error={errors.reason}
        onChange={set("reason")}
      >
        <option value="">Choose a reason</option>
        {ESCALATION_REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </TextField>
      <TextField
        id="escalation-to"
        label="Escalate to"
        as="select"
        value={values.to}
        onChange={set("to")}
      >
        {ESCALATION_AUTHORITIES.map((a) => (
          <option key={a}>{a}</option>
        ))}
      </TextField>
      <TextField
        id="escalation-remarks"
        label="Remarks"
        as="textarea"
        rows={3}
        value={values.remarks}
        error={errors.remarks}
        onChange={set("remarks")}
      />
      <Button type="submit">Escalate grievance</Button>
    </form>
  );
}

// Officer: review the field worker's evidence, approve it or send it back for rework
export function EvidenceReview({ grievance }) {
  const { approveEvidence, requestRework } = useStaffPortal();
  const [reworking, setReworking] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow text-muted-foreground">Original description</p>
        <p className="mt-1">{grievance.description}</p>
      </div>
      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="eyebrow text-muted-foreground">Field worker</dt>
          <dd className="mt-1">{personName(grievance.workerId)}</dd>
        </div>
        <div>
          <dt className="eyebrow text-muted-foreground">Submitted</dt>
          <dd className="mt-1">{formatDateTime(grievance.resolution.date)}</dd>
        </div>
        <div>
          <dt className="eyebrow text-muted-foreground">Location</dt>
          <dd className="mt-1">
            {grievance.address}, {grievance.locality}
          </dd>
        </div>
      </dl>
      <ResolutionEvidence resolution={grievance.resolution} />
      {reworking ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (remarks.trim().length < 10)
              return setError("Explain what needs to be redone (at least 10 characters).");
            requestRework(grievance.id, remarks.trim());
          }}
          className="space-y-3 border-t border-border pt-4"
        >
          <TextField
            id="rework-remarks"
            label="Rework remarks"
            as="textarea"
            rows={3}
            value={remarks}
            error={error}
            onChange={(e) => {
              setRemarks(e.target.value);
              setError("");
            }}
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="submit">Send back for rework</Button>
            <Button variant="secondary" onClick={() => setReworking(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => approveEvidence(grievance.id)}>Approve Evidence</Button>
          <Button variant="secondary" onClick={() => setReworking(true)}>
            Request Rework
          </Button>
        </div>
      )}
      <DemoNote>
        Approving sends a simulated verification request to the citizen. The grievance closes only
        after the citizen confirms.
      </DemoNote>
    </div>
  );
}
