import {
  ARCHWIRE_MATERIALS,
  ARCHWIRE_MATERIAL_ORDER,
  ARCHWIRE_SIZES,
  ARCHWIRE_SIZE_ORDER,
  archwireLabel,
  type ArchwireSelection,
  type ArchwireSpec,
} from "./archwire";
import { Choice, useViewerPopover } from "./ViewerPopover";
import { outOfView, type ViewerShown } from "./viewerStatus";

type Arch = keyof ArchwireSelection;
const ARCHES: Array<[Arch, string]> = [["upper", "Upper"], ["lower", "Lower"]];

const MATERIAL_OPTIONS = ARCHWIRE_MATERIAL_ORDER.map((value) => ({
  value, text: ARCHWIRE_MATERIALS[value].label,
  name: `${ARCHWIRE_MATERIALS[value].title} (${ARCHWIRE_MATERIALS[value].label})`,
}));
const SIZE_OPTIONS = ARCHWIRE_SIZE_ORDER.map((value) => ({ value, text: ARCHWIRE_SIZES[value].label }));

// Compact, non-modal wire settings beside the Wire toggle. It stays open while
// the model is orbited or zoomed; a plain click elsewhere, Escape or the
// trigger closes it.
export default function ArchwireSettings({ value, onChange, shown }: {
  value: ArchwireSelection;
  onChange: (next: ArchwireSelection) => void;
  shown: ViewerShown;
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
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } = useViewerPopover();

  return (
    <span className="clinical-viewer__wire" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__wire-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Archwire settings: </span>
        <span className={away.length === 2 ? "is-away" : undefined}>
          U {archwireLabel(value.upper, true)}
          <span aria-hidden="true"> · </span>
          L {archwireLabel(value.lower, true)}
        </span>
        {awayText && <span className="clinical-viewer__sr-only">, {awayText}</span>}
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
          {awayText && <p className="clinical-viewer__away" role="status">{awayText}.</p>}
          <p className="clinical-viewer__wire-note">Nominal inches · illustrative scale</p>
        </div>
      )}
    </span>
  );
}
