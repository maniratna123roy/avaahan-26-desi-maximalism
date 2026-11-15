import { DEFAULT_CONFIG, SCHEMA_VERSION } from "@/config/event";
import type {
  Activity,
  ActivityType,
  AppState,
  Assignment,
  Domain,
  RegistrationState,
  Result,
  Team,
} from "@/types";
import { uid } from "./random";
import { validateRegistration, type FieldErrors, type RegistrationInput } from "./validation";

/* ---------- defaults ---------- */

export function makeDefaultDomains(count: number, capacity: number, now: string): Domain[] {
  return Array.from({ length: count }, (_, i) => ({
    id: uid("dom"),
    name: `Domain ${String(i + 1).padStart(2, "0")}`,
    description: "",
    order: i + 1,
    capacity,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));
}

export function createDefaultState(now = new Date().toISOString()): AppState {
  return {
    version: SCHEMA_VERSION,
    config: { ...DEFAULT_CONFIG },
    settings: { registrationOpen: true, soundEnabled: true, pptSubmissionOpen: false },
    teams: [],
    domains: makeDefaultDomains(DEFAULT_CONFIG.domainCount, DEFAULT_CONFIG.teamsPerDomain, now),
    assignments: [],
    activity: [],
    registrationSequence: 0,
  };
}

function log(
  state: AppState,
  type: ActivityType,
  description: string,
  entityId?: string,
  now?: string,
): Activity[] {
  const entry: Activity = {
    id: uid("act"),
    type,
    entityId,
    description,
    timestamp: now ?? new Date().toISOString(),
  };
  return [entry, ...state.activity].slice(0, 500);
}

/* ---------- selectors ---------- */

export const confirmedAssignments = (s: AppState) =>
  s.assignments.filter((a) => a.status === "confirmed");

export function assignmentByTeam(s: AppState): Map<string, Assignment> {
  return new Map(confirmedAssignments(s).map((a) => [a.teamId, a]));
}

export const sortedTeams = (s: AppState) =>
  [...s.teams].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.registrationId.localeCompare(b.registrationId),
  );

export const activeDomains = (s: AppState) =>
  [...s.domains].filter((d) => d.active).sort((a, b) => a.order - b.order);

export type DomainStatus = "pending" | "partial" | "complete";

export interface DomainStat {
  domain: Domain;
  assigned: Assignment[];
  remaining: number;
  status: DomainStatus;
}

export function domainStats(s: AppState): DomainStat[] {
  const conf = confirmedAssignments(s);
  return [...s.domains]
    .sort((a, b) => a.order - b.order)
    .map((domain) => {
      const assigned = conf.filter((a) => a.domainId === domain.id);
      const remaining = Number.MAX_SAFE_INTEGER;
      const status: DomainStatus = assigned.length === 0 ? "pending" : "complete";
      return { domain, assigned, remaining, status };
    });
}

export function registrationState(s: AppState): RegistrationState {
  if (s.teams.length >= s.config.registrationCapacity) return "full";
  return s.settings.registrationOpen ? "open" : "closed";
}

export function eligibleTeams(s: AppState): Team[] {
  const assigned = assignmentByTeam(s);
  return sortedTeams(s).filter((t) => !assigned.has(t.id));
}

export interface ProgressSummary {
  totalTeams: number;
  totalDomains: number;
  completedDomains: number;
  partialDomains: number;
  pendingDomains: number;
  confirmed: number;
  requiredSlots: number;
  remainingSlots: number;
  unassignedTeams: number;
  remainingCapacity: number;
}

export function progress(s: AppState): ProgressSummary {
  const stats = domainStats(s).filter((d) => d.domain.active);
  const confirmed = confirmedAssignments(s).length;
  const requiredSlots = s.teams.length;
  return {
    totalTeams: s.teams.length,
    totalDomains: stats.length,
    completedDomains: stats.filter((d) => d.assigned.length > 0).length,
    partialDomains: 0,
    pendingDomains: stats.filter((d) => d.assigned.length === 0).length,
    confirmed,
    requiredSlots,
    remainingSlots: Math.max(0, requiredSlots - confirmed),
    unassignedTeams: eligibleTeams(s).length,
    remainingCapacity: Math.max(0, s.config.registrationCapacity - s.teams.length),
  };
}

/** Verifies the full allocation constraints. Empty array means valid & complete. */
export function integrityIssues(s: AppState): string[] {
  const issues: string[] = [];
  const conf = confirmedAssignments(s);
  const teamIds = new Set(s.teams.map((t) => t.id));
  const domainIds = new Set(s.domains.map((d) => d.id));
  const perTeam = new Map<string, number>();
  for (const a of conf) {
    if (!teamIds.has(a.teamId)) issues.push(`Assignment ${a.id} references a missing team.`);
    if (!domainIds.has(a.domainId)) issues.push(`Assignment ${a.id} references a missing domain.`);
    perTeam.set(a.teamId, (perTeam.get(a.teamId) ?? 0) + 1);
  }
  for (const [tid, n] of perTeam) if (n > 1) issues.push(`Team ${tid} is assigned ${n} times.`);
  for (const d of domainStats(s)) {
    if (!d.domain.active && d.assigned.length)
      issues.push(`Archived ${d.domain.name} still has assignments.`);
  }
  const unassigned = s.teams.filter((t) => !perTeam.has(t.id));
  if (unassigned.length) issues.push(`${unassigned.length} registered team(s) have no domain.`);
  if (s.teams.length === 0) issues.push("No teams are registered.");
  return issues;
}

export const isComplete = (s: AppState) => integrityIssues(s).length === 0;

/* ---------- mutations (pure: return next state) ---------- */

export function registerTeam(
  s: AppState,
  input: RegistrationInput,
  now = new Date().toISOString(),
):
  | { ok: true; state: AppState; team: Team }
  | { ok: false; error: string; fieldErrors?: FieldErrors } {
  if (s.teams.length >= s.config.registrationCapacity)
    return { ok: false, error: "Registration is full — all team slots have been taken." };
  if (!s.settings.registrationOpen)
    return { ok: false, error: "Registration is currently closed." };
  const { errors, clean } = validateRegistration(input, s.config, s.teams);
  if (!clean)
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: errors };
  const seq = s.registrationSequence + 1;
  const team: Team = {
    id: uid("team"),
    registrationId: `${s.config.registrationIdPrefix}-${String(seq).padStart(4, "0")}`,
    name: clean.teamName,
    leaderPhone: clean.leaderPhone,
    members: clean.members.map((m, i) => ({
      id: uid("mem"),
      name: m.name,
      email: m.email,
      academicYear: m.academicYear,
      branch: m.branch,
      isLeader: i === 0,
    })),
    createdAt: now,
    updatedAt: now,
  };
  const next: AppState = {
    ...s,
    teams: [...s.teams, team],
    registrationSequence: seq,
  };
  next.activity = log(
    s,
    "team_registered",
    `${team.name} registered (${team.registrationId}).`,
    team.id,
    now,
  );
  return { ok: true, state: next, team };
}

export function editTeam(
  s: AppState,
  teamId: string,
  input: RegistrationInput,
  now = new Date().toISOString(),
): { ok: true; state: AppState } | { ok: false; error: string; fieldErrors?: FieldErrors } {
  const existing = s.teams.find((t) => t.id === teamId);
  if (!existing) return { ok: false, error: "Team not found." };
  const { errors, clean } = validateRegistration(input, s.config, s.teams, teamId);
  if (!clean)
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: errors };
  const updated: Team = {
    ...existing,
    name: clean.teamName,
    leaderPhone: clean.leaderPhone,
    members: clean.members.map((m, i) => ({
      id: existing.members[i]?.id ?? uid("mem"),
      name: m.name,
      email: m.email,
      academicYear: m.academicYear,
      branch: m.branch,
      isLeader: i === 0,
    })),
    updatedAt: now,
  };
  return {
    ok: true,
    state: {
      ...s,
      teams: s.teams.map((t) => (t.id === teamId ? updated : t)),
      assignments: s.assignments.map((a) =>
        a.teamId === teamId && a.status === "confirmed" ? { ...a, teamLabel: updated.name } : a,
      ),
      activity: log(
        s,
        "team_edited",
        `${updated.name} (${updated.registrationId}) was edited.`,
        teamId,
        now,
      ),
    },
  };
}

/** Deletes a team. Any confirmed assignment is revoked (kept in history), freeing that domain slot. */
export function deleteTeam(
  s: AppState,
  teamId: string,
  now = new Date().toISOString(),
): Result<AppState> {
  const team = s.teams.find((t) => t.id === teamId);
  if (!team) return { ok: false, error: "Team not found." };
  const assignments = s.assignments.map((a) =>
    a.teamId === teamId && a.status === "confirmed"
      ? { ...a, status: "revoked" as const, revokedAt: now, revokedReason: "Team deleted" }
      : a,
  );
  const hadAssignment = assignments.some((a, i) => a !== s.assignments[i]);
  let activity = log(
    s,
    "team_deleted",
    `${team.name} (${team.registrationId}) was deleted.`,
    teamId,
    now,
  );
  if (hadAssignment)
    activity = log(
      { ...s, activity },
      "assignment_revoked",
      `${team.name}'s domain assignment was revoked (team deleted).`,
      teamId,
      now,
    );
  return {
    ok: true,
    value: { ...s, teams: s.teams.filter((t) => t.id !== teamId), assignments, activity },
  };
}

export function updateDomain(
  s: AppState,
  domainId: string,
  patch: { name: string; description: string },
  now = new Date().toISOString(),
): Result<AppState> {
  const name = patch.name.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Domain name is required." };
  if (name.length > 60) return { ok: false, error: "Domain name must be 60 characters or fewer." };
  if (s.domains.some((d) => d.id !== domainId && d.name.toLowerCase() === name.toLowerCase()))
    return { ok: false, error: "Another domain already uses this name." };
  const d = s.domains.find((x) => x.id === domainId);
  if (!d) return { ok: false, error: "Domain not found." };
  return {
    ok: true,
    value: {
      ...s,
      domains: s.domains.map((x) =>
        x.id === domainId
          ? { ...x, name, description: patch.description.trim().slice(0, 300), updatedAt: now }
          : x,
      ),
      activity: log(
        s,
        "domain_updated",
        `Domain "${d.name}" updated${d.name !== name ? ` → "${name}"` : ""}.`,
        domainId,
        now,
      ),
    },
  };
}

export function addDomain(s: AppState, now = new Date().toISOString()): AppState {
  const order = Math.max(0, ...s.domains.map((d) => d.order)) + 1;
  let n = s.domains.length + 1;
  while (s.domains.some((d) => d.name === `Domain ${String(n).padStart(2, "0")}`)) n++;
  const domain: Domain = {
    id: uid("dom"),
    name: `Domain ${String(n).padStart(2, "0")}`,
    description: "",
    order,
    capacity: s.config.teamsPerDomain,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...s,
    domains: [...s.domains, domain],
    activity: log(s, "domain_added", `${domain.name} added.`, domain.id, now),
  };
}

export function setDomainActive(
  s: AppState,
  domainId: string,
  active: boolean,
  now = new Date().toISOString(),
): Result<AppState> {
  const d = s.domains.find((x) => x.id === domainId);
  if (!d) return { ok: false, error: "Domain not found." };
  if (!active && confirmedAssignments(s).some((a) => a.domainId === domainId))
    return { ok: false, error: "This domain has confirmed teams and cannot be archived." };
  return {
    ok: true,
    value: {
      ...s,
      domains: s.domains.map((x) => (x.id === domainId ? { ...x, active, updatedAt: now } : x)),
      activity: log(
        s,
        "domain_updated",
        `${d.name} ${active ? "restored" : "archived"}.`,
        domainId,
        now,
      ),
    },
  };
}

export function moveDomain(s: AppState, domainId: string, dir: -1 | 1): AppState {
  const list = [...s.domains].sort((a, b) => a.order - b.order);
  const i = list.findIndex((d) => d.id === domainId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return s;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...s, domains: list.map((d, k) => ({ ...d, order: k + 1 })) };
}

export function setRegistrationOpen(
  s: AppState,
  open: boolean,
  now = new Date().toISOString(),
): AppState {
  return {
    ...s,
    settings: { ...s.settings, registrationOpen: open },
    activity: log(
      s,
      open ? "registration_opened" : "registration_closed",
      `Registration ${open ? "opened" : "closed"} by organiser.`,
      undefined,
      now,
    ),
  };
}

/** Number of teams a draw for this domain should pick (fair distribution). */
export function drawSizeFor(s: AppState, domainId: string): number {
  const eligible = eligibleTeams(s);
  const activeDoms = activeDomains(s);

  if (eligible.length === 0 || activeDoms.length === 0) return 0;

  // Calculate fair distribution based on TOTAL teams, not remaining
  // This ensures all teams get allocated across all domains
  const totalTeams = sortedTeams(s).length; // Use total teams, not just eligible
  const basePerDomain = Math.floor(totalTeams / activeDoms.length);
  const remainder = totalTeams % activeDoms.length;

  // Find how many teams this domain has already
  const domainAssignments = s.assignments.filter(
    (a) => a.domainId === domainId && a.status === "confirmed",
  );
  const alreadyAssigned = domainAssignments.length;

  // Find domain index to see if it gets an extra team from remainder
  const domainIndex = activeDoms.findIndex((d) => d.id === domainId);
  const shouldGetExtra = domainIndex < remainder;
  const targetForThisDomain = basePerDomain + (shouldGetExtra ? 1 : 0);

  // Return how many more this domain needs
  const needed = Math.max(0, targetForThisDomain - alreadyAssigned);

  // But don't draw more than what's available in the eligible pool
  return Math.min(needed, eligible.length);
}

/** Assign a specific team to a domain directly (preliminary allocation) */
export function assignTeamToDomain(
  s: AppState,
  teamId: string,
  domainId: string,
  now = new Date().toISOString(),
): Result<AppState> {
  const dom = s.domains.find((d) => d.id === domainId);
  if (!dom || !dom.active) return { ok: false, error: "Domain not found or inactive." };
  const team = s.teams.find((t) => t.id === teamId);
  if (!team) return { ok: false, error: "Team not found." };

  // Remove any previous assignment for this team
  const filteredAssignments = s.assignments.filter((a) => a.teamId !== teamId);
  const newAssignment: Assignment = {
    id: uid("asg"),
    teamId,
    domainId,
    confirmedAt: now,
    status: "confirmed",
    domainLabel: dom.name,
    teamLabel: team.name,
    teamRegistrationId: team.registrationId,
    drawId: uid("draw"),
  };

  const activity = log(
    s,
    "assignment_confirmed",
    `${team.name} assigned to ${dom.name}.`,
    newAssignment.id,
    now,
  );
  return {
    ok: true,
    value: {
      ...s,
      assignments: [...filteredAssignments, newAssignment],
      activity,
    },
  };
}

/** Auto-allocate all unassigned teams across active domains evenly and randomly */
export function autoAllocateAllTeams(
  s: AppState,
  now = new Date().toISOString(),
): Result<AppState> {
  const unassigned = eligibleTeams(s);
  const activeDoms = activeDomains(s);
  if (unassigned.length === 0)
    return { ok: false, error: "All teams are already assigned a domain." };
  if (activeDoms.length === 0) return { ok: false, error: "No active domains available." };

  // Randomize / shuffle unassigned teams completely (Fisher-Yates)
  const shuffledTeams = [...unassigned];
  for (let i = shuffledTeams.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledTeams[i], shuffledTeams[j]] = [shuffledTeams[j], shuffledTeams[i]];
  }

  // Also shuffle domains order for complete fairness
  const shuffledDomains = [...activeDoms];
  for (let i = shuffledDomains.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledDomains[i], shuffledDomains[j]] = [shuffledDomains[j], shuffledDomains[i]];
  }

  const newAssignments: Assignment[] = [];
  let activity = s.activity;

  shuffledTeams.forEach((team, idx) => {
    const domain = shuffledDomains[idx % shuffledDomains.length];
    const asg: Assignment = {
      id: uid("asg"),
      teamId: team.id,
      domainId: domain.id,
      confirmedAt: now,
      status: "confirmed",
      domainLabel: domain.name,
      teamLabel: team.name,
      teamRegistrationId: team.registrationId,
      drawId: uid("draw_auto"),
    };
    newAssignments.push(asg);
    activity = log(
      { ...s, activity },
      "assignment_confirmed",
      `${team.name} assigned to ${domain.name} (Random Draw).`,
      asg.id,
      now,
    );
  });

  return {
    ok: true,
    value: {
      ...s,
      assignments: [...s.assignments, ...newAssignments],
      activity,
    },
  };
}

/** Update team PPT submission link */
export function updateTeamPpt(
  s: AppState,
  teamId: string,
  pptLink: string,
  now = new Date().toISOString(),
): Result<AppState> {
  const team = s.teams.find((t) => t.id === teamId);
  if (!team) return { ok: false, error: "Team not found." };

  const updatedTeams = s.teams.map((t) =>
    t.id === teamId
      ? {
          ...t,
          pptLink: pptLink.trim(),
          pptSubmittedAt: pptLink.trim() ? t.pptSubmittedAt || now : undefined,
          updatedAt: now,
        }
      : t,
  );

  return {
    ok: true,
    value: {
      ...s,
      teams: updatedTeams,
      activity: log(s, "team_edited", `Updated PPT link for ${team.name}.`, teamId, now),
    },
  };
}

/** Toggle finalist status with strict max 2 teams per domain rule */
export function toggleTeamFinalist(
  s: AppState,
  teamId: string,
  now = new Date().toISOString(),
): Result<AppState> {
  const team = s.teams.find((t) => t.id === teamId);
  if (!team) return { ok: false, error: "Team not found." };

  const asg = s.assignments.find((a) => a.teamId === teamId && a.status === "confirmed");
  if (!asg)
    return { ok: false, error: "Cannot select for finale: team has no domain assigned yet." };

  const currentlyFinalist = !!team.isFinalist;

  if (!currentlyFinalist) {
    // Check how many teams in this domain are already finalists
    const domainFinalistCount = s.teams.filter((t) => {
      if (t.id === teamId || !t.isFinalist) return false;
      const teamAsg = s.assignments.find((a) => a.teamId === t.id && a.status === "confirmed");
      return teamAsg?.domainId === asg.domainId;
    }).length;

    if (domainFinalistCount >= 2) {
      return {
        ok: false,
        error: `Only 2 teams can be selected for the finale in ${asg.domainLabel}. Unselect one to choose this team.`,
      };
    }
  }

  const updatedTeams = s.teams.map((t) =>
    t.id === teamId
      ? {
          ...t,
          isFinalist: !currentlyFinalist,
          selectedForFinaleAt: !currentlyFinalist ? now : undefined,
          updatedAt: now,
        }
      : t,
  );

  return {
    ok: true,
    value: {
      ...s,
      teams: updatedTeams,
      activity: log(
        s,
        "team_edited",
        `${team.name} ${!currentlyFinalist ? "selected as Finale Finalist" : "removed from Finale"}.`,
        teamId,
        now,
      ),
    },
  };
}

/** Atomically confirm a pending draw. All checks run before any change. */
export function confirmAssignment(
  s: AppState,
  domainId: string,
  teamIds: string[],
  drawId: string,
  now = new Date().toISOString(),
): Result<AppState> {
  const stat = domainStats(s).find((d) => d.domain.id === domainId);
  if (!stat || !stat.domain.active)
    return { ok: false, error: "The selected domain no longer exists or is archived." };
  if (teamIds.length === 0) return { ok: false, error: "No teams in the pending result." };
  if (new Set(teamIds).size !== teamIds.length)
    return { ok: false, error: "The selected teams must be different." };
  if (s.assignments.some((a) => a.drawId === drawId))
    return { ok: false, error: "This draw has already been confirmed." };
  const assigned = assignmentByTeam(s);
  const teams = teamIds.map((id) => s.teams.find((t) => t.id === id));
  if (teams.some((t) => !t))
    return { ok: false, error: "A selected team no longer exists. Please redraw." };
  if (teamIds.some((id) => assigned.has(id)))
    return { ok: false, error: "A selected team is already assigned. Please redraw." };
  const created: Assignment[] = (teams as Team[]).map((t) => ({
    id: uid("asg"),
    teamId: t.id,
    domainId,
    confirmedAt: now,
    status: "confirmed",
    domainLabel: stat.domain.name,
    teamLabel: t.name,
    teamRegistrationId: t.registrationId,
    drawId,
  }));
  let activity = s.activity;
  for (const a of created)
    activity = log(
      { ...s, activity },
      "assignment_confirmed",
      `${a.teamLabel} → ${a.domainLabel}.`,
      a.id,
      now,
    );
  return { ok: true, value: { ...s, assignments: [...s.assignments, ...created], activity } };
}

/* ---------- resets ---------- */

export function resetAllocations(s: AppState, now = new Date().toISOString()): AppState {
  return {
    ...s,
    assignments: [],
    activity: log(s, "data_reset", "All allocations were reset.", undefined, now),
  };
}
export function clearRegistrations(s: AppState, now = new Date().toISOString()): AppState {
  return {
    ...s,
    teams: [],
    assignments: [],
    activity: log(
      s,
      "data_reset",
      "All registrations (and allocations) were cleared.",
      undefined,
      now,
    ),
  };
}
export function resetDomains(s: AppState, now = new Date().toISOString()): AppState {
  return {
    ...s,
    assignments: [],
    domains: makeDefaultDomains(s.config.domainCount, s.config.teamsPerDomain, now),
    activity: log(
      s,
      "data_reset",
      "Domains restored to defaults (allocations cleared).",
      undefined,
      now,
    ),
  };
}
export function fullReset(
  s: AppState,
  keepIdentity: boolean,
  now = new Date().toISOString(),
): AppState {
  const fresh = createDefaultState(now);
  const next = keepIdentity ? { ...fresh, config: s.config } : fresh;
  if (keepIdentity)
    next.domains = makeDefaultDomains(s.config.domainCount, s.config.teamsPerDomain, now);
  return { ...next, activity: log(next, "data_reset", "Full application reset.", undefined, now) };
}

/* ---------- loading / validation ---------- */

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Creates mock teams (randomly between 50 and 75) and domains for testing */
export function populateMockData(s: AppState, now = new Date().toISOString()): AppState {
  const teamPrefixes = [
    "Code",
    "Digital",
    "Pixel",
    "Syntax",
    "Boolean",
    "Algorithm",
    "Cloud",
    "Debug",
    "Quantum",
    "Nexus",
    "Velocity",
    "Tech",
    "Byte",
    "Genius",
    "Circuit",
    "Cosmic",
    "Stellar",
    "Vortex",
    "Apex",
    "Binary",
    "Logic",
    "Cyber",
    "Data",
    "Spark",
    "Hyper",
    "Alpha",
    "Omega",
    "Neural",
    "Matrix",
    "Shadow",
    "Vector",
    "Turbo",
    "Prism",
    "Glitch",
    "Echo",
    "Infinity",
    "Horizon",
    "Phantom",
    "Aero",
    "Pulse",
  ];

  const teamSuffixes = [
    "Crushers",
    "Ninjas",
    "Pioneers",
    "Savants",
    "Blasters",
    "Avengers",
    "Coders",
    "Dawgs",
    "Questers",
    "Titans",
    "Builders",
    "Gurus",
    "Slayers",
    "Navigators",
    "Rising",
    "Strikers",
    "Vault",
    "Hustlers",
    "Warriors",
    "Sharks",
    "Wizards",
    "Geeks",
    "Knights",
    "Legends",
    "Architects",
    "Champs",
    "Minds",
    "Force",
    "Squad",
    "Hackers",
    "Innovators",
    "Makers",
    "Devs",
    "Commanders",
    "Dynasty",
  ];

  const firstNames = [
    "Aditya",
    "Priya",
    "Rohan",
    "Neha",
    "Arjun",
    "Isha",
    "Rahul",
    "Ananya",
    "Vikram",
    "Sophia",
    "Aryan",
    "Pooja",
    "Varun",
    "Zara",
    "Nikhil",
    "Divya",
    "Harsh",
    "Anjali",
    "Kabir",
    "Simran",
    "Sarthak",
    "Ritika",
    "Ashish",
    "Diya",
    "Ayush",
    "Meera",
    "Rishi",
    "Naina",
    "Vikrant",
    "Karan",
    "Aditi",
    "Siddharth",
    "Tanvi",
    "Aman",
    "Sneha",
    "Yash",
    "Chitrangada",
    "Vipul",
    "Shreya",
    "Dhruv",
    "Riya",
    "Samir",
    "Esha",
    "Arman",
    "Tuhin",
    "Farhan",
    "Upasna",
    "Vedant",
    "Garima",
    "Yousuf",
    "Zainab",
    "Hari",
    "Aishwarya",
    "Abhishek",
    "Bhavesh",
    "Celeste",
    "Jaleel",
    "Danish",
    "Manish",
    "Kavya",
  ];

  const lastNames = [
    "Kumar",
    "Singh",
    "Patel",
    "Sharma",
    "Verma",
    "Gupta",
    "Joshi",
    "Mishra",
    "Nair",
    "Khan",
    "Desai",
    "Reddy",
    "Iyer",
    "Kapoor",
    "Pandey",
    "Roy",
    "Hassan",
    "Malik",
    "Bhatt",
    "Pillai",
    "Jain",
    "Kumari",
    "Pandya",
    "Saxena",
    "Sinha",
    "Malhotra",
    "Rao",
    "Chopra",
    "Vats",
    "Arora",
    "Das",
    "Menon",
    "Sethi",
    "Mukherjee",
    "Patil",
    "Ahmed",
    "Tiwari",
    "Mascarenhas",
    "Shaikh",
    "Siddiqui",
  ];

  const academicYears = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  const branches = ["CSE", "ECE", "ME", "CE", "EE", "IT", "BT", "AI/ML", "Cyber Security"];

  // Random number between 50 and 75
  const count = Math.floor(Math.random() * (75 - 50 + 1)) + 50;

  const usedNames = new Set<string>();
  const generateUniqueTeamName = (i: number): string => {
    let name = `${teamPrefixes[i % teamPrefixes.length]} ${teamSuffixes[Math.floor(Math.random() * teamSuffixes.length)]}`;
    let attempt = 1;
    while (usedNames.has(name)) {
      name =
        `${teamPrefixes[Math.floor(Math.random() * teamPrefixes.length)]} ${teamSuffixes[Math.floor(Math.random() * teamSuffixes.length)]} ${attempt > 1 ? attempt : ""}`.trim();
      attempt++;
    }
    usedNames.add(name);
    return name;
  };

  let seq = s.registrationSequence;
  const teams: Team[] = [];

  for (let i = 0; i < count; i++) {
    seq++;
    const teamName = generateUniqueTeamName(i);
    const memberCount = Math.random() > 0.4 ? 3 : 2; // 2 or 3 members
    const teamMembers = [];

    for (let m = 0; m < memberCount; m++) {
      const fName = firstNames[Math.floor(Math.random() * firstNames.length)];
      const lName = lastNames[Math.floor(Math.random() * lastNames.length)];
      const fullName = `${fName} ${lName}`;
      teamMembers.push({
        id: uid("mem"),
        name: fullName,
        email: `${fName.toLowerCase()}.${lName.toLowerCase()}${seq}.${m}@college.edu`,
        academicYear: academicYears[Math.floor(Math.random() * academicYears.length)],
        branch: branches[Math.floor(Math.random() * branches.length)],
        isLeader: m === 0,
      });
    }

    // Assign mock PPT links to about 70% of the teams
    const hasPpt = Math.random() < 0.7;
    const pptLink = hasPpt ? `https://drive.google.com/file/d/demo-${seq}/view` : undefined;

    teams.push({
      id: uid("team"),
      registrationId: `${s.config.registrationIdPrefix}-${String(seq).padStart(4, "0")}`,
      name: teamName,
      leaderPhone: `+91 ${String(Math.floor(Math.random() * 9000000000) + 1000000000)}`,
      members: teamMembers,
      pptLink,
      pptSubmittedAt: hasPpt ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Create 10 standard domains if not present or replace
  const mockDomainNames = [
    "Web Development",
    "Mobile Apps",
    "AI & Machine Learning",
    "Cloud Architecture",
    "Cybersecurity",
    "IoT & Embedded Systems",
    "Data Science",
    "DevOps & Infrastructure",
    "Blockchain & Web3",
    "AR/VR Experience Design",
  ];

  const domains: Domain[] = mockDomainNames.map((name, i) => ({
    id: uid("dom"),
    name,
    description: `Innovation track focused on ${name.toLowerCase()}`,
    order: i + 1,
    capacity: 999,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));

  return {
    ...s,
    teams,
    domains,
    registrationSequence: seq,
    activity: [
      {
        id: uid("act"),
        type: "data_reset",
        description: `Mock data populated with ${count} teams across 10 domains.`,
        timestamp: now,
      },
    ],
  };
}

/** Validates & repairs a parsed state. Throws on unrecoverable shape. */
export function parseState(raw: unknown): { state: AppState; warnings: string[] } {
  const warnings: string[] = [];
  if (!isObj(raw)) throw new Error("Stored data is not an object.");
  const version = typeof raw.version === "number" ? raw.version : 0;
  if (version > SCHEMA_VERSION) throw new Error(`Data is from a newer version (v${version}).`);
  const base = createDefaultState();
  if (!Array.isArray(raw.teams) || !Array.isArray(raw.domains) || !Array.isArray(raw.assignments))
    throw new Error("Stored data is missing teams, domains or assignments.");

  const teams: Team[] = [];
  const seenTeam = new Set<string>();
  for (const t of raw.teams as unknown[]) {
    if (
      !isObj(t) ||
      typeof t.id !== "string" ||
      typeof t.name !== "string" ||
      !Array.isArray(t.members)
    ) {
      warnings.push("Skipped an invalid team record.");
      continue;
    }
    if (seenTeam.has(t.id)) {
      warnings.push(`Skipped duplicate team ${t.id}.`);
      continue;
    }
    seenTeam.add(t.id);
    teams.push(t as unknown as Team);
  }
  const domains: Domain[] = [];
  const seenDom = new Set<string>();
  for (const d of raw.domains as unknown[]) {
    if (!isObj(d) || typeof d.id !== "string" || typeof d.name !== "string") {
      warnings.push("Skipped an invalid domain record.");
      continue;
    }
    if (seenDom.has(d.id)) continue;
    seenDom.add(d.id);
    const cap = 999;
    domains.push({ ...(d as unknown as Domain), capacity: cap, active: d.active !== false });
  }
  const assignments: Assignment[] = [];
  const confirmedTeams = new Set<string>();
  const perDomain = new Map<string, number>();
  for (const a of raw.assignments as unknown[]) {
    if (
      !isObj(a) ||
      typeof a.id !== "string" ||
      typeof a.teamId !== "string" ||
      typeof a.domainId !== "string"
    ) {
      warnings.push("Skipped an invalid assignment record.");
      continue;
    }
    const asg = a as unknown as Assignment;
    if (asg.status === "confirmed") {
      const dom = domains.find((d) => d.id === asg.domainId);
      const n = perDomain.get(asg.domainId) ?? 0;
      if (!seenTeam.has(asg.teamId) || !dom || confirmedTeams.has(asg.teamId)) {
        warnings.push(`Assignment for "${asg.teamLabel}" was invalid and has been marked revoked.`);
        assignments.push({ ...asg, status: "revoked", revokedReason: "Invalid on load" });
        continue;
      }
      confirmedTeams.add(asg.teamId);
      perDomain.set(asg.domainId, n + 1);
    }
    assignments.push(asg);
  }
  // Merge saved config but enforce current event defaults for critical settings
  const savedConfig = isObj(raw.config) ? (raw.config as object) : {};
  const config = { ...base.config, ...savedConfig };
  // Always use DEFAULT_CONFIG values for registration rules (these are event-wide, not per-device)
  config.registrationCapacity = base.config.registrationCapacity;
  config.minTeamSize = base.config.minTeamSize;
  config.maxTeamSize = base.config.maxTeamSize;

  const state: AppState = {
    version: SCHEMA_VERSION,
    config,
    settings: { ...base.settings, ...(isObj(raw.settings) ? (raw.settings as object) : {}) },
    teams,
    domains: domains.length ? domains : base.domains,
    assignments,
    activity: Array.isArray(raw.activity)
      ? raw.activity.filter(
          (v): v is Activity =>
            isObj(v) &&
            typeof v.id === "string" &&
            typeof v.type === "string" &&
            typeof v.timestamp === "string" &&
            typeof v.description === "string",
        )
      : [],
    registrationSequence: Math.max(
      typeof raw.registrationSequence === "number" ? raw.registrationSequence : 0,
      teams.length,
    ),
  };
  return { state, warnings };
}

/** Toggle PPT submission window open/closed */
export function setPptSubmissionOpen(
  s: AppState,
  open: boolean,
  now = new Date().toISOString(),
): AppState {
  const next = { ...s, settings: { ...s.settings, pptSubmissionOpen: open } };
  return {
    ...next,
    activity: log(
      next,
      "settings_updated",
      `PPT submission ${open ? "opened" : "closed"}.`,
      undefined,
      now,
    ),
  };
}
