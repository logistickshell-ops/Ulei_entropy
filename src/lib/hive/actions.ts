import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionLogs,
  communityInfluence,
  feedEvents,
  users,
} from "@/db/schema";
import { broadcast } from "./bus";
import { ACTION_BY_KEY, ACTION_CONFIG, type ActionKey } from "./config";
import { getLatestStateRow } from "./tick-engine";
import { applyProgressionInTx } from "./user-stats";
import { pseudoName } from "./progression";

let ACTION_COUNTER = 0;

function nextActionId() {
  ACTION_COUNTER += 1;
  return ACTION_COUNTER;
}

export interface ActionResult {
  success: boolean;
  error?: string;
  action?: string;
  fluxSpent?: number;
  reward?: number;
  newBalance?: number;
  cooldownSec?: number;
  xpGained?: number;
  leveledUp?: boolean;
  newLevel?: number;
  levelBonus?: number;
  newAchievements?: { id: string; emoji: string; name: string }[];
  resonance?: number;
}

export async function performAction(
  userId: string,
  actionKey: string,
): Promise<ActionResult> {
  const cfg = ACTION_BY_KEY[actionKey as ActionKey];
  if (!cfg) return { success: false, error: "Неизвестное действие" };

  return db.transaction(async (tx) => {
    const user = (
      await tx.select().from(users).where(eq(users.id, userId)).limit(1)
    )[0];
    if (!user) return { success: false, error: "Игрок не найден. Обнови страницу." };

    const now = new Date();
    const lastAt = user[cfg.cooldownField];
    if (lastAt) {
      const remaining =
        cfg.cooldownSec -
        Math.floor((now.getTime() - new Date(lastAt).getTime()) / 1000);
      if (remaining > 0) {
        return {
          success: false,
          error: `Кулдаун: ${remaining}с`,
          cooldownSec: remaining,
        };
      }
    }
    if (user.flux < cfg.costFlux) {
      return {
        success: false,
        error: `Недостаточно Flux (нужно ${cfg.costFlux})`,
      };
    }

    // Текущее состояние Улья (до тика).
    let curState = 0;
    let curEntropy = 0.3;
    try {
      const st = await getLatestStateRow();
      curState = st.state;
      curEntropy = st.entropy;
    } catch {
      // Улей ещё не инициализирован — используем дефолт.
    }

    // Персональная награда за «чувство ритма Улья».
    const reward = Math.random() < cfg.rewardChance
      ? Math.round(cfg.costFlux * 1.5)
      : 0;

    // Пишем базовый лог действия
    await tx.insert(actionLogs).values({
      userId,
      actionType: actionKey,
      fluxSpent: cfg.costFlux,
      reward,
    });

    // Влияние на коллектив
    const inf = (
      await tx
        .select()
        .from(communityInfluence)
        .where(eq(communityInfluence.id, 1))
        .limit(1)
    )[0];
    if (inf) {
      const col = ("s" + cfg.influenceTarget) as "s0" | "s1" | "s2" | "s3" | "s4";
      await tx
        .update(communityInfluence)
        .set({ [col]: inf[col] + cfg.influenceWeight })
        .where(eq(communityInfluence.id, 1));
    }

    // Применяем прогрессию (XP, уровень, резонанс, достижения) в той же транзакции
    const prog = await applyProgressionInTx(tx, userId, user, {
      action: actionKey as ActionKey,
      fluxSpent: cfg.costFlux,
      reward,
      state: curState,
      entropy: curEntropy,
      safetyReset: false,
      prevState: curState,
      newState: curState,
    });

    // Отдельно нужно выставить кулдаун — applyProgression не трогает его.
    await tx
      .update(users)
      .set({
        [cfg.cooldownField]: now,
      } as unknown as typeof users.$inferInsert)
      .where(eq(users.id, userId));

    // Пишем в глобальную ленту
    await tx.insert(feedEvents).values({
      tick: 0,
      actionType: actionKey,
      userId,
      fluxSpent: cfg.costFlux,
      reward,
      pseudoName: pseudoName(userId, prog.newLevel >= 5),
      titleEmoji: user.titleEmoji ?? null,
    });

    // Рассылка искр: детерминированные углы, чтобы все клиенты видели частицу в одной точке сферы.
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const actionId = nextActionId();
    broadcast({
      type: "action",
      id: actionId,
      action: cfg.key,
      color: cfg.color,
      label: cfg.label,
      at: Date.now(),
      theta,
      phi,
      userId,
    });

    return {
      success: true,
      action: cfg.key,
      fluxSpent: cfg.costFlux,
      reward,
      newBalance: prog.newFlux,
      cooldownSec: cfg.cooldownSec,
      xpGained: prog.xpGained,
      leveledUp: prog.leveledUp,
      newLevel: prog.newLevel,
      levelBonus: prog.levelBonus,
      newAchievements: prog.newAchievements,
      resonance: prog.resonance,
    };
  });
}

export function actionConfigs() {
  return ACTION_CONFIG.map((a) => ({
    key: a.key,
    label: a.label,
    icon: a.icon,
    hint: a.hint,
    color: a.color,
    cooldownSec: a.cooldownSec,
    costFlux: a.costFlux,
  }));
}
