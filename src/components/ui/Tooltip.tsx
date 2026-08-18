"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Side = "top" | "bottom" | "left" | "right";

/**
 * Тултип: hover на десктопе, тап/долгое нажатие на мобильных.
 * Не использует порталы — позиционируется относительно обёртки.
 */
export function Tooltip({
  content,
  title,
  side = "top",
  children,
  className = "",
  width = 200,
}: {
  content: ReactNode;
  title?: string;
  side?: Side;
  children: ReactNode;
  className?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("touchstart", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("touchstart", close);
    };
  }, [open]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const show = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  };
  const hide = (delay = 0) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), delay);
  };

  const pos: Record<Side, string> = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
    left: "right-full top-1/2 -translate-y-1/2 mr-2",
    right: "left-full top-1/2 -translate-y-1/2 ml-2",
  };

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={show}
      onMouseLeave={() => hide(60)}
      onFocus={show}
      onBlur={() => hide(0)}
      onTouchStart={(e) => {
        e.stopPropagation();
        setOpen((v) => !v);
        hide(2600);
      }}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className={`tooltip-bubble pointer-events-none absolute z-50 ${pos[side]}`}
          style={{ width }}
        >
          {title && <span className="tooltip-title">{title}</span>}
          <span className="tooltip-body">{content}</span>
        </span>
      )}
    </span>
  );
}

/** Маленький значок «?» с подсказкой. */
export function InfoDot({
  content,
  title,
  side = "left",
}: {
  content: ReactNode;
  title?: string;
  side?: Side;
}) {
  return (
    <Tooltip content={content} title={title} side={side}>
      <span className="info-dot" aria-label="подсказка">
        ?
      </span>
    </Tooltip>
  );
}
