import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ACTION_CONFIG } from "./config";
import { randomId } from "./rng";

export const UID_COOKIE = "hive_uid";

export type PublicUser = {
  id: string;
  flux: number;
  xp: number;
  level: number;
  resonance: number;
  totalActions: number;
  totalRewards: number;
  totalEarned: number;
  totalSpent: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
  auraId: string | null;
  particlesId: string | null;
  titleEmoji: string | null;
  titleName: string | null;
  tgId: string | null;
  tgUsername: string | null;
  tgFirstName: string | null;
  tgLastName: string | null;
  tgPhotoUrl: string | null;
  tgIsPremium: boolean | null;
  createdAt: Date;
  lastSeenAt: Date;
  feedAt: Date | null;
  stabilizeAt: Date | null;
  sabotageAt: Date | null;
};

export async function getOrCreateUser(
  uid?: string | null,
): Promise<{ user: PublicUser; isNew: boolean; uid: string }> {
  if (uid) {
    const existing = (
      await db.select().from(users).where(eq(users.id, uid)).limit(1)
    )[0];
    if (existing) {
      return { user: existing as PublicUser, isNew: false, uid };
    }
  }
  const id = randomId();
  const [created] = await db.insert(users).values({ id, flux: 100 }).returning();
  return { user: created as PublicUser, isNew: true, uid: id };
}

export function cooldownRemaining(user: {
  feedAt: Date | null;
  stabilizeAt: Date | null;
  sabotageAt: Date | null;
}) {
  const now = Date.now();
  const rem = (at: Date | null, sec: number) =>
    at ? Math.max(0, sec - Math.floor((now - new Date(at).getTime()) / 1000)) : 0;
  const cfg = Object.fromEntries(ACTION_CONFIG.map((a) => [a.key, a])) as Record<
    string,
    { cooldownSec: number }
  >;
  return {
    feed: rem(user.feedAt, cfg.feed.cooldownSec),
    stabilize: rem(user.stabilizeAt, cfg.stabilize.cooldownSec),
    sabotage: rem(user.sabotageAt, cfg.sabotage.cooldownSec),
  };
}
