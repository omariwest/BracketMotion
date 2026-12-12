import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import UiSelect from "./UiSelect";
import {
  cephAngles,
  cephLandmarks,
  type CephLandmark,
  type CephPoint,
  type CephQualityReview,
  type CephTrace,
} from "./cephGeometry";

type SourcePhoto = { name: string; file: File; previewUrl: string };
type WorkerResult =
  | { kind: "status"; id: number; text: string }
  | { kind: "result"; id: number; points: CephPoint[] }
  | { kind: "error"; id: number; message: string };

const keyLandmarks: CephLandmark[] = ["S", "N", "A", "B", "Po", "Or", "Go", "Me"];

// Standard angular measurements from the 29 available points; no mm calibration.
const measurementGroups = [
  {
    title: "Skeletal analysis",
    items: [
      ["SNA", "SNA"], ["SNB", "SNB"], ["ANB", "ANB"], ["FMA", "FMA"],
      ["SN_MP", "SN–MP"], ["SN_PP", "SN–PP"], ["PP_MP", "PP–MP"],
      ["GONIAL", "Gonial angle"], ["Y_FH", "Y-axis / FH"],
    ],
  },
  {
    title: "Dental analysis",
    items: [
      ["U1_SN", "U1–SN"], ["U1_NA", "U1–NA"], ["L1_NB", "L1–NB"],
      ["IMPA", "IMPA"], ["INTERINCISAL", "Interincisal"],
    ],
  },
  {
    title: "Soft tissue analysis",
    items: [
      ["ST_CONVEXITY", "N′–Sn–Pog′"], ["ST_FH", "N′–Pog′ / FH"],
    ],
  },
] as const;

async function prepareCephInput(file: File): Promise<{
  input: Float32Array;
  width: number;
  height: number;
}> {
  const bitmap = await createImageBitmap(file);
  try {
    const width = bitmap.width;
    const height = bitmap.height;
    if (!width || !height) throw new Error("Unable to read the radiograph dimensions.");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    // The NIH reference inference stretches the image to 512 × 512; channels are BGR / 255.
    context.drawImage(bitmap, 0, 0, 512, 512);
    const rgba = context.getImageData(0, 0, 512, 512).data;
    const pixels = new Float32Array(3 * 512 * 512);
    const plane = 512 * 512;
    for (let i = 0; i < plane; i++) {
      const p = i * 4;
      pixels[i] = rgba[p + 2] / 255;
      pixels[i + plane] = rgba[p + 1] / 255;
      pixels[i + 2 * plane] = rgba[p] / 255;
    }
    return { input: pixels, width, height };
  } finally {
    bitmap.close();
  }
}

export default function CephAnalysis({
  photo,
  trace,
  onTraceChange,
  onApprove,
  onOpenRecords,
  sessionActive,
  onSignIn,
  onCheckModality,
  onReviewLandmarks,
}: {
  photo?: SourcePhoto;
  trace: CephTrace | null;
  onTraceChange: (next: CephTrace | null) => void;
  onApprove: (next: CephTrace) => void;
  onOpenRecords: () => void;
  sessionActive: boolean;
  onSignIn: () => void;
  onCheckModality: (file: File) => Promise<"lateral_cephalogram" | "panoramic_radiograph" | "other" | "uncertain">;
  onReviewLandmarks: (file: File, points: CephPoint[], width: number, height: number) => Promise<CephQualityReview>;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<CephLandmark>("N");
  const [showAll, setShowAll] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const workerRef = useRef<Worker | null>(null);
  const runRef = useRef(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<number | null>(null);

  useEffect(() => () => {
    runRef.current += 1;
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    runRef.current += 1;
    setBusy(false);
    setProgress("");
    setError("");
    setDimensions({ width: 0, height: 0 });
    dragRef.current = null;
  }, [photo?.previewUrl]);

  useEffect(() => {
    if (sessionActive) return;
    runRef.current += 1;
    workerRef.current?.terminate();
    workerRef.current = null;
    setBusy(false);
    setProgress("");
  }, [sessionActive]);

  const current = photo && trace?.imageUrl === photo.previewUrl && trace.modalityVerified === true ? trace : null;
  const currentAngles = current ? cephAngles(current.points) : null;
  const imageWidth = current?.imageWidth || dimensions.width;
  const imageHeight = current?.imageHeight || dimensions.height;

  const run = async () => {
    if (!photo || busy || !sessionActive) return;
    if (trace) onTraceChange(null);
    const request = ++runRef.current;
    setBusy(true);
    setError("");
    setProgress("Checking radiograph view…");
    workerRef.current?.terminate();
    workerRef.current = null;
    let viewConfirmed = false;
    try {
      const view = await onCheckModality(photo.file);
      if (request !== runRef.current) return;
      if (view !== "lateral_cephalogram") {
        setError(view === "panoramic_radiograph"
          ? "This is a panoramic radiograph. Upload a lateral cephalogram for tracing."
          : "A lateral cephalogram could not be confirmed. Upload a clear lateral-view radiograph.");
        setBusy(false);
        setProgress("");
        return;
      }
      viewConfirmed = true;
      setProgress("Preparing landmark detection…");
      const { input, width, height } = await prepareCephInput(photo.file);
      if (request !== runRef.current) return;
      setDimensions({ width, height });
      const worker = new Worker(new URL("./cephInference.worker.ts", import.meta.url), { type: "module" });
      workerRef.current = worker;
      worker.onmessage = async (event: MessageEvent<WorkerResult>) => {
        if (event.data.id !== runRef.current) return;
        if (event.data.kind === "status") {
          setProgress(event.data.text);
          return;
        }
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        if (event.data.kind === "error") {
          setError("Automatic tracing could not complete. Please retry on a supported desktop browser.");
          setBusy(false);
          setProgress("");
          return;
        }
        const points = event.data.points;
        if (points.length !== cephLandmarks.length ||
            points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
          setError("The model returned invalid landmark positions.");
          setBusy(false);
          setProgress("");
          return;
        }
        setProgress("Reviewing landmark positions…");
        let aiReview: CephQualityReview;
        try {
          aiReview = await onReviewLandmarks(photo.file, points, width, height);
        } catch {
          aiReview = { assessment: "unavailable", flags: [] };
        }
        if (request !== runRef.current) return;
        onTraceChange({
          imageUrl: photo.previewUrl,
          imageWidth: width,
          imageHeight: height,
          points,
          modalityVerified: true,
          aiReview,
          approved: false,
          corrected: false,
        });
        setSelected("N");
        setBusy(false);
        setProgress("");
      };
      worker.onerror = () => {
        if (request !== runRef.current) return;
        setError("The model could not start in this browser.");
        setBusy(false);
        setProgress("");
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.postMessage({ kind: "run", id: request, pixels: input, width, height }, [input.buffer]);
    } catch {
      if (request !== runRef.current) return;
      setError(viewConfirmed
        ? "Could not process this radiograph. Try another JPG, PNG or WebP."
        : "Image-type verification is unavailable. Please reconnect and try again.");
      setBusy(false);
      setProgress("");
    }
  };

  const recheckLandmarks = async () => {
    if (!current || !photo || !sessionActive || busy) return;
    const request = ++runRef.current;
    setBusy(true);
    setProgress("Reviewing landmark positions…");
    try {
      const aiReview = await onReviewLandmarks(photo.file, current.points, current.imageWidth, current.imageHeight);
      if (request !== runRef.current) return;
      onTraceChange({ ...current, aiReview, approved: false });
    } catch {
      if (request !== runRef.current) return;
      onTraceChange({ ...current, aiReview: { assessment: "unavailable", flags: [] }, approved: false });
    } finally {
      if (request === runRef.current) {
        setBusy(false);
        setProgress("");
      }
    }
  };

  const moveLandmark = (index: number, point: CephPoint) => {
    if (!current || busy) return;
    const nextPoints = current.points.slice();
    nextPoints[index] = {
      x: Math.max(0, Math.min(current.imageWidth, point.x)),
      y: Math.max(0, Math.min(current.imageHeight, point.y)),
    };
    onTraceChange({
      ...current, points: nextPoints, corrected: true, approved: false,
      aiReview: { assessment: "stale", flags: [] },
    });
  };

  const imageCoords = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const mapped = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: mapped.x, y: mapped.y };
  };

  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current === null) return;
    const point = imageCoords(event);
    if (point) moveLandmark(dragRef.current, point);
  };
  const onStop = () => {
    dragRef.current = null;
  };
  const pointAt = (landmark: CephLandmark) => current?.points[cephLandmarks.indexOf(landmark)];
  const lines: Array<[CephLandmark, CephLandmark]> = [
    ["S", "N"], ["N", "A"], ["N", "B"], ["Po", "Or"], ["Go", "Me"],
  ];
  const pointRadius = Math.max(3, imageWidth / 250);
  const hitRadius = Math.max(16, imageWidth / 58);

  return (
    <div className="ceph-tracing">
      <div className="ceph-tracing__workspace">
        <div className="ceph-tracing__image-column">
          <div className="ceph-tracing__heading">
            <strong>Landmark tracing</strong>
          </div>
          {!photo ? (
            <div className="ceph-tracing__empty">
              <p>Upload a lateral cephalogram to begin tracing.</p>
              <button className="app-quiet-button" type="button" onClick={onOpenRecords}>
                Clinical Records
              </button>
            </div>
          ) : (
            <>
              <div className="ceph-tracing__actions">
                <button type="button" className="app-quiet-button" disabled={busy}
                  aria-busy={busy} onClick={sessionActive ? () => void run() : onSignIn}>
                  <span aria-live="polite">
                    {!sessionActive ? "Sign in to verify image"
                      : busy ? progress || "Checking image…"
                      : current ? "Run again" : "Verify image & trace"}
                  </span>
                </button>
                {current && (
                  <>
                    <button className="app-quiet-button" type="button"
                      onClick={() => setShowAll((value) => !value)}>
                      {showAll ? "Key landmarks" : "All 29 landmarks"}
                    </button>
                    <div className="ceph-tracing__selector">
                      <UiSelect
                        ariaLabel="Select cephalometric landmark"
                        value={selected}
                        options={cephLandmarks.map((landmark) => landmark)}
                        onChange={(value) => setSelected(value as CephLandmark)}
                      />
                    </div>
                  </>
                )}
              </div>
              {error && <p className="case-photo-error" role="alert">{error}</p>}
              <div className="ceph-tracing__viewer">
                {imageWidth > 0 && imageHeight > 0 ? (
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${imageWidth} ${imageHeight}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="ceph-tracing__svg"
                    aria-label="Lateral cephalogram with editable landmark positions"
                    onPointerMove={onMove}
                    onPointerUp={onStop}
                    onPointerCancel={onStop}
                  >
                    <image href={photo.previewUrl} width={imageWidth} height={imageHeight} />
                    {current && lines.map(([a, b]) => {
                      const from = pointAt(a), to = pointAt(b);
                      return from && to ? (
                        <line key={a + b} x1={from.x} y1={from.y}
                          x2={to.x} y2={to.y} className="ceph-tracing__line" />
                      ) : null;
                    })}
                    {current?.points.map((point, index) => {
                      const landmark = cephLandmarks[index];
                      if (!showAll && !keyLandmarks.includes(landmark) && selected !== landmark) return null;
                      return (
                        <g key={landmark} className="ceph-tracing__landmark">
                          <circle
                            cx={point.x} cy={point.y} r={hitRadius}
                            className="ceph-tracing__hit"
                            role="button" tabIndex={0}
                            aria-label={`Move ${landmark} landmark`}
                            onPointerDown={(event) => {
                              if (busy) return;
                              setSelected(landmark);
                              event.currentTarget.focus();
                              dragRef.current = index;
                              event.currentTarget.setPointerCapture(event.pointerId);
                            }}
                            onKeyDown={(event) => {
                              const delta = event.shiftKey ? 5 : 1;
                              const shifts: Record<string, [number, number]> = {
                                ArrowUp: [0, -delta], ArrowDown: [0, delta],
                                ArrowLeft: [-delta, 0], ArrowRight: [delta, 0],
                              };
                              const shift = shifts[event.key];
                              if (!shift || busy) return;
                              event.preventDefault();
                              setSelected(landmark);
                              moveLandmark(index, { x: point.x + shift[0], y: point.y + shift[1] });
                            }}
                          />
                          <circle
                            cx={point.x} cy={point.y}
                            r={landmark === selected ? pointRadius * 1.18 : pointRadius}
                            className={`ceph-tracing__point${landmark === selected ? " is-selected" : ""}`}
                            aria-hidden="true"
                          />
                          <text x={point.x + hitRadius * 0.45} y={point.y - hitRadius * 0.45}
                            fontSize={Math.max(14, imageWidth / 68)}>
                            {landmark}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  <img
                    src={photo.previewUrl}
                    alt="Uploaded lateral cephalogram awaiting landmark tracing"
                    onLoad={(event) => setDimensions({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    })}
                  />
                )}
              </div>
              <p className="ceph-tracing__caption">{current
                ? "Click a point, then use the keyboard arrow keys for fine adjustment (Shift + arrow for larger steps), or drag it."
                : "A resized image is checked by AI only when you request tracing; landmark detection then runs on this device."}</p>
            </>
          )}
        </div>

        <div className="ceph-tracing__analysis-column">
          {current ? (
            measurementGroups.map((group, index) => (
              <section key={group.title} aria-label={group.title}>
                <div className="ceph-tracing__results-heading">
                  <h3>{group.title}</h3>
                  {index === 0 && (
                    <span className={current.approved ? "ceph-tracing__status is-approved" : "ceph-tracing__status"}>
                      {current.approved ? "Clinician approved" : "Clinician review required"}
                    </span>
                  )}
                </div>
                <div className="ceph-tracing__measurements">
                  {group.items.map(([name, label]) => {
                    const value = currentAngles?.[name];
                    return (
                      <div key={name}>
                        <span>{label}</span>
                        <strong>{typeof value === "number" ? value.toFixed(1) + "°" : "—"}</strong>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <section
              className={`ceph-tracing__empty-result${busy ? " is-loading" : ""}`}
              aria-label="Measurements"
              aria-busy={busy}
            >
              <h3>Measurements</h3>
              <p>{busy ? "Preparing landmark measurements…" : "Detect and review landmarks to view measurements."}</p>
            </section>
          )}

          {current && (
            <section className="ceph-tracing__quality" aria-label="AI landmark quality check">
              <div className="ceph-tracing__quality-heading">
                <strong>AI landmark check</strong>
                <button className="app-quiet-button" type="button" disabled={busy || !sessionActive}
                  aria-busy={busy} onClick={() => void recheckLandmarks()}>
                  {busy ? "Reviewing…" : "Recheck"}
                </button>
              </div>
              <p role="status">
                {current.aiReview?.assessment === "no_obvious_issue"
                  ? "No obvious misplacements flagged in eight key points. Review all landmarks before approval."
                  : current.aiReview?.assessment === "review_required"
                    ? "Possible anatomical mismatches flagged below. Check each point on the radiograph."
                    : current.aiReview?.assessment === "stale"
                      ? "Landmarks were edited. Recheck to refresh the AI assessment."
                      : current.aiReview?.assessment === "unavailable"
                        ? "AI review unavailable. Check the landmarks manually or retry."
                        : "AI review is inconclusive. Check all landmarks manually."}
              </p>
              {Boolean(current.aiReview?.flags.length) && (
                <ul className="ceph-tracing__quality-flags">
                  {current.aiReview?.flags.map((flag) => (
                    <li key={flag.landmark}>
                      <button type="button" className="app-quiet-button"
                        onClick={() => setSelected(flag.landmark)}>
                        {flag.landmark}
                      </button>
                      <span>{flag.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
              <small>Image-based suggestions only. Positions and measurements are not changed by AI.</small>
            </section>
          )}

          {current && (
            <div className="ceph-tracing__approval">
              <button
                type="button"
                className="app-primary-action"
                disabled={!currentAngles || current.approved || busy}
                onClick={() => onApprove({ ...current, approved: true })}
              >
                {current.approved ? "Measurements verified" : "Approve measurements"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
