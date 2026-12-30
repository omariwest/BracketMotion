import { Fragment } from "react";
import { contactsByTooth, type Bite, type BiteReport } from "./biteRaisers";
import { Choice, InspectTeeth, useViewerPopover, type Inspector } from "./ViewerPopover";
import type { ViewerShown } from "./viewerStatus";

const LABEL: Record<Bite, string> = { original: "Bite: original", raised: "Bite: raisers" };
// Brackets and tubes inside opposing teeth, each counted once. Wires and crowns
// have their own findings in the panel.
const conflictCount = (count: number) => (count === 1 ? "1 attachment conflict" : `${count} attachment conflicts`);

// Compact bite control beside Elastics: the original bite or the bite-raiser
// preview, and what the check of the teeth as they stand found in the one on
// show. Contact with an appliance, crowns that already overlap and conflicts
// inside one arch are kept apart, because opening the bite bears on each
// differently. The clinician alone changes the bite.
export default function BiteSettings({ value, onChange, report, selectedFdi, onSelectFdi, shown, inspector }: {
  value: Bite;
  onChange: (next: Bite) => void;
  report: BiteReport | null; // null while the bite is being checked
  selectedFdi: string | null;
  onSelectFdi: (fdi: string) => void;
  shown: ViewerShown;
  inspector: Inspector;
}) {
  const { open, setOpen, rootRef, triggerRef, panelRef, panelId, onBlur } = useViewerPopover({ keepOnCanvasClick: true });
  const blocked = report && "reason" in report.raised ? report.raised.reason : null;
  // A preview that cannot be drawn leaves the original bite in view.
  const drawn: Bite = value === "raised" && !blocked ? "raised" : "original";
  const foundIn = (bite: Bite) =>
    report && (bite === "raised" && "findings" in report.raised ? report.raised.findings : report.original);
  const conflicts = foundIn(drawn) && contactsByTooth(foundIn(drawn)!.attachments).length;
  const status = (bite: Bite) => {
    if (bite === "original") return "The bite as reconstructed, unverified";
    const rests = report && "rests" in report.raised ? report.raised.rests : null;
    return `Lower arch opened, blue composite on ${rests ? Object.entries(rests).map(([fdi, on]) => `${fdi} (meets ${on.join(", ")})`).join(" and ") : "36 and 46"}`;
  };
  const refusal = blocked && value === "raised" ? `Preview cannot be shown: ${blocked}` : null;

  // Each finding stays on one line; the list breaks between findings.
  const listed = (items: string[]) => items.map((item, i) => (
    <Fragment key={item}>{i > 0 && ", "}<span>{item}</span></Fragment>
  ));
  const findings = (bite: Bite) => {
    const found = foundIn(bite);
    if (!found) return <p className="clinical-viewer__wire-note" role="status">Checking contacts…</p>;
    const touching = contactsByTooth(found.attachments);
    const cleared = bite === "raised"
      ? contactsByTooth(report!.original.attachments).filter(({ fdi }) => !touching.some((item) => item.fdi === fdi)) : [];
    return (
      <>
        <div className="clinical-viewer__bite-finding">
          <strong>Brackets and tubes in opposing teeth</strong>
          {touching.length > 0 ? (
            <div className="clinical-viewer__bite-teeth">
              {touching.map(({ fdi, against }) => (
                <button type="button" key={fdi} className={fdi === selectedFdi ? "is-active" : ""} aria-pressed={fdi === selectedFdi}
                  aria-label={`Select tooth ${fdi}, whose attachment is inside ${against.join(" and ")}`}
                  onClick={() => onSelectFdi(fdi)}>
                  {fdi} in {against.join(", ")}
                </button>
              ))}
            </div>
          ) : <p>None found</p>}
          {cleared.length > 0 && <p>Clear in this preview: {listed(cleared.map(({ fdi }) => fdi))}</p>}
          <p>Wire: {found.wires.length ? listed(found.wires.map(({ span, against }) => `${span} in ${against}`)) : "none found"}</p>
        </div>
        <div className="clinical-viewer__bite-finding">
          <strong>Upper and lower crowns overlapping</strong>
          <p>{found.crowns.length ? listed(found.crowns.map(({ fdi, against }) => `${fdi}/${against}`)) : "None found"}</p>
          {report!.original.crowns.length > 0 && (
            <p>{bite === "raised" ? "The original model overlaps" : "Present in the model before any appliance"}. Check the bite against the records.</p>
          )}
        </div>
        {found.sameArch.length > 0 && (
          <div className="clinical-viewer__bite-finding">
            <div className="clinical-viewer__bite-crossing">
              <div>
                <strong>Within one arch · opening does not change this</strong>
                <p>{listed(found.sameArch.map(({ span, against }) => `Wire ${span} runs through ${against}`))}</p>
              </div>
              <InspectTeeth teeth={[...new Set(found.sameArch.map(({ against }) => against))]} inspector={inspector} />
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <span className="clinical-viewer__bite" ref={rootRef} onBlur={onBlur}>
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__bite-trigger${open ? " is-open" : ""}${value === "raised" ? " is-active" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}>
        {/* The button and the panel keep one size in either bite, so changing
            it never moves the toolbar or the model. */}
        <span className="clinical-viewer__bite-label">
          <span aria-hidden="true">{LABEL.original} · 00 attachment conflicts</span>
          <span>
            {LABEL[value]}
            {refusal ? <span className="clinical-viewer__trigger-note"> · not shown</span>
              : conflicts !== null && <span className={conflicts ? "clinical-viewer__trigger-note" : ""}> · {conflictCount(conflicts)}</span>}
          </span>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="clinical-viewer__bite-panel" id={panelId} ref={panelRef} role="dialog" aria-label="Bite settings">
          <Choice className="clinical-viewer__bite-choices" label="Bite shown"
            options={[
              { value: "original", text: "Original bite" },
              {
                value: "raised", text: "Bite-raiser preview", className: blocked ? "is-missing" : undefined,
                name: `Bite-raiser preview${blocked ? `, cannot be shown: ${blocked}` : ""}`,
              },
            ]}
            value={value} onChange={onChange} />
          <span className="clinical-viewer__sr-only" role="status">{refusal ?? status(drawn)}</span>
          <div className="clinical-viewer__bite-bodies">
            {(["original", "raised"] as const).map((bite) => (
              <div key={bite} aria-hidden={bite !== drawn}>
                <p className={`clinical-viewer__bite-status${refusal ? " is-invalid" : ""}`}>{refusal ?? status(bite)}</p>
                {findings(bite)}
                {bite === "raised" && shown.isolated === "upper" && (
                  <p className="clinical-viewer__away">The raisers are out of view: only the upper arch is in view</p>
                )}
              </div>
            ))}
          </div>
          <p className="clinical-viewer__wire-note">
            Illustration chosen by the clinician. The lower arch turns as one body about an average jaw axis, by the same amount in every case · not a prescribed height
          </p>
        </div>
      )}
    </span>
  );
}
