import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { commit, getState, resetBackendData, useAppState } from "@/lib/store";
import {
  clearRegistrations,
  fullReset,
  parseState,
  resetAllocations,
  resetDomains,
  setPptSubmissionOpen,
} from "@/lib/logic";
import { exportBackup } from "@/lib/export";
import { setPasscode, verifyPasscode } from "@/lib/auth";
import { ConfirmDialog, Notice, PageHeader } from "@/components/admin/AdminUI";
import { Field, inputCls } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";
import type { AppState, EventConfig } from "@/types";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings · Avaahan Ideathon" },
      { name: "description", content: "Event settings and backups for Avaahan Ideathon." },
      { property: "og:title", content: "Settings · Avaahan Ideathon" },
      { property: "og:description", content: "Event settings and backups for Avaahan Ideathon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const TEXT_FIELDS: [keyof EventConfig, string, string?][] = [
  ["eventName", "Ideathon name"],
  ["tagline", "Tagline", "Leave empty to hide"],
  ["parentEventName", "Parent event"],
  ["organiserName", "Organiser"],
  ["institutionName", "Institution"],
  ["eventDates", "Event dates", "Shown publicly only when filled"],
  ["venue", "Venue", "Shown publicly only when filled"],
  ["registrationIdPrefix", "Registration ID prefix", "e.g. AVH-IDEA → AVH-IDEA-0001"],
  ["heroFont", "Hero font family", "Any Google Font already loaded, default Bangers"],
  ["footerNote", "Footer note"],
];

type ResetKind = "allocations" | "registrations" | "domains" | "full" | null;

function SettingsPage() {
  const app = useAppState();
  const [cfg, setCfg] = useState<EventConfig>(app.config);
  const [reset, setReset] = useState<ResetKind>(null);
  const [keepIdentity, setKeepIdentity] = useState(true);
  const [importing, setImporting] = useState<{ state: AppState; warnings: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");

  const saveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const s = getState();
    if (!cfg.eventName.trim()) {
      toast.error("Ideathon name is required.");
      return;
    }
    if (!/^[A-Z0-9-]{2,16}$/i.test(cfg.registrationIdPrefix)) {
      toast.error("ID prefix: 2–16 letters, digits or hyphens.");
      return;
    }
    if (cfg.registrationCapacity < s.teams.length) {
      toast.error(`Capacity cannot be below the ${s.teams.length} teams already registered.`);
      return;
    }
    if (cfg.minTeamSize < 1 || cfg.maxTeamSize < cfg.minTeamSize) {
      toast.error("Check team size limits.");
      return;
    }
    const r = commit({
      ...s,
      config: { ...cfg, eventName: cfg.eventName.trim() },
      activity: [
        {
          id: crypto.randomUUID(),
          type: "settings_updated",
          timestamp: new Date().toISOString(),
          description: "Event settings updated.",
        },
        ...s.activity,
      ],
    });
    r.ok ? toast.success("Settings saved.") : toast.error(r.error);
  };

  const doReset = async () => {
    const s = getState();
    if (reset === "registrations" || reset === "full" || reset === "allocations") {
      await resetBackendData(reset as any);
    }
    const next =
      reset === "allocations"
        ? resetAllocations(s)
        : reset === "registrations"
          ? clearRegistrations(s)
          : reset === "domains"
            ? resetDomains(s)
            : fullReset(s, keepIdentity);
    const r = commit(next);
    r.ok ? toast.success("Done.") : toast.error(r.error);
    if (reset === "full" && !keepIdentity) setCfg(next.config);
    setReset(null);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      const data = json?.kind === "ideathon-backup" ? json.data : json;
      setImporting(parseState(data));
    } catch (e) {
      toast.error(`Backup could not be read: ${(e as Error).message}`);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const resetText: Record<Exclude<ResetKind, null>, { title: string; body: React.ReactNode }> = {
    allocations: {
      title: "Reset all allocations",
      body: (
        <>
          <p>
            <b>Deletes:</b> every confirmed domain assignment and its history.
          </p>
          <p>
            <b>Keeps:</b> teams, domains, settings.
          </p>
          <p>Irreversible — export a backup first.</p>
        </>
      ),
    },
    registrations: {
      title: "Clear all registrations",
      body: (
        <>
          <p>
            <b>Deletes:</b> every team, member and assignment.
          </p>
          <p>
            <b>Keeps:</b> domains, settings, event identity.
          </p>
          <p>Irreversible — export a backup first.</p>
        </>
      ),
    },
    domains: {
      title: "Reset domains",
      body: (
        <>
          <p>
            <b>Restores</b> the default {app.config.domainCount} placeholder domains and{" "}
            <b>deletes all assignments</b>.
          </p>
          <p>
            <b>Keeps:</b> teams and settings.
          </p>
          <p>Irreversible — export a backup first.</p>
        </>
      ),
    },
    full: {
      title: "Full application reset",
      body: (
        <>
          <p>
            <b>Deletes:</b> all teams, assignments, history and domain edits.
          </p>
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={keepIdentity}
              onChange={(e) => setKeepIdentity(e.target.checked)}
              className="size-4 accent-[var(--vermilion)]"
            />{" "}
            Keep event identity & settings
          </label>
          <p>Irreversible — export a backup first.</p>
        </>
      ),
    },
  };

  return (
    <div className="space-y-12">
      <PageHeader kicker="Configuration & data" title="Settings" />

      {/* PPT Submission Window Control */}
      <section>
        <h2 className="font-hero mb-4 text-4xl">PPT Submission</h2>
        <div className="brut bg-card p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h3 className="font-bold text-lg mb-1">Submission Window</h3>
              <p className="text-sm text-muted-foreground">
                Control when teams can submit their presentation links through the public form.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1.5 text-sm font-bold uppercase rounded ${app.settings.pptSubmissionOpen ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {app.settings.pptSubmissionOpen ? "Open" : "Closed"}
              </span>
              <Button
                variant={app.settings.pptSubmissionOpen ? "destructive" : "default"}
                onClick={() => {
                  const next = setPptSubmissionOpen(getState(), !app.settings.pptSubmissionOpen);
                  const r = commit(next);
                  r.ok
                    ? toast.success(
                        `PPT submission ${app.settings.pptSubmissionOpen ? "closed" : "opened"}.`,
                      )
                    : toast.error(r.error);
                }}
              >
                {app.settings.pptSubmissionOpen ? "Close Submission" : "Open Submission"}
              </Button>
            </div>
          </div>
          <Notice className="mt-4">
            When closed, teams will see a message that submissions are not currently accepted. Open
            this when you're ready to collect presentations.
          </Notice>
        </div>
      </section>

      <section>
        <h2 className="font-hero mb-4 text-4xl">Event identity</h2>
        <form onSubmit={saveConfig} className="brut grid gap-4 bg-card p-5 md:grid-cols-2">
          {TEXT_FIELDS.map(([k, label, hint]) => (
            <Field key={k} id={`c-${k}`} label={label} hint={hint}>
              <input
                id={`c-${k}`}
                className={inputCls()}
                value={String(cfg[k])}
                onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })}
              />
            </Field>
          ))}
          <Field id="c-desc" label="Public description">
            <textarea
              id="c-desc"
              className={inputCls() + " h-24 py-2"}
              value={cfg.description}
              onChange={(e) => setCfg({ ...cfg, description: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            {(["registrationCapacity", "minTeamSize", "maxTeamSize"] as const).map((k) => (
              <Field
                key={k}
                id={`c-${k}`}
                label={
                  k === "registrationCapacity"
                    ? "Capacity"
                    : k === "minTeamSize"
                      ? "Min size"
                      : "Max size"
                }
              >
                <input
                  id={`c-${k}`}
                  type="number"
                  min={1}
                  className={inputCls()}
                  value={cfg[k]}
                  onChange={(e) =>
                    setCfg({ ...cfg, [k]: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </Field>
            ))}
          </div>
          <div className="md:col-span-2">
            <Button type="submit">Save settings</Button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="font-hero mb-4 text-4xl">Organiser passcode</h2>
        <form
          className="brut grid gap-4 bg-card p-5 md:grid-cols-3 md:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!(await verifyPasscode(oldPass))) {
              toast.error("Current passcode is incorrect.");
              return;
            }
            try {
              await setPasscode(newPass);
              setOldPass("");
              setNewPass("");
              toast.success("Passcode changed.");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Field id="op" label="Current passcode">
            <input
              id="op"
              type="password"
              className={inputCls()}
              value={oldPass}
              onChange={(e) => setOldPass(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Field id="np" label="New passcode (8+ chars)">
            <input
              id="np"
              type="password"
              className={inputCls()}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Button type="submit" variant="ink">
            Change passcode
          </Button>
        </form>
      </section>

      <section>
        <h2 className="font-hero mb-4 text-4xl">Backup & recovery</h2>
        <div className="brut flex flex-wrap items-center gap-3 bg-card p-5">
          <Button variant="teal" onClick={() => exportBackup(getState())}>
            Download backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            Restore from backup…
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            Restoring validates the file first and asks before replacing current data.
          </p>
        </div>
      </section>

      <section>
        <h2 className="font-hero mb-4 text-4xl">Testing & Demo</h2>
        <div className="brut flex flex-wrap items-center gap-3 bg-card p-5">
          <Button
            variant="secondary"
            onClick={async () => {
              const { getApiUrl } = await import("@/lib/api");
              const { syncTeamsFromBackend } = await import("@/lib/store");
              const apiUrl = getApiUrl();

              const firstNames = [
                "Arjun",
                "Priya",
                "Rahul",
                "Sneha",
                "Vikram",
                "Ananya",
                "Rohan",
                "Kavya",
                "Aditya",
                "Pooja",
                "Karthik",
                "Divya",
                "Sayan",
                "Riya",
                "Arnab",
                "Shreya",
                "Tanmoy",
                "Ishita",
                "Debraj",
                "Moumita",
                "Souvik",
                "Swati",
                "Subhojit",
                "Aparajita",
                "Nilanjan",
              ];
              const lastNames = [
                "Roy",
                "Sharma",
                "Das",
                "Patel",
                "Ghosh",
                "Singh",
                "Kumar",
                "Mukherjee",
                "Bose",
                "Chatterjee",
                "Dey",
                "Saha",
                "Banerjee",
                "Gupta",
                "Nair",
                "Iyer",
                "Mondal",
                "Biswas",
                "Paul",
                "Sen",
                "Mitra",
                "Chakraborty",
                "Pal",
                "Karmakar",
                "Mandal",
              ];
              const branches = ["CSE", "ECE", "ME", "CE", "EE", "IT", "EIE", "MCA"];
              const years = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
              const prefixes = [
                "Team",
                "Club",
                "Crew",
                "Squad",
                "Force",
                "Gang",
                "Unit",
                "Pack",
                "Tribe",
                "Band",
                "Group",
                "Guild",
              ];
              const suffixes = [
                "Alpha",
                "Beta",
                "Gamma",
                "Delta",
                "Sigma",
                "Omega",
                "Prime",
                "Zero",
                "One",
                "X",
                "Nexus",
                "Pulse",
                "Surge",
                "Spark",
                "Blaze",
                "Nova",
                "Orbit",
                "Apex",
                "Flux",
                "Core",
                "Edge",
                "Cipher",
                "Storm",
                "Byte",
                "Void",
              ];

              // Random count 50–75, unique every time via timestamp seed
              const count = 50 + Math.floor(Math.random() * 26);
              const ts = Date.now(); // ensures uniqueness across multiple populate runs
              let success = 0,
                fail = 0;

              const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

              toast.info(`Registering ${count} mock teams… this may take ~30s`);

              for (let i = 0; i < count; i++) {
                // Unique team name: prefix + suffix + timestamp slice so re-running never collides
                const teamName = `${pick(prefixes)} ${pick(suffixes)} ${String(ts).slice(-4)}${i + 1}`;
                const memberCount = Math.random() > 0.4 ? 3 : 2;
                const members = Array.from({ length: memberCount }, (_, m) => ({
                  name: `${pick(firstNames)} ${pick(lastNames)}`,
                  // Unique email: ts + i + m guarantees no collision even across runs
                  email: `mock.${ts}.${i}.${m}@test.ideathon.dev`,
                  academicYear: pick(years),
                  branch: pick(branches),
                }));
                const phone = String(Math.floor(Math.random() * 9000000000) + 1000000000);

                try {
                  const res = await fetch(`${apiUrl}/api/teams`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ teamName, leaderPhone: phone, members }),
                  });
                  if (res.ok) {
                    success++;
                  } else {
                    fail++;
                    console.warn(`Mock team ${teamName} failed:`, await res.text());
                  }
                } catch (e) {
                  fail++;
                  console.warn(e);
                }
              }

              await syncTeamsFromBackend();
              toast.success(
                `Done! ${success}/${count} mock teams registered${fail > 0 ? ` (${fail} failed — check console)` : ""}.`,
              );
            }}
          >
            Populate mock data (50–75 teams)
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            Generates a realistic test dataset of 50 to 75 teams with members, branches, and PPT
            links.
          </p>
        </div>
      </section>

      <section>
        <h2 className="font-hero mb-4 text-4xl text-destructive">Danger zone</h2>
        <div className="mb-4">
          <Notice>
            Data lives only in this browser. These actions cannot be undone — download a backup
            first.
          </Notice>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {(["allocations", "registrations", "domains", "full"] as const).map((k) => (
            <div key={k} className="brut-sm flex items-center justify-between gap-3 bg-card p-4">
              <p className="font-bold">{resetText[k].title}</p>
              <Button variant="destructive" size="sm" onClick={() => setReset(k)}>
                Reset
              </Button>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={!!reset}
        onOpenChange={(v) => !v && setReset(null)}
        title={reset ? resetText[reset].title : ""}
        description={reset ? resetText[reset].body : null}
        confirmLabel="Yes, reset"
        typeToConfirm="RESET"
        onConfirm={doReset}
      />

      <ConfirmDialog
        open={!!importing}
        onOpenChange={(v) => !v && setImporting(null)}
        title="Replace current data?"
        confirmLabel="Restore backup"
        typeToConfirm="RESTORE"
        description={
          importing && (
            <>
              <p>
                The backup contains <b>{importing.state.teams.length}</b> teams,{" "}
                <b>{importing.state.domains.length}</b> domains and{" "}
                <b>{importing.state.assignments.filter((a) => a.status === "confirmed").length}</b>{" "}
                confirmed assignments.
              </p>
              <p>All current data in this browser will be replaced.</p>
              {importing.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-destructive">
                  {importing.warnings.slice(0, 5).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </>
          )
        }
        onConfirm={() => {
          if (!importing) return;
          const st = {
            ...importing.state,
            activity: [
              {
                id: crypto.randomUUID(),
                type: "backup_imported" as const,
                timestamp: new Date().toISOString(),
                description: "Data restored from backup.",
              },
              ...importing.state.activity,
            ],
          };
          const r = commit(st);
          if (r.ok) {
            setCfg(st.config);
            toast.success("Backup restored.");
          } else toast.error(r.error);
          setImporting(null);
        }}
      />
    </div>
  );
}
