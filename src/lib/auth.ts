import { STORAGE_KEYS } from "@/config/event";

/**
 * Local-only organiser gate. The passcode is "comeletsrise" for all devices.
 * No setup mode - always login with this password.
 */

const DEFAULT_PASSCODE = "comeletsrise";

interface StoredAuth {
  salt: string;
  hash: string;
  iterations: number;
}

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/.{2}/g)!.map((x) => parseInt(x, 16)));

async function derive(passcode: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(bits);
}

function readAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && typeof v.hash === "string" && typeof v.salt === "string" ? v : null;
  } catch {
    return null;
  }
}

async function ensureDefaultPasscode(): Promise<StoredAuth> {
  let auth = readAuth();
  if (!auth) {
    // Initialize with default passcode
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iterations = 150_000;
    const hash = await derive(DEFAULT_PASSCODE, salt, iterations);
    auth = { salt: toHex(salt.buffer), hash, iterations };
    localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(auth));
  }
  return auth;
}

export const hasPasscode = async () => {
  await ensureDefaultPasscode();
  return true;
};

export async function setPasscode(passcode: string): Promise<void> {
  if (passcode.length < 8) throw new Error("Passcode must be at least 8 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 150_000;
  const hash = await derive(passcode, salt, iterations);
  localStorage.setItem(
    STORAGE_KEYS.auth,
    JSON.stringify({ salt: toHex(salt.buffer), hash, iterations }),
  );
}

export async function verifyPasscode(passcode: string): Promise<boolean> {
  const a = await ensureDefaultPasscode();
  const hash = await derive(passcode, fromHex(a.salt), a.iterations ?? 150_000);
  return hash === a.hash;
}

export function startSession() {
  sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ at: Date.now() }));
}
export function endSession() {
  sessionStorage.removeItem(STORAGE_KEYS.session);
}
export function hasSession(): boolean {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.session);
    if (!raw) return false;
    const { at } = JSON.parse(raw);
    return typeof at === "number" && Date.now() - at < 12 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}
