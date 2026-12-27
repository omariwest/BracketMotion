import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  ARCHWIRE_MATERIALS,
  ARCHWIRE_MATERIAL_ORDER,
  ARCHWIRE_SIZES,
  ARCHWIRE_SIZE_ORDER,
  archwireLabel,
  type ArchwireSelection,
  type ArchwireSpec,
} from "./archwire";

type Arch = keyof ArchwireSelection;
const ARCHES: Array<[Arch, string]> = [["upper", "Upper"], ["lower", "Lower"]];

// A radio group with one tab stop; arrow keys move the choice.
function Choice<T extends string>({ label, options, value, onChange, className }: {
  label: string;
  options: Array<{ value: T; text: string; name?: string }>;
  value: T;
  onChange: (value: T) => void;
  className: string;
}) {
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const target = step ? (index + step + options.length) % options.length
      : event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : -1;
    if (target < 0) return;
    event.preventDefault();
    onChange(options[target].value);
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[target]?.focus();
  };
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((option, index) => (
        <button type="button" role="radio" key={option.value}
          className={option.value === value ? "is-active" : ""}
          aria-checked={option.value === value}
          aria-label={option.name}
          tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => move(event, index)}>
          {option.text}
        </button>
      ))}
    </div>
  );
}

const MATERIAL_OPTIONS = ARCHWIRE_MATERIAL_ORDER.map((value) => ({
  value, text: ARCHWIRE_MATERIALS[value].label,
  name: `${ARCHWIRE_MATERIALS[value].title} (${ARCHWIRE_MATERIALS[value].label})`,
}));
const SIZE_OPTIONS = ARCHWIRE_SIZE_ORDER.map((value) => ({ value, text: ARCHWIRE_SIZES[value].label }));

// Compact, non-modal wire settings beside the Wire toggle. It stays open while
// the model is orbited or zoomed; a plain click elsewhere, Escape or the
// trigger closes it.
export default function ArchwireSettings({ value, onChange }: {
  value: ArchwireSelection;
  onChange: (next: ArchwireSelection) => void;
}) {
  // Changing one arch leaves the other exactly as it was.
  const update = (arch: Arch, change: Partial<ArchwireSpec>) =>
    onChange({ ...value, [arch]: { ...value[arch], ...change } });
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
      press = inside(event.target) ? null : { x: event.clientX, y: event.clientY };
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
  }, [open]);

  return (
    <span className="clinical-viewer__wire" ref={rootRef}
      onBlur={(event) => {
        // Keyboard focus leaving the settings closes them; pointer use of the
        // canvas (which takes no focus) does not.
        if (event.relatedTarget && !inside(event.relatedTarget)) setOpen(false);
      }}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__wire-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Archwire settings: </span>
        U {archwireLabel(value.upper, true)}
        <span aria-hidden="true"> · </span>
        L {archwireLabel(value.lower, true)}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__wire-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Archwire settings">
          {ARCHES.map(([arch, label]) => (
            <section className="clinical-viewer__wire-arch" key={arch} aria-label={`${label} archwire`}>
              <div className="clinical-viewer__wire-head">
                <strong>{label}</strong>
                <Choice className="clinical-viewer__wire-materials" label={`${label} wire material`}
                  options={MATERIAL_OPTIONS} value={value[arch].material}
                  onChange={(material) => update(arch, { material })} />
              </div>
              <Choice className="clinical-viewer__wire-sizes" label={`${label} wire size, nominal inches`}
                options={SIZE_OPTIONS} value={value[arch].size}
                onChange={(size) => update(arch, { size })} />
            </section>
          ))}
          <p className="clinical-viewer__wire-note">Nominal inches · illustrative scale</p>
        </div>
      )}
    </span>
  );
}
