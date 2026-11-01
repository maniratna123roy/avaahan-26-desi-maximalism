import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PartyPopper, Users, Ticket, Sparkles, Tv, Target, Lock, CircleCheck } from "lucide-react";
import { EVENT_ASSETS } from "@/config/event";
import { commit, getState, useAppState, useStoreLoaded } from "@/lib/store";
import { registerTeam, registrationState } from "@/lib/logic";
import { TeamForm } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";
import type { Team } from "@/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ideathon · Avaahan '26 — Register your team" },
      { name: "description", content: "Register your team for the intra-college Ideathon by Phoenix, NSEC — part of Avaahan '26." },
      { property: "og:title", content: "Ideathon · Avaahan '26" },
      { property: "og:description", content: "Form a team of 2–4 and register for the Ideathon by Phoenix, NSEC." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PublicPage,
});

const STEPS = [
  { icon: Users, title: "Form your team", text: "2 to 4 members, one leader." },
  { icon: Ticket, title: "Register", text: "Fill the form below. Get your registration ID." },
  { icon: Sparkles, title: "Wait for the draw", text: "Organisers close registrations." },
  { icon: Tv, title: "Watch it live", text: "A live lottery on the big screen." },
  { icon: Target, title: "Get your domain", text: "Two teams per domain. No choosing — fate decides." },
];
const STEP_BG = ["bg-vermilion text-cream", "bg-haldi", "bg-teal text-cream", "bg-pink text-cream", "bg-indigo text-cream"];

function PublicPage() {
  const app = useAppState();
  const loaded = useStoreLoaded();
  const { config } = app;
  const status = registrationState(app);
  const [done, setDone] = useState<Team | null>(null);

  const scrollToForm = () => document.getElementById("register")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b-[3px] border-ink bg-cream">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <img src={EVENT_ASSETS.logo} alt={config.parentEventName} className="h-8 w-auto sm:h-9" />
            <span className="hidden h-7 w-[3px] bg-ink sm:block" />
            <span className="hidden text-xs font-bold uppercase leading-tight tracking-wider sm:block">
              {config.eventName}
              <br />
              <span className="text-muted-foreground">by Phoenix · NSEC</span>
            </span>
          </div>
          <Button size="sm" onClick={scrollToForm}>Register</Button>
        </div>
      </header>

      {/* Hero */}
      <section className="relative bg-maroon pattern-jaali text-cream">
        <div className="band-chevron h-3 border-b-[3px] border-ink" />
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-20 pt-10 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:pt-16">
          <div className="relative">
            <p className="sticker inline-block bg-haldi px-3 py-1 text-xs font-bold uppercase tracking-widest text-ink">
              {config.parentEventName} presents
            </p>
            <h1 className="font-hero mt-5 text-[clamp(4.5rem,15vw,10rem)] text-haldi [text-shadow:6px_6px_0_var(--ink)]">
              {config.eventName}
            </h1>
            {config.tagline && <p className="font-hero mt-2 text-3xl text-pink [text-shadow:3px_3px_0_var(--ink)]">{config.tagline}</p>}
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-cream/90">{config.description}</p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button size="xl" variant="secondary" onClick={scrollToForm} disabled={loaded && status !== "open"}>
                {status === "open" || !loaded ? "Register your team" : status === "full" ? "Registrations full" : "Registration closed"}
              </Button>
              <CapacityBadge count={app.teams.length} cap={config.registrationCapacity} loaded={loaded} />
            </div>
            {(config.eventDates || config.venue) && (
              <dl className="mt-8 flex flex-wrap gap-6 text-sm">
                {config.eventDates && (<div><dt className="text-xs uppercase tracking-widest text-haldi">When</dt><dd className="font-bold">{config.eventDates}</dd></div>)}
                {config.venue && (<div><dt className="text-xs uppercase tracking-widest text-haldi">Where</dt><dd className="font-bold">{config.venue}</dd></div>)}
              </dl>
            )}
          </div>

          <div className="relative">
            <div className="absolute -inset-6 -z-0 hidden spin-slow rounded-full border-[3px] border-dashed border-haldi/40 lg:block" aria-hidden />
            <figure className="relative rotate-2 border-4 border-ink bg-haldi p-2 shadow-hard-lg">
              <img src={EVENT_ASSETS.banner} alt={`${config.parentEventName} banner`} className="aspect-[4/1] w-full border-2 border-ink object-cover" />
              <figcaption className="flex items-center justify-between px-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-ink">
                <span>Phoenix · NSEC</span>
                <span className="font-deco text-sm normal-case tracking-normal">आवाहन</span>
              </figcaption>
            </figure>
            <div className="sticker absolute -bottom-8 -left-3 rotate-[-8deg] bg-pink px-4 py-2 text-cream">
              <p className="font-hero text-2xl">2–4 per team</p>
            </div>
            <div className="sticker absolute -right-2 -top-6 rotate-[7deg] bg-teal px-4 py-2 text-cream">
              <p className="font-hero text-2xl">Live lottery!</p>
            </div>
          </div>
        </div>
        <Marquee items={[config.eventName, config.parentEventName, "Phoenix · NSEC", "Ideas only", "Register now"]} />
      </section>

      {/* Intro + How it works */}
      <section className="paper border-b-[3px] border-ink">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-end">
            <h2 className="font-hero text-6xl text-primary md:text-7xl">How it works</h2>
            <p className="max-w-xl text-muted-foreground md:pb-2">
              One allocation. Every registered team gets exactly one domain, and every domain gets exactly two teams — drawn live by the organisers.
            </p>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className={cn("brut relative flex flex-col gap-3 p-5", STEP_BG[i], i % 2 ? "lg:translate-y-6" : "")}>
                <span className="font-hero absolute right-3 top-1 text-5xl opacity-30">{i + 1}</span>
                <s.icon className="size-7" />
                <h3 className="text-lg font-extrabold uppercase leading-tight">{s.title}</h3>
                <p className="text-sm opacity-90">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Registration info + form */}
      <section id="register" className="scroll-mt-16 bg-teal pattern-jaali">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-[1fr_1.6fr]">
          <aside className="flex flex-col gap-5 text-cream">
            <h2 className="font-hero text-6xl text-haldi [text-shadow:4px_4px_0_var(--ink)] md:text-7xl">Register your team</h2>
            <InfoRow label="Team size" value={`${config.minTeamSize}–${config.maxTeamSize} members`} />
            <InfoRow label="Capacity" value={`${config.registrationCapacity} teams`} />
            <InfoRow label="Registered" value={loaded ? `${app.teams.length} / ${config.registrationCapacity}` : "—"} />
            <StatusPill status={status} loaded={loaded} />
            <p className="text-sm text-cream/80">
              The team leader is member #1. Each email can be used only once across all teams.
            </p>
          </aside>

          <div className="brut-lg bg-cream p-5 sm:p-8">
            {done ? (
              <Success team={done} onBack={() => { setDone(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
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
                  const res = registerTeam(getState(), input);
                  if (!res.ok) return { error: res.error, fieldErrors: res.fieldErrors };
                  const saved = commit(res.state);
                  if (!saved.ok) return { error: saved.error };
                  setDone(res.team);
                  document.getElementById("register")?.scrollIntoView({ behavior: "smooth" });
                }}
              />
            )}
          </div>
        </div>
      </section>

      <footer className="border-t-[3px] border-ink bg-ink text-cream">
        <div className="band-chevron h-3" />
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <img src={EVENT_ASSETS.logo} alt={config.parentEventName} className="h-10 w-auto" />
            <div className="text-sm">
              <p className="font-bold">{config.organiserName}</p>
              <p className="text-cream/70">{config.institutionName}</p>
            </div>
          </div>
          <p className="text-xs text-cream/60">{config.footerNote || `${config.eventName} · ${config.parentEventName}`}</p>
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
  return <p className={cn("brut-sm w-fit px-3 py-1.5 text-sm font-bold uppercase", loaded ? cls : "bg-cream text-ink")}>{loaded ? label : "Checking status…"}</p>;
}

function ClosedState({ status }: { status: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <Lock className="size-12 text-primary" />
      <h3 className="font-hero text-5xl">{status === "full" ? "All slots taken" : "Registration closed"}</h3>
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
        <p className="text-[10px] font-bold uppercase tracking-widest text-haldi">Registration ID</p>
        <p className="font-mono text-3xl font-bold">{team.registrationId}</p>
      </div>
      <p className="text-sm"><span className="font-mono font-bold">{team.members.length}</span> members registered</p>
      <ul className="max-w-sm space-y-1 text-left text-sm text-muted-foreground">
        <li className="flex gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Save your registration ID — screenshot this.</li>
        <li className="flex gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Organisers will announce the live lottery.</li>
        <li className="flex gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> Your domain is revealed at the draw.</li>
      </ul>
      <Button variant="outline" onClick={onBack}>Back to top</Button>
    </div>
  );
}
