import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Play,
  Square,
  Projector,
  X,
  Trophy,
} from "lucide-react";
import { EVENT_ASSETS } from "@/config/event";
import { toDisplayName } from "@/lib/displayNames";
import { commit, getState, lockSync, unlockSync, useAppState } from "@/lib/store";
import {
  assignmentByTeam,
  confirmAssignment,
  domainStats,
  drawSizeFor,
  eligibleTeams,
  isComplete,
  progress,
  sortedTeams,
} from "@/lib/logic";
import { initialLottery, lotteryReducer } from "@/lib/lotteryMachine";
import { secureSample, uid } from "@/lib/random";
import { sfx } from "@/lib/sound";
import { Bar, DomainStatusTag, PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/lottery")({
  head: () => ({
    meta: [
      { title: "Live Lottery · Avahaan Ideathon" },
      { name: "description", content: "Draw and allocate teams live for Avahaan Ideathon." },
      { property: "og:title", content: "Live Lottery · Avahaan Ideathon" },
      { property: "og:description", content: "Draw and allocate teams live for Avahaan Ideathon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LotteryPage,
});

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function LotteryPage() {
  const app = useAppState();
  const [lot, dispatch] = useReducer(lotteryReducer, initialLottery);
  const [ptrA, setPtrA] = useState<string | null>(null);
  const [ptrB, setPtrB] = useState<string | null>(null);
  const [projector, setProjector] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const ptrRef = useRef<{ a: string | null; b: string | null }>({ a: null, b: null });
  const sound = app.settings.soundEnabled;
  const play = useCallback((k: keyof typeof sfx) => {
    if (getState().settings.soundEnabled) sfx[k]();
  }, []);

  const stats = domainStats(app).filter((d) => d.domain.active);
  const teams = sortedTeams(app);
  const asg = assignmentByTeam(app);
  const domName = new Map(app.domains.map((d) => [d.id, d.name]));
  const eligible = eligibleTeams(app);
  const complete = isComplete(app);
  const p = progress(app);
  const current = stats.find((s) => s.domain.id === lot.domainId);
  const drawSize = lot.domainId ? drawSizeFor(app, lot.domainId) : 2;
  const busy = lot.phase === "animating";
  const stopping = useRef(false);

  const clearTimers = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };
  const setA = (v: string | null) => {
    ptrRef.current.a = v;
    setPtrA(v);
  };
  const setB = (v: string | null) => {
    ptrRef.current.b = v;
    setPtrB(v);
  };

  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    if (complete && (lot.phase === "idle" || lot.phase === "domain-selected")) {
      dispatch({ type: "COMPLETE" });
      play("complete");
    }
  }, [complete, lot.phase, play]);
  useEffect(() => {
    const h = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  // Selected domain disappeared or filled from another tab
  useEffect(() => {
    if (lot.phase === "domain-selected" && (!current || current.remaining === 0))
      dispatch({ type: "CLEAR_DOMAIN" });
  }, [lot.phase, current]);

  /* ----- animation (visual only; never decides the result) ----- */
  function startLoops() {
    const ids = eligibleTeams(getState()).map((t) => t.id);
    const hop = (which: "a" | "b") => {
      const other = which === "a" ? ptrRef.current.b : ptrRef.current.a;
      const mine = which === "a" ? ptrRef.current.a : ptrRef.current.b;
      const pool = ids.filter((id) => id !== other && id !== mine);
      const next = pool.length ? pool[Math.floor(Math.random() * pool.length)] : mine;
      if (which === "a") {
        setA(next);
        play("tick");
      } else setB(next);
      timers.current.push(
        window.setTimeout(() => hop(which), which === "a" ? rand(70, 190) : rand(90, 230)),
      );
    };
    hop("a");
    if (drawSize > 1) timers.current.push(window.setTimeout(() => hop("b"), rand(30, 90)));
  }

  /* ----- controls ----- */
  function start() {
    const s = getState();
    if (!lot.domainId) {
      toast.error("Select a domain first.");
      return;
    }
    const size = drawSizeFor(s, lot.domainId);
    if (size === 0) {
      toast.error("All registered teams have already been drawn.");
      return;
    }
    if (eligibleTeams(s).length < size) {
      toast.error(`Need at least ${size} unassigned team(s) to draw.`);
      return;
    }
    stopping.current = false;
    dispatch({ type: "START", drawId: uid("draw") });
    lockSync(); // prevent background poll from overwriting state during draw
    play("start");
    if (reducedMotion()) {
      const ids = eligibleTeams(s).map((t) => t.id);
      setA(ids[0]);
      setB(size > 1 ? ids[1] : null);
    } else startLoops();
  }

  async function stop() {
    if (lot.phase !== "animating" || !lot.domainId || !lot.drawId || stopping.current) return;
    stopping.current = true;
    clearTimers();
    const s = getState();
    const size = drawSizeFor(s, lot.domainId);
    const pool = eligibleTeams(s).map((t) => t.id);
    if (!size || pool.length < size) {
      dispatch({
        type: "STOP_FAILED",
        error: "The available teams or domain changed. Select the domain again.",
      });
      return;
    }
    const result = secureSample(pool, size);
    const r = confirmAssignment(s, lot.domainId, result, lot.drawId);
    if (!r.ok) {
      dispatch({ type: "STOP_FAILED", error: r.error });
      return;
    }

    // Update in-memory state immediately so UI feels instant
    const saved = commit(r.value);
    if (!saved.ok) {
      dispatch({ type: "STOP_FAILED", error: saved.error });
      return;
    }

    setA(null);
    setB(null);
    dispatch({ type: "ALLOCATED", result });
    play("reveal");
    toast.success(`${result.length} teams allocated to ${current?.domain.name}.`);

    // Sync ONLY the new assignments for this draw to the backend (not all assignments)
    // This avoids sending stale in-memory IDs and causing duplicates
    const { syncAllAssignmentsToBackend, syncAssignmentsFromBackend } = await import("@/lib/store");
    const newAssignments = r.value.assignments.filter(
      (a) =>
        a.drawId === r.value.assignments.find((x) => result.includes(x.teamId))?.drawId &&
        result.includes(a.teamId),
    );
    const syncResult = await syncAllAssignmentsToBackend(newAssignments);
    if (!syncResult.success) {
      toast.warning(`Allocation saved locally but DB sync failed: ${syncResult.error}`);
    }
    // Refresh assignments from DB so in-memory state matches exactly what's stored
    await syncAssignmentsFromBackend();
    unlockSync(); // allow background poll again
  }

  async function toggleFs() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current?.requestFullscreen();
    } catch {
      toast.error("Full screen isn't available in this browser.");
    }
  }

  const toggleSound = () =>
    commit({ ...getState(), settings: { ...getState().settings, soundEnabled: !sound } });

  const resultTeams = (lot.result ?? [])
    .map((id) => app.teams.find((t) => t.id === id))
    .filter(Boolean) as typeof teams;
  const statusText: Record<string, string> = {
    idle: lot.result ? "Allocated · select the next domain" : "Select a domain to begin",
    "domain-selected": "Ready — press START SELECTION",
    animating: "Selecting… press STOP",
    resolving: "Locking in…",
    "result-pending": "Result revealed — confirm or redraw",
    confirming: "Saving…",
    completed: "Allocation complete",
    error: "Something needs attention",
  };

  /* ----- render pieces ----- */
  const domainPicker = (
    <section
      aria-label="Domains"
      className={cn(
        projector ? "flex gap-2 overflow-x-auto pb-1" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-5",
      )}
    >
      {stats.map((st, i) => {
        const disabled = busy || lot.phase === "completed";
        const selected = st.domain.id === lot.domainId;
        return (
          <Button
            variant="outline"
            key={st.domain.id}
            type="button"
            disabled={disabled}
            onClick={() => dispatch({ type: "SELECT_DOMAIN", domainId: st.domain.id })}
            aria-pressed={selected}
            className={cn(
              "brut-sm h-auto whitespace-normal normal-case flex shrink-0 flex-col items-start gap-1 p-3 text-left disabled:cursor-not-allowed",
              projector && "w-48",
              selected ? "bg-haldi text-ink" : "bg-card text-ink",
            )}
          >
            <span className="flex w-full items-center justify-between">
              <span className="font-mono text-xs font-bold">{String(i + 1).padStart(2, "0")}</span>
              <span className="border border-ink bg-cream px-1.5 py-0.2 text-[10px] font-bold uppercase">
                {st.assigned.length} teams
              </span>
            </span>
            <span className="line-clamp-2 font-extrabold leading-tight">{st.domain.name}</span>
            <span className="text-[11px] font-bold uppercase text-muted-foreground">
              {st.assigned.length} allocated
            </span>
          </Button>
        );
      })}
    </section>
  );

  const board = (
    <div
      className={cn(
        "grid gap-2.5 sm:gap-3",
        teams.length > 20
          ? "grid-cols-3 sm:grid-cols-6"
          : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5",
      )}
      role="list"
      aria-label="Team board"
    >
      {teams.map((t) => {
        const a = asg.get(t.id);
        const isA = ptrA === t.id;
        const isB = ptrB === t.id;
        const pending = lot.phase === "result-pending" || lot.phase === "confirming";
        const selected = pending && lot.result?.includes(t.id);
        const dim = !!a;
        return (
          <div
            key={t.id}
            role="listitem"
            className={cn(
              "relative flex min-h-[100px] flex-col justify-between border-[3px] border-ink p-2.5 transition-[transform,background-color,box-shadow] duration-100 will-change-transform sm:min-h-[96px]",
              a ? "bg-muted text-muted-foreground" : "bg-cream text-ink shadow-hard-sm",
              isA &&
                !a &&
                "z-10 scale-[1.06] bg-pointer-a text-cream shadow-[0_0_0_4px_var(--pointer-a),6px_6px_0_4px_var(--ink)]",
              isB &&
                !a &&
                "z-10 scale-[1.06] bg-pointer-b text-cream shadow-[0_0_0_4px_var(--pointer-b),6px_6px_0_4px_var(--ink)]",
              selected && "scale-[1.1]",
              dim && "grayscale opacity-60",
            )}
          >
            {(isA || isB) && !a && (
              <span className="absolute -right-2 -top-3 border-2 border-ink bg-haldi px-1.5 font-mono text-xs font-bold text-ink">
                {isA ? "A" : "B"}
              </span>
            )}
            <p
              className={cn(
                "line-clamp-2 break-words font-extrabold leading-tight",
                projector ? "text-lg xl:text-xl" : "text-sm sm:text-base",
              )}
            >
              {t.name}
            </p>
            <p className="mt-1 flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] sm:text-[11px]">
              <span className="truncate">{t.registrationId}</span>
              {a && (
                <span className="max-w-full break-words border border-ink bg-card px-1 font-sans font-bold uppercase text-ink">
                  ✓ {domName.get(a.domainId)}
                </span>
              )}
            </p>
          </div>
        );
      })}
      {teams.length === 0 && (
        <p className="col-span-full py-16 text-center text-muted-foreground">
          No teams registered yet.
        </p>
      )}
    </div>
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      {lot.phase === "animating" ? (
        <Button size="xl" variant="ink" onClick={stop} className="min-w-56">
          <Square className="!size-6" /> STOP
        </Button>
      ) : (
        <Button
          size="xl"
          onClick={start}
          disabled={lot.phase !== "domain-selected" || eligible.length < drawSize}
          className="min-w-56"
        >
          <Play className="!size-6" /> START SELECTION
        </Button>
      )}

      {(lot.phase === "idle" || lot.phase === "result-pending") &&
        lot.result &&
        current?.remaining > 0 && (
          <Button
            size="xl"
            variant="secondary"
            onClick={() => dispatch({ type: "CLEAR_DOMAIN" })}
            className="min-w-56"
          >
            Next Domain →
          </Button>
        )}

      <div className="ml-auto flex gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={toggleSound}
          aria-label={sound ? "Mute sound" : "Unmute sound"}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </Button>
        {projector && (
          <Button
            variant="outline"
            size="icon"
            onClick={toggleFs}
            aria-label={isFs ? "Exit full screen" : "Full screen"}
          >
            {isFs ? <Minimize /> : <Maximize />}
          </Button>
        )}
        <Button
          variant={projector ? "outline" : "secondary"}
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            setProjector(!projector);
          }}
        >
          {projector ? (
            <>
              <X /> Exit projector
            </>
          ) : (
            <>
              <Projector /> Projector mode
            </>
          )}
        </Button>
      </div>
    </div>
  );

  const reveal = lot.result && current && (
    <div
      className="pop-in brut-lg relative overflow-hidden bg-ink p-5 text-cream"
      aria-live="assertive"
    >
      <div className="band-chevron absolute inset-x-0 top-0 h-2" />
      <p className="mt-1 text-xs font-bold uppercase tracking-[0.25em] text-haldi">
        Allocated · {current.domain.name}
      </p>
      <div
        className={cn(
          "mt-3 grid gap-4",
          resultTeams.length > 1 && "md:grid-cols-[1fr_auto_1fr] md:items-center",
        )}
      >
        {resultTeams.map((t, i) => (
          <div key={t.id} className={cn("contents")}>
            {i === 1 && <span className="font-hero hidden text-5xl text-haldi md:block">&</span>}
            <div
              className={cn(
                "border-[3px] border-cream p-4",
                i === 0 ? "bg-pointer-a" : "bg-pointer-b",
              )}
            >
              <p className="font-mono text-xs">{t.registrationId}</p>
              <p className="font-hero break-words text-5xl leading-none md:text-6xl">{t.name}</p>
            </div>
          </div>
        ))}
      </div>
      {current.domain.description && (
        <p className="mt-3 text-sm text-cream/80">{current.domain.description}</p>
      )}
    </div>
  );

  const stage = (
    <div
      ref={stageRef}
      className={cn(
        projector
          ? "fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-maroon pattern-jaali p-4 text-cream lg:p-6"
          : "flex flex-col gap-6",
      )}
    >
      {projector && (
        <div className="flex items-center justify-between gap-4">
          <img
            src={EVENT_ASSETS.logo}
            alt={app.config.parentEventName}
            className="h-10 w-auto brightness-0 invert"
          />
          <p className="font-hero text-4xl text-haldi [text-shadow:3px_3px_0_var(--ink)]">
            {app.config.eventName} · Live Draw
          </p>
          <p className="brut-sm bg-cream px-3 py-1 font-mono text-sm font-bold text-ink">
            {p.confirmed}/{p.requiredSlots} assigned · {p.completedDomains}/{p.totalDomains} domains
          </p>
        </div>
      )}

      <div
        className={cn(
          "brut flex flex-col gap-1 p-4",
          projector ? "bg-haldi text-ink" : "bg-vermilion text-cream",
        )}
      >
        <p className="text-xs font-bold uppercase tracking-[0.25em]">{statusText[lot.phase]}</p>
        <h2
          className={cn(
            "font-hero break-words leading-none",
            projector ? "text-6xl xl:text-7xl" : "text-5xl",
          )}
        >
          {lot.phase === "completed"
            ? "All domains allocated!"
            : current
              ? current.domain.name
              : "No domain selected"}
        </h2>
        {current?.domain.description && (
          <p className="text-sm opacity-90">{current.domain.description}</p>
        )}
        {current && (
          <p className="text-xs font-bold uppercase">
            {current.assigned.length} teams currently allocated · drawing {drawSize} team
            {drawSize > 1 ? "s" : ""}
          </p>
        )}
      </div>

      {projector && (
        <div className="flex flex-col gap-3">
          <div>{domainPicker}</div>
          {(lot.phase === "idle" || lot.phase === "result-pending") &&
            lot.result &&
            current?.remaining > 0 && (
              <Button
                size="lg"
                variant="secondary"
                onClick={() => dispatch({ type: "CLEAR_DOMAIN" })}
                className="w-full text-lg font-bold"
              >
                Next Domain →
              </Button>
            )}
        </div>
      )}

      {lot.phase === "error" && (
        <div
          role="alert"
          className="brut-sm flex flex-wrap items-center gap-3 bg-destructive p-4 text-destructive-foreground"
        >
          <p className="font-bold">{lot.error}</p>
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => {
              setA(null);
              setB(null);
              dispatch({ type: "DISMISS_ERROR" });
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {lot.phase === "completed" ? (
        <div className="pop-in brut-lg flex flex-col items-center gap-4 bg-ink p-10 text-center text-cream">
          <Trophy className="size-14 text-haldi" />
          <p className="font-hero text-6xl text-haldi">Allocation complete</p>
          <p className="font-mono">
            {p.completedDomains} domains · {p.confirmed} assignments
          </p>
          <Button asChild variant="secondary" size="lg" onClick={() => setProjector(false)}>
            <Link to="/admin/results">View final results</Link>
          </Button>
          {board}
        </div>
      ) : (
        <>
          {reveal}
          {board}
          {controls}
        </>
      )}
    </div>
  );

  return (
    <div>
      {!projector && (
        <>
          <PageHeader
            kicker={`${p.confirmed}/${p.requiredSlots} assigned · ${eligible.length} teams in the pool`}
            title="Live Lottery"
          />
          <div className="mb-6 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold uppercase">
              <span>Overall progress</span>
              <span className="font-mono">
                {p.completedDomains}/{p.totalDomains} domains
              </span>
            </div>
            <Bar value={p.confirmed} max={p.requiredSlots} />
          </div>
          {lot.phase !== "completed" && (
            <h2 className="mb-3 text-sm font-bold uppercase tracking-widest">
              1 · Pick a domain{" "}
              {busy && <span className="text-muted-foreground">(locked during draw)</span>}
            </h2>
          )}
          <div className="mb-8">{domainPicker}</div>
          {p.totalTeams !== p.requiredSlots && (
            <p className="brut-sm mb-6 bg-haldi px-4 py-2 text-sm font-semibold">
              Heads up: {p.totalTeams} teams vs {p.requiredSlots} domain slots. The allocation can
              only complete when these match.
            </p>
          )}
        </>
      )}
      {stage}
    </div>
  );
}
