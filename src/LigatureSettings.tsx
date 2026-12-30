import { useEffect, useState, type KeyboardEvent } from "react";
import {
  DEFAULT_O_TIE_COLOUR,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  STEEL_LIGATURE,
  ligatureEligible,
  ligatureScopeTeeth,
  ligatureSummary,
  setLigatures,
  type LigatureAssignments,
  type LigatureScope,
  type OTieColour,
} from "./oTies";
import { archForFdi } from "./researchGingiva";
import ViewerIcon from "./ViewerIcons";
import { AppliedCount, Choice, InspectorHead, LayerToggle, useViewerPopover } from "./ViewerPopover";
import { outOfView, type ViewerShown } from "./viewerStatus";

const SCOPE_NAMES: Record<Exclude<LigatureScope, "tooth">, string> = {
  both: "both arches", upper: "the upper arch", lower: "the lower arch",
};

// What a scope's teeth carry, in words: one type and colour, or the mixture.
function describe(summary: ReturnType<typeof ligatureSummary>): string {
  if (summary.steel && summary.oTies) {
    return `${summary.steel} steel, ${summary.oTies} O-tie${summary.oTies === 1 ? "" : "s"}`;
  }
  if (summary.steel) return "stainless steel";
  return summary.colours.length === 1
    ? `${O_TIE_COLOURS[summary.colours[0]].label} O-ties` : "O-ties, mixed colours";
}

// Ligature row and settings. Choose where (both
// arches, one arch or the tooth selected in the model), then a stainless steel
// ligature, an O-tie colour, or Remove. Each bracket carries at most one
// ligature: applying one replaces the other, and every tooth outside the
// scope keeps what it has. A plain click on the model picks a tooth and keeps
// the panel open; selecting a bracketed tooth makes it the target.
// Brackets under a power chain (`covered`) show the chain instead: they are
// left out of every edit here and keep their own ligature for when the chain
// leaves them.
export default function LigatureSettings({ value, onChange, bracketed, selectedFdi, covered = [], shown }: {
  value: LigatureAssignments;
  onChange: (next: LigatureAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
  covered?: readonly string[];
  shown: ViewerShown;
}) {
  const { open, toggle, triggerRef, panelRef, panelId } = useViewerPopover("ligatures");
  const [scope, setScope] = useState<LigatureScope>("both");
  const selectedBracket = selectedFdi && ligatureEligible(selectedFdi) && bracketed.includes(selectedFdi)
    ? selectedFdi : null;
  useEffect(() => {
    if (selectedBracket) setScope("tooth");
  }, [selectedBracket]);

  // Individually ligated brackets: those not under a chain.
  const available = covered.length ? bracketed.filter((fdi) => !covered.includes(fdi)) : bracketed;
  const teeth = ligatureScopeTeeth(scope, available, selectedFdi);
  const summary = ligatureSummary(value, teeth);
  const allSteel = summary.total > 0 && summary.steel === summary.total;
  const uniform = summary.total > 0 && summary.oTies === summary.total && summary.colours.length === 1
    ? summary.colours[0] : null;
  const overall = ligatureSummary(value, available);
  const target = scope === "tooth" ? (selectedBracket ? `tooth ${selectedBracket}` : "the selected tooth") : SCOPE_NAMES[scope];
  // Ligatures kept under a chain are counted apart from those on show.
  const kept = covered.filter((fdi) => value[fdi]).length;
  const chained = scope === "tooth" ? [] : ligatureScopeTeeth(scope, covered, null);
  const chainedKept = chained.filter((fdi) => value[fdi]).length;
  const chainNote = chained.length
    ? ` · ${chained.length} under power chain${chainedKept ? `, ${chainedKept === chained.length ? "their" : chainedKept} ligature${chainedKept === 1 ? "" : "s"} kept for when it is removed` : ""}`
    : "";
  const awayOf = (list: readonly string[]) => list.filter((fdi) => value[fdi] && outOfView(shown, { arch: archForFdi(fdi), part: "ligatures" }));
  const awayAll = awayOf(available);
  const awayHere = awayOf(teeth);
  const reasonFor = (list: readonly string[]) => (list[0] ? outOfView(shown, { arch: archForFdi(list[0]), part: "ligatures" }) : null);

  const toothLigature = selectedBracket ? value[selectedBracket] : undefined;
  const ligatureName = !toothLigature ? null : toothLigature.type === "steel"
    ? "stainless steel ligature" : `${O_TIE_COLOURS[toothLigature.colour].label} O-tie`;
  const status = scope === "tooth"
    ? !selectedBracket
      ? selectedFdi
        ? `Tooth ${selectedFdi} has a molar tube: no ligature.`
        : "Select an incisor, canine or premolar in the model."
      : covered.includes(selectedBracket)
        ? `Tooth ${selectedBracket} is under the power chain${ligatureName ? `; its ${ligatureName} returns when the chain is removed` : ""}.`
        : !ligatureName
          ? `No ligature on tooth ${selectedBracket}.`
          : `Tooth ${selectedBracket} · ${ligatureName}`
    : summary.tied === 0
      ? `No ligatures on ${target}${chainNote}.`
      : `${summary.tied} of ${summary.total} tied · ${describe(summary)}${chainNote}`;

  // One tab stop for the colours; arrow keys move between them.
  const [focusColour, setFocusColour] = useState<OTieColour>(DEFAULT_O_TIE_COLOUR);
  const tabColour = uniform ?? focusColour;
  const moveColour = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const next = step ? (index + step + O_TIE_COLOUR_ORDER.length) % O_TIE_COLOUR_ORDER.length
      : event.key === "Home" ? 0 : event.key === "End" ? O_TIE_COLOUR_ORDER.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    setFocusColour(O_TIE_COLOUR_ORDER[next]);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };

  return (
    <span className="clinical-viewer__ties clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__ties-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="ligatures" />
        <span className="clinical-viewer__row-name">Ligatures</span>
        <span className="clinical-viewer__row-state">
        {overall.tied > 0 ? (
          <>
            <span className="clinical-viewer__ties-dots" aria-hidden="true">
              {overall.steel > 0 && <span className="clinical-viewer__ties-dot is-steel" />}
              {overall.colours.slice(0, overall.steel > 0 ? 2 : 3).map((colour) => (
                <span key={colour} className={`clinical-viewer__ties-dot is-${colour}`} />
              ))}
            </span>
            <AppliedCount count={overall.tied} unit={`of ${overall.total} brackets tied`}
              away={awayAll.length} reason={reasonFor(awayAll)} />
          </>
        ) : kept === 0 && "None"}
        {kept > 0 && (
          <span className="clinical-viewer__trigger-note">
            {overall.tied > 0 ? " · " : " "}{kept} under chain<span className="clinical-viewer__sr-only">, kept for when it is removed</span>
          </span>
        )}
        </span>
      </button>
      <LayerToggle tool="ligatures" label="Ligatures shown" />
      {open && (
        <div className="clinical-viewer__ties-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Ligature settings">
          <InspectorHead title="Ligatures" tool="ligatures" />
          <Choice className="clinical-viewer__ties-scope" label="Apply ligatures to"
            options={[
              { value: "both", text: "Both arches" },
              { value: "upper", text: "Upper" },
              { value: "lower", text: "Lower" },
              { value: "tooth", text: selectedBracket ? `Tooth ${selectedBracket}` : "Tooth",
                name: selectedBracket ? `Tooth ${selectedBracket}` : "Selected tooth" },
            ]}
            value={scope} onChange={setScope} />
          <div className="clinical-viewer__ties-kind" role="group" aria-label={`Steel ligature for ${target}`}>
            <span className="clinical-viewer__ties-heading" aria-hidden="true">Steel</span>
            <button type="button" className={`clinical-viewer__ties-steel${allSteel ? " is-active" : ""}`}
              aria-pressed={allSteel}
              disabled={teeth.length === 0}
              onClick={() => onChange(setLigatures(value, teeth, STEEL_LIGATURE))}>
              <span className="clinical-viewer__ties-swatch is-steel" aria-hidden="true" />
              Stainless steel
            </button>
          </div>
          <span className="clinical-viewer__ties-heading" aria-hidden="true">O-tie</span>
          <div className="clinical-viewer__ties-colours" role="group" aria-label={`O-tie colour for ${target}`}>
            {O_TIE_COLOUR_ORDER.map((colour, index) => (
              <button type="button" key={colour}
                className={colour === uniform ? "is-active" : ""}
                aria-pressed={colour === uniform}
                disabled={teeth.length === 0}
                tabIndex={colour === tabColour ? 0 : -1}
                onFocus={() => setFocusColour(colour)}
                onClick={() => onChange(setLigatures(value, teeth, { type: "o-tie", colour }))}
                onKeyDown={(event) => moveColour(event, index)}>
                <span className={`clinical-viewer__ties-swatch is-${colour}`} aria-hidden="true" />
                {O_TIE_COLOURS[colour].label}
              </button>
            ))}
          </div>
          <div className="clinical-viewer__ties-foot">
            <p role="status">{status}</p>
            <button type="button" className="clinical-viewer__ties-remove"
              disabled={summary.tied === 0}
              onClick={() => onChange(setLigatures(value, teeth, null))}>
              Remove<span className="clinical-viewer__sr-only"> ligatures from {target}</span>
            </button>
          </div>
          {awayHere.length > 0 && (
            <p className="clinical-viewer__away" role="status">
              {awayHere.length < summary.tied ? `${awayHere.length} of them` : "Ligatures"} kept, out of view: {reasonFor(awayHere)}.
            </p>
          )}
          <p className="clinical-viewer__wire-note">Illustrative ligatures · no force implied</p>
        </div>
      )}
    </span>
  );
}
