import { describe, expect, it } from "vitest";
import { secureRandomInt, secureSample } from "@/lib/random";
import {
  confirmAssignment,
  createDefaultState,
  deleteTeam,
  domainStats,
  eligibleTeams,
  isComplete,
  registerTeam,
  registrationState,
  setRegistrationOpen,
} from "@/lib/logic";
import { lotteryReducer, initialLottery } from "@/lib/lotteryMachine";
import { csvEscape } from "@/lib/export";
import type { AppState } from "@/types";

const input = (i: number) => ({
  teamName: `Team ${i}`,
  leaderPhone: "9876543210",
  members: [
    { name: `Lead ${String.fromCharCode(65 + i)}`, email: `lead${i}@x.in` },
    { name: `Member ${String.fromCharCode(65 + i)}`, email: `mem${i}@x.in` },
  ],
});

function withTeams(n: number): AppState {
  let s = createDefaultState();
  for (let i = 1; i <= n; i++) {
    const r = registerTeam(s, input(i));
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  return s;
}

describe("registration rules", () => {
  it("caps registrations at 20 teams", () => {
    const s = withTeams(20);
    expect(registrationState(s)).toBe("full");
    expect(registerTeam(s, input(21)).ok).toBe(false);
  });
  it("rejects a team with only one member", () => {
    const r = registerTeam(createDefaultState(), { ...input(1), members: [input(1).members[0]] });
    expect(r.ok).toBe(false);
  });
  it("rejects more than four members", () => {
    const members = [1, 2, 3, 4, 5].map((k) => ({
      name: `Person ${String.fromCharCode(65 + k)}`,
      email: `p${k}@x.in`,
    }));
    expect(registerTeam(createDefaultState(), { ...input(1), members }).ok).toBe(false);
  });
  it("rejects a reused email across teams, case-insensitively", () => {
    const s = withTeams(1);
    const r = registerTeam(s, {
      ...input(2),
      members: [{ name: "A B", email: "LEAD1@x.in" }, input(2).members[1]],
    });
    expect(r.ok).toBe(false);
  });
  it("rejects duplicate team names ignoring case and spaces", () => {
    const r = registerTeam(withTeams(1), { ...input(2), teamName: "  team   1 " });
    expect(r.ok).toBe(false);
  });
  it("does not reopen after deletion when closed by admin", () => {
    let s = setRegistrationOpen(withTeams(20), false);
    const del = deleteTeam(s, s.teams[0].id);
    if (!del.ok) throw new Error();
    s = del.value;
    expect(registrationState(s)).toBe("closed");
  });
  it("keeps registration IDs unique after a deletion", () => {
    let s = withTeams(3);
    const del = deleteTeam(s, s.teams[2].id);
    if (!del.ok) throw new Error();
    const r = registerTeam(del.value, input(9));
    if (!r.ok) throw new Error();
    s = r.state;
    expect(new Set(s.teams.map((t) => t.registrationId)).size).toBe(3);
    expect(r.team.registrationId).toBe("AVH-IDEA-0004");
  });
});

describe("allocation rules", () => {
  it("assigns exactly two teams together and removes both from the next pool", () => {
    const s = withTeams(4);
    expect(confirmAssignment(s, s.domains[0].id, [s.teams[0].id], "single").ok).toBe(false);
    const r = confirmAssignment(s, s.domains[0].id, [s.teams[0].id, s.teams[1].id], "pair");
    if (!r.ok) throw new Error(r.error);
    expect(domainStats(r.value)[0]).toMatchObject({ remaining: 0, status: "complete" });
    expect(domainStats(r.value)[0].assigned).toHaveLength(2);
    expect(eligibleTeams(r.value).map((t) => t.id)).toEqual([s.teams[2].id, s.teams[3].id]);
  });
  it("never puts a third team into a domain", () => {
    let s = withTeams(20);
    const d = s.domains[0].id;
    const r1 = confirmAssignment(s, d, [s.teams[0].id, s.teams[1].id], "draw1");
    if (!r1.ok) throw new Error(r1.error);
    s = r1.value;
    expect(confirmAssignment(s, d, [s.teams[2].id], "draw2").ok).toBe(false);
  });
  it("never assigns a team twice", () => {
    let s = withTeams(20);
    const r1 = confirmAssignment(s, s.domains[0].id, [s.teams[0].id, s.teams[1].id], "d1");
    if (!r1.ok) throw new Error();
    s = r1.value;
    expect(confirmAssignment(s, s.domains[1].id, [s.teams[0].id, s.teams[2].id], "d2").ok).toBe(
      false,
    );
    expect(eligibleTeams(s)).toHaveLength(18);
  });
  it("rejects the same team twice in one draw and saves nothing", () => {
    const s = withTeams(20);
    const r = confirmAssignment(s, s.domains[0].id, [s.teams[0].id, s.teams[0].id], "d1");
    expect(r.ok).toBe(false);
  });
  it("completes only when all 10 domains have exactly 2 teams", () => {
    let s = withTeams(20);
    for (let i = 0; i < 10; i++) {
      expect(isComplete(s)).toBe(false);
      const r = confirmAssignment(
        s,
        s.domains[i].id,
        [s.teams[2 * i].id, s.teams[2 * i + 1].id],
        `d${i}`,
      );
      if (!r.ok) throw new Error(r.error);
      s = r.value;
    }
    expect(isComplete(s)).toBe(true);
    expect(domainStats(s).every((d) => d.assigned.length === 2)).toBe(true);
  });
  it("deleting an assigned team frees its slot", () => {
    let s = withTeams(20);
    const r = confirmAssignment(s, s.domains[0].id, [s.teams[0].id, s.teams[1].id], "d1");
    if (!r.ok) throw new Error();
    const del = deleteTeam(r.value, s.teams[0].id);
    if (!del.ok) throw new Error();
    s = del.value;
    expect(domainStats(s)[0].remaining).toBe(1);
  });
});

describe("fair random selection", () => {
  it("returns distinct items", () => {
    for (let i = 0; i < 200; i++) {
      const pick = secureSample([1, 2, 3, 4, 5], 2);
      expect(new Set(pick).size).toBe(2);
    }
  });
  it("is roughly uniform over 20 teams", () => {
    const counts = new Array(20).fill(0);
    const N = 40000;
    for (let i = 0; i < N; i++) counts[secureRandomInt(20)]++;
    for (const c of counts) expect(Math.abs(c - N / 20)).toBeLessThan((N / 20) * 0.1);
  });
});

describe("lottery state machine", () => {
  it("Stop allocation releases the next domain without requiring confirmation", () => {
    let s = lotteryReducer(initialLottery, { type: "SELECT_DOMAIN", domainId: "d1" });
    s = lotteryReducer(s, { type: "START", drawId: "draw" });
    s = lotteryReducer(s, { type: "ALLOCATED", result: ["a", "b"] });
    expect(s).toMatchObject({ phase: "idle", domainId: "d1", result: ["a", "b"] });
    s = lotteryReducer(s, { type: "SELECT_DOMAIN", domainId: "d2" });
    expect(s).toMatchObject({ phase: "domain-selected", domainId: "d2", result: null });
  });
  it("ignores STOP before START and confirm before result", () => {
    let s = lotteryReducer(initialLottery, { type: "STOP", result: ["a"] });
    expect(s.phase).toBe("idle");
    s = lotteryReducer(lotteryReducer(s, { type: "SELECT_DOMAIN", domainId: "d" }), {
      type: "CONFIRM",
    });
    expect(s.phase).toBe("domain-selected");
  });
  it("redraw keeps the same domain and clears the result", () => {
    let s = lotteryReducer(initialLottery, { type: "SELECT_DOMAIN", domainId: "d" });
    s = lotteryReducer(s, { type: "START", drawId: "x" });
    s = lotteryReducer(s, { type: "STOP", result: ["a", "b"] });
    s = lotteryReducer(s, { type: "LANDED" });
    s = lotteryReducer(s, { type: "REDRAW" });
    expect(s).toMatchObject({ phase: "domain-selected", domainId: "d", result: null });
  });
});

describe("csv", () => {
  it("escapes commas and quotes", () => {
    expect(csvEscape('Team "A", B')).toBe('"Team ""A"", B"');
  });
});
