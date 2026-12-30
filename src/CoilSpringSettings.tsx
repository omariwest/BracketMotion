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
} from "./coilSprings";
import { chainIntervalKey, chainIntervals, powerChainRange, type PowerChainAssignments } from "./powerChains";
import ViewerIcon from "./ViewerIcons";
import { AppliedCount, Choice, Finding, InspectTeeth, InspectorHead, LayerToggle, useViewerPopover, type Inspector } from "./ViewerPopover";
import { KEPT_NOT_SHOWN, canApply, outOfView, spanAvailability, type SpanReport, type ViewerShown } from "./viewerStatus";

type Draft = { first: string | null; second: string | null };
const ARCH_OPTIONS = [{ value: "upper" as const, text: "Upper" }, { value: "lower" as const, text: "Lower" }];

const draftFor = (value: CoilSpringAssignments, arch: CoilSpringArch): Draft => {
  const spring = value[arch];
  return spring ? { first: spring.start, second: spring.end } : { first: null, second: null };
};

// Open-coil spring row and settings. Choose the arch and
// one pair of neighbouring brackets (from the pair row, or by picking the two
// teeth in the model); the pair is stated before Apply. Each arch holds one
// spring, moved by Update or taken off by Remove; the other arch is never
// touched. A pair with a missing bracket, inside the arch's power chain, with
// too little room between its attachments or (V1-02) with a crown of its own
// arch in the way is greyed out: it can be looked at and is explained, but not
// applied, and leaves the applied spring as it was.
export default function CoilSpringSettings({ value, onChange, bracketed, selectedFdi, chains, fit, onProbe, shown, inspector }: {
  value: CoilSpringAssignments;
  onChange: (next: CoilSpringAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
  chains: PowerChainAssignments;
  fit: SpanReport; // what the viewer found for each spring, by coilSpringFitKey
  onProbe: (arch: CoilSpringArch | null) => void;
  shown: ViewerShown;
  inspector: Inspector;
}) {
  const { open, toggle, triggerRef, panelRef, panelId } = useViewerPopover("spring");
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
  // Whether a pair is refused only because the arch's chain runs over it.
  const underChain = (first: string | null, second: string | null) => !coilSpringCheck(arch, first, second, bracketed, chains).ok &&
    coilSpringCheck(arch, first, second, bracketed, {}).ok;
  const chain = chains[arch] && powerChainRange(arch, chains[arch].start, chains[arch].end, bracketed);
  const chainHeld = Boolean(chain?.ok && spanAvailability("chain",
    chainIntervals(chain.teeth).map(({ start, end }) => fit[chainIntervalKey(arch, start, end)]), inspector.bite)?.state === "unavailable");
  const applied = value[arch];

  // The viewer checks every pair of the arch while the panel is open.
  useEffect(() => { onProbe(open ? arch : null); }, [open, arch]);
  useEffect(() => () => onProbe(null), []);

  const finding = (key: CoilSpringArch, spring: CoilSpring) => fit[coilSpringFitKey(key, spring)];
  const foundFor = (key: CoilSpringArch, spring: CoilSpring) => spanAvailability("spring", [finding(key, spring)], inspector.bite);
  const found = check.ok ? foundFor(arch, check.spring) : null;
  const unchanged = check.ok && sameCoilSpring(applied, check.spring);
  const draftIsApplied = Boolean(applied && ((draft.first === applied.start && draft.second === applied.end) ||
    (draft.first === applied.end && draft.second === applied.start)));
  const tooTight = check.ok && finding(arch, check.spring)?.room === false;
  const blocked = found?.state === "unavailable";
  const checking = check.ok && (!found || Boolean(found.checking));
  const waiting = shown.loaded ? "Checking" : "Not checked: the brackets and wires have not loaded";
  const status = check.ok
    ? unchanged
      ? `Applied · ${coilSpringLabel(arch, check.spring)}${checking ? " · checking…" : tooTight ? " · not shown: too little room between the attachments" : blocked ? " · kept, not shown" : ""}`
      : checking
        ? `${waiting} · ${coilSpringLabel(arch, check.spring)}`
        : tooTight
          ? `Too little room between the ${coilSpringPairLabel(check.spring)} attachments to show a spring.`
          : `${blocked ? "Unavailable" : "Proposed"} · ${coilSpringLabel(arch, check.spring)}`
    : draftIsApplied
      ? `Applied · ${coilSpringLabel(arch, applied!)} · not shown: ${check.message}`
      : check.message + (chainHeld && underChain(draft.first, draft.second) ? KEPT_NOT_SHOWN : "");
  const invalid = check.ok ? blocked && !checking : !check.incomplete;
  // Looking at a tooth from here is not picking it for the pair.
  const beforeInspect = (fdi: string) => { lastPick.current = fdi; };

  const pairs = COIL_SPRING_INTERVALS[arch].map((spring) => {
    const label = coilSpringPairLabel(spring);
    const missing = [spring.start, spring.end].filter((fdi) => !bracketed.includes(fdi));
    const isApplied = sameCoilSpring(applied, spring);
    // What keeps the pair from being applied, in short, once known.
    const pairFound = foundFor(arch, spring);
    const refusal = missing.length ? `no bracket on ${missing.join(" and ")}`
      : underChain(spring.start, spring.end) ? "unavailable, the power chain runs over it"
        : pairFound?.state === "unavailable" ? `unavailable, ${finding(arch, spring)?.room ? `blocked by tooth ${pairFound.teeth.join(" and ")}` : "too little room"}` : null;
    const partial = !check.ok && (draft.first === spring.start || draft.first === spring.end) && !draft.second;
    return {
      value: `${spring.start}-${spring.end}`, text: label,
      name: `Teeth ${label.replace("–", " and ")}${refusal ? `, ${refusal}` : ""}${isApplied ? ", applied" : ""}`,
      className: [partial ? "is-in-range" : "", missing.length ? "is-missing" : "", refusal ? "is-unavailable" : "", isApplied ? "is-applied" : ""]
        .filter(Boolean).join(" ") || undefined,
    };
  });
  const chosenPair = check.ok ? `${check.spring.start}-${check.spring.end}` : "";

  const appliedArches = COIL_SPRING_ARCHES.filter((key) => value[key]);
  const inState = (state: string) => appliedArches.filter((key) => foundFor(key, value[key]!)?.state === state).length;
  const awayFor = (key: CoilSpringArch) => outOfView(shown, { arch: key, wire: true, part: "spring" });
  const awayArches = appliedArches.filter(awayFor);
  const away = applied ? awayFor(arch) : null;
  const archName = arch === "upper" ? "upper" : "lower";

  return (
    <span className="clinical-viewer__coil clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__coil-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="spring" />
        <span className="clinical-viewer__row-name">Coil spring</span>
        <span className="clinical-viewer__row-state">
        {appliedArches.length > 0 ? (
          <AppliedCount count={appliedArches.length} unit="applied" notShown={inState("unavailable")} review={inState("review")}
            away={awayArches.length} reason={awayArches[0] && awayFor(awayArches[0])} />
        ) : "None"}
        </span>
      </button>
      <LayerToggle tool="spring" label="Coil spring shown" />
      {open && (
        <div className="clinical-viewer__coil-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Coil spring settings">
          <InspectorHead title="Coil spring" tool="spring" />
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
          {check.ok && tooTight
            ? <InspectTeeth teeth={[check.spring.start, check.spring.end]} inspector={inspector} before={beforeInspect} />
            : <Finding found={checking ? null : found} inspector={inspector} before={beforeInspect} />}
          {away && <p className="clinical-viewer__away" role="status">Applied spring kept, out of view: {away}.</p>}
          <div className="clinical-viewer__coil-actions">
            <button type="button" className="clinical-viewer__coil-apply"
              disabled={!check.ok || unchanged || !canApply(found)}
              onClick={() => check.ok && canApply(found) && onChange(setCoilSpring(value, arch, check.spring))}>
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
