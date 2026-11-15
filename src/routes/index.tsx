import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PartyPopper, Users, Ticket, Sparkles, Tv, Target, Lock, CircleCheck } from "lucide-react";
import { EVENT_ASSETS } from "@/config/event";
import { commit, getState, useAppState, useStoreLoaded } from "@/lib/store";
import { registerTeam, registrationState, assignmentByTeam } from "@/lib/logic";
import { toDisplayName } from "@/lib/displayNames";
import { TeamForm } from "@/components/registration/TeamForm";
import { PptSubmissionForm } from "@/components/registration/PptSubmissionForm";
import { Button } from "@/components/ui/button";
import type { Team } from "@/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ideathon · Avahaan '26 — Register your team" },
      {
        name: "description",
        content:
          "Register your team for the intra-college Ideathon by Phoenix, NSEC — part of Avahaan '26.",
      },
      { property: "og:title", content: "Ideathon · Avahaan '26" },
      {
        property: "og:description",
        content: "Form a team of 2–4 and register for the Ideathon by Phoenix, NSEC.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PublicPage,
});

const STEPS = [
  { icon: Users, title: "Form your team", text: "2 to 3 members, one leader." },
  { icon: Ticket, title: "Register", text: "Fill the form below. Get your registration ID." },
  { icon: Sparkles, title: "Wait for the draw", text: "Organisers close registrations." },
  { icon: Tv, title: "Watch it live", text: "A live lottery on the big screen." },
  {
    icon: Target,
    title: "Get your domain",
    text: "Two teams per domain. No choosing — fate decides.",
  },
];
const STEP_BG = [
  "bg-vermilion text-cream",
  "bg-haldi",
  "bg-teal text-cream",
  "bg-pink text-cream",
  "bg-indigo text-cream",
];

function PublicPage() {
  const app = useAppState();
  const loaded = useStoreLoaded();
  const { config } = app;
  const status = registrationState(app);
  const [done, setDone] = useState<Team | null>(null);

  const scrollToForm = () =>
    document.getElementById("register")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b-[3px] border-ink bg-cream">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <img
              src={EVENT_ASSETS.logo}
              alt={config.parentEventName}
              className="h-8 w-auto sm:h-9"
            />
            <span className="hidden h-7 w-[3px] bg-ink sm:block" />
            <span className="hidden text-xs font-bold uppercase leading-tight tracking-wider sm:block">
              {config.eventName}
              <br />
              <span className="text-muted-foreground">by Phoenix · NSEC</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={scrollToForm}>
              Register
            </Button>
            {app.settings.resultsRevealed && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  document
                    .getElementById("finalists")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              >
                Top 20 Teams
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Official Avaahan artwork, full-width festival masthead with Desi Maximalism */}
      <section className="festival-hero relative overflow-hidden bg-gradient-to-b from-maroon via-maroon to-pink text-cream">
        {/* Decorative SVG Background Patterns */}
        <svg
          className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
          preserveAspectRatio="none"
          viewBox="0 0 1200 600"
        >
          {/* Bandhani-inspired dot pattern */}
          <defs>
            <pattern id="bandhani" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="20" cy="20" r="3" fill="#FFD700" opacity="0.6" />
              <circle
                cx="20"
                cy="20"
                r="8"
                fill="none"
                stroke="#FFD700"
                strokeWidth="1"
                opacity="0.3"
              />
            </pattern>
            <pattern id="flower" x="0" y="0" width="80" height="80" patternUnits="userSpaceOnUse">
              <g opacity="0.15">
                <circle cx="40" cy="40" r="15" fill="none" stroke="#FDB833" strokeWidth="2" />
                <circle cx="40" cy="20" r="4" fill="#FDB833" />
                <circle cx="60" cy="40" r="4" fill="#FDB833" />
                <circle cx="40" cy="60" r="4" fill="#FDB833" />
                <circle cx="20" cy="40" r="4" fill="#FDB833" />
              </g>
            </pattern>
          </defs>
          <rect width="1200" height="600" fill="url(#bandhani)" />
          <rect width="1200" height="600" fill="url(#flower)" />

          {/* Corner ornaments */}
          <g opacity="0.25" fill="none" stroke="#FFD700" strokeWidth="2">
            <path d="M 20 20 L 60 20 L 60 60 L 20 60 Z" />
            <circle cx="20" cy="20" r="8" />
            <circle cx="60" cy="20" r="8" />
            <circle cx="60" cy="60" r="8" />
            <circle cx="20" cy="60" r="8" />
          </g>

          <g opacity="0.25" fill="none" stroke="#FFD700" strokeWidth="2">
            <path d="M 1180 20 L 1140 20 L 1140 60 L 1180 60 Z" />
            <circle cx="1180" cy="20" r="8" />
            <circle cx="1140" cy="20" r="8" />
            <circle cx="1140" cy="60" r="8" />
            <circle cx="1180" cy="60" r="8" />
          </g>

          <g opacity="0.25" fill="none" stroke="#FFD700" strokeWidth="2">
            <path d="M 20 580 L 60 580 L 60 540 L 20 540 Z" />
            <circle cx="20" cy="580" r="8" />
            <circle cx="60" cy="580" r="8" />
            <circle cx="60" cy="540" r="8" />
            <circle cx="20" cy="540" r="8" />
          </g>
        </svg>

        {/* Decorative circles and flourishes */}
        <div className="absolute -top-24 -left-24 w-96 h-96 border-4 border-haldi opacity-10 rounded-full pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 border-4 border-pink opacity-10 rounded-full pointer-events-none" />
        <div className="absolute top-1/3 right-10 w-32 h-32 border-2 border-dashed border-haldi opacity-15 rounded-full pointer-events-none" />

        <div className="band-chevron h-3 border-b-[3px] border-ink" />
        <img
          src={EVENT_ASSETS.banner}
          alt={`${config.parentEventName} official artwork`}
          className="block aspect-[4/1] w-full object-cover relative z-10"
        />

        <div className="festival-title relative mx-auto max-w-5xl px-4 pb-12 text-center z-20">
          {/* Decorative top line */}
          <div className="mb-4 flex items-center justify-center gap-3">
            <div className="h-1 w-12 bg-gradient-to-r from-haldi to-pink" />
            <p className="font-deco text-lg text-haldi uppercase tracking-wider">
              {toDisplayName(config.parentEventName)} presents
            </p>
            <div className="h-1 w-12 bg-gradient-to-l from-haldi to-pink" />
          </div>

          <h1 className="font-hero mt-2 break-words text-5xl leading-tight text-haldi [text-shadow:4px_4px_0_rgba(0,0,0,0.3),3px_3px_0_var(--ink)] sm:text-7xl md:text-8xl lg:text-9xl sm:[text-shadow:8px_8px_0_rgba(0,0,0,0.3),5px_5px_0_var(--ink)] drop-shadow-lg">
            <img
              src={EVENT_ASSETS.ideathonLogo}
              alt={config.eventName}
              className="w-3/4 max-w-2xl mx-auto"
            />
          </h1>

          <p className="font-deco text-sm text-haldi uppercase mt-3 tracking-widest">
            by Phoenix · NSEC · Curated by Cybernix
          </p>

          {config.tagline && (
            <p className="font-deco mt-4 text-2xl text-cream italic">{config.tagline}</p>
          )}
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-cream/95 backdrop-blur-sm bg-ink/20 rounded-lg p-4">
            {config.description}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button
              size="lg"
              variant="secondary"
              onClick={scrollToForm}
              disabled={loaded && status !== "open"}
              className="font-bold text-lg"
            >
              <Ticket />{" "}
              {status === "open" || !loaded
                ? "Register your team"
                : status === "full"
                  ? "Registrations full"
                  : "Registration closed"}
            </Button>
            {app.settings.resultsRevealed && (
              <Button
                size="lg"
                variant="outline"
                className="font-bold text-lg border-haldi text-haldi hover:bg-haldi hover:text-ink"
                onClick={() =>
                  document
                    .getElementById("finalists")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              >
                🏆 View Top 20 Teams
              </Button>
            )}
            <div className="brut-sm bg-haldi text-ink px-4 py-2 rounded-lg font-bold">
              <p className="font-mono text-sm">
                {loaded ? app.teams.length : "—"} teams registered
              </p>
            </div>
          </div>

          {(config.eventDates || config.venue) && (
            <p className="mt-6 text-sm font-bold border-t-2 border-dashed border-haldi/50 pt-4">
              {[config.eventDates, config.venue].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>

        <Marquee
          items={[
            config.eventName,
            toDisplayName(config.parentEventName),
            "Phoenix · NSEC",
            "Ideas only",
            "Live lottery",
          ]}
        />
      </section>

      {/* Intro + How it works */}
      <section className="paper border-b-[3px] border-ink">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-end">
            <h2 className="font-hero text-6xl text-primary md:text-7xl">How it works</h2>
            <p className="max-w-xl text-muted-foreground md:pb-2">
              One allocation. Every registered team gets exactly one domain, and every domain gets
              exactly two teams — drawn live by the organisers.
            </p>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className={cn(
                  "brut relative flex flex-col gap-3 p-5",
                  STEP_BG[i],
                  i % 2 ? "lg:translate-y-6" : "",
                )}
              >
                <span className="font-hero absolute right-3 top-1 text-5xl opacity-30">
                  {i + 1}
                </span>
                <s.icon className="size-7" />
                <h3 className="text-lg font-extrabold uppercase leading-tight">{s.title}</h3>
                <p className="text-sm opacity-90">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Registration info + form */}
      <section id="register" className="scroll-mt-12 bg-teal pattern-jaali">
        <div className="mx-auto grid max-w-6xl gap-8 px-3.5 py-12 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.6fr]">
          <aside className="flex flex-col gap-4 text-cream">
            <h2 className="font-hero text-4xl sm:text-6xl text-haldi [text-shadow:3px_3px_0_var(--ink)] sm:[text-shadow:4px_4px_0_var(--ink)]">
              Register your team
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-col sm:gap-3">
              <InfoRow
                label="Team size"
                value={`${config.minTeamSize}–${config.maxTeamSize} members`}
              />
              <InfoRow label="Registered" value={loaded ? `${app.teams.length} teams` : "—"} />
              <div className="col-span-2 pt-1 sm:pt-0">
                <StatusPill status={status} loaded={loaded} />
              </div>
            </div>
            <p className="text-xs sm:text-sm text-cream/90 bg-ink/20 p-3 border-l-4 border-haldi">
              Team leader must be member #1. All members will be contacted for domain updates and
              round schedules.
            </p>
            <div className="brut-sm bg-vermilion/80 border-2 border-haldi p-3 text-xs text-cream">
              <p className="font-black uppercase tracking-wide mb-1">⚠️ Disclaimer</p>
              <p>
                Duplicate registrations with separate emails for the same team will result in
                cancellation of <strong>all</strong> registrations of that team. Register only once.
              </p>
            </div>

            {/* PPT Template Section */}
            <div className="mt-6 pt-6 border-t-2 border-cream/30">
              <h3 className="font-hero text-xl text-haldi mb-3">PPT Submission</h3>
              <a
                href={config.canvaTemplateLink}
                target="_blank"
                rel="noreferrer"
                className="inline-block w-full"
              >
                <button className="w-full brut-sm bg-haldi text-ink font-bold py-3 px-4 rounded-lg hover:bg-haldi/90 transition-colors uppercase tracking-wide">
                  📎 Access PPT Template on Canva
                </button>
              </a>

              <ol className="mt-4 space-y-2 text-xs sm:text-sm">
                <li className="flex gap-2">
                  <span className="font-bold text-haldi min-w-fit">1.</span>
                  <span>Download the PPT from the Canva link</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-haldi min-w-fit">2.</span>
                  <span>Import the PPT in Canva</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-haldi min-w-fit">3.</span>
                  <span>Edit PPT with your own content</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-haldi min-w-fit">4.</span>
                  <span>Convert it to a PDF</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-haldi min-w-fit">5.</span>
                  <span>Share the Google Drive link (Anyone with the link)</span>
                </li>
              </ol>

              <div className="mt-4 brut-sm bg-pink/20 border-2 border-pink p-3 text-xs rounded">
                <p className="font-bold text-pink mb-1">⚠️ Important</p>
                <p className="text-cream">
                  PPT template should be strictly followed. Submissions not adhering to the template
                  may not be accepted.
                </p>
              </div>
            </div>
          </aside>

          <div className="brut-lg bg-cream p-4 sm:p-8">
            {done ? (
              <Success
                team={done}
                onBack={() => {
                  setDone(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ) : !loaded ? (
              <p className="py-20 text-center text-muted-foreground">Loading…</p>
            ) : status !== "open" ? (
              <ClosedState status={status} />
            ) : (
              <TeamForm
                minSize={config.minTeamSize}
                maxSize={config.maxTeamSize}
                submitLabel="Submit registration"
                onSubmit={async (input) => {
                  try {
                    // Call backend API
                    const { getApiUrl } = await import("@/lib/api");
                    const apiUrl = getApiUrl();
                    const url = `${apiUrl}/api/teams`;
                    console.log("🔵 Registering team with API URL:", url);

                    const response = await fetch(url, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(input),
                    });

                    console.log("🟢 Response status:", response.status, response.statusText);

                    if (!response.ok) {
                      let error = { error: "Unknown error" };
                      try {
                        error = await response.json();
                      } catch {
                        console.error("Failed to parse error response");
                      }
                      console.error("❌ Registration failed:", error);

                      // Handle validation errors - check different formats
                      if (error.details && Array.isArray(error.details)) {
                        const fieldErrors: Record<string, string> = {};
                        error.details.forEach((e: any) => {
                          const path = Array.isArray(e.path)
                            ? e.path.join(".")
                            : typeof e.path === "string"
                              ? e.path
                              : "unknown";
                          fieldErrors[path] = e.message;
                        });
                        return { fieldErrors };
                      }
                      return {
                        error:
                          error.error ||
                          `Registration failed (${response.status} ${response.statusText})`,
                      };
                    }

                    const result = await response.json();
                    console.log("✅ Team registered:", result);

                    // Also save locally for offline support
                    const res = registerTeam(getState(), input);
                    if (res.ok) {
                      commit(res.state);
                    }

                    setDone({
                      ...(res.ok
                        ? res.team
                        : {
                            id: "",
                            registrationId: result.registrationId,
                            name: input.teamName,
                            leaderPhone: input.leaderPhone,
                            members: input.members,
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          }),
                    });
                    document.getElementById("register")?.scrollIntoView({ behavior: "smooth" });
                    return undefined;
                  } catch (err) {
                    console.error("🔴 Network error:", err);
                    return { error: err instanceof Error ? err.message : "Network error" };
                  }
                }}
              />
            )}
          </div>
        </div>
      </section>

      {/* PPT Submission Section */}
      <section
        id="ppt-submit"
        className="scroll-mt-12 bg-vermilion pattern-jaali border-t-[3px] border-ink"
      >
        <div className="band-chevron h-3 border-b-[3px] border-ink" />
        <div className="mx-auto grid max-w-6xl gap-8 px-3.5 py-12 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.6fr]">
          <aside className="flex flex-col gap-4 text-cream">
            <h2 className="font-hero text-4xl sm:text-6xl text-haldi [text-shadow:3px_3px_0_var(--ink)] sm:[text-shadow:4px_4px_0_var(--ink)]">
              Submit PPT
            </h2>
            <p className="text-sm sm:text-base text-cream/95 bg-ink/20 p-4 border-l-4 border-haldi">
              Already registered? Submit your presentation link here. Your team's PPT will be
              visible to organizers and judges.
            </p>
            <div className="space-y-2 text-sm">
              <div className="flex items-start gap-2">
                <span className="brut-sm bg-haldi text-ink px-2 py-1 font-mono text-xs font-bold">
                  1
                </span>
                <p>Upload your PPT to Google Drive</p>
              </div>
              <div className="flex items-start gap-2">
                <span className="brut-sm bg-haldi text-ink px-2 py-1 font-mono text-xs font-bold">
                  2
                </span>
                <p>Set sharing to "Anyone with the link can view"</p>
              </div>
              <div className="flex items-start gap-2">
                <span className="brut-sm bg-haldi text-ink px-2 py-1 font-mono text-xs font-bold">
                  3
                </span>
                <p>Enter your team code, email, and paste the link</p>
              </div>
            </div>
          </aside>

          <div className="brut-lg bg-cream p-4 sm:p-8">
            <h3 className="font-hero text-3xl mb-6 text-primary">Presentation Submission</h3>
            <PptSubmissionForm
              isOpen={app.settings.pptSubmissionOpen}
              onSubmit={async (data) => {
                try {
                  const { getApiUrl } = await import("@/lib/api");
                  const apiUrl = getApiUrl();
                  const url = `${apiUrl}/api/teams/ppt`;

                  const response = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(data),
                  });

                  if (!response.ok) {
                    let error = { error: "Submission failed" };
                    try {
                      error = await response.json();
                    } catch {}
                    return { error: error.error };
                  }

                  const result = await response.json();

                  // Immediately refresh teams data to show updated PPT status
                  const { syncTeamsFromBackend } = await import("@/lib/store");
                  syncTeamsFromBackend();

                  return { success: true };
                } catch (err) {
                  return { error: err instanceof Error ? err.message : "Network error" };
                }
              }}
            />
          </div>
        </div>
      </section>

      {/* Top 20 Finalists Section — only visible after admin reveals results */}
      {app.settings.resultsRevealed &&
        (() => {
          const asg = assignmentByTeam(app);
          const finalists = app.teams.filter((t) => t.isFinalist);
          return (
            <section
              id="finalists"
              className="scroll-mt-12 border-t-[3px] border-ink bg-maroon pattern-jaali"
            >
              <div className="band-chevron h-3 border-b-[3px] border-ink" />
              <div className="mx-auto max-w-6xl px-4 py-16">
                <div className="text-center mb-10">
                  <p className="font-deco text-haldi uppercase tracking-widest mb-2">
                    Grand Finale
                  </p>
                  <h2 className="font-hero text-6xl sm:text-8xl text-haldi [text-shadow:4px_4px_0_var(--ink)]">
                    Top 20 Teams
                  </h2>
                  <p className="text-cream/80 mt-3 text-sm">
                    {finalists.length} of 20 teams selected · 2 per domain
                  </p>
                </div>
                {finalists.length === 0 ? (
                  <p className="text-center text-cream/60 py-10">
                    Results will appear here once finalists are announced.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {finalists.map((t, i) => {
                      const a = asg.get(t.id);
                      return (
                        <div key={t.id} className="brut bg-cream text-ink p-4 flex flex-col gap-2">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-muted-foreground">
                              {t.registrationId}
                            </span>
                            <span className="bg-haldi text-ink text-[10px] font-black px-2 py-0.5 uppercase">
                              #{i + 1}
                            </span>
                          </div>
                          <p className="font-hero text-2xl leading-tight">{t.name}</p>
                          {a && (
                            <p className="text-xs font-bold uppercase text-vermilion">
                              {a.domainLabel}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {t.members.length} members
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })()}

      <footer className="border-t-[3px] border-ink bg-ink text-cream">
        <div className="band-chevron h-3" />
        <div className="mx-auto max-w-6xl px-4 py-10 flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-4">
            <img src={EVENT_ASSETS.logo} alt={config.parentEventName} className="h-10 w-auto" />
            <div className="text-sm">
              <p className="font-bold">{config.organiserName}</p>
              <p className="text-cream/70">{config.institutionName}</p>
              <p className="text-cream/50 text-xs mt-1">Curated by Cybernix</p>
            </div>
          </div>
          <div className="text-sm">
            <p className="font-black uppercase tracking-wider text-haldi text-xs mb-3">
              Contact Organizers
            </p>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="font-bold text-cream">Maniratna Roy</span>
                <a
                  href="tel:+917384896860"
                  className="font-mono text-cream/80 hover:text-haldi transition-colors"
                >
                  +91 73848 96860
                </a>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-cream">Ankit Talukdar</span>
                <a
                  href="tel:+919903718955"
                  className="font-mono text-cream/80 hover:text-haldi transition-colors"
                >
                  +91 99037 18955
                </a>
              </div>
            </div>
          </div>
          <p className="text-xs text-cream/60 md:self-end">
            <img
              src={EVENT_ASSETS.ideathonLogo}
              alt={config.eventName}
              className="h-8 w-auto mb-2"
            />
            {config.footerNote || `${config.eventName} · Avaahan '26`}
          </p>
        </div>
      </footer>
    </div>
  );
}

function Marquee({ items }: { items: string[] }) {
  const row = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-y-[3px] border-ink bg-haldi py-2 text-ink" aria-hidden>
      <div className="marquee flex w-max gap-8 whitespace-nowrap">
        {[...row, ...row].map((t, i) => (
          <span key={i} className="font-hero flex items-center gap-8 text-2xl">
            {t} <span className="text-primary">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function CapacityBadge({ count, cap, loaded }: { count: number; cap: number; loaded: boolean }) {
  return (
    <div className="brut-sm bg-cream px-4 py-2 text-ink">
      <p className="font-mono text-xl font-bold">{loaded ? `${count} / ${cap}` : `— / ${cap}`}</p>
      <p className="text-[10px] font-bold uppercase tracking-widest">teams registered</p>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between border-b-2 border-dashed border-cream/40 pb-2">
      <span className="text-xs font-bold uppercase tracking-widest text-cream/80">{label}</span>
      <span className="font-mono text-lg font-bold">{value}</span>
    </div>
  );
}

function StatusPill({ status, loaded }: { status: string; loaded: boolean }) {
  const map = {
    open: ["bg-haldi text-ink", "Registration open"],
    closed: ["bg-ink text-cream", "Registration closed"],
    full: ["bg-pink text-cream", "Registration full"],
  } as const;
  const [cls, label] = map[status as keyof typeof map];
  return (
    <p
      className={cn(
        "brut-sm w-fit px-3 py-1.5 text-sm font-bold uppercase",
        loaded ? cls : "bg-cream text-ink",
      )}
    >
      {loaded ? label : "Checking status…"}
    </p>
  );
}

function ClosedState({ status }: { status: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <Lock className="size-12 text-primary" />
      <h3 className="font-hero text-5xl">
        {status === "full" ? "All slots taken" : "Registration closed"}
      </h3>
      <p className="max-w-sm text-muted-foreground">
        {status === "full"
          ? "Every team slot has been filled. Keep an eye on Phoenix announcements in case a slot opens."
          : "The organisers are not accepting new registrations right now."}
      </p>
    </div>
  );
}

function Success({ team, onBack }: { team: Team; onBack: () => void }) {
  return (
    <div className="pop-in flex flex-col items-center gap-5 py-6 text-center">
      <div className="brut grid size-20 place-items-center rounded-full bg-haldi">
        <PartyPopper className="size-9" />
      </div>
      <h3 className="font-hero text-6xl text-primary">You're in!</h3>
      <p className="text-lg font-bold">{team.name}</p>
      <div className="brut bg-ink px-6 py-4 text-cream">
        <p className="text-[10px] font-bold uppercase tracking-widest text-haldi">
          Registration ID
        </p>
        <p className="font-mono text-3xl font-bold">{team.registrationId}</p>
      </div>
      <p className="text-sm">
        <span className="font-mono font-bold">{team.members.length}</span> members registered
      </p>
      <ul className="max-w-sm space-y-1 text-left text-sm text-muted-foreground">
        <li className="flex gap-2">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Save your registration ID
          — screenshot this.
        </li>
        <li className="flex gap-2">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Organisers will announce
          the live lottery.
        </li>
        <li className="flex gap-2">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Your domain is revealed at
          the draw.
        </li>
      </ul>
      <div className="w-full">
        <a
          href="https://chat.whatsapp.com/EIoZLjF6QY3GIvTSALKr9e?s=sh&p=a&iam=2"
          target="_blank"
          rel="noreferrer"
          className="w-full block"
        >
          <Button className="w-full bg-green-500 hover:bg-green-600 text-white font-bold">
            💬 Join WhatsApp Group
          </Button>
        </a>
        <p className="text-xs text-muted-foreground mt-2 text-center italic">
          Only leads are requested to join
        </p>
      </div>
      <Button variant="outline" onClick={onBack}>
        Back to top
      </Button>
    </div>
  );
}
