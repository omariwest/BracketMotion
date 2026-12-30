import {
  ARCHWIRE_MATERIALS,
  ARCHWIRE_MATERIAL_ORDER,
  ARCHWIRE_SIZES,
  ARCHWIRE_SIZE_ORDER,
  archwireLabel,
  type ArchwireSelection,
  type ArchwireSpec,
} from "./archwire";
import type { WireContact } from "./biteRaisers";
import ViewerIcon from "./ViewerIcons";
import { Choice, InspectTeeth, InspectorHead, LayerToggle, useViewerPopover, type Inspector } from "./ViewerPopover";
import { outOfView, type ViewerShown } from "./viewerStatus";

type Arch = keyof ArchwireSelection;
const ARCHES: Array<[Arch, string]> = [["upper", "Upper"], ["lower", "Lower"]];

const MATERIAL_OPTIONS = ARCHWIRE_MATERIAL_ORDER.map((value) => ({
  value, text: ARCHWIRE_MATERIALS[value].label,
  name: `${ARCHWIRE_MATERIALS[value].title} (${ARCHWIRE_MATERIALS[value].label})`,
}));
const SIZE_OPTIONS = ARCHWIRE_SIZE_ORDER.map((value) => ({ value, text: ARCHWIRE_SIZES[value].label }));

// Archwire row and settings. Every size and material stays available. Where the wire
// runs through a crown of its own arch, that is said and can be looked at: the
// wire is the reference the teeth are read against, so it is always drawn.
export default function ArchwireSettings({ value, onChange, shown, crossings = [], inspector }: {
  value: ArchwireSelection;
  onChange: (next: ArchwireSelection) => void;
  shown: ViewerShown;
  crossings?: readonly WireContact[]; // where a wire runs through its own arch
  inspector: Inspector;
}) {
  // Changing one arch leaves the other exactly as it was.
  const update = (arch: Arch, change: Partial<ArchwireSpec>) =>
    onChange({ ...value, [arch]: { ...value[arch], ...change } });
  const away = ARCHES.flatMap(([arch, label]) => {
    const reason = outOfView(shown, { arch, brackets: false, wire: true });
    return reason ? [{ label, reason }] : [];
  });
  const awayText = away.length
    ? `${away.length === 2 ? "Wires" : `${away[0].label} wire`} kept, out of view: ${away[0].reason}` : null;
  const { open, toggle, triggerRef, panelRef, panelId } = useViewerPopover("wire");

  return (
    <span className="clinical-viewer__wire clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__wire-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="wire" />
        <span className="clinical-viewer__row-name">Archwire</span>
        <span className={`clinical-viewer__row-state${away.length === 2 ? " is-away" : ""}`}>
          <span>U {archwireLabel(value.upper, true)}</span>{" "}<span>L {archwireLabel(value.lower, true)}</span>
        </span>
        {awayText && <span className="clinical-viewer__sr-only">, {awayText}</span>}
      </button>
      <LayerToggle tool="wire" label="Wire" />
      {open && (
        <div className="clinical-viewer__wire-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Archwire settings">
          <InspectorHead title="Archwire" tool="wire" />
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
              {crossings.filter(({ against }) => (/^[12]/.test(against) ? "upper" : "lower") === arch).map(({ span, against, depth }) => (
                <div className="clinical-viewer__finding is-review" key={`${span} ${against}`}>
                  <p>The wire between {span.replace("–", " and ")} runs {depth.toFixed(2)} model units into tooth {against} of the same arch. Opening the bite does not change this.</p>
                  <InspectTeeth teeth={[against]} inspector={inspector} />
                </div>
              ))}
            </section>
          ))}
          {awayText && <p className="clinical-viewer__away" role="status">{awayText}.</p>}
          <p className="clinical-viewer__wire-note">Nominal inches · illustrative scale</p>
        </div>
      )}
    </span>
  );
}
