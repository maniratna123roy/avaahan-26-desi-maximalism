import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import { Maximize, Minimize, Volume2, VolumeX, Play, Square, Check, RotateCcw, FastForward, Projector, X, Trophy } from "lucide-react";
import { EVENT_ASSETS } from "@/config/event";
import { commit, getState, useAppState } from "@/lib/store";
import { assignmentByTeam, confirmAssignment, domainStats, drawSizeFor, eligibleTeams, isComplete, progress, sortedTeams } from "@/lib/logic";
import { initialLottery, lotteryReducer } from "@/lib/lotteryMachine";
import { secureSample, uid } from "@/lib/random";
import { sfx } from "@/lib/sound";
import { Bar, ConfirmDialog, DomainStatusTag, PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/lottery")({
  head: () => ({ meta: [{ title: "Live Lottery · Organiser Console" }] }),
  component: LotteryPage,
});

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function LotteryPage() {
  const app = useAppState();
  const [lot, dispatch] = useReducer(lotteryReducer, initialLottery);
  const [ptrA, setPtrA] = useState<string | null>(null);
  const [ptrB, setPtrB] = useState<string | null>(null);
  const [projector, setProjector] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [askRedraw, setAskRedraw] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const ptrRef = useRef<{ a: string | null; b: string | null }>({ a: null, b: null });
  const sound = app.settings.soundEnabled;
  const play = useCallback((k: keyof typeof sfx) => { if (getState().settings.soundEnabled) sfx[k](); }, []);

  const stats = domainStats(app).filter((d) => d.domain.active);
  const teams = sortedTeams(app);
  const asg = assignmentByTeam(app);
  const domName = new Map(app.domains.map((d) => [d.id, d.name]));
  const eligible = eligibleTeams(app);
  const complete = isComplete(app);
  const p = progress(app);
  const current = stats.find((s) => s.domain.id === lot.domainId);
  const drawSize = lot.domainId ? drawSizeFor(app, lot.domainId) : 2;
  const busy = ["animating", "resolving", "result-pending", "confirming"].includes(lot.phase);

  const clearTimers = () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; };
  const setA = (v: string | null) => { ptrRef.current.a = v; setPtrA(v); };
  const setB = (v: string | null) => { ptrRef.current.b = v; setPtrB(v); };

  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    if (complete && (lot.phase === "idle" || lot.phase === "domain-selected")) { dispatch({ type: "COMPLETE" }); play("complete"); }
  }, [complete, lot.phase, play]);
  useEffect(() => {
    const h = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  // Selected domain disappeared or filled from another tab
  useEffect(() => {
    if (lot.phase === "domain-selected" && (!current || current.remaining === 0)) dispatch({ type: "CLEAR_DOMAIN" });
  }, [lot.phase, current]);

  /* ----- animation (visual only; never decides the result) ----- */
  function startLoops() {
    const ids = eligibleTeams(getState()).map((t) => t.id);
    const hop = (which: "a" | "b") => {
      const other = which === "a" ? ptrRef.current.b : ptrRef.current.a;
      const mine = which === "a" ? ptrRef.current.a : ptrRef.current.b;
      const pool = ids.filter((id) => id !== other && id !== mine);
      const next = pool.length ? pool[Math.floor(Math.random() * pool.length)] : mine;
      if (which === "a") { setA(next); play("tick"); } else setB(next);
      timers.current.push(window.setTimeout(() => hop(which), which === "a" ? rand(70, 190) : rand(90, 230)));
    };
    hop("a");
    if (drawSize > 1) timers.current.push(window.setTimeout(() => hop("b"), rand(30, 90)));
  }

  function land(result: string[], instant: boolean) {
    clearTimers();
    if (instant) {
      setA(result[0]); setB(result[1] ?? null);
      dispatch({ type: "LANDED" }); play("reveal");
      return;
    }
    const ids = eligibleTeams(getState()).map((t) => t.id);
    let landed = 0;
    const need = result.length;
    const decel = (which: "a" | "b", target: string, steps: number) => {
      const delays = Array.from({ length: steps }, (_, i) => 90 + i * i * 9 + rand(0, 40));
      let acc = 0;
      delays.forEach((d, i) => {
        acc += d;
        timers.current.push(window.setTimeout(() => {
          if (i === steps - 1) {
            which === "a" ? setA(target) : setB(target);
            play("stop");
            if (++landed === need) timers.current.push(window.setTimeout(() => { dispatch({ type: "LANDED" }); play("reveal"); }, 350));
          } else {
            const other = which === "a" ? result[1] : result[0];
            const pool = ids.filter((x) => x !== other);
            const v = pool[Math.floor(Math.random() * pool.length)];
            which === "a" ? setA(v) : setB(v);
            if (which === "a") play("tick");
          }
        }, acc));
      });
    };
    decel("a", result[0], 9);
    if (result[1]) decel("b", result[1], 12);
  }

  /* ----- controls ----- */
  function start() {
    const s = getState();
    if (!lot.domainId) return toast.error("Select a domain first.");
    const size = drawSizeFor(s, lot.domainId);
    if (size === 0) return toast.error("That domain is already full.");
    if (eligibleTeams(s).length < size) return toast.error(`Need at least ${size} unassigned team(s) to draw.`);
    dispatch({ type: "START", drawId: uid("draw") });
    play("start");
    if (reducedMotion()) {
      const ids = eligibleTeams(s).map((t) => t.id);
      setA(ids[0]); setB(size > 1 ? ids[1] : null);
    } else startLoops();
  }

  function stop() {
    const s = getState();
    // The real, fair result — computed now, independent of where pointers are.
    const pool = eligibleTeams(s).map((t) => t.id);
    const size = Math.min(drawSizeFor(s, lot.domainId!), pool.length);
    const result = secureSample(pool, size);
    dispatch({ type: "STOP", result });
    land(result, reducedMotion());
  }

  function skip() { if (lot.result) land(lot.result, true); }

  function confirm() {
    if (!lot.result || !lot.domainId || !lot.drawId) return;
    dispatch({ type: "CONFIRM" });
    const r = confirmAssignment(getState(), lot.domainId, lot.result, lot.drawId);
    if (!r.ok) return dispatch({ type: "CONFIRM_FAILED", error: r.error });
    const saved = commit(r.value);
    if (!saved.ok) return dispatch({ type: "CONFIRM_FAILED", error: saved.error });
    play("confirm");
    toast.success(`Assignment confirmed for ${current?.domain.name}.`);
    dispatch({ type: "CONFIRMED" });
    setA(null); setB(null);
  }

  function redraw() {
    clearTimers(); setA(null); setB(null);
    dispatch({ type: "REDRAW" });
    setAskRedraw(false);
  }

  async function toggleFs() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current?.requestFullscreen();
    } catch {
      toast.error("Full screen isn't available in this browser.");
    }
  }

  const toggleSound = () => commit({ ...getState(), settings: { ...getState().settings, soundEnabled: !sound } });

  const resultTeams = (lot.result ?? []).map((id) => app.teams.find((t) => t.id === id)).filter(Boolean) as typeof teams;
  const statusText: Record<string, string> = {
    idle: "Select a domain to begin",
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
    <section aria-label="Domains" className={cn(projector ? "flex gap-2 overflow-x-auto pb-1" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-5")}>
      {stats.map((st, i) => {
        const disabled = st.remaining === 0 || busy || lot.phase === "completed";
        const selected = st.domain.id === lot.domainId;
        return (
          <button key={st.domain.id} type="button" disabled={disabled}
            onClick={() => dispatch({ type: "SELECT_DOMAIN", domainId: st.domain.id })}
            aria-pressed={selected}
            className={cn("brut-sm press flex shrink-0 flex-col items-start gap-1 p-3 text-left disabled:cursor-not-allowed",
              projector && "w-48",
              selected ? "bg-haldi text-ink" : "bg-card text-ink",
              st.remaining === 0 && "opacity-50 [&]:hover:transform-none")}>
            <span className="flex w-full items-center justify-between">
              <span className="font-mono text-xs font-bold">{String(i + 1).padStart(2, "0")}</span>
              <DomainStatusTag status={st.status} />
            </span>
            <span className="line-clamp-2 font-extrabold leading-tight">{st.domain.name}</span>
            <span className="text-[11px] font-bold uppercase text-muted-foreground">{st.assigned.length}/{st.domain.capacity} · {st.remaining} left</span>
          </button>
        );
      })}
    </section>
  );

  const board = (
    <div className={cn("grid gap-2.5 sm:gap-3", teams.length > 20 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5")} role="list" aria-label="Team board">
      {teams.map((t) => {
        const a = asg.get(t.id);
        const isA = ptrA === t.id;
        const isB = ptrB === t.id;
        const pending = lot.phase === "result-pending" || lot.phase === "confirming";
        const selected = pending && lot.result?.includes(t.id);
        const dim = !!a || (pending && !selected);
        return (
          <div key={t.id} role="listitem"
            className={cn(
              "relative flex min-h-[84px] flex-col justify-between border-[3px] border-ink p-2.5 transition-[transform,background-color,box-shadow] duration-100 will-change-transform sm:min-h-[96px]",
              a ? "bg-muted text-muted-foreground" : "bg-cream text-ink shadow-hard-sm",
              isA && !a && "z-10 scale-[1.06] bg-pointer-a text-cream shadow-[0_0_0_4px_var(--pointer-a),6px_6px_0_4px_var(--ink)]",
              isB && !a && "z-10 scale-[1.06] bg-pointer-b text-cream shadow-[0_0_0_4px_var(--pointer-b),6px_6px_0_4px_var(--ink)]",
              selected && "scale-[1.1]",
              dim && !isA && !isB && "opacity-45",
            )}>
            {(isA || isB) && !a && (
              <span className="absolute -right-2 -top-3 border-2 border-ink bg-haldi px-1.5 font-mono text-xs font-bold text-ink">{isA ? "A" : "B"}</span>
            )}
            <p className={cn("line-clamp-2 break-words font-extrabold leading-tight", projector ? "text-lg xl:text-xl" : "text-sm sm:text-base")}>{t.name}</p>
            <p className="mt-1 flex items-center justify-between gap-1 font-mono text-[10px] sm:text-[11px]">
              <span className="truncate">{t.registrationId}</span>
              {a && <span className="shrink-0 border border-ink bg-card px-1 font-sans font-bold uppercase text-ink">✓ {domName.get(a.domainId)}</span>}
            </p>
          </div>
        );
      })}
      {teams.length === 0 && <p className="col-span-full py-16 text-center text-muted-foreground">No teams registered yet.</p>}
    </div>
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      {lot.phase === "animating" ? (
        <Button size="xl" variant="ink" onClick={stop} className="min-w-56"><Square className="!size-6" /> STOP</Button>
      ) : lot.phase === "resolving" ? (
        <Button size="xl" variant="outline" onClick={skip}><FastForward className="!size-6" /> Skip animation</Button>
      ) : lot.phase === "result-pending" || lot.phase === "confirming" ? (
        <>
          <Button size="xl" variant="teal" onClick={confirm} disabled={lot.phase === "confirming"}><Check className="!size-6" /> CONFIRM ASSIGNMENT</Button>
          <Button size="xl" variant="outline" onClick={() => (document.fullscreenElement ? redraw() : setAskRedraw(true))} disabled={lot.phase === "confirming"}><RotateCcw className="!size-6" /> REDRAW</Button>
        </>
      ) : (
        <Button size="xl" onClick={start} disabled={lot.phase !== "domain-selected" || eligible.length < drawSize} className="min-w-56">
          <Play className="!size-6" /> START SELECTION
        </Button>
      )}
      <div className="ml-auto flex gap-2">
        <Button variant="outline" size="icon" onClick={toggleSound} aria-label={sound ? "Mute sound" : "Unmute sound"}>{sound ? <Volume2 /> : <VolumeX />}</Button>
        {projector && <Button variant="outline" size="icon" onClick={toggleFs} aria-label={isFs ? "Exit full screen" : "Full screen"}>{isFs ? <Minimize /> : <Maximize />}</Button>}
        <Button variant={projector ? "outline" : "secondary"} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); setProjector(!projector); }}>
          {projector ? <><X /> Exit projector</> : <><Projector /> Projector mode</>}
        </Button>
      </div>
    </div>
  );

  const reveal = (lot.phase === "result-pending" || lot.phase === "confirming") && current && (
    <div className="pop-in brut-lg relative overflow-hidden bg-ink p-5 text-cream" aria-live="assertive">
      <div className="band-chevron absolute inset-x-0 top-0 h-2" />
      <p className="mt-1 text-xs font-bold uppercase tracking-[0.25em] text-haldi">
        Slot {current.assigned.length + 1}{resultTeams.length > 1 ? `–${current.assigned.length + 2}` : ""} of {current.domain.capacity} · {current.domain.name}
      </p>
      <div className={cn("mt-3 grid gap-4", resultTeams.length > 1 && "md:grid-cols-[1fr_auto_1fr] md:items-center")}>
        {resultTeams.map((t, i) => (
          <div key={t.id} className={cn("contents")}>
            {i === 1 && <span className="font-hero hidden text-5xl text-haldi md:block">&</span>}
            <div className={cn("border-[3px] border-cream p-4", i === 0 ? "bg-pointer-a" : "bg-pointer-b")}>
              <p className="font-mono text-xs">Pointer {i === 0 ? "A" : "B"} · {t.registrationId}</p>
              <p className="font-hero break-words text-5xl leading-none md:text-6xl">{t.name}</p>
            </div>
          </div>
        ))}
      </div>
      {current.domain.description && <p className="mt-3 text-sm text-cream/80">{current.domain.description}</p>}
    </div>
  );

  const stage = (
    <div ref={stageRef} className={cn(projector ? "fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-maroon pattern-jaali p-4 text-cream lg:p-6" : "flex flex-col gap-6")}>
      {projector && (
        <div className="flex items-center justify-between gap-4">
          <img src={EVENT_ASSETS.logo} alt={app.config.parentEventName} className="h-10 w-auto brightness-0 invert" />
          <p className="font-hero text-4xl text-haldi [text-shadow:3px_3px_0_var(--ink)]">{app.config.eventName} · Live Draw</p>
          <p className="brut-sm bg-cream px-3 py-1 font-mono text-sm font-bold text-ink">{p.confirmed}/{p.requiredSlots} assigned · {p.completedDomains}/{p.totalDomains} domains</p>
        </div>
      )}

      <div className={cn("brut flex flex-col gap-1 p-4", projector ? "bg-haldi text-ink" : "bg-vermilion text-cream")}>
        <p className="text-xs font-bold uppercase tracking-[0.25em]">{statusText[lot.phase]}</p>
        <h2 className={cn("font-hero break-words leading-none", projector ? "text-6xl xl:text-7xl" : "text-5xl")}>
          {lot.phase === "completed" ? "All domains allocated!" : current ? current.domain.name : "No domain selected"}
        </h2>
        {current?.domain.description && <p className="text-sm opacity-90">{current.domain.description}</p>}
        {current && <p className="text-xs font-bold uppercase">{current.assigned.length}/{current.domain.capacity} filled · drawing {drawSize} team{drawSize > 1 ? "s" : ""}</p>}
      </div>

      {projector && domainPicker}

      {lot.phase === "error" && (
        <div role="alert" className="brut-sm flex flex-wrap items-center gap-3 bg-destructive p-4 text-destructive-foreground">
          <p className="font-bold">{lot.error}</p>
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => { redraw(); }}>Discard & redraw</Button>
        </div>
      )}

      {lot.phase === "completed" ? (
        <div className="pop-in brut-lg flex flex-col items-center gap-4 bg-ink p-10 text-center text-cream">
          <Trophy className="size-14 text-haldi" />
          <p className="font-hero text-6xl text-haldi">Allocation complete</p>
          <p className="font-mono">{p.completedDomains} domains · {p.confirmed} assignments</p>
          <Button asChild variant="secondary" size="lg" onClick={() => setProjector(false)}><Link to="/admin/results">View final results</Link></Button>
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
          <PageHeader kicker={`${p.confirmed}/${p.requiredSlots} assigned · ${eligible.length} teams in the pool`} title="Live Lottery" />
          <div className="mb-6 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold uppercase"><span>Overall progress</span><span className="font-mono">{p.completedDomains}/{p.totalDomains} domains</span></div>
            <Bar value={p.confirmed} max={p.requiredSlots} />
          </div>
          {lot.phase !== "completed" && <h2 className="mb-3 text-sm font-bold uppercase tracking-widest">1 · Pick a domain {busy && <span className="text-muted-foreground">(locked during draw)</span>}</h2>}
          {lot.phase !== "completed" && <div className="mb-8">{domainPicker}</div>}
          {p.totalTeams !== p.requiredSlots && (
            <p className="brut-sm mb-6 bg-haldi px-4 py-2 text-sm font-semibold">
              Heads up: {p.totalTeams} teams vs {p.requiredSlots} domain slots. The allocation can only complete when these match.
            </p>
          )}
        </>
      )}
      {stage}
      <ConfirmDialog open={askRedraw} onOpenChange={setAskRedraw} destructive={false}
        title="Redraw this domain?" confirmLabel="Redraw"
        description={<p>The revealed teams will be discarded. Nothing is saved and both teams go back into the pool.</p>}
        onConfirm={redraw} />
    </div>
  );
}
