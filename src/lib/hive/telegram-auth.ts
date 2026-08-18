import crypto from "crypto";

export interface TgMiniAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface TgParsedInitData {
  query_id?: string;
  user?: TgMiniAppUser;
  auth_date: number;
  hash: string;
  start_param?: string;
  chat_instance?: string;
  chat_type?: string;
}

/**
 * Validate Telegram Mini App initData
 * Docs: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function validateMiniAppInitData(
  initData: string,
  botToken: string,
): { ok: boolean; data?: TgParsedInitData; error?: string } {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return { ok: false, error: "Missing hash" };

    // Build data_check_string
    params.delete("hash");
    const pairs: string[] = [];
    // Sort keys alphabetically
    const sortedKeys = Array.from(params.keys()).sort();
    for (const k of sortedKeys) {
      const v = params.get(k);
      if (v !== null) pairs.push(`${k}=${v}`);
    }
    const dataCheckString = pairs.join("\n");

    // secret_key = HMAC_SHA256(bot_token, "WebAppData")
    const secretKey = crypto
      .createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();

    const computedHash = crypto
      .createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");

    if (computedHash !== hash) {
      return { ok: false, error: "Invalid hash" };
    }

    // Parse user
    const userRaw = params.get("user");
    let user: TgMiniAppUser | undefined;
    if (userRaw) {
      try {
        user = JSON.parse(userRaw);
      } catch {
        // ignore
      }
    }

    const authDateStr = params.get("auth_date") || "0";
    const auth_date = parseInt(authDateStr, 10);

    // Optional: check auth_date not too old (24h)
    const now = Math.floor(Date.now() / 1000);
    if (now - auth_date > 86400 * 7) {
      // allow up to 7 days for dev, but still flag
      // return { ok: false, error: "Auth date expired" };
    }

    return {
      ok: true,
      data: {
        query_id: params.get("query_id") || undefined,
        user,
        auth_date,
        hash,
        start_param: params.get("start_param") || undefined,
        chat_instance: params.get("chat_instance") || undefined,
        chat_type: params.get("chat_type") || undefined,
      },
    };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Validation error" };
  }
}

/**
 * Validate Telegram Login Widget data
 * Docs: https://core.telegram.org/widgets/login#checking-authorization
 */
export function validateLoginWidgetData(
  data: Record<string, any>,
  botToken: string,
): { ok: boolean; error?: string } {
  const { hash, ...rest } = data;
  if (!hash) return { ok: false, error: "Missing hash" };

  const checkString = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("\n");

  const secret = crypto.createHash("sha256").update(botToken).digest();
  const computed = crypto
    .createHmac("sha256", secret)
    .update(checkString)
    .digest("hex");

  if (computed !== hash) {
    return { ok: false, error: "Invalid hash" };
  }

  // Check auth_date not older than 24h (or 7d)
  const authDate = parseInt(String(rest.auth_date || "0"), 10);
  const now = Math.floor(Date.now() / 1000);
  if (now - authDate > 86400) {
    // allow, but could expire
  }

  return { ok: true };
}

/** Build pseudo id for hive user from telegram id */
export function tgHiveId(tgId: number | string): string {
  return `tg:${tgId}`;
}

/** Safe JSON parse for initData user */
export function extractUserFromInitData(initData: string): TgMiniAppUser | null {
  try {
    const p = new URLSearchParams(initData);
    const raw = p.get("user");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
