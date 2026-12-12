import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/common/Button";
import { FieldMessage, inputClass } from "@/components/forms/TextField";
import { PrivateAttachment } from "@/components/portal/CitizenApiUI";
import { formatDateTime } from "@/data/citizenPortal";
import { citizenKey, fieldError, grievancePath, resolutionResponse } from "@/lib/citizenApi";

// Citizen verification step: shown once the field worker's evidence is approved by the officer.
// Closure only happens when the citizen confirms here.
export function ResolutionReview({ reference, resolution }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [mode, setMode] = useState("review"); // review | reopen
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const decision = useMutation({
    mutationFn: (reason) => resolutionResponse(reference, resolution.reference, reason),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: citizenKey(user.id),
        predicate: ({ queryKey }) =>
          queryKey[2]?.startsWith("grievances/") || queryKey[2] === "notifications/",
      }),
    onError: (failure) =>
      setError(fieldError(failure.data) || "Could not save your response. Try again."),
  });

  function submitReopen(event) {
    event.preventDefault();
    if (!remarks.trim()) return setError("Please describe what is still wrong.");
    setError("");
    decision.mutate(remarks.trim());
  }

  return (
    <section
      className="rounded-sm border-2 border-charcoal bg-card"
      aria-labelledby="verify-heading"
    >
      <div className="border-b border-border bg-periwinkle/50 px-5 py-4">
        <p className="eyebrow">Verification requested</p>
        <h2 id="verify-heading" className="mt-1 text-2xl">
          Has this issue been fixed?
        </h2>
      </div>
      <div className="space-y-5 p-5">
        <CitizenResolutionEvidence reference={reference} resolution={resolution} />
        {mode === "review" ? (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              disabled={decision.isPending || decision.isSuccess}
              onClick={() => {
                setError("");
                decision.mutate(undefined);
              }}
            >
              Confirm Resolution
            </Button>
            <Button
              variant="secondary"
              disabled={decision.isPending || decision.isSuccess}
              onClick={() => {
                setError("");
                setMode("reopen");
              }}
            >
              Issue Not Fixed
            </Button>
          </div>
        ) : (
          <form
            onSubmit={submitReopen}
            noValidate
            className="space-y-3 border-t border-border pt-5"
          >
            <label htmlFor="reopen-remarks" className="eyebrow block text-charcoal/80">
              What is still wrong?
            </label>
            <textarea
              id="reopen-remarks"
              rows={4}
              maxLength={1000}
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                setError("");
              }}
              aria-invalid={Boolean(error)}
              className={inputClass(error)}
              placeholder="e.g. The bin was cleared once but garbage has piled up again since Monday."
            />
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button type="submit" disabled={decision.isPending || decision.isSuccess}>
                Submit reopening request
              </Button>
              <Button
                variant="secondary"
                disabled={decision.isPending}
                onClick={() => {
                  setMode("review");
                  setError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
        {error && (
          <div role="alert">
            <FieldMessage id="reopen-remarks" error={error} />
          </div>
        )}
        {decision.isPending && <p role="status">Saving your response…</p>}
      </div>
    </section>
  );
}

export function CitizenResolutionEvidence({ reference, resolution }) {
  return (
    <div className="space-y-4">
      <p className="eyebrow text-muted-foreground">
        Officer verification · {formatDateTime(resolution.verified_at)}
      </p>
      <p>{resolution.summary}</p>
      {resolution.response?.outcome === "rejected" && (
        <p className="text-sm text-muted-foreground">You rejected this resolution.</p>
      )}
      {resolution.response?.outcome === "confirmed" && (
        <p className="text-sm text-muted-foreground">You confirmed this resolution.</p>
      )}
      {resolution.photos.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {resolution.photos.map((photo, index) => (
            <PrivateAttachment
              key={photo.reference}
              path={`/api/v1/${grievancePath(reference, `resolution/${encodeURIComponent(resolution.reference)}/photos/${encodeURIComponent(photo.reference)}/`)}`}
              mediaType={photo.media_type}
              label={`View ${photo.stage} photo ${index + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ResolutionEvidence({ resolution }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow text-muted-foreground">
          Resolution notes · {formatDateTime(resolution.date)}
        </p>
        <p className="mt-2">{resolution.notes}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          ["Before", resolution.beforeImages],
          ["After", resolution.afterImages],
        ].map(([label, images]) => (
          <figure key={label}>
            {images.map((src) => (
              <img
                key={src}
                src={src}
                alt={`${label} the work`}
                className="aspect-[4/3] w-full rounded-sm object-cover"
              />
            ))}
            <figcaption className="caption mt-2">{label} photograph</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
