import { createContext, useContext, useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import type { Bite } from "./biteRaisers";
import type { Availability } from "./viewerStatus";
import ViewerIcon from "./ViewerIcons";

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

// What a control's row says about its applied choices: how many, how many of
// those the arrangement cannot show, how many ask for a look, and, for a screen
// reader, how many are out of view for now. The last two only mark or dim the
// count.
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
      <span className="clinical-viewer__row-unit"> {unit}</span>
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

// V1-04: the workspace has one inspector. Each control shows its row in the
// object list and, while it is the one open, its settings in the inspector.
export type ViewerTool = "tooth" | "wire" | "ligatures" | "chain" | "spring" | "elastics" | "bite";
export type ViewerDock = {
  open: ViewerTool | null;
  leaving: ViewerTool | null; // closed, and still sliding out of view
  arriving: boolean; // the open one came in from a closed inspector
  toggle: (tool: ViewerTool) => void; // from its row
  close: (() => void) | null; // null while the inspector shows what the selection calls for
  // Whose row takes the keyboard focus back once its settings have closed.
  refocus: RefObject<ViewerTool | null>;
  // What can be taken off the model and put back, and whether it is on it.
  layers: Partial<Record<ViewerTool, { on: boolean; toggle: () => void }>>;
};
export const ViewerDockContext = createContext<ViewerDock>({
  open: null, leaving: null, arriving: false, toggle: () => undefined, close: null, refocus: { current: null }, layers: {},
});

// Shows or hides something on the model. The choice itself is never changed.
export function LayerToggle({ tool, label, text = false }: { tool: ViewerTool; label: string; text?: boolean }) {
  const layer = useContext(ViewerDockContext).layers[tool];
  if (!layer) return null;
  return (
    <button type="button" className={`clinical-viewer__eye${text ? " has-text" : ""}${layer.on ? " is-on" : ""}`}
      aria-pressed={layer.on} aria-label={label} title={layer.on ? "Hide on the model" : "Show on the model"} onClick={layer.toggle}>
      <ViewerIcon name={layer.on ? "shown" : "hidden"} />
      {text && <span aria-hidden="true">{layer.on ? "Shown" : "Hidden"}</span>}
    </button>
  );
}

// The inspector's heading: what it is about, whether that is on the model, and
// the way back.
export function InspectorHead({ title, tool }: { title: string; tool: ViewerTool }) {
  const { close } = useContext(ViewerDockContext);
  return (
    <div className="clinical-viewer__panel-head">
      <h2>{title}</h2>
      <LayerToggle tool={tool} label={`Show ${title.toLowerCase()} on the model`} text />
      {close && (
        <button type="button" className="clinical-viewer__panel-close" aria-label={`Close ${title.toLowerCase()}`} onClick={close}>
          <ViewerIcon name="close" />
        </button>
      )}
    </div>
  );
}

// One control's place in the inspector. Opened from its row, it takes the
// keyboard focus to the choice in force. It stays open while the model is
// turned, zoomed or a tooth is picked; Escape, its close button or its row
// closes it, and the row has the focus again at once. What slides out can be
// neither reached nor read, and keeps what it said (`held`).
export function useViewerPopover(tool: ViewerTool) {
  const dock = useContext(ViewerDockContext);
  const open = dock.open === tool;
  const pressed = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();
  const leaving = !open && dock.leaving === tool;
  const said = useRef<ReactNode>(null);
  const held = (content: ReactNode) => {
    if (open) said.current = content;
    return open ? content : said.current;
  };
  useEffect(() => {
    if (open && pressed.current) panelRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    pressed.current = false;
    if (open || dock.refocus.current !== tool) return;
    dock.refocus.current = null;
    triggerRef.current?.focus();
  }, [open]);
  const toggle = () => { pressed.current = true; dock.toggle(tool); };
  const panel = {
    id: panelId, ref: panelRef, inert: leaving,
    "data-leaving": leaving || undefined, "data-arriving": (open && dock.arriving) || undefined,
  };
  return { open, inView: open || leaving, toggle, triggerRef, panelId, panel, held };
}