import { useEffect } from "react";
import {
  ELASTIC_CLASSES,
  ELASTIC_CLASS_LABEL,
  ELASTIC_SIDES,
  ELASTIC_SIDE_LABEL,
  elasticEndsLabel,
  elasticFitKey,
  elasticMissingEnds,
  setInterarchElastic,
  type ElasticClass,
  type ElasticFitReport,
  type ElasticSide,
  type InterarchElasticAssignments,
} from "./interarchElastics";
import { Choice, useViewerPopover } from "./ViewerPopover";

// Compact interarch elastic control beside Coil spring: one row per patient
// side, each off, Class II or Class III, applied at once and independent of
// the other. A choice whose hooks are missing, or that cannot be shown in the
// current arrangement, is marked; choosing it is kept and explained, and it
// appears once the arrangement allows.
export default function ElasticSettings({ value, onChange, present, fit, onProbe, isolated, bracketsShown }: {
  value: InterarchElasticAssignments;
  onChange: (next: InterarchElasticAssignments) => void;
  present: readonly string[]; // teeth present, molars included
  fit: ElasticFitReport; // what the viewer could draw, by elasticFitKey
  onProbe: (open: boolean) => void;
  isolated: "upper" | "lower" | null; // the one arch in view, if only one is
  bracketsShown: boolean;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } = useViewerPopover();

  // The viewer checks the choices not in use only while the panel is open.
  useEffect(() => { onProbe(open); }, [open]);
  useEffect(() => () => onProbe(false), []);

  // Why a configuration is not in view, or null. `lasting` reasons belong to
  // the arrangement; the others end with the current view.
  const hidden = (side: ElasticSide, elastic: ElasticClass): { text: string; lasting: boolean } | null => {
    const missing = elasticMissingEnds(side, elastic, present);
    if (missing.length) return { text: `no hook: tooth ${missing.join(" and ")} is absent`, lasting: true };
    const state = fit[elasticFitKey(side, elastic)];
    if (state === "close") return { text: "its two hooks are too close together here", lasting: true };
    if (state === "blocked") return { text: "no clear path between its hooks with the teeth as they stand", lasting: true };
    if (!bracketsShown) return { text: "brackets are hidden", lasting: false };
    if (isolated) return { text: `only the ${isolated} arch is in view`, lasting: false };
    return null;
  };

  const applied = ELASTIC_SIDES.filter((side) => value[side]).length;

  return (
    <span className="clinical-viewer__elastic" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__elastic-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Interarch elastic settings: </span>
        Elastics
        {applied > 0 ? (
          <>
            {" "}<span className="clinical-viewer__ties-count">{applied}</span>
            <span className="clinical-viewer__sr-only"> applied</span>
          </>
        ) : <span className="clinical-viewer__sr-only">(none)</span>}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__elastic-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Interarch elastic settings">
          {ELASTIC_SIDES.map((side) => {
            const chosen = value[side];
            const reason = chosen ? hidden(side, chosen) : null;
            return (
              <div className="clinical-viewer__elastic-side" key={side}>
                <strong>{ELASTIC_SIDE_LABEL[side]}</strong>
                <Choice className="clinical-viewer__elastic-choices" label={`${ELASTIC_SIDE_LABEL[side]} elastic`}
                  options={[
                    { value: "off", text: "Off" },
                    ...ELASTIC_CLASSES.map((elastic) => {
                      const ends = elasticEndsLabel(side, elastic);
                      const unavailable = hidden(side, elastic);
                      return {
                        value: elastic, text: `${ELASTIC_CLASS_LABEL[elastic]} ${ends}`,
                        name: `${ELASTIC_CLASS_LABEL[elastic]}, teeth ${ends.replace("–", " and ")}${unavailable?.lasting ? `, cannot be shown: ${unavailable.text}` : ""}`,
                        className: unavailable?.lasting ? "is-missing" : undefined,
                      };
                    }),
                  ]}
                  value={chosen ?? "off"}
                  onChange={(next) => onChange(setInterarchElastic(value, side, next === "off" ? null : next as ElasticClass))} />
                <p className={`clinical-viewer__elastic-status${reason?.lasting ? " is-invalid" : ""}`} role="status">
                  {!chosen ? "None" : `${ELASTIC_CLASS_LABEL[chosen]} ${elasticEndsLabel(side, chosen)}${reason ? ` · kept, not shown: ${reason.text}` : " · shown"}`}
                </p>
              </div>
            );
          })}
          <p className="clinical-viewer__wire-note">Illustrative elastics, chosen by the clinician · no force, wear or outcome implied</p>
        </div>
      )}
    </span>
  );
}
