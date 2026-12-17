import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { displayName } from "@/auth/roles";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import { apiRequest } from "@/lib/api";
import { fieldError } from "@/lib/citizenApi";

const profilePath = "auth/me/";
const nameFields = [
  ["first_name", "First name", "given-name"],
  ["last_name", "Last name", "family-name"],
];

function ownProfile(profile, user) {
  if (
    profile?.id !== user.id ||
    profile.role !== user.role ||
    typeof profile.email !== "string" ||
    !nameFields.every(([field]) => typeof profile[field] === "string")
  ) {
    throw new Error("The server did not return the current account profile.");
  }
  return profile;
}

export function ProfileDetails() {
  const { user, refreshSession } = useAuth();
  const client = useQueryClient();
  const queryKey = ["account-profile", user.id, profilePath];
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      ownProfile(await apiRequest(profilePath, { signal, cache: "no-store" }), user),
    retry: false,
  });
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const write = useMutation({
    mutationFn: async (names) =>
      ownProfile(await apiRequest(profilePath, { method: "PATCH", body: names }), user),
    retry: false,
  });
  const profile = query.isSuccess ? query.data : null;
  const validation = Object.fromEntries(
    nameFields.map(([field]) => [field, fieldError(write.error?.data?.[field])]),
  );

  function edit() {
    write.reset();
    setSaved(false);
    setEditing(true);
  }

  return (
    <Panel
      title="Personal details"
      action={
        profile &&
        !editing && (
          <button
            className="text-sm font-semibold underline underline-offset-4"
            type="button"
            onClick={edit}
          >
            Edit profile
          </button>
        )
      }
    >
      <QueryFeedback
        query={query}
        loading="Loading your profile…"
        failure="Could not load your profile."
      />
      {profile &&
        (editing ? (
          <form
            className="space-y-5 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (write.isPending) return;
              const data = new FormData(event.currentTarget);
              write.mutate(
                Object.fromEntries(nameFields.map(([field]) => [field, data.get(field).trim()])),
                {
                  onSuccess: (updated) => {
                    void client.cancelQueries({ queryKey, exact: true });
                    client.setQueryData(queryKey, updated);
                    setEditing(false);
                    setSaved(true);
                    void refreshSession();
                  },
                },
              );
            }}
          >
            {nameFields.map(([field, label, autoComplete]) => (
              <TextField
                key={field}
                id={field}
                label={label}
                defaultValue={profile[field]}
                maxLength={150}
                autoComplete={autoComplete}
                error={validation[field]}
                disabled={write.isPending}
              />
            ))}
            {write.isError && !Object.values(validation).some(Boolean) && (
              <p role="alert" className="text-sm text-destructive">
                {fieldError(write.error.data) || "Could not save your profile. Try again."}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button type="submit" disabled={write.isPending}>
                {write.isPending ? "Saving…" : "Save changes"}
              </Button>
              <Button
                variant="secondary"
                disabled={write.isPending}
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="p-5">
            <dl className="divide-y divide-border">
              {[["name", "Name"], ...nameFields, ["email", "Email"]].map(([field, label]) => (
                <div key={field} className="grid gap-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <dt className="eyebrow text-muted-foreground">{label}</dt>
                  <dd className="break-words">
                    {(field === "name" ? displayName(profile) : profile[field]) || "Not provided"}
                  </dd>
                </div>
              ))}
            </dl>
            {saved && (
              <p role="status" className="mt-3 text-sm font-semibold">
                Profile updated.
              </p>
            )}
          </div>
        ))}
    </Panel>
  );
}
