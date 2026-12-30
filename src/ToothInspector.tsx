import { useRef } from "react";
import ViewerIcon, { type ViewerIconName } from "./ViewerIcons";
import { Choice, InspectorHead, useViewerPopover } from "./ViewerPopover";
import { ADJUST_AXES, ADJUST_STEPS, adjustAxisLabel, isOffered, toothName, type AdjustAxis, type AdjustChoice } from "./toothAdjust";

// How a direction runs on the screen as the model stands now: an angle in
// degrees (0 right, 90 up) or, where it runs mostly along the line of sight,
// towards the viewer or away.
export type SeenDirection = { angle: number; depth: "toward" | "away" | null };
export type ToothPreview = { fdi: string; axis: AdjustAxis; steps: number };

const ARROW_CLASS = ["", " is-45", " is-90", " is-135", " is-180", " is-225", " is-270", " is-315"];

function StepButton({ end, seen, sign, onStep, disabled }: {
  end: string; seen: SeenDirection | null; sign: 1 | -1; onStep: () => void; disabled: boolean;
}) {
  const depth = seen?.depth && (sign === 1 ? seen.depth : seen.depth === "toward" ? "away" : "toward");
  const eighth = seen ? ((Math.round(seen.angle / 45) + (sign === 1 ? 0 : 4)) % 8 + 8) % 8 : 0;
  return (
    <button type="button" className="clinical-viewer__step" disabled={disabled} aria-label={`One step: ${end.toLowerCase()}`} onClick={onStep}>
      {seen && <ViewerIcon name={(depth ?? "arrow") as ViewerIconName} className={depth ? "" : `clinical-viewer__arrow${ARROW_CLASS[eighth]}`} />}
      <span>{end}</span>
      {depth && <small>{depth === "toward" ? "towards you" : "away from you"}</small>}
    </button>
  );
}

// The selected tooth: who it is, one named direction to move it in, and the
// changes kept on it. Nothing moves until a step is taken here, and nothing is
// kept until Keep. The free 3D handles wait under Advanced.
export default function ToothInspector({
  fdi, teeth, onSelect, moved, choices, axis, onAxis, steps, range, seen, onSteps, onKeep, onCancel, onTurn,
  undo, onReset, atBiteLock, onReturnBite, handles, onHandles, findings,
}: {
  fdi: string | null;
  teeth: readonly string[]; // present and in view, in arch order
  onSelect: (fdi: string | null) => void;
  moved: readonly string[];
  choices: readonly AdjustChoice[];
  axis: AdjustAxis | null;
  onAxis: (axis: AdjustAxis) => void;
  steps: number;
  range: readonly [number, number];
  seen: SeenDirection | null;
  onSteps: (steps: number) => void;
  onKeep: () => void;
  onCancel: () => void;
  onTurn: () => void; // turns the model so the chosen direction can be seen
  undo: (() => void) | null;
  onReset: (() => void) | null;
  atBiteLock: boolean;
  onReturnBite: () => void;
  handles: "translate" | "rotate" | null;
  onHandles: (mode: "translate" | "rotate" | null) => void;
  findings: readonly string[] | null; // null while the teeth are being checked
}) {
  const { open, inView, toggle, triggerRef, panelId, panel, held } = useViewerPopover("tooth");
  const chosen = choices.find((choice) => choice.axis === axis);
  const offered = isOffered(chosen) ? chosen : null;
  // The end that lies to the right (or up) on the screen stands on the right,
  // however little of it can be seen. It stays there while a preview is open,
  // however the model is turned.
  const swapped = useRef(false);
  if (!steps && seen) {
    const turn = (seen.angle * Math.PI) / 180;
    const across = Math.abs(Math.cos(turn)) > 0.38 ? Math.cos(turn) : Math.sin(turn);
    swapped.current = across < 0;
  }
  const flip = swapped.current ? -1 : 1;
  const reached = steps !== 0 && (steps === range[0] || steps === range[1]) && Math.abs(steps) < ADJUST_STEPS;
  const standing = !steps ? "No steps taken"
    : `${Math.abs(steps)} ${Math.abs(steps) === 1 ? "step" : "steps"} · ${offered?.ends[steps > 0 ? 1 : 0].toLowerCase()}`;
  const step = (sign: 1 | -1) => (
    <StepButton key={sign} end={offered!.ends[sign === 1 ? 1 : 0]} seen={seen} sign={sign}
      disabled={sign === 1 ? steps >= range[1] : steps <= range[0]} onStep={() => onSteps(steps + sign)} />
  );
  const place = fdi ? teeth.indexOf(fdi) : -1;
  const other = (by: 1 | -1) => teeth[(place + by + teeth.length) % teeth.length] ?? null;

  return (
    <span className="clinical-viewer__tooth clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__tooth-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="tooth" />
        <span className="clinical-viewer__row-name">{fdi ? `Tooth ${fdi}` : "Tooth"}{fdi && moved.includes(fdi) && " · moved"}</span>
        <span className="clinical-viewer__row-state">
          {fdi ? toothName(fdi) : "None selected"}
        </span>
      </button>
      {inView && (
        <div className="clinical-viewer__tooth-panel" {...panel} role="dialog" aria-label="Tooth settings">{held(<>
          <InspectorHead title={fdi ? `Tooth ${fdi}` : "Tooth"} tool="tooth" />
          <div className="clinical-viewer__tooth-pick">
            <button type="button" aria-label="Previous tooth" disabled={!teeth.length} onClick={() => onSelect(place < 0 ? teeth[0] : other(-1))}>
              <ViewerIcon name="previous" />
            </button>
            <select aria-label="Selected tooth" value={fdi ?? ""} onChange={(event) => onSelect(event.target.value || null)}>
              <option value="">Click a tooth, or choose one</option>
              {teeth.map((item) => <option key={item} value={item}>{item} · {toothName(item)}</option>)}
            </select>
            <button type="button" aria-label="Next tooth" disabled={!teeth.length} onClick={() => onSelect(place < 0 ? teeth[0] : other(1))}>
              <ViewerIcon name="next" />
            </button>
          </div>
          {fdi && atBiteLock && (
            <div className="clinical-viewer__section">
              <p className="clinical-viewer__bite-lock">Teeth move in the original bite only</p>
              <button type="button" onClick={onReturnBite}>Return to original bite</button>
            </div>
          )}
          {fdi && !atBiteLock && (
            <>
              <div className="clinical-viewer__section">
                <h3>Move in one direction</h3>
                <Choice className="clinical-viewer__axes" label={`Direction for tooth ${fdi}`} value={axis ?? ""}
                  options={ADJUST_AXES.map((item) => {
                    const withheld = !isOffered(choices.find((choice) => choice.axis === item));
                    const busy = steps !== 0 && item !== axis;
                    const text = adjustAxisLabel(item, fdi);
                    return {
                      value: item as string, text, disabled: busy, className: withheld ? "is-unavailable" : undefined,
                      name: `${text}${withheld ? ", not offered for this tooth" : busy ? ", keep or cancel the preview first" : ""}`,
                    };
                  })}
                  onChange={(next) => onAxis(next as AdjustAxis)} />
                {!axis && <p className="clinical-viewer__wire-note">Choose a direction. The tooth moves only with the steps that follow.</p>}
                {chosen && !offered && <p className="clinical-viewer__away" role="status">{"withheld" in chosen && chosen.withheld}</p>}
                {offered && (
                  <>
                    <div className="clinical-viewer__steps">{flip === 1 ? [step(-1), step(1)] : [step(1), step(-1)]}</div>
                    <p className="clinical-viewer__standing" role="status">
                      <strong>{steps ? "Preview" : "Ready"}</strong> · {standing}{reached && " · limit reached"}
                    </p>
                    <div className="clinical-viewer__decide">
                      <button type="button" className="clinical-viewer__keep" disabled={!steps} onClick={onKeep}>Keep</button>
                      <button type="button" disabled={!steps} onClick={onCancel}>Cancel</button>
                    </div>
                    <input className="clinical-viewer__slider" type="range" step={1} aria-label={`${adjustAxisLabel(offered.axis, fdi)}, steps`}
                      aria-valuetext={standing} min={flip === 1 ? range[0] : -range[1]} max={flip === 1 ? range[1] : -range[0]}
                      value={steps * flip || 0} onChange={(event) => onSteps(Number(event.target.value) * flip || 0)} />
                    {seen?.depth && (
                      <button type="button" className="clinical-viewer__turn" onClick={onTurn}>
                        <ViewerIcon name="focus" />Turn the model to see this movement
                      </button>
                    )}
                    <p className="clinical-viewer__wire-note">
                      {offered.about ? "A step turns the crown 2° in the model" : "A step is 2% of this crown's width in the model, not a measured distance"}. No root, force or outcome is implied.
                    </p>
                  </>
                )}
              </div>
              <div className="clinical-viewer__section">
                <h3>Kept changes</h3>
                <div className="clinical-viewer__decide">
                  <button type="button" disabled={!undo || steps !== 0} onClick={() => undo?.()}>Undo</button>
                  <button type="button" disabled={!onReset || steps !== 0} onClick={() => onReset?.()}>Reset tooth</button>
                </div>
              </div>
              <details className="clinical-viewer__section clinical-viewer__advanced">
                <summary>Advanced · 3D handles</summary>
                <p className="clinical-viewer__wire-note">Free movement in any direction, or turning about the middle of the crown. Drag the coloured handles on the tooth.</p>
                <div className="clinical-viewer__decide">
                  {([["translate", "Move"], ["rotate", "Rotate"], [null, "Hide handles"]] as const).map(([mode, text]) => (
                    <button type="button" key={text} className={mode && mode === handles ? "is-active" : ""}
                      aria-pressed={mode ? mode === handles : undefined} disabled={steps !== 0 || (!mode && !handles)}
                      onClick={() => onHandles(mode)}>{text}</button>
                  ))}
                </div>
              </details>
            </>
          )}
          {fdi && (
            <div className="clinical-viewer__section">
              <h3>Found at this tooth</h3>
              {!findings ? <p>Checking contacts…</p>
                : findings.length ? <ul>{findings.map((item) => <li key={item}>{item}</li>)}</ul>
                  : <p>Nothing listed for this tooth in the bite on show.</p>}
            </div>
          )}
          {moved.length > 0 && (
            <div className="clinical-viewer__section">
              <h3>Moved teeth</h3>
              <div className="clinical-viewer__bite-teeth">
                {moved.map((item) => (
                  <button type="button" key={item} className={item === fdi ? "is-active" : ""} aria-pressed={item === fdi}
                    aria-label={`Select moved tooth ${item}`} onClick={() => onSelect(item)}>{item}</button>
                ))}
              </div>
            </div>
          )}
        </>)}</div>
      )}
    </span>
  );
}
