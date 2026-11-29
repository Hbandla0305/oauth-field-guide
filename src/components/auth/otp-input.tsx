"use client";

import { useAnimate, useReducedMotion } from "motion/react";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export type OtpHandle = { focus: (index?: number) => void };

// One box per digit. Typing moves on, Backspace on an empty box goes back, arrows move, and a
// pasted or autofilled code (iOS and Android put the whole code into the first box) fills them all.
// States: idle, error (red borders and a short horizontal shake each time errorKey changes; colour
// only under reduced motion) and success (green borders, only after the server accepted the code).
export const OtpInput = forwardRef<OtpHandle, {
  length?: number;
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
  status?: "idle" | "error" | "success";
  errorKey?: number;
  labelledBy: string;
  describedBy?: string;
}>(function OtpInput({ length = 6, value, onChange, onComplete, disabled, status = "idle", errorKey = 0, labelledBy, describedBy }, ref) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  const invalid = status === "error";
  // The value as of the last edit. Focus handlers run before React re-renders, so they read this
  // rather than the (stale) prop.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);

  useEffect(() => {
    if (!errorKey || reduce || !scope.current) return;
    animate(scope.current, { x: [0, -7, 6, -4, 3, 0] }, { duration: 0.34, ease: "easeOut" });
  }, [errorKey, reduce, animate, scope]);

  const focusAt = (i: number) => {
    const el = boxes.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
    el?.select();
  };
  useImperativeHandle(ref, () => ({ focus: (i?: number) => focusAt(i ?? Math.min(value.length, length - 1)) }));

  function commit(next: string, focusNext: number) {
    const v = next.replace(/\D/g, "").slice(0, length);
    latest.current = v;
    onChange(v);
    if (v.length === length) {
      boxes.current[length - 1]?.blur();
      onComplete?.(v);
    } else focusAt(focusNext);
  }

  // Put digits in starting at box i. A full-length entry always replaces the whole code.
  function fill(i: number, digits: string) {
    const cur = latest.current;
    if (!digits) return;
    if (digits.length >= length) return commit(digits, length - 1);
    const chars = cur.padEnd(length, " ").split("");
    const start = Math.min(i, cur.length); // no gaps: a digit typed past the end lands at the end
    digits.split("").forEach((d, k) => {
      if (start + k < length) chars[start + k] = d;
    });
    commit(chars.join("").trimEnd(), start + digits.length);
  }

  function onKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    const cur = latest.current;
    if (e.key === "Backspace") {
      e.preventDefault();
      if (cur[i]) commit(cur.slice(0, i) + cur.slice(i + 1), i);
      else if (i > 0) commit(cur.slice(0, i - 1) + cur.slice(i), i - 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAt(Math.min(i + 1, cur.length));
    }
  }

  return (
    <div ref={scope} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy} className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {Array.from({ length }, (_, i) => {
        const filled = Boolean(value[i]);
        return (
          <input
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1} of ${length}`}
            aria-invalid={invalid || undefined}
            disabled={disabled}
            value={value[i] ?? ""}
            onFocus={(e) => {
              // Always type into the first empty box, so codes stay contiguous.
              if (i > latest.current.length) focusAt(latest.current.length);
              else e.currentTarget.select();
            }}
            onChange={(e) => {
              let d = e.target.value.replace(/\D/g, "");
              const old = value[i];
              // Caret after an existing digit: keep the one just typed.
              if (old && d.length === 2) d = d[0] === old ? d[1] : d[0];
              if (d) fill(i, d);
              else commit(value.slice(0, i) + value.slice(i + 1), i);
            }}
            onKeyDown={(e) => onKeyDown(i, e)}
            onPaste={(e) => {
              e.preventDefault();
              fill(i, e.clipboardData.getData("text").replace(/\D/g, ""));
            }}
            className={`measured aspect-[5/6] w-full min-w-0 rounded-[var(--radius-pill)] border bg-faint text-center text-2xl text-ink caret-person transition-[border-color,background-color,box-shadow] duration-150 focus:border-person focus:bg-surface focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--c-accent)_28%,transparent)] focus:outline-none disabled:opacity-60 ${
              status === "success" ? "border-ok bg-ok-soft text-ok" : invalid ? "border-bad" : filled ? "border-ink-2" : "border-line-2 hover:bg-surface"
            }`}
          />
        );
      })}
    </div>
  );
});
