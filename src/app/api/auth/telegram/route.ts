import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  validateMiniAppInitData,
  validateLoginWidgetData,
  tgHiveId,
} from "@/lib/hive/telegram-auth";
import { UID_COOKIE } from "@/lib/hive/user";

export const dynamic = "force-dynamic";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

function getBotToken(): string | null {
  return BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || null;
}

/**
 * POST /api/auth/telegram
 * Body variants:
 * 1) Mini App: { initData: "query_id=...&user=...&hash=..." }
 * 2) Login Widget: { id, first_name, last_name, username, photo_url, auth_date, hash }
 */
export async function POST(req: NextRequest) {
  const botToken = getBotToken();

  // If no token configured, allow dev mode without validation (creates mock user)
  const isDevNoToken = !botToken;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  let tgUser: {
    id: number;
    first_name?: string;
    last_name?: string;
    username?: string;
    photo_url?: string;
    is_premium?: boolean;
    language_code?: string;
  } | null = null;

  let authDateSec = Math.floor(Date.now() / 1000);

  if (body.initData && typeof body.initData === "string") {
    // Mini App flow
    const initData: string = body.initData;

    if (!isDevNoToken) {
      const res = validateMiniAppInitData(initData, botToken!);
      if (!res.ok || !res.data?.user) {
        return NextResponse.json(
          { error: res.error || "Invalid initData" },
          { status: 401 },
        );
      }
      tgUser = res.data.user!;
      authDateSec = res.data.auth_date;
    } else {
      // Dev mode: parse without validation
      try {
        const params = new URLSearchParams(initData);
        const userRaw = params.get("user");
        if (!userRaw) throw new Error("no user");
        tgUser = JSON.parse(userRaw);
        authDateSec = parseInt(params.get("auth_date") || String(authDateSec), 10);
      } catch {
        return NextResponse.json({ error: "Invalid initData format" }, { status: 400 });
      }
    }
  } else if (body.id) {
    // Login Widget flow
    const data = body as Record<string, any>;
    if (!isDevNoToken) {
      const check = validateLoginWidgetData(data, botToken!);
      if (!check.ok) {
        return NextResponse.json({ error: check.error || "Invalid hash" }, { status: 401 });
      }
    }
    tgUser = {
      id: Number(data.id),
      first_name: data.first_name,
      last_name: data.last_name,
      username: data.username,
      photo_url: data.photo_url,
      is_premium: data.is_premium,
    };
    authDateSec = parseInt(String(data.auth_date || authDateSec), 10);
  } else {
    return NextResponse.json({ error: "Missing initData or login data" }, { status: 400 });
  }

  if (!tgUser || !tgUser.id) {
    return NextResponse.json({ error: "No Telegram user" }, { status: 400 });
  }

  const hiveId = tgHiveId(tgUser.id);
  const tgIdStr = String(tgUser.id);

  // Check existing user by tg id string OR by hive id
  let existing = (
    await db.select().from(users).where(eq(users.id, hiveId)).limit(1)
  )[0];

  if (!existing) {
    // also search by tgId column
    const byTg = (
      await db.select().from(users).where(eq(users.tgId, tgIdStr)).limit(1)
    )[0];
    if (byTg) existing = byTg;
  }

  const now = new Date();
  const authDate = new Date(authDateSec * 1000);

  if (!existing) {
    // Check if there is an anonymous user from cookie to merge
    const anonUid = req.cookies.get(UID_COOKIE)?.value;
    let anonUser = null;
    if (anonUid && !anonUid.startsWith("tg:")) {
      anonUser = (await db.select().from(users).where(eq(users.id, anonUid)).limit(1))[0];
    }

    if (anonUser) {
      // Merge: upgrade anon user to TG user (keep flux/xp)
      const [updated] = await db
        .update(users)
        .set({
          id: hiveId, // NOTE: this will fail if primary key change not allowed in some PG configs – we do delete+insert fallback
          tgId: tgIdStr,
          tgUsername: tgUser.username || null,
          tgFirstName: tgUser.first_name || null,
          tgLastName: tgUser.last_name || null,
          tgPhotoUrl: tgUser.photo_url || null,
          tgIsPremium: tgUser.is_premium || false,
          tgAuthDate: authDate,
          lastSeenAt: now,
        })
        .where(eq(users.id, anonUser.id))
        .returning()
        .catch(async () => {
          // If update PK fails, create new and copy stats
          const [created] = await db
            .insert(users)
            .values({
              id: hiveId,
              flux: anonUser!.flux,
              xp: anonUser!.xp,
              level: anonUser!.level,
              resonance: anonUser!.resonance,
              totalActions: anonUser!.totalActions,
              totalRewards: anonUser!.totalRewards,
              totalEarned: anonUser!.totalEarned,
              totalSpent: anonUser!.totalSpent,
              tgId: tgIdStr,
              tgUsername: tgUser!.username || null,
              tgFirstName: tgUser!.first_name || null,
              tgLastName: tgUser!.last_name || null,
              tgPhotoUrl: tgUser!.photo_url || null,
              tgIsPremium: tgUser!.is_premium || false,
              tgAuthDate: authDate,
            })
            .onConflictDoUpdate({
              target: users.id,
              set: {
                tgId: tgIdStr,
                tgUsername: tgUser!.username || null,
                tgFirstName: tgUser!.first_name || null,
                tgLastName: tgUser!.last_name || null,
                tgPhotoUrl: tgUser!.photo_url || null,
                tgIsPremium: tgUser!.is_premium || false,
                tgAuthDate: authDate,
                lastSeenAt: now,
              },
            })
            .returning();
          // optionally delete anon
          try {
            await db.delete(users).where(eq(users.id, anonUser!.id));
          } catch {}
          return [created];
        });

      existing = updated;
    } else {
      // Create fresh TG user with bonus
      const [created] = await db
        .insert(users)
        .values({
          id: hiveId,
          flux: 150,
          xp: 10,
          tgId: tgIdStr,
          tgUsername: tgUser.username || null,
          tgFirstName: tgUser.first_name || null,
          tgLastName: tgUser.last_name || null,
          tgPhotoUrl: tgUser.photo_url || null,
          tgIsPremium: tgUser.is_premium || false,
          tgAuthDate: authDate,
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            tgUsername: tgUser.username || null,
            tgFirstName: tgUser.first_name || null,
            tgLastName: tgUser.last_name || null,
            tgPhotoUrl: tgUser.photo_url || null,
            tgIsPremium: tgUser.is_premium || false,
            tgAuthDate: authDate,
            lastSeenAt: now,
          },
        })
        .returning();
      existing = created;
    }
  } else {
    // Update existing TG user
    const [updated] = await db
      .update(users)
      .set({
        tgUsername: tgUser.username || existing.tgUsername,
        tgFirstName: tgUser.first_name || existing.tgFirstName,
        tgLastName: tgUser.last_name || existing.tgLastName,
        tgPhotoUrl: tgUser.photo_url || existing.tgPhotoUrl,
        tgIsPremium: tgUser.is_premium ?? existing.tgIsPremium,
        tgAuthDate: authDate,
        lastSeenAt: now,
      })
      .where(eq(users.id, existing.id))
      .returning();
    existing = updated || existing;
  }

  // Set auth cookie
  const res = NextResponse.json({
    ok: true,
    user: {
      id: existing.id,
      shortId: existing.id.slice(0, 8).toUpperCase(),
      flux: existing.flux,
      xp: existing.xp,
      level: existing.level,
      tgId: existing.tgId,
      tgUsername: existing.tgUsername,
      tgFirstName: existing.tgFirstName,
      tgPhotoUrl: existing.tgPhotoUrl,
      isTelegram: true,
    },
  });

  res.cookies.set(UID_COOKIE, existing.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return res;
}

// GET for health / debug (returns if bot token configured)
export async function GET() {
  return NextResponse.json({
    configured: !!getBotToken(),
    botConfigured: !!getBotToken(),
    hasToken: !!process.env.TELEGRAM_BOT_TOKEN,
  });
}
