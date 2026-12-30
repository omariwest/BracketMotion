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
  chainIntervalKey,
  chainIntervals,
  powerChainArchOf,
  powerChainLabel,
  powerChainRange,
  samePowerChain,
  setPowerChain,
  type PowerChainArch,
  type PowerChainAssignments,
} from "./powerChains";
import { NO_COIL_SPRINGS, chainSpringConflict, coilSpringFitKey, type CoilSpringAssignments } from "./coilSprings";
import ViewerIcon from "./ViewerIcons";
import { AppliedCount, Choice, Finding, InspectorHead, LayerToggle, useViewerPopover, type Inspector } from "./ViewerPopover";
import { KEPT_NOT_SHOWN, canApply, outOfView, spanAvailability, type SpanReport, type ViewerShown } from "./viewerStatus";

type Draft = { first: string | null; last: string | null; colour: OTieColour };
const ARCH_OPTIONS = [{ value: "upper" as const, text: "Upper" }, { value: "lower" as const, text: "Lower" }];

const draftFor = (value: PowerChainAssignments, arch: PowerChainArch, colour: OTieColour): Draft => {
  const chain = value[arch];
  return chain ? { first: chain.start, last: chain.end, colour: chain.colour } : { first: null, last: null, colour };
};

// Power chain row and settings. Choose the arch, the first and
// last bracket (in either order, from the FDI rows or by picking the two teeth
// in the model) and a colour; the proposed span and its bracket count are
// stated before Apply. Each arch holds one segment, changed in place by
// Update or taken off by Remove; the other arch is never touched. An invalid
// choice is explained and leaves the applied chain as it was. A span over the
// arch's open-coil spring is refused, keeping both (D6I). So is one that would
// run into a crown of its own arch (V1-02): the ends that lead to it are greyed
// out, and choosing one says why.
export default function PowerChainSettings({
  value, onChange, bracketed, selectedFdi, springs = NO_COIL_SPRINGS, shown, fit, onProbe, inspector,
}: {
  value: PowerChainAssignments;
  onChange: (next: PowerChainAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
  springs?: CoilSpringAssignments;
  shown: ViewerShown;
  fit: SpanReport; // what the viewer found for each interval, by chainIntervalKey
  onProbe: (arch: PowerChainArch | null) => void;
  inspector: Inspector;
}) {
  const { open, toggle, triggerRef, panelRef, panelId } = useViewerPopover("chain");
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

  // The viewer checks every interval of the arch while the panel is open.
  useEffect(() => { onProbe(open ? arch : null); }, [open, arch]);
  useEffect(() => () => onProbe(null), []);
  const foundFor = (key: PowerChainArch, span: readonly string[]) =>
    spanAvailability("chain", chainIntervals(span).map(({ start, end }) => fit[chainIntervalKey(key, start, end)]), inspector.bite);
  // Looking at a tooth from here is not picking it as an end.
  const beforeInspect = (fdi: string) => { lastPick.current = fdi; };

  const range = powerChainRange(arch, draft.first, draft.last, bracketed);
  const applied = value[arch];
  const conflict = range.ok ? chainSpringConflict(arch, { start: range.start, end: range.end, colour: draft.colour }, springs) : null;
  const proposed = range.ok && !conflict ? { start: range.start, end: range.end, colour: draft.colour } : null;
  const unchanged = Boolean(proposed && samePowerChain(applied, proposed));
  const found = range.ok && !conflict ? foundFor(arch, range.teeth) : null;
  const blocked = found?.state === "unavailable";
  const checking = Boolean(proposed && (!found || found.checking));
  const waiting = shown.loaded ? "Checking" : "Not checked: the brackets and wires have not loaded";
  const springHeld = springs[arch] && spanAvailability("spring", [fit[coilSpringFitKey(arch, springs[arch])]], inspector.bite)?.state === "unavailable";
  const status = !range.ok ? range.message
    : conflict ? conflict + (springHeld ? KEPT_NOT_SHOWN : "")
    : `${unchanged ? "Applied" : checking ? waiting : blocked ? "Unavailable" : "Proposed"} · ${powerChainLabel(arch, range.teeth, draft.colour)}${
      !unchanged ? "" : checking ? " · checking…" : blocked ? " · kept, not shown" : ""}`;

  const inRange = new Set(range.ok ? range.teeth : []);
  // Whether a chain between two teeth is known to be refused.
  const refused = (first: string, last: string) => {
    const span = powerChainRange(arch, first, last, bracketed);
    return !span.ok || Boolean(chainSpringConflict(arch, { start: span.start, end: span.end, colour: draft.colour }, springs)) ||
      foundFor(arch, span.teeth)?.state === "unavailable";
  };
  // An end is greyed out when no chain to the other end could be drawn from
  // it or, while there is none, no chain to either neighbour.
  const teethFor = (other: string | null) => POWER_CHAIN_SEQUENCE[arch].map((fdi, index, all) => {
    const missing = !bracketed.includes(fdi);
    const dead = !missing && (other && other !== fdi ? refused(fdi, other)
      : [all[index - 1], all[index + 1]].every((next) => !next || refused(fdi, next)));
    return {
      value: fdi, text: fdi,
      name: `Tooth ${fdi}${missing ? ", no bracket" : dead ? `, unavailable${other && other !== fdi ? ` with ${other}` : ""}` : ""}`,
      className: [inRange.has(fdi) ? "is-in-range" : "", missing ? "is-missing" : "", missing || dead ? "is-unavailable" : ""]
        .filter(Boolean).join(" ") || undefined,
    };
  });

  // Engaged brackets per arch, for the trigger.
  const engaged = POWER_CHAIN_ARCHES.flatMap((key) => {
    const chain = value[key];
    if (!chain) return [];
    const span = powerChainRange(key, chain.start, chain.end, bracketed);
    return span.ok ? [{ arch: key, teeth: span.teeth, colour: chain.colour, state: foundFor(key, span.teeth)?.state }] : [];
  });
  const teethOf = (list: typeof engaged) => list.reduce((total, chain) => total + chain.teeth.length, 0);
  const engagedCount = teethOf(engaged);
  const awayChains = engaged.filter((chain) => outOfView(shown, { arch: chain.arch, part: "chain" }));
  const away = applied ? outOfView(shown, { arch, part: "chain" }) : null;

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
    <span className="clinical-viewer__chain clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__chain-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="chain" />
        <span className="clinical-viewer__row-name">Power chain</span>
        <span className="clinical-viewer__row-state">
        {engagedCount > 0 ? (
          <>
            <span className="clinical-viewer__ties-dots" aria-hidden="true">
              {engaged.map((chain) => (
                <span key={chain.arch} className={`clinical-viewer__ties-dot is-${chain.colour}`} />
              ))}
            </span>
            <AppliedCount count={engagedCount} unit="brackets engaged"
              notShown={teethOf(engaged.filter(({ state }) => state === "unavailable"))}
              review={teethOf(engaged.filter(({ state }) => state === "review"))} away={teethOf(awayChains)}
              reason={awayChains[0] && outOfView(shown, { arch: awayChains[0].arch, part: "chain" })} />
          </>
        ) : "None"}
        </span>
      </button>
      <LayerToggle tool="chain" label="Power chain shown" />
      {open && (
        <div className="clinical-viewer__chain-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Power chain settings">
          <InspectorHead title="Power chain" tool="chain" />
          <Choice className="clinical-viewer__chain-arch" label="Power chain arch"
            options={ARCH_OPTIONS} value={arch} onChange={chooseArch} />
          {(["first", "last"] as const).map((end) => (
            <div className="clinical-viewer__chain-end" key={end}>
              <span className="clinical-viewer__ties-heading" aria-hidden="true">{end === "first" ? "From" : "To"}</span>
              <Choice className="clinical-viewer__chain-teeth"
                label={`${end === "first" ? "First" : "Last"} tooth of the ${archName} chain`}
                options={teethFor(draft[end === "first" ? "last" : "first"])} value={draft[end] ?? ""}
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
          <p className={`clinical-viewer__chain-status${(range.ok && !conflict && (checking || !blocked)) || (!range.ok && range.incomplete) ? "" : " is-invalid"}`} role="status">{status}</p>
          <Finding found={checking ? null : found} inspector={inspector} before={beforeInspect} />
          {away && <p className="clinical-viewer__away" role="status">Applied chain kept, out of view: {away}.</p>}
          <div className="clinical-viewer__chain-actions">
            <button type="button" className="clinical-viewer__chain-apply"
              disabled={!proposed || unchanged || !canApply(found)}
              onClick={() => proposed && canApply(found) && onChange(setPowerChain(value, arch, proposed))}>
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
