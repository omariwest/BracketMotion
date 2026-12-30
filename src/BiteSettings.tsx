import { Fragment, type ReactNode } from "react";
import { contactsByTooth, type Bite, type BiteContact } from "./biteRaisers";
import ViewerIcon from "./ViewerIcons";
import { Choice, InspectTeeth, InspectorHead, useViewerPopover, type Inspector } from "./ViewerPopover";
import { borderline, overlapping, withoutPhotoSupport, type ChoiceFinding, type ViewerFindings } from "./viewerFindings";
import type { ViewerShown } from "./viewerStatus";

const LABEL: Record<Bite, string> = { original: "Bite: original", raised: "Bite: raisers" };
// Brackets and tubes inside opposing teeth, each counted once. Wires and crowns
// have their own findings in the panel.
const conflictCount = (count: number) => (count === 1 ? "1 attachment conflict" : `${count} attachment conflicts`);
const overlapCount = (count: number) => (count === 1 ? "1 crown overlap" : `${count} crown overlaps`);
const pair = ({ fdi, against }: BiteContact) => `${fdi}/${against}`;

// One kind of finding: what it is, how many, and what can be done about it.
function Findings({ title, count, tone, children }: { title: string; count?: number | null; tone?: "conflict" | "review"; children: ReactNode }) {
  return (
    <section className={`clinical-viewer__bite-finding${tone && count ? ` is-${tone}` : ""}`}>
      <h3>{title}{typeof count === "number" && <span className="clinical-viewer__finding-count">{count}</span>}</h3>
      {children}
    </section>
  );
}

// Bite and findings, the inspector's resting page: the original bite or the
// bite-raiser preview, and what the checks of the teeth as they stand found in
// the one on show. Each kind of finding is kept apart, because a clear answer
// about one says nothing about another and opening the bite bears on each
// differently. The clinician alone changes the bite.
export default function BiteSettings({ value, onChange, report, choices, selectedFdi, onSelectFdi, shown, hidden, inspector }: {
  value: Bite;
  onChange: (next: Bite) => void;
  report: ViewerFindings | null; // null while the bite is being checked
  choices: readonly ChoiceFinding[]; // applied, but not drawn or worth a look
  selectedFdi: string | null;
  onSelectFdi: (fdi: string) => void;
  shown: ViewerShown;
  hidden: ReadonlyArray<{ name: string; show: () => void }>; // what the clinician has taken off the model
  inspector: Inspector;
}) {
  const { open, toggle, triggerRef, panelRef, panelId } = useViewerPopover("bite");
  const blocked = report && "reason" in report.raised ? report.raised.reason : null;
  // A preview that cannot be drawn leaves the original bite in view.
  const drawn: Bite = value === "raised" && !blocked ? "raised" : "original";
  const found = report && (drawn === "raised" && "findings" in report.raised ? report.raised.findings : report.original);
  const touching = found ? contactsByTooth(found.attachments) : [];
  const neighbours = report?.neighbours && overlapping(report.neighbours);
  const crowns = found ? overlapping(found.crowns) : [];
  const wires = found ? overlapping(found.wires) : [];
  const rests = report && "rests" in report.raised ? report.raised.rests : null;
  const status = drawn === "original" ? "The bite as reconstructed, unverified"
    : `Lower arch opened, blue composite on ${rests ? Object.entries(rests).map(([fdi, on]) => `${fdi} (meets ${on.join(", ")})`).join(" and ") : "36 and 46"}`;
  const refusal = blocked && value === "raised" ? `Preview cannot be shown: ${blocked}` : null;
  const cleared = drawn === "raised" && report
    ? contactsByTooth(report.original.attachments).filter(({ fdi }) => !touching.some((item) => item.fdi === fdi)) : [];
  const stopped = choices.filter(({ found: { state } }) => state === "unavailable");
  const reviews = choices.filter(({ found: { state } }) => state === "review");
  const unsupported = withoutPhotoSupport(crowns);
  const slight = found && report ? [
    ...borderline(found.attachments).map(({ fdi, against }) => `attachment ${fdi} in ${against}`),
    ...borderline(found.wires).map(({ span, against }) => `wire ${span} in ${against}`),
    ...borderline(found.crowns).map((item) => `crowns ${pair(item)}`),
    ...borderline(report.neighbours ?? []).map((item) => `crowns ${pair(item)}`),
  ] : [];

  // Each finding stays on one line; the list breaks between findings.
  const listed = (items: string[]) => items.map((item, i) => (
    <Fragment key={item}>{i > 0 && ", "}<span>{item}</span></Fragment>
  ));

  return (
    <span className="clinical-viewer__bite clinical-viewer__row">
      <button type="button" ref={triggerRef}
        className={`clinical-viewer__row-button clinical-viewer__bite-trigger${open ? " is-open" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={toggle}>
        <ViewerIcon name="bite" />
        <span className="clinical-viewer__row-name">Bite & findings</span>
        <span className="clinical-viewer__row-state clinical-viewer__bite-label">
          <span>
            <span>{LABEL[value]}</span>
            {" "}{refusal ? <span className="clinical-viewer__trigger-note">not shown</span>
              : !found ? <span>checking…</span>
                : <span className={touching.length ? "clinical-viewer__trigger-note" : ""}>{conflictCount(touching.length)}</span>}
            {found && <>{" "}<span className="clinical-viewer__overlap-note">{neighbours ? overlapCount(neighbours.length + crowns.length) : "comparing crowns…"}</span></>}
          </span>
        </span>
      </button>
      {open && (
        <div className="clinical-viewer__bite-panel" id={panelId} ref={panelRef} role="dialog" aria-label="Bite settings">
          <InspectorHead title="Bite & findings" tool="bite" />
          <Choice className="clinical-viewer__bite-choices" label="Bite shown"
            options={[
              { value: "original", text: "Original bite" },
              {
                value: "raised", text: "Bite-raiser preview", className: blocked ? "is-missing" : undefined,
                name: `Bite-raiser preview${blocked ? `, cannot be shown: ${blocked}` : ""}`,
              },
            ]}
            value={value} onChange={onChange} />
          <p className={`clinical-viewer__bite-status${refusal ? " is-invalid" : ""}`} role="status">{refusal ?? status}</p>
          {drawn === "raised" && shown.isolated === "upper" && (
            <p className="clinical-viewer__away">The raisers are out of view: only the upper arch is in view</p>
          )}
          {!found || !report ? <p className="clinical-viewer__wire-note" role="status">Checking contacts…</p> : (
            <>
              <Findings title="Attachment conflicts" count={touching.length} tone="conflict">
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
                ) : <p>None found between brackets or tubes and opposing teeth. This says nothing about the crowns below.</p>}
                {cleared.length > 0 && <p>Clear in this preview: {listed(cleared.map(({ fdi }) => fdi))}</p>}
                {wires.length > 0 && <p>Wire: {listed(wires.map(({ span, against }) => `${span} in ${against}`))}</p>}
              </Findings>
              {(found.sameArch.length > 0 || stopped.length > 0) && (
                <Findings title="In the way of an appliance" count={found.sameArch.length + stopped.length} tone="conflict">
                  {found.sameArch.length > 0 && (
                    <div className="clinical-viewer__bite-crossing">
                      <p><strong>Within one arch · opening does not change this</strong>{" "}
                        {listed(found.sameArch.map(({ span, against }) => `Wire ${span} runs through ${against}`))}</p>
                      <InspectTeeth teeth={[...new Set(found.sameArch.map(({ against }) => against))]} inspector={inspector} />
                    </div>
                  )}
                  {stopped.map(({ name, found: { reason, teeth, compare } }) => (
                    <div className="clinical-viewer__bite-choice" key={name}>
                      <p><strong>{name} · kept, not shown.</strong> {reason}</p>
                      <InspectTeeth teeth={teeth} compare={compare} inspector={inspector} />
                    </div>
                  ))}
                </Findings>
              )}
              <Findings title="Neighbouring crowns overlapping" count={neighbours?.length} tone="review">
                {!neighbours ? <p>Comparing neighbours…</p> : neighbours.length ? (
                  <div className="clinical-viewer__bite-crossing">
                    <p>{listed(neighbours.map(pair))}. In the model itself, in either bite.</p>
                    <InspectTeeth teeth={[neighbours[0].against]} inspector={inspector} />
                  </div>
                ) : <p>None found</p>}
              </Findings>
              <Findings title="Upper and lower crowns overlapping" count={crowns.length} tone="review">
                <p>{crowns.length ? listed(crowns.map(pair)) : "None found"}</p>
                {report.original.crowns.length > 0 && (
                  <p>{drawn === "raised" ? "The original model overlaps" : "Present in the model before any appliance"}. Check the bite against the records.</p>
                )}
                {unsupported.length > 0 && <p>Not supported by the photographs: {listed(unsupported.map(pair))} (second molars).</p>}
              </Findings>
              {(slight.length > 0 || reviews.length > 0 || drawn === "raised") && (
                <Findings title="Uncertain">
                  {slight.length > 0 && <p>Too slight to confirm: {listed(slight)}</p>}
                  {reviews.map(({ name, found: { reason, teeth, compare } }) => (
                    <div className="clinical-viewer__bite-choice" key={name}>
                      <p><strong>{name}.</strong> {reason}</p>
                      <InspectTeeth teeth={teeth} compare={compare} inspector={inspector} />
                    </div>
                  ))}
                  {drawn === "raised" && <p>What is clear in this preview depends on the assumed jaw axis.</p>}
                </Findings>
              )}
            </>
          )}
          {(hidden.length > 0 || shown.isolated) && (
            <Findings title="Hidden now">
              {shown.isolated && <p>Only the {shown.isolated} arch is in view. Choose Front, Right or Left for both.</p>}
              <div className="clinical-viewer__bite-teeth">
                {hidden.map(({ name, show }) => (
                  <button type="button" key={name} aria-label={`Show ${name.toLowerCase()} again`} onClick={show}>{name} · show</button>
                ))}
              </div>
              <p>Hiding changes no choice and no finding.</p>
            </Findings>
          )}
          <p className="clinical-viewer__wire-note">
            Findings follow the teeth, wires and bite as they stand now. {drawn === "raised" && "Illustration chosen by the clinician. The lower arch turns as one body about an average jaw axis, by the same amount in every case · not a prescribed height."}
          </p>
        </div>
      )}
    </span>
  );
}
