import { NextRequest, NextResponse } from "next/server";
import { actionConfigs } from "@/lib/hive/actions";
import { cooldownRemaining, getOrCreateUser, UID_COOKIE } from "@/lib/hive/user";
import { getLevelProgress } from "@/lib/hive/progression";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const uid = req.cookies.get(UID_COOKIE)?.value ?? null;
  const { user, isNew, uid: id } = await getOrCreateUser(uid);
  const cooldowns = cooldownRemaining(user);

  const lvl = getLevelProgress(user);
  const res = NextResponse.json({
    user: {
      id: user.id,
      shortId: user.id.slice(0, 8).toUpperCase(),
      flux: user.flux,
      xp: user.xp,
      level: user.level,
      title: lvl.title,
      titleEmoji: lvl.emoji,
      resonance: user.resonance,
      isTelegram: !!user.tgId || user.id.startsWith("tg:"),
      tgId: (user as any).tgId || null,
      tgUsername: (user as any).tgUsername || null,
      tgFirstName: (user as any).tgFirstName || null,
      tgPhotoUrl: (user as any).tgPhotoUrl || null,
      createdAt: user.createdAt,
      lastSeenAt: user.lastSeenAt,
    },
    level: lvl,
    cooldowns,
    actions: actionConfigs(),
    settings: {
      reducedMotion: user.reducedMotion,
      soundEnabled: user.soundEnabled,
      auraId: user.auraId,
      particlesId: user.particlesId,
    },
    isNew,
  });
  if (isNew || !uid) {
    res.cookies.set(UID_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
