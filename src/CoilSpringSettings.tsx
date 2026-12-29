import { useEffect, useRef, useState } from "react";
import {
  COIL_SPRING_ARCHES,
  COIL_SPRING_INTERVALS,
  coilSpringArchOf,
  coilSpringCheck,
  coilSpringFitKey,
  coilSpringLabel,
  coilSpringPairLabel,
  sameCoilSpring,
  setCoilSpring,
  type CoilSpring,
  type CoilSpringArch,
  type CoilSpringAssignments,
  type CoilSpringFitReport,
} from "./coilSprings";
import type { PowerChainAssignments } from "./powerChains";
import { AppliedCount, Choice, useViewerPopover } from "./ViewerPopover";
import { outOfView, type ViewerShown } from "./viewerStatus";

type Draft = { first: string | null; second: string | null };
const ARCH_OPTIONS = [{ value: "upper" as const, text: "Upper" }, { value: "lower" as const, text: "Lower" }];

const draftFor = (value: CoilSpringAssignments, arch: CoilSpringArch): Draft => {
  const spring = value[arch];
  return spring ? { first: spring.start, second: spring.end } : { first: null, second: null };
};

// Compact open-coil spring control beside Power chain. Choose the arch and
// one pair of neighbouring brackets (from the pair row, or by picking the two
// teeth in the model); the pair is stated before Apply. Each arch holds one
// spring, moved by Update or taken off by Remove; the other arch is never
// touched. A pair with a missing bracket, inside the arch's power chain or
// with too little room between its attachments is explained and leaves the
// applied spring as it was.
export default function CoilSpringSettings({ value, onChange, bracketed, selectedFdi, chains, fit, onProbe, shown }: {
  value: CoilSpringAssignments;
  onChange: (next: CoilSpringAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
  chains: PowerChainAssignments;
  fit: CoilSpringFitReport; // what the viewer found room for, by coilSpringFitKey
  onProbe: (probe: { arch: CoilSpringArch; spring: CoilSpring } | null) => void;
  shown: ViewerShown;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } =
    useViewerPopover({ keepOnCanvasClick: true });
  const [arch, setArch] = useState<CoilSpringArch>("upper");
  const [draft, setDraft] = useState<Draft>(() => draftFor(value, "upper"));

  // Opening starts from what is applied on the current arch.
  useEffect(() => {
    if (!open) return;
    setDraft(draftFor(value, arch));
    // Only on opening: later edits to the draft are the clinician's.
  }, [open]);

  const chooseArch = (nextArch: CoilSpringArch) => {
    setArch(nextArch);
    setDraft(draftFor(value, nextArch));
  };

  // A tooth picked in the model while the panel is open starts a pair, and
  // the next pick completes it; a pick on the other arch switches to it.
  const lastPick = useRef(selectedFdi);
  useEffect(() => {
    const previous = lastPick.current;
    lastPick.current = selectedFdi;
    if (!open || !selectedFdi || selectedFdi === previous) return;
    // A molar is taken too, so the status explains its tube.
    const toothArch = coilSpringArchOf(selectedFdi)
      ?? (/^[12][6-8]$/.test(selectedFdi) ? "upper" : /^[34][6-8]$/.test(selectedFdi) ? "lower" : null);
    if (!toothArch) return;
    if (toothArch !== arch) {
      setArch(toothArch);
      setDraft({ first: selectedFdi, second: null });
      return;
    }
    setDraft((current) => (current.first && !current.second && current.first !== selectedFdi
      ? { first: current.first, second: selectedFdi }
      : { first: selectedFdi, second: null }));
    // Reacts to a new pick only, not to the draft it then changes.
  }, [selectedFdi, open]);

  const check = coilSpringCheck(arch, draft.first, draft.second, bracketed, chains);
  const applied = value[arch];
  const proposedKey = check.ok ? coilSpringFitKey(arch, check.spring) : "";

  // The viewer checks the room for the pair on show while the panel is open.
  useEffect(() => {
    onProbe(open && check.ok ? { arch, spring: check.spring } : null);
  }, [open, proposedKey]);
  useEffect(() => () => onProbe(null), []);

  const room = check.ok ? fit[proposedKey] : undefined;
  const unchanged = check.ok && sameCoilSpring(applied, check.spring);
  const draftIsApplied = Boolean(applied && ((draft.first === applied.start && draft.second === applied.end) ||
    (draft.first === applied.end && draft.second === applied.start)));
  const tooTight = room === "room";
  const status = check.ok
    ? unchanged
      ? `Applied · ${coilSpringLabel(arch, check.spring)}${tooTight ? " · not shown: too little room between the attachments" : ""}`
      : tooTight
        ? `Too little room between the ${coilSpringPairLabel(check.spring)} attachments to show a spring.`
        : `Proposed · ${coilSpringLabel(arch, check.spring)}`
    : draftIsApplied
      ? `Applied · ${coilSpringLabel(arch, applied!)} · not shown: ${check.message}`
      : check.message;
  const invalid = check.ok ? tooTight && !unchanged : !check.incomplete;

  const pairs = COIL_SPRING_INTERVALS[arch].map((spring) => {
    const label = coilSpringPairLabel(spring);
    const missing = [spring.start, spring.end].filter((fdi) => !bracketed.includes(fdi));
    const isApplied = sameCoilSpring(applied, spring);
    const partial = !check.ok && (draft.first === spring.start || draft.first === spring.end) && !draft.second;
    return {
      value: `${spring.start}-${spring.end}`, text: label,
      name: `Teeth ${label.replace("–", " and ")}${missing.length ? `, no bracket on ${missing.join(" and ")}` : ""}${isApplied ? ", applied" : ""}`,
      className: [partial ? "is-in-range" : "", missing.length ? "is-missing" : "", isApplied ? "is-applied" : ""]
        .filter(Boolean).join(" ") || undefined,
    };
  });
  const chosenPair = check.ok ? `${check.spring.start}-${check.spring.end}` : "";

  const appliedArches = COIL_SPRING_ARCHES.filter((key) => value[key]);
  const notShown = appliedArches.filter((key) => fit[coilSpringFitKey(key, value[key]!)] === "room");
  const awayFor = (key: CoilSpringArch) => outOfView(shown, { arch: key, wire: true });
  const awayArches = appliedArches.filter(awayFor);
  const away = applied ? awayFor(arch) : null;
  const archName = arch === "upper" ? "upper" : "lower";

  return (
    <span className="clinical-viewer__coil" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__coil-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Coil spring settings: </span>
        Coil spring
        {appliedArches.length > 0 ? (
          <AppliedCount count={appliedArches.length} unit="applied" notShown={notShown.length}
            away={awayArches.length} reason={awayArches[0] && awayFor(awayArches[0])} />
        ) : <span className="clinical-viewer__sr-only">(none)</span>}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__coil-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Coil spring settings">
          <Choice className="clinical-viewer__coil-arch" label="Coil spring arch"
            options={ARCH_OPTIONS} value={arch} onChange={chooseArch} />
          <div className="clinical-viewer__coil-between">
            <span className="clinical-viewer__ties-heading" aria-hidden="true">Between</span>
            <Choice className="clinical-viewer__coil-pairs"
              label={`Neighbouring teeth for the ${archName} spring`}
              options={pairs} value={chosenPair}
              onChange={(pair) => {
                const [first, second] = pair.split("-");
                setDraft({ first, second });
              }} />
          </div>
          <p className={`clinical-viewer__coil-status${invalid ? " is-invalid" : ""}`} role="status">{status}</p>
          {away && <p className="clinical-viewer__away" role="status">Applied spring kept, out of view: {away}.</p>}
          <div className="clinical-viewer__coil-actions">
            <button type="button" className="clinical-viewer__coil-apply"
              disabled={!check.ok || unchanged || tooTight}
              onClick={() => check.ok && onChange(setCoilSpring(value, arch, check.spring))}>
              {applied ? "Update" : "Apply"}<span className="clinical-viewer__sr-only"> the {archName} spring</span>
            </button>
            <button type="button" className="clinical-viewer__coil-remove"
              disabled={!applied}
              onClick={() => onChange(setCoilSpring(value, arch, null))}>
              Remove<span className="clinical-viewer__sr-only"> the {archName} spring</span>
            </button>
          </div>
          <p className="clinical-viewer__wire-note">Illustrative open-coil spring · no force or activation implied</p>
        </div>
      )}
    </span>
  );
}
