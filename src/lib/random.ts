/** Unbiased random integer in [0, max) using crypto + rejection sampling (no modulo bias). */
export function secureRandomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) throw new Error("max must be a positive integer");
  const c = globalThis.crypto;
  if (!c?.getRandomValues) return Math.floor(Math.random() * max);
  const range = 0x100000000; // 2^32
  const limit = range - (range % max);
  const buf = new Uint32Array(1);
  for (;;) {
    c.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

/** Pick `count` distinct items via partial Fisher–Yates shuffle. */
export function secureSample<T>(items: readonly T[], count: number): T[] {
  if (count > items.length) throw new Error("Not enough items to sample");
  const arr = items.slice();
  for (let i = 0; i < count; i++) {
    const j = i + secureRandomInt(arr.length - i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

export function uid(prefix = ""): string {
  const c = globalThis.crypto;
  const id = c?.randomUUID
    ? c.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return prefix ? `${prefix}_${id}` : id;
}
