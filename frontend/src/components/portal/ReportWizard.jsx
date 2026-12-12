import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Crosshair, ImagePlus, MapPin, X } from "lucide-react";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { DuplicateReview, QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import { useAuth } from "@/auth/AuthContext";
import {
  CITIZEN_EVIDENCE_RULES as PHOTO_RULES,
  validateStep,
} from "@/components/portal/grievanceValidation";
import { formatDateTime } from "@/data/citizenPortal";
import { ApiError, apiRequest } from "@/lib/api";
import {
  categoriesPath,
  citizenKey,
  fieldError,
  grievanceRow,
  uploadEvidence,
  useCitizenQuery,
} from "@/lib/citizenApi";

const STEPS = ["Issue information", "Photographs", "Location", "Review and submit"];
const EMPTY_FORM = {
  title: "",
  jurisdiction: "",
  category: "",
  description: "",
  photos: [],
  service_area: "",
  address: "",
  latitude: "",
  longitude: "",
};

export function ReportWizard() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState("");
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const previews = useRef(new Set());
  const uploads = useRef(new Map());
  const pending = useRef(null);
  const prepared = useRef(null);
  const jurisdictions = useCitizenQuery("geography/jurisdictions/", { all: true });
  const categories = useCitizenQuery(categoriesPath(form.jurisdiction), {
    enabled: Boolean(form.jurisdiction),
    all: true,
  });
  const areas = useCitizenQuery(`service-areas/?jurisdiction=${form.jurisdiction}`, {
    enabled: Boolean(form.jurisdiction) && step >= 2,
    all: true,
  });
  const category = categories.data?.find((item) => String(item.category) === form.category);
  const jurisdiction = jurisdictions.data?.find((item) => String(item.id) === form.jurisdiction);
  const area = areas.data?.find((item) => String(item.id) === form.service_area);

  useEffect(() => {
    const urls = previews.current;
    return () => {
      pending.current?.abort();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function update(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "jurisdiction" ? { category: "", service_area: "" } : {}),
    }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setProblem("");
  }

  function replacePhotos(photos) {
    for (const photo of photos) if (photo.url) previews.current.add(photo.url);
    for (const photo of form.photos) {
      if (!photos.includes(photo)) {
        if (photo.url) {
          URL.revokeObjectURL(photo.url);
          previews.current.delete(photo.url);
        }
        uploads.current.delete(photo.file);
      }
    }
    update("photos", photos);
  }

  function next() {
    const issues = validateStep(step, form, category);
    setErrors(issues);
    setProblem("");
    if (!Object.keys(issues).length) setStep(step + 1);
  }

  async function submit() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setSubmitting(true);
    setProblem("");
    try {
      if (!prepared.current) {
        const evidence_refs = [];
        for (const photo of form.photos) {
          if (!uploads.current.has(photo.file)) {
            const uploaded = await uploadEvidence(photo.file, signal);
            uploads.current.set(photo.file, uploaded.reference);
          }
          evidence_refs.push(uploads.current.get(photo.file));
        }
        const coordinateFields =
          form.latitude.trim() && form.longitude.trim()
            ? { latitude: form.latitude.trim(), longitude: form.longitude.trim() }
            : {};
        prepared.current = {
          submission_key: crypto.randomUUID(),
          jurisdiction: Number(form.jurisdiction),
          category: Number(form.category),
          service_area: Number(form.service_area),
          title: form.title.trim(),
          description: form.description.trim(),
          address: form.address.trim(),
          evidence_refs,
          ...coordinateFields,
        };
      }
      const grievance = await apiRequest("grievances/", {
        method: "POST",
        body: prepared.current,
        signal,
      });
      setResult(grievanceRow(grievance, categories.data));
      setUncertain(false);
      client.invalidateQueries({
        queryKey: citizenKey(user.id),
        predicate: ({ queryKey }) => queryKey[2]?.startsWith("grievances/?"),
      });
    } catch (error) {
      if (signal.aborted) return;
      setProblem(fieldError(error.data) || "Could not submit your grievance. Please try again.");
      if (error instanceof ApiError && error.status === 400) {
        setErrors(
          Object.fromEntries(
            Object.entries(error.data ?? {}).map(([name, value]) => [name, fieldError(value)]),
          ),
        );
        if (error.data?.evidence_refs || error.data?.file) setStep(1);
        else if (
          ["service_area", "address", "latitude", "longitude"].some((name) => error.data?.[name])
        )
          setStep(2);
        else if (
          ["jurisdiction", "category", "title", "description"].some((name) => error.data?.[name])
        )
          setStep(0);
      }
      const unknown =
        Boolean(prepared.current) &&
        (!(error instanceof ApiError) || error.status >= 500 || error.status === 408);
      setUncertain(unknown);
      if (!unknown) prepared.current = null;
    } finally {
      pending.current = null;
      if (!signal.aborted) setSubmitting(false);
    }
  }

  function startOver() {
    replacePhotos([]);
    uploads.current.clear();
    prepared.current = null;
    setForm(EMPTY_FORM);
    setStep(0);
    setResult(null);
    setErrors({});
    setUncertain(false);
  }

  if (result)
    return (
      <div className="space-y-6">
        <Outcome grievance={result} onStartOver={startOver} />
        <DuplicateReview reference={result.id} />
      </div>
    );

  return (
    <div className="grid gap-8 xl:grid-cols-[14rem_minmax(0,1fr)]">
      <ol className="flex gap-2 overflow-x-auto xl:flex-col" aria-label="Steps">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={`flex shrink-0 items-center gap-3 border-t-2 pt-2 text-sm xl:border-l-2 xl:border-t-0 xl:pl-3 xl:pt-0 ${index === step ? "border-charcoal font-semibold" : index < step ? "border-sage" : "border-border text-muted-foreground"}`}
          >
            <span className="font-serif text-xl">{String(index + 1).padStart(2, "0")}</span> {label}
          </li>
        ))}
      </ol>

      <Panel title={`Step ${step + 1} of 4 · ${STEPS[step]}`}>
        <div className="space-y-6 p-5 sm:p-6">
          {step === 0 && (
            <IssueStep
              form={form}
              errors={errors}
              update={update}
              jurisdictions={jurisdictions}
              categories={categories}
            />
          )}
          {step === 1 && (
            <PhotoStep
              photos={form.photos}
              setPhotos={replacePhotos}
              required={category?.requires_evidence}
            />
          )}
          {step === 1 && (errors.evidence_refs || errors.file) && (
            <p role="alert" className="text-destructive">
              {errors.evidence_refs || errors.file}
            </p>
          )}
          {step === 2 && (
            <LocationStep
              form={form}
              errors={errors}
              update={update}
              areas={areas}
              requirement={category?.location_requirement}
            />
          )}
          {step === 3 && (
            <ReviewStep
              form={form}
              goTo={setStep}
              labels={{
                category: category?.name,
                jurisdiction: jurisdictionLabel(jurisdiction),
                area: area?.name,
              }}
              locked={submitting || uncertain}
            />
          )}
          {problem && (
            <p role="alert" className="text-destructive">
              {problem}
            </p>
          )}
          {uncertain && (
            <p className="text-sm">
              The server response could not be confirmed. Retry this submission before changing the
              report.
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-between">
            {step > 0 ? (
              <Button
                variant="secondary"
                onClick={() => setStep(step - 1)}
                disabled={submitting || uncertain}
              >
                Back
              </Button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <Button onClick={next}>Continue</Button>
            ) : (
              <Button onClick={submit} disabled={submitting}>
                {submitting ? "Submitting…" : uncertain ? "Retry submission" : "Submit grievance"}
              </Button>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function jurisdictionLabel(item) {
  if (!item) return "";
  return item.authority_code
    ? item.name + " (" + item.locality_code + " / " + item.authority_code + " · " + item.code + ")"
    : item.name;
}

function IssueStep({ form, errors, update, jurisdictions, categories }) {
  return (
    <>
      <QueryFeedback
        query={jurisdictions}
        loading="Loading operating areas…"
        failure="Could not load operating areas."
      />
      {jurisdictions.isSuccess && !jurisdictions.data.length && (
        <p role="status">No operating jurisdictions are configured.</p>
      )}
      <TextField
        id="jurisdiction"
        label="Operating jurisdiction"
        as="select"
        value={form.jurisdiction}
        error={errors.jurisdiction}
        onChange={(e) => update("jurisdiction", e.target.value)}
      >
        <option value="">Choose a jurisdiction</option>
        {jurisdictions.data?.map((item) => (
          <option key={item.id} value={item.id}>
            {jurisdictionLabel(item)}
          </option>
        ))}
      </TextField>
      <TextField
        id="title"
        label="Grievance title"
        value={form.title}
        error={errors.title}
        onChange={(e) => update("title", e.target.value)}
        placeholder="e.g. Open manhole near a pedestrian crossing"
      />
      {form.jurisdiction && (
        <QueryFeedback
          query={categories}
          loading="Loading categories…"
          failure="Could not load categories."
        />
      )}
      {form.jurisdiction && categories.isSuccess && !categories.data.length && (
        <p role="status">No grievance categories are enabled for this jurisdiction.</p>
      )}
      <TextField
        id="category"
        label="Category"
        as="select"
        value={form.category}
        disabled={!form.jurisdiction || !categories.isSuccess}
        error={errors.category}
        onChange={(e) => update("category", e.target.value)}
      >
        <option value="">Choose a category</option>
        {categories.data?.map((c) => (
          <option key={c.category} value={c.category}>
            {c.name}
          </option>
        ))}
      </TextField>
      <TextField
        id="description"
        label="Detailed description"
        as="textarea"
        rows={5}
        value={form.description}
        error={errors.description}
        hint="What is wrong, since when, and who is affected."
        onChange={(e) => update("description", e.target.value)}
      />
    </>
  );
}

function PhotoStep({ photos, setPhotos, required }) {
  const [problems, setProblems] = useState([]);

  // Check type, size and count, then create local preview URLs
  function addFiles(fileList) {
    const issues = [];
    const added = [];
    for (const file of Array.from(fileList)) {
      if (!PHOTO_RULES.types.includes(file.type))
        issues.push(`${file.name}: choose a JPG, PNG or PDF file.`);
      else if (!file.size) issues.push(`${file.name}: the file is empty.`);
      else if (file.size > PHOTO_RULES.maxBytes) issues.push(`${file.name}: larger than 5 MB.`);
      else if (photos.length + added.length >= PHOTO_RULES.maxFiles)
        issues.push(`${file.name}: you can add up to ${PHOTO_RULES.maxFiles} photographs.`);
      else
        added.push({
          file,
          name: file.name,
          size: file.size,
          url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
        });
    }
    setProblems(issues);
    setPhotos([...photos, ...added]);
  }

  function remove(photo) {
    setPhotos(photos.filter((p) => p !== photo));
  }

  return (
    <>
      <label
        htmlFor="photos"
        className="flex cursor-pointer flex-col items-center gap-2 rounded-sm border border-dashed border-charcoal/40 bg-ivory px-6 py-10 text-center hover:border-charcoal"
      >
        <ImagePlus className="h-7 w-7" />
        <span className="font-semibold">Add evidence</span>
        <span className="text-sm text-muted-foreground">
          JPG, PNG or PDF · up to 5 MiB each · maximum {PHOTO_RULES.maxFiles} files
        </span>
        <input
          id="photos"
          type="file"
          accept={PHOTO_RULES.types.join(",")}
          multiple
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {problems.length > 0 && (
        <ul className="space-y-1 text-sm text-destructive" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3" aria-label="Selected evidence">
          {photos.map((photo) => (
            <li key={`${photo.name}-${photos.indexOf(photo)}`} className="relative">
              {photo.url ? (
                <img
                  src={photo.url}
                  alt={photo.name}
                  className="aspect-square w-full rounded-sm object-cover"
                />
              ) : (
                <p className="rounded-sm bg-sage/30 p-5">PDF attachment</p>
              )}
              <button
                type="button"
                onClick={() => remove(photo)}
                aria-label={`Remove ${photo.name}`}
                className="absolute right-2 top-2 rounded-sm bg-charcoal p-1 text-ivory hover:bg-charcoal/80"
              >
                <X className="h-4 w-4" />
              </button>
              <p className="caption mt-2 truncate">
                {photo.name} · {(photo.size / 1024 / 1024).toFixed(1)} MB
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {required
            ? "Evidence is required for this category."
            : "Evidence can help the department understand the issue."}
        </p>
      )}
    </>
  );
}

function LocationStep({ form, errors, update, areas, requirement }) {
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState("");

  // Browser geolocation, only after the user clicks and the browser grants permission
  function useCurrentLocation() {
    if (!navigator.geolocation)
      return setGeoMessage(
        "Your browser doesn't support location access. Please enter the details manually.",
      );
    setLocating(true);
    setGeoMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        update("latitude", coords.latitude.toFixed(6));
        update("longitude", coords.longitude.toFixed(6));
        setGeoMessage("Coordinates filled from your current location.");
        setLocating(false);
      },
      () => {
        setGeoMessage(
          "Location access was blocked or unavailable. Please enter the details manually.",
        );
        setLocating(false);
      },
      { timeout: 10000 },
    );
  }

  return (
    <>
      <QueryFeedback
        query={areas}
        loading="Loading service areas…"
        failure="Could not load service areas."
      />
      {areas.isSuccess && !areas.data.length && (
        <p role="status">No service areas are available for this jurisdiction.</p>
      )}
      <TextField
        id="service_area"
        label="Service area"
        as="select"
        value={form.service_area}
        error={errors.service_area}
        onChange={(e) => update("service_area", e.target.value)}
      >
        <option value="">Choose a service area</option>
        {areas.data?.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </TextField>
      <TextField
        id="address"
        label={
          requirement === "address" ? "Complete address (required)" : "Complete address (optional)"
        }
        as="textarea"
        rows={3}
        value={form.address}
        error={errors.address}
        onChange={(e) => update("address", e.target.value)}
        placeholder="Street, landmark, ward"
      />

      <div className="rounded-sm border border-border">
        <div className="halftone flex min-h-48 flex-col items-center justify-center gap-2 bg-sage/40 px-6 py-10 text-center text-charcoal">
          <MapPin className="h-7 w-7" />
          <p className="font-semibold">Coordinates</p>
          <p className="max-w-md text-sm text-charcoal/75">
            Use your current location or enter latitude and longitude together.
          </p>
        </div>
        <div className="space-y-4 border-t border-border p-4">
          <Button variant="secondary" onClick={useCurrentLocation} disabled={locating}>
            <Crosshair className="h-4 w-4" /> {locating ? "Locating…" : "Use current location"}
          </Button>
          {geoMessage && (
            <p className="text-sm text-charcoal/80" role="status">
              {geoMessage}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="latitude"
              label={requirement === "coordinates" ? "Latitude (required)" : "Latitude (optional)"}
              inputMode="decimal"
              value={form.latitude}
              error={errors.latitude}
              onChange={(e) => update("latitude", e.target.value)}
            />
            <TextField
              id="longitude"
              label={
                requirement === "coordinates" ? "Longitude (required)" : "Longitude (optional)"
              }
              inputMode="decimal"
              value={form.longitude}
              error={errors.longitude}
              onChange={(e) => update("longitude", e.target.value)}
            />
          </div>
        </div>
      </div>
    </>
  );
}

function ReviewStep({ form, goTo, labels, locked }) {
  const sections = [
    {
      step: 0,
      title: "Issue information",
      rows: [
        ["Title", form.title],
        ["Category", labels.category],
        ["Description", form.description],
      ],
    },
    { step: 1, title: "Photographs", rows: [["Files", `${form.photos.length} selected`]] },
    {
      step: 2,
      title: "Location",
      rows: [
        ["Jurisdiction", labels.jurisdiction],
        ["Service area", labels.area],
        ["Address", form.address],
        [
          "Coordinates",
          form.latitude && form.longitude ? `${form.latitude}, ${form.longitude}` : "Not provided",
        ],
      ],
    },
  ];
  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.title} className="border-b border-border pb-5 last:border-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-sans text-base font-semibold tracking-normal">{section.title}</h3>
            <button
              type="button"
              onClick={() => goTo(section.step)}
              disabled={locked}
              className="text-sm font-semibold underline underline-offset-4"
            >
              Edit {section.title.toLowerCase()}
            </button>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
            {section.rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {section.step === 1 && form.photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {form.photos
                .filter((p) => p.url)
                .map((p) => (
                  <img
                    key={p.url}
                    src={p.url}
                    alt={p.name}
                    className="h-16 w-16 rounded-sm object-cover"
                  />
                ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function Outcome({ grievance, onStartOver }) {
  return (
    <Panel>
      <div className="halftone bg-sage px-6 py-8">
        <p className="eyebrow">Grievance received</p>
        <h2 role="status" className="mt-2 text-3xl sm:text-4xl">
          Your grievance has been submitted.
        </h2>
      </div>
      <div className="space-y-6 p-6">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="eyebrow text-muted-foreground">Grievance ID</dt>
            <dd className="mt-1 break-all font-mono text-sm font-semibold">{grievance.id}</dd>
          </div>
          <div>
            <dt className="eyebrow text-muted-foreground">Submitted</dt>
            <dd className="mt-1">{formatDateTime(grievance.submittedOn)}</dd>
          </div>
          <div>
            <dt className="eyebrow text-muted-foreground">Issue</dt>
            <dd className="mt-1">
              {grievance.title} · {grievance.categoryLabel}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted-foreground">Current status</dt>
            <dd className="mt-1">
              <StatusBadge status={grievance.status} />
            </dd>
          </div>
        </dl>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button to="/citizen/grievances/$id" params={{ id: grievance.id }}>
            Track this grievance
          </Button>
          <Button variant="secondary" onClick={onStartOver}>
            Report another issue
          </Button>
        </div>
      </div>
    </Panel>
  );
}
