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

export async function updateTeamPptBackend(teamId: string, pptLink: string): Promise<boolean> {
  try {
    const { getApiUrl } = await import('@/lib/api');
    const apiUrl = getApiUrl();
    const res = await fetch(`${apiUrl}/api/teams/${teamId}/ppt`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pptLink: pptLink.trim() }),
    });
    return res.ok;
  } catch (e) {
    console.warn("Could not update PPT in backend:", e);
    return false;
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

export async function syncAllAssignmentsToBackend(assignments: any[]): Promise<{ success: boolean; error?: string }> {
  try {
    const apiUrl = getApiUrl();
    const allocations = assignments.filter(a => a.status === 'confirmed').map(a => ({
      teamId: a.teamId,
      teamRegistrationId: a.teamRegistrationId,
      domainId: a.domainId,
      domainLabel: a.domainLabel,
      confirmedAt: a.confirmedAt || new Date().toISOString(),
    }));
    
    console.log('🔄 Syncing all assignments to backend:', {
      apiUrl,
      totalAssignments: assignments.length,
      confirmedAssignments: allocations.length,
      allocations: allocations.map(a => ({ 
        team: a.teamId.slice(0, 12), 
        regId: a.teamRegistrationId,
        domain: a.domainId 
      }))
    });
    
    const res = await fetch(`${apiUrl}/api/allocations/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allocations }),
    });
    
    if (res.ok) {
      const result = await res.json();
      console.log('✅ Assignments synced to backend successfully:', result);
      return { success: true };
    } else {
      const errorText = await res.text();
      console.error('❌ Failed to sync assignments:', res.status, errorText);
      return { success: false, error: `Backend returned ${res.status}: ${errorText}` };
    }
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e);
    console.error('❌ Exception syncing assignments:', errorMsg);
    return { success: false, error: `Network error: ${errorMsg}` };
  }
}

export async function syncAssignmentsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    console.log('🔄 Syncing assignments from backend...');
    const res = await fetch(`${apiUrl}/api/assignments`);
    if (!res.ok) {
      console.warn('⚠️ Assignments sync failed:', res.status);
      return;
    }
    const data = await res.json();
    
    if (data && Array.isArray(data.assignments)) {
      const backendAssignments = data.assignments.map((a: any) => ({
        id: a.id,
        teamId: a.team_id,
        domainId: a.domain_id,
        status: 'confirmed' as const,
        confirmedAt: a.confirmed_at || a.created_at,
        domainLabel: a.domain_name || `Domain ${a.domain_id}`,
        teamLabel: a.team_name || 'Unknown Team',
        teamRegistrationId: a.registration_id || '',
        drawId: 'db-' + a.id,
      }));

      console.log('✅ Assignments updated from backend:', {
        count: backendAssignments.length,
        assignments: backendAssignments.map(a => ({ 
          team: a.teamLabel, 
          regId: a.teamRegistrationId,
          domain: a.domainLabel 
        }))
      });
      
      state = {
        ...state,
        assignments: backendAssignments,
      };
      try {
        localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(state));
      } catch {
        /* ignore */
      }
      emit();
    } else {
      console.warn('⚠️ No assignments array in response');
    }
  } catch (e) {
    console.error("❌ Could not sync assignments from backend:", e);
  }
}

export async function syncTeamsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    console.log('🔄 Syncing teams from backend...');
    const res = await fetch(`${apiUrl}/api/teams?limit=100`);
    if (!res.ok) {
      console.warn('⚠️ Teams sync failed:', res.status);
      return;
    }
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
        pptLink: t.ppt_link || undefined,
        pptSubmittedAt: t.ppt_submitted_at || undefined,
      }));

      // Update state if teams differ
      const currentIds = new Set(state.teams.map((t) => t.id));
      const hasChanges = backendTeams.length !== state.teams.length || backendTeams.some((t) => !currentIds.has(t.id));
      
      // Also check if PPT links changed
      const pptChanges = backendTeams.some(bt => {
        const current = state.teams.find(t => t.id === bt.id);
        return current && current.pptLink !== bt.pptLink;
      });
      
      if (hasChanges || pptChanges) {
        console.log('✅ Teams data updated from backend:', {
          count: backendTeams.length,
          withPPT: backendTeams.filter(t => t.pptLink).length
        });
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
      } else {
        console.log('ℹ️ No team changes detected');
      }
    }
  } catch (e) {
    console.warn("Could not sync teams from backend:", e);
  }
}

export async function syncSettingsFromBackend(): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    console.log('🔵 Fetching settings from:', `${apiUrl}/api/settings`);
    const res = await fetch(`${apiUrl}/api/settings`);
    if (!res.ok) {
      console.warn('⚠️ Settings fetch failed:', res.status, res.statusText);
      return;
    }
    const backendSettings = await res.json();
    console.log('✅ Backend settings received:', backendSettings);
    
    // Update settings from backend
    const hasChanges = 
      state.settings.pptSubmissionOpen !== backendSettings.ppt_submission_open ||
      state.settings.registrationOpen !== backendSettings.registration_open;
    
    if (hasChanges) {
      console.log('🔄 Updating settings:', {
        old: { pptOpen: state.settings.pptSubmissionOpen, regOpen: state.settings.registrationOpen },
        new: { pptOpen: backendSettings.ppt_submission_open, regOpen: backendSettings.registration_open }
      });
      state = {
        ...state,
        settings: {
          ...state.settings,
          pptSubmissionOpen: backendSettings.ppt_submission_open || false,
          registrationOpen: backendSettings.registration_open !== false,
        },
      };
      try {
        localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(state));
      } catch {
        /* ignore */
      }
      emit();
      console.log('✅ Settings updated and UI refreshed');
    } else {
      console.log('ℹ️ No settings changes detected');
    }
  } catch (e) {
    console.error('❌ Could not sync settings from backend:', e);
  }
}

export async function updateBackendSetting(key: string, value: boolean): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    console.log('🔵 Updating backend setting:', key, '=', value);
    const res = await fetch(`${apiUrl}/api/settings/${key}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    if (res.ok) {
      console.log('✅ Backend setting updated successfully');
      // Immediately sync back to ensure consistency
      setTimeout(() => syncSettingsFromBackend(), 500);
    } else {
      console.warn('⚠️ Backend setting update failed:', res.status, res.statusText);
    }
    return res.ok;
  } catch (e) {
    console.error('❌ Could not update backend setting:', e);
    return false;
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
  // Fetch fresh data from backend on load
  // IMPORTANT: Sync teams FIRST, then assignments (assignments need correct team IDs)
  syncTeamsFromBackend().then(() => {
    syncAssignmentsFromBackend();
  });
  syncSettingsFromBackend();
  
  // Poll settings every 10 seconds to keep in sync (more aggressive)
  setInterval(() => {
    syncSettingsFromBackend();
  }, 10000);
  
  // Poll teams and assignments every 60 seconds
  // Chain them so teams load first, then assignments use correct IDs
  setInterval(() => {
    syncTeamsFromBackend().then(() => {
      syncAssignmentsFromBackend();
    });
  }, 60000);
}

/** Persist first; only update in-memory state if the write succeeded. */
export async function commit(next: AppState): Result {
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
  
  // Sync PPT submission setting to backend if it changed
  if (state.settings.pptSubmissionOpen !== next.settings.pptSubmissionOpen) {
    updateBackendSetting('ppt_submission_open', next.settings.pptSubmissionOpen);
  }
  if (state.settings.registrationOpen !== next.settings.registrationOpen) {
    updateBackendSetting('registration_open', next.settings.registrationOpen);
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
