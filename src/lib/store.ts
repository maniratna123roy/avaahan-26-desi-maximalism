import { useSyncExternalStore } from "react";
import { STORAGE_KEYS } from "@/config/event";
import type { AppState, Result, Team } from "@/types";
import { createDefaultState, parseState } from "./logic";
import { getApiUrl } from "./api";

/**
 * Central persistence layer. All reads/writes of application data go through here.
 * Synced with backend database (Render/Supabase) and backed by localStorage for offline caching.
 */

const SERVER_STATE = createDefaultState("2026-01-01T00:00:00.000Z");
let state: AppState = SERVER_STATE;
let loaded = false;
let loadMessages: string[] = [];
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function readFromStorage() {
  loadMessages = [];
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEYS.app);
  } catch {
    loadMessages.push("Browser storage is unavailable. Changes cannot be saved.");
    state = createDefaultState();
    return;
  }
  if (!raw) {
    state = createDefaultState();
    try {
      localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(state));
    } catch {
      /* surfaced on first write */
    }
    return;
  }
  try {
    const { state: parsed, warnings } = parseState(JSON.parse(raw));
    state = parsed;
    loadMessages.push(...warnings);
  } catch (e) {
    const backupKey = `${STORAGE_KEYS.app}_corrupt_${Date.now()}`;
    try {
      localStorage.setItem(backupKey, raw);
    } catch {
      /* ignore */
    }
    loadMessages.push(
      `Saved data could not be read (${(e as Error).message}). The original was preserved under "${backupKey}". You can restore a backup from Settings.`,
    );
    state = createDefaultState();
  }
}

export async function deleteTeamFromBackend(teamId: string): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/${teamId}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch (e) {
    console.warn("Could not delete team from backend:", e);
    return false;
  }
}

export async function resetBackendData(kind: 'registrations' | 'allocations' | 'full'): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
    });
    return res.ok;
  } catch (e) {
    console.warn("Could not reset backend data:", e);
    return false;
  }
}

export async function syncTeamsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams?limit=100`);
    if (!res.ok) return;
    const data = await res.json();
    if (data && Array.isArray(data.teams)) {
      const backendTeams: Team[] = data.teams.map((t: any) => ({
        id: t.id,
        registrationId: t.registration_id,
        name: t.name,
        leaderPhone: t.leader_phone,
        createdAt: t.created_at,
        updatedAt: t.created_at,
        members: Array.isArray(t.members) ? t.members : [],
      }));

      // Update state if teams differ
      const currentIds = new Set(state.teams.map((t) => t.id));
      const hasChanges = backendTeams.length !== state.teams.length || backendTeams.some((t) => !currentIds.has(t.id));
      
      if (hasChanges) {
        state = {
          ...state,
          teams: backendTeams,
        };
        try {
          localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(state));
        } catch {
          /* ignore */
        }
        emit();
      }
    }
  } catch (e) {
    console.warn("Could not sync teams from backend:", e);
  }
}

export function initStore() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  readFromStorage();
  window.addEventListener("storage", (ev) => {
    if (ev.key === STORAGE_KEYS.app) {
      readFromStorage();
      emit();
    }
  });
  emit();
  // Fetch fresh data from Supabase backend on load
  syncTeamsFromBackend();
}

/** Persist first; only update in-memory state if the write succeeded. */
export function commit(next: AppState): Result {
  try {
    localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(next));
  } catch (e) {
    const quota = e instanceof DOMException && /quota/i.test(e.name);
    return {
      ok: false,
      error: quota
        ? "Browser storage is full. Nothing was saved. Export a backup and free some space."
        : "Could not save to browser storage. Nothing was changed.",
    };
  }
  state = next;
  emit();
  return { ok: true, value: undefined };
}

export const getState = () => state;
export const isStoreLoaded = () => loaded;
export const getLoadMessages = () => loadMessages;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
}

export function useStoreLoaded(): boolean {
  return useSyncExternalStore(subscribe, isStoreLoaded, () => false);
}
