import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { Bite } from "./biteRaisers";
import type { Availability } from "./viewerStatus";

// A radio group with one tab stop (the first option while none is chosen);
// arrow keys move the choice. An option may carry its own class. A `disabled`
// one can be reached and read by keyboard but is never chosen.
export function Choice<T extends string>({ label, options, value, onChange, className }: {
  label: string;
  options: Array<{ value: T; text: string; name?: string; className?: string; disabled?: boolean }>;
  value: T;
  onChange: (value: T) => void;
  className: string;
}) {
  const chosen = options.some((option) => option.value === value);
  const choose = (option: (typeof options)[number]) => { if (!option.disabled) onChange(option.value); };
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const target = step ? (index + step + options.length) % options.length
      : event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : -1;
    if (target < 0) return;
    event.preventDefault();
    choose(options[target]);
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[target]?.focus();
  };
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((option, index) => (
        <button type="button" role="radio" key={option.value}
          className={[option.className, option.value === value ? "is-active" : ""].filter(Boolean).join(" ")}
          aria-checked={option.value === value}
          aria-disabled={option.disabled || undefined}
          aria-label={option.name}
          tabIndex={option.value === value || (!chosen && index === 0) ? 0 : -1}
          onClick={() => choose(option)}
          onKeyDown={(event) => move(event, index)}>
          {option.text}
        </button>
      ))}
    </div>
  );
}

// How a control lets its findings be looked at.
export type Inspector = {
  selectedFdi: string | null;
  inspect: (fdi: string) => void; // selects the tooth and turns the model to it
  bite: Bite; // the one on show
  onBiteChange?: (bite: Bite) => void;
};

// V1-02: the teeth worth inspecting for a finding and, where it lies between
// the arches, the other bite to compare it in and back.
export function InspectTeeth({ teeth, compare, inspector, before }: {
  teeth: readonly string[];
  compare?: boolean;
  inspector: Inspector;
  before?: (fdi: string) => void; // called first
}) {
  const { selectedFdi, inspect, bite, onBiteChange } = inspector;
  if (!teeth.length) return null;
  return (
    <div className="clinical-viewer__inspect">
      <span aria-hidden="true">Inspect</span>
      {teeth.map((fdi) => (
        <button type="button" key={fdi} className={fdi === selectedFdi ? "is-active" : ""} aria-label={`Inspect tooth ${fdi}`}
          onClick={() => { before?.(fdi); inspect(fdi); }}>
          {fdi}
        </button>
      ))}
      {compare && onBiteChange && (
        <button type="button" onClick={() => onBiteChange(bite === "raised" ? "original" : "raised")}>
          {bite === "raised" ? "Show original bite" : "Compare with raisers"}
        </button>
      )}
    </div>
  );
}

// Why a choice cannot be drawn, or what to look at first. The reason is read
// out when it changes.
export function Finding({ found, inspector, before }: {
  found: Availability | null;
  inspector: Inspector;
  before?: (fdi: string) => void;
}) {
  return (
    <div className={`clinical-viewer__finding${found?.reason ? ` is-${found.state}` : ""}`}>
      <div aria-live="polite">{found?.reason && <p>{found.reason}</p>}</div>
      {found?.reason && <InspectTeeth teeth={found.teeth} compare={found.compare} inspector={inspector} before={before} />}
    </div>
  );
}

// What a toolbar trigger says about its applied choices: how many, how many of
// those the arrangement cannot show, how many ask for a look, and, for a screen
// reader, how many are out of view for now. The last two only mark or dim the
// count, so turning to another view or bite never moves the toolbar.
export function AppliedCount({ count, unit, notShown = 0, review = 0, away = 0, reason }: {
  count: number;
  unit: string;
  notShown?: number;
  review?: number;
  away?: number;
  reason?: string | null;
}) {
  return (
    <>
      {" "}<span className={`clinical-viewer__ties-count${away >= count ? " is-away" : ""}${review ? " is-review" : ""}`}>{count}</span>
      <span className="clinical-viewer__sr-only"> {unit}</span>
      {notShown > 0 && (
        <span className="clinical-viewer__trigger-note"> · {notShown < count ? `${notShown} ` : ""}not shown</span>
      )}
      {review > 0 && <span className="clinical-viewer__sr-only">, {review < count ? `${review} ` : ""}to review</span>}
      {away > 0 && (
        <span className="clinical-viewer__sr-only">, {away < count ? `${away} ` : ""}out of view: {reason}</span>
      )}
    </>
  );
}

// Open state and dismissal for a compact, non-modal toolbar popover. It stays
// open while the model is orbited or zoomed; a plain click elsewhere, Escape,
// keyboard focus leaving it, a window resize or the trigger closes it. With
// keepOnCanvasClick, a plain click on the 3D view (which picks a tooth) keeps
// it open.
export function useViewerPopover({ keepOnCanvasClick = false } = {}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();
  const inside = (target: EventTarget | null) => Boolean(target && rootRef.current?.contains(target as Node));

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    let press: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      const onCanvas = keepOnCanvasClick && event.target instanceof HTMLCanvasElement;
      press = inside(event.target) || onCanvas ? null : { x: event.clientX, y: event.clientY };
    };
    const onUp = (event: PointerEvent) => {
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) setOpen(false);
      press = null;
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open, keepOnCanvasClick]);

  // Keyboard focus leaving the popover closes it; pointer use of the canvas
  // (which takes no focus) does not.
  const onBlur = (event: FocusEvent<HTMLSpanElement>) => {
    if (event.relatedTarget && !inside(event.relatedTarget)) setOpen(false);
  };

  return { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur };
}
