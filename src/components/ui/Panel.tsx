"use client";

import { useState, type ReactNode } from "react";
import { InfoDot } from "./Tooltip";

/** Сворачиваемая стеклянная панель (десктоп). */
export function Panel({
  title,
  hint,
  children,
  className = "",
  defaultOpen = true,
  right,
}: {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  defaultOpen?: boolean;
  right?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={`glass overflow-hidden ${className}`}>
      <header className="flex items-center gap-2 px-3 py-2">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1.5 text-left"
          aria-expanded={open}
        >
          <span className={`chev ${open ? "chev-open" : ""}`}>▸</span>
          <span className="panel-title">{title}</span>
        </button>
        {right}
        {hint && <InfoDot content={hint} title={title} side="left" />}
      </header>
      <div className={`panel-body ${open ? "panel-open" : "panel-closed"}`}>
        <div className="px-3 pb-3">{children}</div>
      </div>
    </section>
  );
}

/** Мобильный bottom-sheet. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="закрыть"
      />
      <div className="sheet glass relative z-10 max-h-[72dvh] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <span className="panel-title text-[11px]">{title}</span>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/70 active:scale-95"
          >
            ✕
          </button>
        </div>
        <div className="scroll-thin max-h-[60dvh] overflow-y-auto px-4 py-3">
          {children}
        </div>
      </div>
    </div>
  );
}
