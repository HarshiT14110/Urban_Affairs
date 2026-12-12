import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/common/Button";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { apiRequest } from "@/lib/api";
import { fieldError } from "@/lib/citizenApi";
import {
  assignmentPath,
  photoLimits,
  photoPath,
  taskRoute,
  useWorkerWrite,
  validateWorkerPhoto,
} from "@/lib/fieldWorkerApi";
import { formatDateTime } from "@/data/citizenPortal";

export function WorkerFeedback({ query, label }) {
  const unavailable = [403, 404].includes(query.error?.status);
  return (
    <QueryFeedback
      query={query}
      loading={`Loading ${label}…`}
      failure={
        unavailable
          ? `This ${label} is unavailable in your current scope.`
          : `Could not load ${label}.`
      }
    />
  );
}

export function WorkerWriteFeedback({ write, success }) {
  if (write.isSuccess && success)
    return (
      <p role="status" className="border-l-4 border-charcoal bg-sage/40 p-3 text-sm">
        {success}
      </p>
    );
  if (!write.isError) return null;
  const message = fieldError(write.error.data) || write.error.message;
  return (
    <div role="alert" className="space-y-2 border-l-4 border-destructive bg-card p-3 text-sm">
      <p>{message}</p>
      {write.error.status === 409 && (
        <button
          type="button"
          onClick={() => {
            write.reset();
            void write.refresh();
          }}
          className="font-semibold underline underline-offset-4"
        >
          Refresh assignment
        </button>
      )}
    </div>
  );
}

export function WorkerPageNav({ page, next, onPage }) {
  if (page < 2 && !next) return null;
  return (
    <nav aria-label="Pages" className="flex items-center gap-4 py-4">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>Page {page}</span>
      <Button variant="secondary" disabled={!next} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </nav>
  );
}

function Notice({ entry, compact }) {
  const write = useWorkerWrite();
  const unread = !entry.read_at;
  return (
    <li
      className={`border-l-4 px-5 py-4 ${unread ? "border-charcoal bg-sage/20" : "border-transparent"}`}
    >
      <p className="text-xs text-muted-foreground">
        {formatDateTime(entry.created_at)}
        {unread && " · New"}
      </p>
      <p className="my-1.5 text-sm">{entry.message}</p>
      <div className="flex flex-wrap gap-4 text-sm">
        {entry.assignment && (
          <Link
            to={taskRoute}
            params={{ id: entry.assignment }}
            className="font-semibold underline underline-offset-4"
          >
            View task
          </Link>
        )}
        {!compact && unread && (
          <button
            type="button"
            className="underline underline-offset-4"
            disabled={write.isPending}
            onClick={() => void write.send(`notifications/${entry.id}/read/`, {})}
          >
            Mark as read
          </button>
        )}
      </div>
      <WorkerWriteFeedback write={write} />
    </li>
  );
}

export function WorkerInbox({ query, compact = false }) {
  return (
    <>
      <WorkerFeedback query={query} label="notifications" />
      {query.isSuccess &&
        (query.data.results.length ? (
          <ul className="divide-y divide-border">
            {(compact ? query.data.results.slice(0, 4) : query.data.results).map((entry) => (
              <Notice key={entry.id} entry={entry} compact={compact} />
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No notifications.</p>
        ))}
    </>
  );
}

export function WorkerPhotoUpload({ reference, stage, count }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const write = useWorkerWrite();
  const input = useRef(null);
  const locked = useRef(false);
  const full = count >= photoLimits.maxCount;
  const label = stage === "before" ? "before" : "after";
  const uncertain = write.isError && (!write.error.status || write.error.status >= 500);
  return (
    <div className="space-y-3">
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-charcoal/40 bg-ivory px-4 py-6 text-center hover:border-charcoal">
        <ImagePlus className="h-6 w-6" />
        <span className="font-semibold">Choose {label} photo</span>
        <span className="text-sm text-muted-foreground">
          JPG or PNG · up to 5 MiB · {count}/{photoLimits.maxCount} saved
        </span>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,.jpg,.jpeg,.png"
          capture="environment"
          aria-label={`Choose ${label} photo`}
          className="sr-only"
          disabled={full || write.isPending || uncertain}
          onChange={(event) => {
            if (locked.current) return;
            setSaved(false);
            write.reset();
            const chosen = event.target.files[0];
            const problem = validateWorkerPhoto(chosen);
            setError(chosen ? problem : "");
            setFile(problem ? null : chosen);
            if (problem) event.target.value = "";
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {full && (
        <p className="text-sm text-muted-foreground">This stage has reached its photo limit.</p>
      )}
      {file && <p className="break-all text-sm">{file.name}</p>}
      <Button
        variant="secondary"
        disabled={!file || full || write.isPending || uncertain}
        onClick={async () => {
          if (locked.current || !file || full) return;
          locked.current = true;
          const data = new FormData();
          data.append("stage", stage);
          data.append("file", file);
          try {
            if (await write.send(assignmentPath(reference, "evidence/"), data)) {
              setFile(null);
              if (input.current) input.current.value = "";
              setSaved(true);
              write.reset();
            }
          } finally {
            locked.current = false;
          }
        }}
      >
        {write.isPending ? "Uploading…" : `Upload ${label} photo`}
      </Button>
      {saved && (
        <p role="status" className="text-sm">
          Photo uploaded privately.
        </p>
      )}
      <WorkerWriteFeedback write={write} />
      {uncertain && (
        <div className="space-y-2 text-sm">
          <p>
            Check the saved photos before uploading again. The server may have received this file.
          </p>
          <Button
            variant="secondary"
            onClick={async () => {
              if (locked.current) return;
              locked.current = true;
              try {
                await write.refresh();
                setFile(null);
                if (input.current) input.current.value = "";
                write.reset();
              } finally {
                locked.current = false;
              }
            }}
          >
            Refresh saved photos
          </Button>
        </div>
      )}
    </div>
  );
}

async function previewType(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  throw new Error("Unsupported evidence format.");
}

function PrivatePhoto({ reference, photo, label }) {
  const [preview, setPreview] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const previewUrl = useRef("");
  useEffect(
    () => () => {
      request.current?.abort();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  return (
    <div className="space-y-2">
      {preview ? (
        <>
          <img src={preview} alt={label} className="aspect-[4/3] w-full rounded-sm object-cover" />
          <button
            type="button"
            className="text-sm underline underline-offset-4"
            onClick={() => {
              URL.revokeObjectURL(previewUrl.current);
              previewUrl.current = "";
              setPreview("");
            }}
          >
            Hide {label.toLowerCase()}
          </button>
        </>
      ) : (
        <Button
          variant="secondary"
          disabled={loading}
          onClick={async () => {
            if (request.current) return;
            const controller = new AbortController();
            request.current = controller;
            setError(false);
            setLoading(true);
            try {
              const blob = await apiRequest(photoPath(reference, photo), {
                cache: "no-store",
                responseType: "blob",
                signal: controller.signal,
              });
              const type = await previewType(blob);
              if (!controller.signal.aborted) {
                previewUrl.current = URL.createObjectURL(blob.slice(0, blob.size, type));
                setPreview(previewUrl.current);
              }
            } catch {
              if (!controller.signal.aborted) setError(true);
            } finally {
              request.current = null;
              if (!controller.signal.aborted) setLoading(false);
            }
          }}
        >
          {loading ? "Loading…" : `View ${label.toLowerCase()}`}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm">
          Could not load this private photo. Try again.
        </p>
      )}
    </div>
  );
}

export function WorkerPhotoList({ reference, stage, photos, selected, onToggle }) {
  if (!photos.length)
    return <p className="text-sm text-muted-foreground">No saved {stage} photos.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2" aria-label={`Saved ${stage} photos`}>
      {photos.map((photo, index) => {
        const label = `${stage === "before" ? "Before" : "After"} photo ${index + 1}`;
        return (
          <li key={photo.reference} className="space-y-2 rounded-sm border border-border p-3">
            <PrivatePhoto reference={reference} photo={photo.reference} label={label} />
            {onToggle && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(photo.reference)}
                  onChange={() => onToggle(photo.reference)}
                />{" "}
                Include {label.toLowerCase()}
              </label>
            )}
            <p className="text-xs text-muted-foreground">
              Uploaded {formatDateTime(photo.created_at)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
