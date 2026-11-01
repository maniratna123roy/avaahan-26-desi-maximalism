import { useSyncExternalStore } from "react";
import { STORAGE_KEYS } from "@/config/event";
import type { AppState, Result } from "@/types";
import { createDefaultState, parseState } from "./logic";

/**
 * Central persistence layer. All reads/writes of application data go through here.
 * Data lives in this browser's localStorage only.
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
