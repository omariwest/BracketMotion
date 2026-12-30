import { Fragment, useEffect } from "react";
import {
  ELASTIC_CLASSES,
  ELASTIC_CLASS_LABEL,
  ELASTIC_SIDES,
  ELASTIC_SIDE_LABEL,
  elasticAvailability,
  elasticEndsLabel,
  elasticFitKey,
  setInterarchElastic,
  type ElasticClass,
  type ElasticFitReport,
  type ElasticSide,
  type InterarchElasticAssignments,
} from "./interarchElastics";
import { AppliedCount, Choice, Finding, InspectTeeth, useViewerPopover, type Inspector } from "./ViewerPopover";
import { canApply, outOfView, type ViewerShown } from "./viewerStatus";

// Compact interarch elastic control beside Coil spring: one row per patient
// side, each off, Class II or Class III, applied at once and independent of
// the other. A choice whose hooks are missing, or that cannot be shown in the
// current arrangement, is greyed out, explained, and cannot be chosen (V1-02).
// One already chosen when that comes about is kept, explained, and appears
// again once the arrangement allows.
export default function ElasticSettings({ value, onChange, present, fit, onProbe, shown, inspector }: {
  value: InterarchElasticAssignments;
  onChange: (next: InterarchElasticAssignments) => void;
  present: readonly string[]; // teeth present, molars included
  fit: ElasticFitReport; // what the viewer could draw, by elasticFitKey
  onProbe: (open: boolean) => void;
  shown: ViewerShown;
  inspector: Inspector;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } = useViewerPopover();

  // The viewer checks the choices not in use only while the panel is open.
  useEffect(() => { onProbe(open); }, [open]);
  useEffect(() => () => onProbe(false), []);

  const foundFor = (side: ElasticSide, elastic: ElasticClass) =>
    elasticAvailability(side, elastic, present, fit[elasticFitKey(side, elastic)]);
  // The reason, to follow "not shown:" or "cannot be shown:".
  const inline = (reason: string) => reason[0].toLowerCase() + reason.slice(1).replace(/\.$/, "");

  const applied = ELASTIC_SIDES.filter((side) => value[side]);
  const inState = (state: string) => applied.filter((side) => foundFor(side, value[side]!)?.state === state).length;
  const away = outOfView(shown, {});

  return (
    <span className="clinical-viewer__elastic" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__elastic-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        <span className="clinical-viewer__sr-only">Interarch elastic settings: </span>
        Elastics
        {applied.length > 0 ? (
          <AppliedCount count={applied.length} unit="applied" notShown={inState("unavailable")} review={inState("review")}
            away={away ? applied.length : 0} reason={away} />
        ) : <span className="clinical-viewer__sr-only">(none)</span>}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__elastic-panel" id={panelId} ref={panelRef}
          role="dialog" aria-label="Interarch elastic settings">
          {ELASTIC_SIDES.map((side) => {
            const chosen = value[side];
            const found = chosen ? foundFor(side, chosen) : null;
            const blocked = found?.state === "unavailable";
            // The arrangement's own reason comes before the view's.
            const standing = !chosen ? "" : blocked ? ` · kept, not shown: ${inline(found.reason!)}`
              : away ? ` · kept, not shown: ${away}` : canApply(found) ? " · shown" : " · checking…";
            const others = ELASTIC_CLASSES.filter((elastic) => elastic !== chosen).map((elastic) => ({ elastic, found: foundFor(side, elastic) }));
            return (
              <div className="clinical-viewer__elastic-side" key={side}>
                <strong>{ELASTIC_SIDE_LABEL[side]}</strong>
                <Choice className="clinical-viewer__elastic-choices" label={`${ELASTIC_SIDE_LABEL[side]} elastic`}
                  options={[
                    { value: "off", text: "Off" },
                    ...ELASTIC_CLASSES.map((elastic) => {
                      const ends = elasticEndsLabel(side, elastic);
                      const option = foundFor(side, elastic);
                      const unavailable = option?.state === "unavailable";
                      return {
                        value: elastic, text: `${ELASTIC_CLASS_LABEL[elastic]} ${ends}`,
                        name: `${ELASTIC_CLASS_LABEL[elastic]}, teeth ${ends.replace("–", " and ")}${unavailable ? `, cannot be shown: ${inline(option.reason!)}` : canApply(option) ? "" : ", not checked yet"}`,
                        className: unavailable ? "is-unavailable" : undefined,
                        disabled: elastic !== chosen && !canApply(option),
                      };
                    }),
                  ]}
                  value={chosen ?? "off"}
                  onChange={(next) => onChange(setInterarchElastic(value, side, next === "off" ? null : next as ElasticClass))} />
                <p className={`clinical-viewer__elastic-status${blocked ? " is-invalid" : ""}`} role="status">
                  {!chosen ? "None" : `${ELASTIC_CLASS_LABEL[chosen]} ${elasticEndsLabel(side, chosen)}${standing}`}
                </p>
                {blocked ? <InspectTeeth teeth={found.teeth} inspector={inspector} /> : <Finding found={found} inspector={inspector} />}
                {others.map(({ elastic, found: other }) => other?.state === "unavailable" ? (
                  <Fragment key={elastic}>
                    <p className="clinical-viewer__wire-note">
                      {ELASTIC_CLASS_LABEL[elastic]} {elasticEndsLabel(side, elastic)} cannot be shown: {inline(other.reason!)}
                    </p>
                    <InspectTeeth teeth={other.teeth} inspector={inspector} />
                  </Fragment>
                ) : !canApply(other) && (
                  <p className="clinical-viewer__wire-note" key={elastic}>
                    {ELASTIC_CLASS_LABEL[elastic]} {elasticEndsLabel(side, elastic)}: {shown.loaded ? "checking…" : away}
                  </p>
                ))}
              </div>
            );
          })}
          <p className="clinical-viewer__wire-note">Illustrative elastics, chosen by the clinician · no force, wear or outcome implied</p>
        </div>
      )}
    </span>
  );
}
