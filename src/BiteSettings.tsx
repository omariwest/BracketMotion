import { Fragment, useId, useState, type ReactNode } from "react";
import { contactsByTooth, type Bite, type BiteContact } from "./biteRaisers";
import ViewerIcon from "./ViewerIcons";
import { Choice, InspectTeeth, InspectorHead, useViewerPopover, type Inspector } from "./ViewerPopover";
import { borderline, overlapping, samePair, withoutPhotoSupport, type ChoiceFinding, type ViewerFindings } from "./viewerFindings";
import type { ViewerShown } from "./viewerStatus";

const LABEL: Record<Bite, string> = { original: "Bite: original", raised: "Bite: raisers" };
// Brackets and tubes inside opposing teeth, each counted once. Wires and crowns
// have their own findings in the panel.
const conflictCount = (count: number) => (count === 1 ? "1 attachment conflict" : `${count} attachment conflicts`);
const overlapCount = (count: number) => (count === 1 ? "1 crown overlap" : `${count} crown overlaps`);
const pairName = ({ fdi, against }: BiteContact) => `${fdi}/${against}`;

type Kind = "attachments" | "neighbours" | "opposing" | "uncertain";

// One kind of finding: what it is and how many, with its details in place below
// it once asked for. `always` is what no one should have to open it to see.
function Findings({ title, count, tone, expanded, onToggle, always, children }: {
  title: string;
  count?: number | null;
  tone?: "conflict" | "review";
  expanded?: boolean;
  onToggle?: () => void; // absent: nothing is folded away
  always?: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  const heading = (
    <>
      {title}
      {typeof count === "number" && <span className="clinical-viewer__finding-count">{count}</span>}
    </>
  );
  return (
    <section className={`clinical-viewer__bite-finding${tone && count ? ` is-${tone}` : ""}`}>
      <h3>
        {onToggle ? (
          <button type="button" className="clinical-viewer__unfold" aria-expanded={expanded} aria-controls={expanded ? id : undefined} onClick={onToggle}>
            {heading}
            <ViewerIcon name="unfold" />
          </button>
        ) : heading}
      </h3>
      {(!onToggle || expanded) && children && <div className="clinical-viewer__unfolded" id={id}>{children}</div>}
      {always}
    </section>
  );
}

// Bite and findings, the inspector's resting page: the original bite or the
// bite-raiser preview, and what the checks of the teeth as they stand found in
// the one on show. Each kind of finding is counted apart, because a clear answer
// about one says nothing about another and opening the bite bears on each
// differently. The clinician alone changes the bite.
export default function BiteSettings({
  value, onChange, report, choices, selectedFdi, onSelectFdi, moved, pair, onPair, shown, hidden, inspector,
}: {
  value: Bite;
  onChange: (next: Bite) => void;
  report: ViewerFindings | null; // null while the bite is being checked
  choices: readonly ChoiceFinding[]; // applied, but not drawn or worth a look
  selectedFdi: string | null;
  onSelectFdi: (fdi: string) => void;
  moved: readonly string[]; // teeth that no longer stand as the case supplied them
  pair: BiteContact | null; // the overlapping crowns being looked at
  onPair: (pair: BiteContact) => void; // looks at them or, at the same ones again, goes back
  shown: ViewerShown;
  hidden: ReadonlyArray<{ name: string; show: () => void }>; // what the clinician has taken off the model
  inspector: Inspector;
}) {
  const { open, inView, toggle, triggerRef, panelId, panel } = useViewerPopover("bite");
  // What was unfolded stays so while the panel is closed or the bite changes.
  const [unfolded, setUnfolded] = useState<readonly Kind[]>([]);
  const fold = (kind: Kind) => ({
    expanded: unfolded.includes(kind),
    onToggle: () => setUnfolded((now) => (now.includes(kind) ? now.filter((item) => item !== kind) : [...now, kind])),
  });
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
    ...borderline(found.crowns).map((item) => `crowns ${pairName(item)}`),
    ...borderline(report.neighbours ?? []).map((item) => `crowns ${pairName(item)}`),
  ] : [];

  // Each finding stays on one line; the list breaks between findings.
  const listed = (items: string[]) => items.map((item, i) => (
    <Fragment key={item}>{i > 0 && ", "}<span>{item}</span></Fragment>
  ));
  // Where the crowns came to overlap is known only for teeth never moved: the
  // case supplied those as they are.
  const byMove = (item: BiteContact) => moved.includes(item.fdi) || moved.includes(item.against);
  const origin = (pairs: readonly BiteContact[]) => (pairs.some(byMove) ? "• A tooth you moved is part of it." : "As supplied.");
  const pairs = (items: readonly BiteContact[]) => (
    <div className="clinical-viewer__bite-pairs">
      {items.map((item) => {
        const looking = Boolean(pair && samePair(pair, item));
        return (
          <button type="button" key={pairName(item)} className={looking ? "is-active" : ""} aria-pressed={looking}
            aria-label={`Inspect crowns ${item.fdi} and ${item.against}${byMove(item) ? ", with a tooth you moved" : ""}`}
            title={looking ? "Back to the previous view" : undefined} onClick={() => onPair(item)}>
            {pairName(item)}{byMove(item) && " •"}
          </button>
        );
      })}
    </div>
  );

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
      {inView && (
        <div className="clinical-viewer__bite-panel" {...panel} role="dialog" aria-label="Bite settings">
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
              {(found.sameArch.length > 0 || stopped.length > 0) && (
                <Findings title="In the way of an appliance" count={found.sameArch.length + stopped.length} tone="conflict">
                  {found.sameArch.length > 0 && (
                    <div className="clinical-viewer__bite-crossing">
                      <p><strong>{listed(found.sameArch.map(({ span, against }) => `Wire ${span} runs through ${against}`))}</strong>{" "}
                        Within one arch · opening does not change this</p>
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
              <div className="clinical-viewer__bite-counts">
                <Findings title="Attachment conflicts" count={touching.length} tone="conflict" {...fold("attachments")}>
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
                <Findings title="Neighbouring crowns overlapping" count={neighbours?.length} tone="review"
                  {...(neighbours?.length ? fold("neighbours") : {})}>
                  {!neighbours ? <p>Comparing neighbours…</p> : neighbours.length > 0 && (
                    <>
                      {pairs(neighbours)}
                      <p>{origin(neighbours)} The same in either bite.</p>
                    </>
                  )}
                </Findings>
                <Findings title="Upper and lower crowns overlapping" count={crowns.length} tone="review"
                  {...(crowns.length ? fold("opposing") : {})}>
                  {crowns.length > 0 && (
                    <>
                      {pairs(crowns)}
                      <p>{drawn === "raised" && !crowns.some(byMove) ? "In this preview." : origin(crowns)} Check the bite against the records.</p>
                    </>
                  )}
                </Findings>
                {(slight.length > 0 || unsupported.length > 0 || reviews.length > 0) && (
                  <Findings title="Uncertain" count={slight.length + unsupported.length + reviews.length} tone="review"
                    {...(slight.length || unsupported.length ? fold("uncertain") : {})}
                    always={reviews.map(({ name, found: { reason, teeth, compare } }) => (
                      <div className="clinical-viewer__bite-choice" key={name}>
                        <p><strong>{name}.</strong> {reason}</p>
                        <InspectTeeth teeth={teeth} compare={compare} inspector={inspector} />
                      </div>
                    ))}>
                    {unsupported.length > 0 && <p>Not supported by the photographs: {listed(unsupported.map(pairName))} (second molars).</p>}
                    {slight.length > 0 && <p>Too slight to confirm: {listed(slight)}</p>}
                  </Findings>
                )}
              </div>
            </>
          )}
          {(hidden.length > 0 || shown.isolated) && (
            <Findings title="Hidden now">
              {shown.isolated && <p>Only the {shown.isolated} arch is in view. Choose Front, Right or Left for both.</p>}
              {hidden.length > 0 && (
                <div className="clinical-viewer__bite-teeth">
                  {hidden.map(({ name, show }) => (
                    <button type="button" key={name} aria-label={`Show ${name.toLowerCase()} again`} onClick={show}>{name} · show</button>
                  ))}
                </div>
              )}
            </Findings>
          )}
          <p className="clinical-viewer__bite-limit">
            {drawn === "raised" ? "Illustration chosen by the clinician. It is not a prescribed height, and what is clear depends on the assumed jaw axis."
              : "Findings of the model, not of the patient."}
          </p>
          <details className="clinical-viewer__advanced clinical-viewer__bite-about">
            <summary>About these findings</summary>
            <p>They follow the teeth, wires and bite as they stand now. Hiding something changes none of them.</p>
            <p>The preview turns the lower arch as one body about an average jaw axis, by the same amount in every case.</p>
          </details>
        </div>
      )}
    </span>
  );
}
