import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  DEFAULT_O_TIE_COLOUR,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  type OTieColour,
} from "./oTies";
import {
  POWER_CHAIN_ARCHES,
  POWER_CHAIN_SEQUENCE,
  powerChainArchOf,
  powerChainLabel,
  powerChainRange,
  samePowerChain,
  setPowerChain,
  type PowerChainArch,
  type PowerChainAssignments,
} from "./powerChains";
import { NO_COIL_SPRINGS, chainSpringConflict, type CoilSpringAssignments } from "./coilSprings";
import { AppliedCount, Choice, useViewerPopover } from "./ViewerPopover";
import { outOfView, type ViewerShown } from "./viewerStatus";

type Draft = { first: string | null; last: string | null; colour: OTieColour };
const ARCH_OPTIONS = [{ value: "upper" as const, text: "Upper" }, { value: "lower" as const, text: "Lower" }];

const draftFor = (value: PowerChainAssignments, arch: PowerChainArch, colour: OTieColour): Draft => {
  const chain = value[arch];
  return chain ? { first: chain.start, last: chain.end, colour: chain.colour } : { first: null, last: null, colour };
};

// Compact power chain control beside Ligatures. Choose the arch, the first and
// last bracket (in either order, from the FDI rows or by picking the two teeth
// in the model) and a colour; the proposed span and its bracket count are
// stated before Apply. Each arch holds one segment, changed in place by
// Update or taken off by Remove; the other arch is never touched. An invalid
// choice is explained and leaves the applied chain as it was. A span over the
// arch's open-coil spring is refused, keeping both (D6I).
export default function PowerChainSettings({ value, onChange, bracketed, selectedFdi, springs = NO_COIL_SPRINGS, shown }: {
  value: PowerChainAssignments;
  onChange: (next: PowerChainAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
  springs?: CoilSpringAssignments;
  shown: ViewerShown;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } =
    useViewerPopover({ keepOnCanvasClick: true });
  const [arch, setArch] = useState<PowerChainArch>("upper");
  const [draft, setDraft] = useState<Draft>(() => draftFor(value, "upper", DEFAULT_O_TIE_COLOUR));
  // Which end a tooth picked in the model sets next.
  const [next, setNext] = useState<"first" | "last">("first");

  // Opening starts from what is applied on the current arch.
  useEffect(() => {
    if (!open) return;
    setDraft((current) => draftFor(value, arch, current.colour));
    setNext("first");
    // Only on opening: later edits to the draft are the clinician's, so the
    // applied value is deliberately not a dependency.
  }, [open]);

  const chooseArch = (nextArch: PowerChainArch) => {
    setArch(nextArch);
    setDraft((current) => draftFor(value, nextArch, current.colour));
    setNext("first");
  };

  // A tooth picked in the model while the panel is open sets the next end; a
  // tooth on the other arch starts a span there.
  const lastPick = useRef(selectedFdi);
  useEffect(() => {
    const previous = lastPick.current;
    lastPick.current = selectedFdi;
    if (!open || !selectedFdi || selectedFdi === previous) return;
    // A molar is taken as an end too, so the status explains that it has a
    // tube and Apply stays unavailable.
    const toothArch = powerChainArchOf(selectedFdi)
      ?? (/^[12][6-8]$/.test(selectedFdi) ? "upper" : /^[34][6-8]$/.test(selectedFdi) ? "lower" : null);
    if (!toothArch) return;
    if (toothArch !== arch) {
      setArch(toothArch);
      setDraft((current) => ({ first: selectedFdi, last: null, colour: current.colour }));
      setNext("last");
      return;
    }
    setDraft((current) => (next === "first" ? { ...current, first: selectedFdi } : { ...current, last: selectedFdi }));
    setNext(next === "first" ? "last" : "first");
    // Reacts to a new pick only, not to the draft it then changes.
  }, [selectedFdi, open]);

  const range = powerChainRange(arch, draft.first, draft.last, bracketed);
  const applied = value[arch];
  const conflict = range.ok ? chainSpringConflict(arch, { start: range.start, end: range.end, colour: draft.colour }, springs) : null;
  const proposed = range.ok && !conflict ? { start: range.start, end: range.end, colour: draft.colour } : null;
  const unchanged = Boolean(proposed && samePowerChain(applied, proposed));
  const status = !range.ok ? range.message
    : conflict ?? `${unchanged ? "Applied" : "Proposed"} · ${powerChainLabel(arch, range.teeth, draft.colour)}`;

  const inRange = new Set(range.ok ? range.teeth : []);
  const teeth = POWER_CHAIN_SEQUENCE[arch].map((fdi) => {
    const missing = !bracketed.includes(fdi);
    return {
      value: fdi, text: fdi,
      name: `Tooth ${fdi}${missing ? ", no bracket" : ""}`,
      className: [inRange.has(fdi) ? "is-in-range" : "", missing ? "is-missing" : ""].filter(Boolean).join(" ") || undefined,
    };
  });

  // Engaged brackets per arch, for the trigger.
  const engaged = POWER_CHAIN_ARCHES.flatMap((key) => {
    const chain = value[key];
    if (!chain) return [];
    const span = powerChainRange(key, chain.start, chain.end, bracketed);
    return span.ok ? [{ arch: key, teeth: span.teeth, colour: chain.colour }] : [];
  });
  const teethOf = (list: typeof engaged) => list.reduce((total, chain) => total + chain.teeth.length, 0);
  const engagedCount = teethOf(engaged);
  const awayChains = engaged.filter((chain) => outOfView(shown, { arch: chain.arch }));
  const away = applied ? outOfView(shown, { arch }) : null;

  // One tab stop for the colours; arrow keys move between them.
  const moveColour = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const target = step ? (index + step + O_TIE_COLOUR_ORDER.length) % O_TIE_COLOUR_ORDER.length
      : event.key === "Home" ? 0 : event.key === "End" ? O_TIE_COLOUR_ORDER.length - 1 : -1;
    if (target < 0) return;
    event.preventDefault();
    setDraft((current) => ({ ...current, colour: O_TIE_COLOUR_ORDER[target] }));
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[target]?.focus();
  };
  const archName = arch === "upper" ? "upper" : "lower";

  return (
    <span className="clinical-viewer__chain" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__chain-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Power chain settings: </span>
        Power chain
        {engagedCount > 0 ? (
          <>
            <span className="clinical-viewer__ties-dots" aria-hidden="true">
              {engaged.map((chain) => (
                <span key={chain.arch} className={`clinical-viewer__ties-dot is-${chain.colour}`} />
              ))}
            </span>
            <AppliedCount count={engagedCount} unit="brackets engaged" away={teethOf(awayChains)}
              reason={awayChains[0] && outOfView(shown, { arch: awayChains[0].arch })} />
          </>
        ) : <span className="clinical-viewer__sr-only">(none)</span>}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__chain-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Power chain settings">
          <Choice className="clinical-viewer__chain-arch" label="Power chain arch"
            options={ARCH_OPTIONS} value={arch} onChange={chooseArch} />
          {(["first", "last"] as const).map((end) => (
            <div className="clinical-viewer__chain-end" key={end}>
              <span className="clinical-viewer__ties-heading" aria-hidden="true">{end === "first" ? "From" : "To"}</span>
              <Choice className="clinical-viewer__chain-teeth"
                label={`${end === "first" ? "First" : "Last"} tooth of the ${archName} chain`}
                options={teeth} value={draft[end] ?? ""}
                onChange={(fdi) => {
                  setDraft((current) => ({ ...current, [end]: fdi }));
                  setNext(end === "first" ? "last" : "first");
                }} />
            </div>
          ))}
          <span className="clinical-viewer__ties-heading" aria-hidden="true">Colour</span>
          <div className="clinical-viewer__ties-colours" role="group" aria-label={`Colour of the ${archName} chain`}>
            {O_TIE_COLOUR_ORDER.map((colour, index) => (
              <button type="button" key={colour}
                className={colour === draft.colour ? "is-active" : ""}
                aria-pressed={colour === draft.colour}
                tabIndex={colour === draft.colour ? 0 : -1}
                onClick={() => setDraft((current) => ({ ...current, colour }))}
                onKeyDown={(event) => moveColour(event, index)}>
                <span className={`clinical-viewer__ties-swatch is-${colour}`} aria-hidden="true" />
                {O_TIE_COLOURS[colour].label}
              </button>
            ))}
          </div>
          <p className={`clinical-viewer__chain-status${(range.ok && !conflict) || (!range.ok && range.incomplete) ? "" : " is-invalid"}`} role="status">{status}</p>
          {away && <p className="clinical-viewer__away" role="status">Applied chain kept, out of view: {away}.</p>}
          <div className="clinical-viewer__chain-actions">
            <button type="button" className="clinical-viewer__chain-apply"
              disabled={!proposed || unchanged}
              onClick={() => proposed && onChange(setPowerChain(value, arch, proposed))}>
              {applied ? "Update" : "Apply"}<span className="clinical-viewer__sr-only"> the {archName} chain</span>
            </button>
            <button type="button" className="clinical-viewer__chain-remove"
              disabled={!applied}
              onClick={() => onChange(setPowerChain(value, arch, null))}>
              Remove<span className="clinical-viewer__sr-only"> the {archName} chain</span>
            </button>
          </div>
          <p className="clinical-viewer__wire-note">Illustrative short-link chain · no force or activation implied</p>
        </div>
      )}
    </span>
  );
}
