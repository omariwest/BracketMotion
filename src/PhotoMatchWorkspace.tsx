import { useEffect, useMemo, useRef, useState } from "react";
import ClinicalViewer from "./ClinicalViewer";
import UiSelect from "./UiSelect";
import {
  emptyPhotoMatch, permanentFdi, type PhotoMatchState, type PhotoToothOffset,
} from "./photoMatch";

type PhotoReference = { key: string; title: string; previewUrl: string };

export default function PhotoMatchWorkspace({
  fit, photos, loading, error, mode,
  onPrepare, onStartReference, onFitChange, onApprovalChange, onContinue,
  modelUrl, researchReview = false,
}: {
  fit: PhotoMatchState | null;
  photos: PhotoReference[];
  loading: boolean;
  error: string;
  mode: "setup" | "stages";
  onPrepare: () => void;
  onStartReference: () => void;
  onFitChange: (next: PhotoMatchState) => void;
  onApprovalChange: (approved: boolean) => void;
  onContinue?: () => void;
  modelUrl?: string;
  researchReview?: boolean;
}) {
  const referenceFit = useMemo(() => emptyPhotoMatch(), []);
  const [selectedFdi, setSelectedFdi] = useState<string | null>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [confirmReplacement, setConfirmReplacement] = useState(false);
  const [showGingiva, setShowGingiva] = useState(!researchReview);
  const [showBrackets, setShowBrackets] = useState(false);
  const [showArchwire, setShowArchwire] = useState(false);
  const isStages = mode === "stages";
  const approvalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setShowBrackets(isStages);
    setShowArchwire(isStages);
  }, [isStages]);

  const displayFit = fit || referenceFit;
  const selectedObservation = fit?.observations.find((item) => item.fdi === selectedFdi);
  const absent = selectedFdi ? fit?.absent.includes(selectedFdi) : false;
  const movedCount = fit ? Object.keys(fit.offsets).length : 0;
  const canApprove = Boolean(fit && (fit.source === "five_intraoral_photos" ||
    movedCount > 0 || fit.absent.length > 0));

  const updateFit = (next: PhotoMatchState) => {
    onFitChange({ ...next, approved: false });
    setReviewConfirmed(false);
  };
  const moveTooth = (fdi: string, transform: PhotoToothOffset) => {
    if (!fit || isStages || fit.absent.includes(fdi)) return;
    const offsets = { ...fit.offsets };
    if ([...transform.position, ...transform.rotation].every((value) => value === 0)) {
      delete offsets[fdi];
    } else {
      offsets[fdi] = transform;
    }
    updateFit({ ...fit, offsets });
  };
  const toggleAbsence = () => {
    if (!fit || !selectedFdi || isStages) return;
    updateFit({
      ...fit,
      absent: fit.absent.includes(selectedFdi)
        ? fit.absent.filter((fdi) => fdi !== selectedFdi)
        : [...fit.absent, selectedFdi],
    });
  };
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  // Observations and offsets alone cannot identify a mesh for this patient.
  if (!modelUrl) {
    const current = photos.find((photo) => photo.key === photoKey) ?? photos[0];
    return (
      <div className="photo-match">
        <header className="photo-match__header">
          <h1>{isStages ? "Mechanics" : "3D Setup"}</h1>
          <div className="photo-match__header-actions">
            <span className="photo-match__state" role="status">Patient 3D unavailable</span>
            {(import.meta.env.DEV || import.meta.env.VITE_BM_RESEARCH_PREVIEW === "1") && (
              <a className="app-quiet-button" href="/appliance-preview?case=1" target="_blank" rel="noopener noreferrer">Open prepared example</a>
            )}
          </div>
        </header>
        {error && <div className="case-photo-error" role="alert">{error}</div>}
        {current ? (
          <section className="case-photo-review" aria-label="Patient photographs">
            <img src={current.previewUrl} alt={current.title} />
            <div role="group" aria-label="Choose photograph">
              {photos.map((photo) => (
                <button type="button" key={photo.key} className="app-quiet-button"
                  aria-pressed={photo.key === current.key} onClick={() => setPhotoKey(photo.key)}>
                  {photo.title}
                </button>
              ))}
            </div>
          </section>
        ) : <p role="status">No intraoral photographs</p>}
      </div>
    );
  }

  const fitLabel = fit?.approved ? "Clinician approved" :
    fit?.source === "five_intraoral_photos" ? "Photo draft · review required" :
    fit ? "Manual draft" : "Unmatched reference";

  return (
    <div className="photo-match">
      <header className="photo-match__header">
        <div>
          <h1>{isStages ? "Mechanics" : "3D Setup"}</h1>
          <p>Photo-guided approximation · clinician review required</p>
        </div>
        <div className="photo-match__header-actions">
          <span className={fit?.approved ? "photo-match__state is-approved" : "photo-match__state"}>
            {fitLabel}
          </span>
          {!isStages && !researchReview && (
            <button type="button" className={fit ? "app-quiet-button" : "app-primary-action"} disabled={loading || photos.length !== 5}
              aria-busy={loading} onClick={fit ? () => setConfirmReplacement(true) : onPrepare}>
              {loading ? "Matching photographs…" :
                fit ? "Regenerate" : "Prepare 3D match"}
            </button>
          )}
        </div>
      </header>

      {confirmReplacement && !isStages && fit && (
        <div className="photo-match__replace" role="group" aria-label="Confirm replacement of 3D fit">
          <div>
            <strong>Replace this 3D fit?</strong>
            <p>Your tooth adjustments are replaced and the approval is withdrawn.</p>
          </div>
          <button type="button" className="app-quiet-button"
            onClick={() => setConfirmReplacement(false)}>Cancel</button>
          <button type="button" className="app-primary-action" disabled={loading}
            onClick={() => { setConfirmReplacement(false); setReviewConfirmed(false); onPrepare(); }}>
            Replace fit
          </button>
        </div>
      )}
      {error && !isStages && <div className="case-photo-error" role="alert">{error}</div>}

      <div className="photo-match__studio">
        <aside className="photo-match__reference" aria-label="Five intraoral reference photographs">
          <div className="photo-match__rail-title">
            <strong>{researchReview ? "Public research photographs" : "Patient photographs"}</strong>
            <span>{photos.length} / 5</span>
          </div>
          <div className="photo-match__photo-list">
            {photos.map((photo) => (
              <figure key={photo.key}>
                <img src={photo.previewUrl} alt={photo.title} />
                <figcaption>{photo.title}</figcaption>
              </figure>
            ))}
          </div>
          {photos.length !== 5 && (
            <p className="photo-match__rail-hint">Add all five views in Clinical Records to begin matching.</p>
          )}
        </aside>

        <section className="photo-match__scene" aria-label="Interactive three-dimensional dental model">
          <div className="photo-match__model">
            <ClinicalViewer
              photoFit={displayFit}
              modelUrl={modelUrl}
              selectedFdi={selectedFdi}
              onSelectFdi={setSelectedFdi}
              readOnly={!fit || isStages}
              showGingiva={showGingiva}
              showBrackets={showBrackets}
              showArchwire={showArchwire}
              onPhotoToothEdit={isStages || !fit ? undefined : moveTooth}
            />
          </div>
        </section>

        <aside className="photo-match__panel" aria-label="3D fit tools">
          <div className="photo-match__panel-heading">
            <strong>{isStages ? "Appliance preview" : "Tooth controls"}</strong>
          </div>
          <label className="photo-match__field">
            <span>Selected tooth · FDI</span>
            <UiSelect
              ariaLabel="Choose a tooth to review in the dental model"
              options={["Choose tooth", ...permanentFdi]}
              value={selectedFdi || "Choose tooth"}
              onChange={(value) => setSelectedFdi(value === "Choose tooth" ? null : value)}
            />
          </label>
          {!researchReview && <div className="photo-match__layer-settings">
            <label><input type="checkbox" checked={showGingiva}
              onChange={(event) => setShowGingiva(event.target.checked)} /> Gingiva</label>
            <label><input type="checkbox" checked={showBrackets}
              onChange={(event) => setShowBrackets(event.target.checked)} /> Brackets</label>
            <label><input type="checkbox" checked={showArchwire}
              onChange={(event) => setShowArchwire(event.target.checked)} /> Archwire</label>
          </div>}
          {selectedFdi && (
            <div className="photo-match__selected">
              <strong>Tooth {selectedFdi}</strong>
              <p>{selectedObservation
                ? `${selectedObservation.appearance.replaceAll("_", " ")} · ${selectedObservation.note}`
                : "No individual observation. Compare the crown with the reference photographs."}</p>
              {!isStages && fit && (
                <button type="button" className="app-quiet-button" onClick={toggleAbsence}>
                  {absent ? "Restore tooth" : "Mark tooth absent"}
                </button>
              )}
            </div>
          )}
          {!fit && !isStages && (
            <button type="button" className="app-quiet-button" onClick={onStartReference}>
              Start manual fit
            </button>
          )}
          {fit && (
            <>
              <details className="photo-match__observations">
                <summary>Photo findings ({fit.observations.length})</summary>
                <div className="photo-match__arch">
                  <div><span>Upper</span><strong>{fit.upperArch}</strong></div>
                  <div><span>Lower</span><strong>{fit.lowerArch}</strong></div>
                </div>
                {fit.source === "unmodified_reference" && (
                  <p>Manual reference only. No automated matching was performed.</p>
                )}
                {fit.observations.length ? (
                  <ul>
                    {fit.observations.map((item) => (
                      <li key={item.fdi}>
                        <button type="button"
                          className={selectedFdi === item.fdi ? "is-selected" : ""}
                          onClick={() => setSelectedFdi(item.fdi)}>{item.fdi}</button>
                        <span>{item.appearance.replaceAll("_", " ")}
                          {item.confidence !== "clear" ? " · uncertain" : ""}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p>No reliable tooth-specific differences identified.</p>}
              </details>
            </>
          )}
          {!isStages && fit && !researchReview && (
            <div className="photo-match__approval" tabIndex={-1} ref={approvalRef}>
              {fit.approved ? (
                <>
                  <p>Any later edit withdraws the approval.</p>
                  <button type="button" className="app-primary-action" onClick={onContinue}>
                    Continue to Mechanics
                  </button>
                </>
              ) : (
                <>
                  {!canApprove && <p>Adjust a tooth or mark one absent before approval.</p>}
                  <label>
                    <input type="checkbox" checked={reviewConfirmed} disabled={!canApprove}
                      onChange={(event) => setReviewConfirmed(event.target.checked)} />
                    <span>Reviewed against five photos</span>
                  </label>
                  <button type="button" className="app-primary-action"
                    disabled={!canApprove || !reviewConfirmed || loading}
                    onClick={() => {
                      approvalRef.current?.focus({ preventScroll: true });
                      onApprovalChange(true);
                      setReviewConfirmed(false);
                    }}>
                    Approve 3D fit
                  </button>
                </>
              )}
            </div>
          )}
          {isStages && (
          )}
        </aside>
      </div>
    </div>
  );
}
