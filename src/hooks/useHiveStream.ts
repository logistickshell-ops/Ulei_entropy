"use client";

import { useEffect, useRef, useState } from "react";

export interface TickPacket {
  type: "tick";
  state: number;
  prevState: number;
  entropy: number;
  color: number[];
  pulseAmplitude: number;
  noiseIntensity: number;
  tick: number;
  seedHash: string;
  safetyReset: boolean;
  nextTickSec: number;
}

export interface ActionEvent {
  type: "action";
  id: number;
  action: string;
  color: string;
  label: string;
  at: number;
  theta: number;
  phi: number;
  reward?: number;
}

export type StreamMessage = TickPacket | ActionEvent;

export interface PublicStateShape {
  state: number;
  prevState: number;
  entropy: number;
  lastTick: number;
  nextTickSec: number;
  tickIntervalSec: number;
  color: number[];
  pulseAmplitude: number;
  noiseIntensity: number;
  seedHash: string;
  safetyReset: boolean;
  highEntropyTicks: number;
  influence: number[];
}

function toPacket(d: PublicStateShape): TickPacket {
  return {
    type: "tick",
    state: d.state,
    prevState: d.prevState,
    entropy: d.entropy,
    color: d.color,
    pulseAmplitude: d.pulseAmplitude,
    noiseIntensity: d.noiseIntensity,
    tick: d.lastTick,
    seedHash: d.seedHash,
    safetyReset: d.safetyReset,
    nextTickSec: d.nextTickSec,
  };
}

export function useHiveStream() {
  const [packet, setPacket] = useState<TickPacket | null>(null);
  const [actions, setActions] = useState<ActionEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const seenActions = useRef<Set<number>>(new Set());
  const lastActionIdRef = useRef<number>(0);

  useEffect(() => {
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let mounted = true;

    const addAction = (a: ActionEvent) => {
      if (seenActions.current.has(a.id)) return;
      seenActions.current.add(a.id);
      if (a.id > lastActionIdRef.current) lastActionIdRef.current = a.id;
      setActions((prev) => {
        const next = [...prev, a];
        // держим только последние 60
        if (next.length > 60) next.splice(0, next.length - 60);
        return next;
      });
    };

    const handleMessage = (raw: string) => {
      try {
        const msg = JSON.parse(raw) as StreamMessage;
        if (msg.type === "tick") {
          setPacket(msg);
        } else if (msg.type === "action") {
          addAction(msg);
        }
      } catch {
        // ignore
      }
    };

    const startPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = setInterval(async () => {
        try {
          const res = await fetch("/api/hive/state", { cache: "no-store" });
          const data = (await res.json()) as PublicStateShape;
          const p = toPacket(data);
          setPacket((cur) => (cur?.tick === p.tick ? cur : p));
        } catch {
          // ignore
        }
      }, 10000);
    };

    const connect = () => {
      try {
        es = new EventSource("/api/hive/stream");
      } catch {
        startPolling();
        return;
      }
      es.onopen = () => {
        if (!mounted) return;
        setConnected(true);
        if (pollTimer) clearInterval(pollTimer);
      };
      es.onmessage = (e) => handleMessage(e.data);
      es.onerror = () => {
        if (!mounted) return;
        es?.close();
        es = null;
        setConnected(false);
        startPolling();
      };
    };

    // Подтягиваем снимок + последние действия при старте
    (async () => {
      try {
        const res = await fetch(
          `/api/hive/stream-state?since=${lastActionIdRef.current}`,
          { cache: "no-store" },
        );
        if (!mounted) return;
        const data = (await res.json()) as {
          state: PublicStateShape;
          particles: Array<{
            id: number;
            action: string;
            at: string;
            reward: number;
            flux: number;
            theta: number;
            phi: number;
          }>;
        };
        setPacket(toPacket(data.state));
        const cfg: Record<string, string> = {
          feed: "#ffd166",
          stabilize: "#4cc9f0",
          sabotage: "#f72585",
        };
        for (const p of data.particles) {
          addAction({
            type: "action",
            id: p.id,
            action: p.action,
            color: cfg[p.action] ?? "#fff",
            label: p.action,
            at: new Date(p.at).getTime(),
            theta: p.theta,
            phi: p.phi,
            reward: p.reward,
          });
        }
      } catch {
        // ignore
      }
      if (mounted) connect();
    })();

    return () => {
      mounted = false;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, []);

  return { packet, actions, connected };
}
