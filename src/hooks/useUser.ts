"use client";

import { useCallback, useEffect, useState } from "react";
import type { LevelProgress } from "@/lib/hive/progression";

export interface MeResponse {
  user: {
    id: string;
    shortId: string;
    flux: number;
    xp: number;
    level: number;
    title: string;
    titleEmoji: string;
    resonance: number;
    isTelegram: boolean;
    tgId?: string | null;
    tgUsername?: string | null;
    tgFirstName?: string | null;
    tgPhotoUrl?: string | null;
    createdAt: string;
    lastSeenAt: string;
  };
  level: LevelProgress;
  cooldowns: { feed: number; stabilize: number; sabotage: number };
  actions: {
    key: string;
    label: string;
    icon: string;
    hint: string;
    color: string;
    cooldownSec: number;
    costFlux: number;
  }[];
  settings: {
    reducedMotion: boolean;
    soundEnabled: boolean;
    auraId: string;
    particlesId: string;
  };
  isNew: boolean;
}

export function useUser() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [flux, setFlux] = useState(0);
  const [xp, setXp] = useState(0);
  const [level, setLevel] = useState<LevelProgress | null>(null);
  const [settings, setSettings] = useState<MeResponse["settings"] | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    try {
      const r = await fetch("/api/user/me", { cache: "no-store" });
      const d: MeResponse = await r.json();
      setMe(d);
      setFlux(d.user.flux);
      setXp(d.user.xp);
      setLevel(d.level);
      setSettings(d.settings);
      return d;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
    const onAuthed = () => {
      fetchMe();
    };
    window.addEventListener("tg-authed", onAuthed as any);
    return () => window.removeEventListener("tg-authed", onAuthed as any);
  }, [fetchMe]);

  const updateSettings = useCallback(async (patch: Partial<MeResponse["settings"]>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    try {
      await fetch("/api/user/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch {
      // ignore
    }
  }, []);

  return {
    me,
    flux,
    xp,
    level,
    settings,
    setFlux,
    setXp,
    setLevel,
    setSettings,
    updateSettings,
    loading,
    refetch: fetchMe,
  };
}
