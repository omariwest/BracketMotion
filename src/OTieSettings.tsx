import { useEffect, useState, type KeyboardEvent } from "react";
import {
  DEFAULT_O_TIE_COLOUR,
  O_TIE_COLOURS,
  O_TIE_COLOUR_ORDER,
  oTieEligible,
  oTieScopeTeeth,
  oTieSummary,
  setOTies,
  type LigatureAssignments,
  type OTieColour,
  type OTieScope,
} from "./oTies";
import { Choice, useViewerPopover } from "./ViewerPopover";

const SCOPE_NAMES: Record<Exclude<OTieScope, "tooth">, string> = {
  both: "both arches", upper: "the upper arch", lower: "the lower arch",
};

// Compact O-tie control beside the archwire settings. Choose where (both
// arches, one arch or the tooth selected in the model), then a colour to apply
// or Remove. Every other tooth keeps its tie and colour. A plain click on the
// model picks a tooth and keeps the panel open; selecting a bracketed tooth
// makes it the target.
export default function OTieSettings({ value, onChange, bracketed, selectedFdi }: {
  value: LigatureAssignments;
  onChange: (next: LigatureAssignments) => void;
  bracketed: readonly string[];
  selectedFdi: string | null;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } =
    useViewerPopover({ keepOnCanvasClick: true });
  const [scope, setScope] = useState<OTieScope>("both");
  const selectedBracket = selectedFdi && oTieEligible(selectedFdi) && bracketed.includes(selectedFdi)
    ? selectedFdi : null;
  useEffect(() => {
    if (selectedBracket) setScope("tooth");
  }, [selectedBracket]);

  const teeth = oTieScopeTeeth(scope, bracketed, selectedFdi);
  const summary = oTieSummary(value, teeth);
  const uniform = summary.tied === summary.total && summary.colours.length === 1 ? summary.colours[0] : null;
  const overall = oTieSummary(value, bracketed);
  const target = scope === "tooth" ? (selectedBracket ? `tooth ${selectedBracket}` : "the selected tooth") : SCOPE_NAMES[scope];

  const status = scope === "tooth" && !selectedBracket
    ? selectedFdi
      ? `Tooth ${selectedFdi} has a molar tube: no O-tie.`
      : "Select an incisor, canine or premolar in the model."
    : summary.tied === 0
      ? `No O-ties on ${target}.`
      : `${summary.tied} of ${summary.total} tied · ${summary.colours.length === 1
        ? O_TIE_COLOURS[summary.colours[0]].label : "mixed colours"}`;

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
    <span className="clinical-viewer__ties" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__ties-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">O-tie settings: </span>
        O-ties
        {overall.tied > 0 ? (
          <>
            <span className="clinical-viewer__ties-dots" aria-hidden="true">
              {overall.colours.slice(0, 3).map((colour) => (
                <span key={colour} className={`clinical-viewer__ties-dot is-${colour}`} />
              ))}
            </span>
            {" "}<span className="clinical-viewer__ties-count">{overall.tied}</span>
            <span className="clinical-viewer__sr-only"> of {overall.total} brackets tied</span>
          </>
        ) : <span className="clinical-viewer__sr-only">(none)</span>}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__ties-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="O-tie settings">
          <Choice className="clinical-viewer__ties-scope" label="Apply O-ties to"
            options={[
              { value: "both", text: "Both arches" },
              { value: "upper", text: "Upper" },
              { value: "lower", text: "Lower" },
              { value: "tooth", text: selectedBracket ? `Tooth ${selectedBracket}` : "Tooth",
                name: selectedBracket ? `Tooth ${selectedBracket}` : "Selected tooth" },
            ]}
            value={scope} onChange={setScope} />
          <div className="clinical-viewer__ties-colours" role="group" aria-label={`O-tie colour for ${target}`}>
            {O_TIE_COLOUR_ORDER.map((colour, index) => (
              <button type="button" key={colour}
                className={colour === uniform ? "is-active" : ""}
                aria-pressed={colour === uniform}
                disabled={teeth.length === 0}
                tabIndex={colour === tabColour ? 0 : -1}
                onFocus={() => setFocusColour(colour)}
                onClick={() => onChange(setOTies(value, teeth, colour))}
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
              onClick={() => onChange(setOTies(value, teeth, null))}>
              Remove<span className="clinical-viewer__sr-only"> O-ties from {target}</span>
            </button>
          </div>
          <p className="clinical-viewer__wire-note">Illustrative elastomeric ligatures · no force implied</p>
        </div>
      )}
    </span>
  );
}
