import { createHash, randomBytes } from "crypto";

export type Rng = () => number;

/** Deterministic PRNG (mulberry32) — честная, воспроизводимая случайность тика. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export interface SeededRandom {
  rng: Rng;
  seed: number;
  seedHash: string;
}

export function makeSeededRandom(): SeededRandom {
  const buf = randomBytes(16);
  const seed =
    (buf.readUInt32BE(0) ^ buf.readUInt32BE(4) ^ buf.readUInt32BE(8) ^ buf.readUInt32BE(12)) >>> 0;
  return { rng: mulberry32(seed), seed, seedHash: sha256Hex(buf) };
}

export function weightedChoice(rng: Rng, probs: number[]): number {
  const r = rng();
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (r <= acc) return i;
  }
  return probs.length - 1;
}

export function randomId(): string {
  return randomBytes(16).toString("hex");
}
