// In-process event bus for SSE fan-out (single Next.js server instance).

export type BusMessage =
  | {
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
  | {
      type: "action";
      id: number;
      action: string;
      color: string;
      label: string;
      at: number;
      // Полярные координаты порождения частицы на сфере, чтобы все клиенты
      // видели их в одних и тех же точках (детерминированность мультиплеера).
      theta: number;
      phi: number;
      userId?: string;
    };

type Listener = (msg: BusMessage) => void;

const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function broadcast(msg: BusMessage) {
  for (const fn of listeners) {
    try {
      fn(msg);
    } catch {
      // ignore slow/closed listeners
    }
  }
}
