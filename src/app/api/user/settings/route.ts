import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { UID_COOKIE } from "@/lib/hive/user";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const uid = req.cookies.get(UID_COOKIE)?.value;
  if (!uid) return NextResponse.json({ error: "no session" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const patch: Partial<{
    reducedMotion: boolean;
    soundEnabled: boolean;
    auraId: string;
    particlesId: string;
  }> = {};
  if (typeof body?.reducedMotion === "boolean") patch.reducedMotion = body.reducedMotion;
  if (typeof body?.soundEnabled === "boolean") patch.soundEnabled = body.soundEnabled;
  if (typeof body?.auraId === "string") patch.auraId = body.auraId;
  if (typeof body?.particlesId === "string") patch.particlesId = body.particlesId;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: true });
  }

  await db.update(users).set(patch).where(eq(users.id, uid));
  return NextResponse.json({ ok: true, ...patch });
}
