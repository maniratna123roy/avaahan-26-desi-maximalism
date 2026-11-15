/** Explicit lottery state machine. Transient — never persisted (a refresh returns to idle). */
export type LotteryPhase =
  | "idle"
  | "domain-selected"
  | "animating"
  | "resolving"
  | "result-pending"
  | "confirming"
  | "completed"
  | "error";

export interface LotteryState {
  phase: LotteryPhase;
  domainId: string | null;
  result: string[] | null;
  drawId: string | null;
  error: string | null;
}

export type LotteryAction =
  | { type: "SELECT_DOMAIN"; domainId: string }
  | { type: "CLEAR_DOMAIN" }
  | { type: "START"; drawId: string }
  | { type: "STOP"; result: string[] }
  | { type: "LANDED" }
  | { type: "CONFIRM" }
  | { type: "CONFIRMED" }
  | { type: "CONFIRM_FAILED"; error: string }
  | { type: "REDRAW" }
  | { type: "COMPLETE" }
  | { type: "DISMISS_ERROR" };

export type ImmediateLotteryAction =
  LotteryAction | { type: "ALLOCATED"; result: string[] } | { type: "STOP_FAILED"; error: string };

export const initialLottery: LotteryState = {
  phase: "idle",
  domainId: null,
  result: null,
  drawId: null,
  error: null,
};

const ALLOWED: Record<LotteryAction["type"], LotteryPhase[]> = {
  SELECT_DOMAIN: ["idle", "domain-selected", "error"],
  CLEAR_DOMAIN: ["domain-selected", "error"],
  START: ["domain-selected"],
  STOP: ["animating"],
  LANDED: ["resolving"],
  CONFIRM: ["result-pending"],
  CONFIRMED: ["confirming"],
  CONFIRM_FAILED: ["confirming"],
  REDRAW: ["result-pending", "error"],
  COMPLETE: ["idle", "domain-selected"],
  DISMISS_ERROR: ["error"],
};

export const canDo = (phase: LotteryPhase, type: LotteryAction["type"]) =>
  ALLOWED[type].includes(phase);

export function lotteryReducer(s: LotteryState, a: ImmediateLotteryAction): LotteryState {
  if (a.type === "ALLOCATED") {
    if (s.phase !== "animating") return s;
    return { ...s, phase: "idle", result: a.result, error: null };
  }
  if (a.type === "STOP_FAILED") {
    if (s.phase !== "animating") return s;
    return { ...s, phase: "error", error: a.error, result: null };
  }
  if (!canDo(s.phase, a.type)) return s; // invalid transitions are ignored
  switch (a.type) {
    case "SELECT_DOMAIN":
      return { ...initialLottery, phase: "domain-selected", domainId: a.domainId };
    case "CLEAR_DOMAIN":
      return initialLottery;
    case "START":
      return { ...s, phase: "animating", drawId: a.drawId, result: null, error: null };
    case "STOP":
      return { ...s, phase: "resolving", result: a.result };
    case "LANDED":
      return { ...s, phase: "result-pending" };
    case "CONFIRM":
      return { ...s, phase: "confirming" };
    case "CONFIRMED":
      return initialLottery; // manual progression: organiser picks next domain
    case "CONFIRM_FAILED":
      return { ...s, phase: "error", error: a.error };
    case "REDRAW":
      return { ...s, phase: "domain-selected", result: null, drawId: null, error: null };
    case "COMPLETE":
      return { ...initialLottery, phase: "completed" };
    case "DISMISS_ERROR":
      return {
        ...s,
        phase: s.domainId ? "domain-selected" : "idle",
        error: null,
        result: null,
        drawId: null,
      };
  }
}
