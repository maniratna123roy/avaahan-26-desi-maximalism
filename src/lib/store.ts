import { useSyncExternalStore } from "react";
import { DEFAULT_CONFIG } from "@/config/event";
import type { AppState, Result, Team } from "@/types";
import { getApiUrl } from "./api";

/**
 * Pure in-memory store — Supabase is the single source of truth.
 * No localStorage is used for app data. Every page load fetches fresh data
 * from the backend. This guarantees all devices see the same state.
 *
 * Auth (admin passcode) still uses sessionStorage — that is intentional
 * and handled separately in auth.ts.
 */

// Admin token storage for backend requests
let adminToken: string | null = null;

export function setAdminToken(token: string) {
  adminToken = token;
  sessionStorage.setItem("admin_token", token);
}

export function getAdminToken(): string | null {
  if (adminToken) return adminToken;
  const stored = sessionStorage.getItem("admin_token");
  if (stored) adminToken = stored;
  return adminToken;
}

export async function obtainAdminToken(password: string = "comeletsrise"): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId: "default", password }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.token) {
      setAdminToken(data.token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------

function blankState(): AppState {
  return {
    version: 1,
    config: DEFAULT_CONFIG,
    settings: { registrationOpen: true, soundEnabled: true, pptSubmissionOpen: false, resultsRevealed: false },
    teams: [],
    domains: [],
    assignments: [],
    activity: [],
    registrationSequence: 0,
  };
}

let state: AppState = blankState();
let loaded = false;
let loadMessages: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// ---------------------------------------------------------------------------
// Subscriptions (React)
// ---------------------------------------------------------------------------

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, () => state, () => blankState());
}

export function useStoreLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => loaded, () => false);
}

export const getState = () => state;
export const isStoreLoaded = () => loaded;
export const getLoadMessages = () => loadMessages;

// ---------------------------------------------------------------------------
// commit() — update in-memory state only (no localStorage)
// ---------------------------------------------------------------------------

export function commit(next: AppState): Result {
  // Sync settings to backend if changed (fire-and-forget)
  if (state.settings.pptSubmissionOpen !== next.settings.pptSubmissionOpen) {
    updateBackendSetting("ppt_submission_open", next.settings.pptSubmissionOpen);
  }
  if (state.settings.registrationOpen !== next.settings.registrationOpen) {
    updateBackendSetting("registration_open", next.settings.registrationOpen);
  }
  if (state.settings.resultsRevealed !== next.settings.resultsRevealed) {
    updateBackendSetting("results_revealed", next.settings.resultsRevealed);
  }

  // Sync domain changes to backend if any domains were updated
  const oldDomainMap = new Map(state.domains.map((d) => [d.id, d]));
  for (const domain of next.domains) {
    const oldDomain = oldDomainMap.get(domain.id);
    if (oldDomain && (oldDomain.name !== domain.name || oldDomain.description !== domain.description)) {
      updateDomainBackend(domain.id, domain.name, domain.description);
    }
  }

  state = next;
  emit();
  return { ok: true, value: undefined };
}

// ---------------------------------------------------------------------------
// Sync: teams
// ---------------------------------------------------------------------------

export async function syncTeamsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams?limit=500`);
    if (!res.ok) { console.warn("⚠️ Teams sync failed:", res.status); return; }
    const data = await res.json();
    if (!Array.isArray(data.teams)) return;

    const backendTeams: Team[] = data.teams.map((t: any) => ({
      id: t.id,
      registrationId: t.registration_id,
      name: t.name,
      leaderPhone: t.leader_phone,
      createdAt: t.created_at,
      updatedAt: t.updated_at || t.created_at,
      members: Array.isArray(t.members) ? t.members : [],
      pptLink: t.ppt_link || undefined,
      pptSubmittedAt: t.ppt_submitted_at || undefined,
      isFinalist: t.is_finalist || false,
      selectedForFinaleAt: t.selected_for_finale_at || undefined,
    }));

    state = { ...state, teams: backendTeams };
    emit();
  } catch (e) {
    console.warn("Could not sync teams from backend:", e);
  }
}

// ---------------------------------------------------------------------------
// Sync: assignments
// ---------------------------------------------------------------------------

export async function syncAssignmentsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/assignments`);
    if (!res.ok) { console.warn("⚠️ Assignments sync failed:", res.status); return; }
    const data = await res.json();
    if (!Array.isArray(data.assignments)) return;

    const assignments = data.assignments.map((a: any) => ({
      id: a.id,
      teamId: a.team_id,
      domainId: a.domain_id,
      status: "confirmed" as const,
      confirmedAt: a.confirmed_at || a.created_at,
      domainLabel: a.domain_name || `Domain ${a.domain_id}`,
      teamLabel: a.team_name || "Unknown Team",
      teamRegistrationId: a.registration_id || "",
      drawId: "db-" + a.id,
    }));

    state = { ...state, assignments };
    emit();
  } catch (e) {
    console.warn("Could not sync assignments from backend:", e);
  }
}

// ---------------------------------------------------------------------------
// Sync: domains
// ---------------------------------------------------------------------------

export async function syncDomainsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/domains`);
    if (!res.ok) { console.warn("⚠️ Domains sync failed:", res.status); return; }
    const data = await res.json();
    if (!Array.isArray(data.domains)) return;

    console.log(`📥 Fetched ${data.domains.length} domains from backend`);

    const domains = data.domains.map((d: any) => ({
      id: d.id,
      name: d.name,
      description: d.description || "",
      capacity: d.capacity || 999,
      order: d.order || 1,
      active: true,
      createdAt: d.created_at || new Date().toISOString(),
      updatedAt: d.updated_at || new Date().toISOString(),
    }));

    console.log("📋 Synced domains:", domains.map(d => ({ id: d.id, name: d.name, order: d.order })));

    state = { ...state, domains };
    emit();
  } catch (e) {
    console.warn("Could not sync domains from backend:", e);
  }
}

// ---------------------------------------------------------------------------
// Sync: settings
// ---------------------------------------------------------------------------

export async function syncSettingsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/settings`);
    if (!res.ok) { console.warn("⚠️ Settings sync failed:", res.status); return; }
    const s = await res.json();

    const next = {
      ...state.settings,
      pptSubmissionOpen: s.ppt_submission_open || false,
      registrationOpen: s.registration_open !== false,
      resultsRevealed: s.results_revealed || false,
    };

    if (
      state.settings.pptSubmissionOpen !== next.pptSubmissionOpen ||
      state.settings.registrationOpen !== next.registrationOpen ||
      state.settings.resultsRevealed !== next.resultsRevealed
    ) {
      state = { ...state, settings: next };
      emit();
    }
  } catch (e) {
    console.warn("Could not sync settings from backend:", e);
  }
}

export async function updateBackendSetting(key: string, value: boolean): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/settings/${key}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value }),
    });
    if (res.ok) setTimeout(() => syncSettingsFromBackend(), 300);
    return res.ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Backend write helpers (called by UI actions)
// ---------------------------------------------------------------------------

export async function updateDomainBackend(domainId: string, name: string, description: string): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const token = getAdminToken();
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    console.log(`📤 Updating domain ${domainId}:`, { name, description });
    const res = await fetch(`${apiUrl}/api/domains/${domainId}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ name, description }),
    });
    if (res.ok) {
      console.log(`✅ Domain ${domainId} updated successfully`);
      // Refresh domains from backend after successful update
      setTimeout(() => {
        console.log(`🔄 Refreshing domains from backend...`);
        syncDomainsFromBackend();
      }, 500);
      return true;
    } else {
      console.warn(`❌ Domain update failed: ${res.status}`, await res.text());
      return false;
    }
  } catch (e) {
    console.error(`❌ Domain update error:`, e);
    return false;
  }
}

export async function updateTeamPptBackend(teamId: string, pptLink: string): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/${teamId}/ppt`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pptLink: pptLink.trim() }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteTeamFromBackend(teamId: string): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/${teamId}`, { method: "DELETE" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function resetBackendData(kind: "registrations" | "allocations" | "full"): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncAllAssignmentsToBackend(
  assignments: any[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const apiUrl = getApiUrl();
    const allocations = assignments
      .filter((a) => a.status === "confirmed")
      .map((a) => ({
        teamId: a.teamId,
        teamRegistrationId: a.teamRegistrationId,
        domainId: a.domainId,
        domainLabel: a.domainLabel,
        confirmedAt: a.confirmedAt || new Date().toISOString(),
      }));

    const res = await fetch(`${apiUrl}/api/allocations/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allocations }),
    });

    if (res.ok) {
      const result = await res.json();
      console.log("✅ Assignments synced:", result);
      return { success: true };
    }
    const errorText = await res.text();
    console.error("❌ Assignment sync failed:", res.status, errorText);
    return { success: false, error: `Backend ${res.status}: ${errorText}` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { success: false, error: `Network error: ${msg}` };
  }
}

// Polling lock — prevents the 30s poll from overwriting state mid-lottery
let _syncLocked = false;
export function lockSync() { _syncLocked = true; }
export function unlockSync() { _syncLocked = false; }

// ---------------------------------------------------------------------------
// Init — called once on app mount
// ---------------------------------------------------------------------------

export function initStore() {
  if (loaded || typeof window === "undefined") return;

  // Start with blank state — no localStorage read
  state = blankState();
  loadMessages = [];
  emit();

  // Fetch everything from DB in parallel, then mark loaded
  Promise.all([
    syncTeamsFromBackend(),
    syncAssignmentsFromBackend(),
    syncDomainsFromBackend(),
    syncSettingsFromBackend(),
  ])
    .then(() => {
      loaded = true;
      emit();
    })
    .catch(() => {
      loaded = true;
      emit();
    });

  // Poll every 30 seconds — skip if lottery is actively drawing
  setInterval(() => {
    if (_syncLocked) return;
    syncTeamsFromBackend();
    syncAssignmentsFromBackend();
    syncDomainsFromBackend();
  }, 30000);

  // Poll settings every 10 seconds (lightweight)
  setInterval(() => {
    syncSettingsFromBackend();
  }, 10000);
}
