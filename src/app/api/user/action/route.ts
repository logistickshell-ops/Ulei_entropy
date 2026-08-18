import { NextRequest, NextResponse } from "next/server";
import { performAction } from "@/lib/hive/actions";
import { UID_COOKIE } from "@/lib/hive/user";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const uid = req.cookies.get(UID_COOKIE)?.value;
  if (!uid) {
    return NextResponse.json(
      { success: false, error: "Ты ещё не подключён к Улью. Обнови страницу." },
      { status: 401 },
    );
  }
  const body = await req.json().catch(() => null);
  const actionType =
    typeof body?.action_type === "string"
      ? body.action_type
      : typeof body?.action === "string"
        ? body.action
        : null;
  if (!actionType) {
    return NextResponse.json(
      { success: false, error: "Нет действия" },
      { status: 400 },
    );
  }

  const result = await performAction(uid, actionType);
  if (!result.success) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
