import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/common/Button";
import { Panel } from "@/components/portal/PortalUI";
import { apiRequest } from "@/lib/api";
import {
  citizenKey,
  duplicateDecision,
  fieldError,
  grievancePath,
  useCitizenQuery,
} from "@/lib/citizenApi";

export function QueryFeedback({ query, loading, failure }) {
  if (query.isPending)
    return (
      <p role="status" className="p-5 text-muted-foreground">
        {loading}
      </p>
    );
  if (!query.isError) return null;
  return (
    <div role="alert" className="space-y-3 p-5">
      <p>{failure}</p>
      <Button variant="secondary" onClick={() => query.refetch()}>
        Try again
      </Button>
    </div>
  );
}

export function DuplicateReview({ reference }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const suggestions = useCitizenQuery(grievancePath(reference, "duplicate-suggestions/"), {
    all: true,
  });
  const decision = useMutation({
    mutationFn: (target) => duplicateDecision(reference, target),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: citizenKey(user.id, grievancePath(reference, "history/")),
      }),
  });
  if (!decision.isSuccess && suggestions.isSuccess && !suggestions.data.length) return null;
  return (
    <Panel title="Possible matching grievances">
      {decision.isSuccess ? (
        <p role="status" className="p-5">
          {decision.data.target
            ? `Your grievance was linked to ${decision.data.target}. Both reports are retained.`
            : "Your grievance was kept as a separate report."}
        </p>
      ) : (
        <>
          <QueryFeedback
            query={suggestions}
            loading="Checking for possible matches…"
            failure="Could not load possible matches. Your grievance has already been submitted."
          />
          {suggestions.isSuccess && (
            <div className="space-y-5 p-5">
              <p>
                Your grievance has been submitted. If a suggestion matches your issue, you can link
                the reports. Otherwise, keep yours separate.
              </p>
              <ul className="divide-y divide-border border-y border-border">
                {suggestions.data.map((match) => (
                  <li
                    key={match.reference}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      <p className="break-all font-mono text-xs">{match.reference}</p>
                      <p className="mt-1 text-sm">
                        {match.category} · Filed {match.filed_on}
                      </p>
                    </div>
                    <Button
                      disabled={decision.isPending}
                      onClick={() => decision.mutate(match.reference)}
                    >
                      Link my report
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                variant="secondary"
                disabled={decision.isPending}
                onClick={() => decision.mutate(null)}
              >
                Keep my grievance separate
              </Button>
              {decision.isError && (
                <p role="alert" className="text-destructive">
                  {fieldError(decision.error.data) || "Could not save your choice. Try again."}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

export function PrivateAttachment({ path, mediaType, label }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const image = ["image/jpeg", "image/png"].includes(mediaType);

  useEffect(
    () => () => {
      request.current?.abort();
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  if (!image)
    return (
      <a className="underline" href={path}>
        {label}
      </a>
    );
  if (preview)
    return (
      <img src={preview} alt={label} className="aspect-[4/3] w-full rounded-sm object-cover" />
    );
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        disabled={loading}
        onClick={async () => {
          const controller = new AbortController();
          request.current = controller;
          setLoading(true);
          setError(false);
          try {
            const file = await apiRequest(path, {
              responseType: "blob",
              signal: controller.signal,
            });
            if (!controller.signal.aborted)
              setPreview(URL.createObjectURL(new Blob([file], { type: mediaType })));
          } catch {
            if (!controller.signal.aborted) setError(true);
          } finally {
            if (!controller.signal.aborted) setLoading(false);
          }
        }}
      >
        {loading ? "Loading…" : label}
      </Button>
      {error && (
        <p role="alert" className="text-sm">
          Could not load this photo. Try again.
        </p>
      )}
    </div>
  );
}
