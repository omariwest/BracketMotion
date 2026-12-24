import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Color, Vector3 } from "three";
import "./researchLandmarkPicker.css";

const PINNED_UPSTREAM_COMMIT = "4754279119ae871579b31877b2b24a308c73fc6d";
const SUPPORTED_FDI = [
  "11", "12", "13", "14", "15", "16", "17",
  "21", "22", "23", "24", "25", "26", "27",
  "31", "32", "33", "34", "35", "36", "37",
  "41", "42", "43", "44", "45", "46", "47",
] as const;
const LANDMARKS = ["O", "G", "M", "D", "BG"] as const;
type LandmarkName = typeof LANDMARKS[number];
type Point = [number, number, number];
type Landmark = { centerIndex: number; patchIndices: number[]; coordinates: Point };
type ToothLandmarks = Partial<Record<LandmarkName, Landmark>>;
type CanonicalTooth = { fdi: string; points: Point[] };
type CanonicalPayload = { upstream_commit: string; teeth: CanonicalTooth[] };
const MOLAR_FDI = new Set(["16", "17", "26", "27", "36", "37", "46", "47"]);
const CANONICAL_DATASET_VERSION = `${PINNED_UPSTREAM_COMMIT}:canonical-28x1500-v1`;
const LANDMARK_STORAGE_KEY = `bracketmotion:research-landmarks:${CANONICAL_DATASET_VERSION}`;

const LANDMARK_HELP: Record<LandmarkName, string> = {
  O: "cusp / incisal reference",
  G: "facial cervical reference",
  M: "mesial facial reference",
  D: "distal facial reference",
  BG: "buccal groove, molar only",
};
const LANDMARK_COLORS: Record<LandmarkName, string> = {
  O: "#e05252", G: "#377dff", M: "#28a269", D: "#e08a26", BG: "#9b59b6",
};

function allowedLandmarks(fdi: string): LandmarkName[] {
  return MOLAR_FDI.has(fdi) ? [...LANDMARKS] : ["O", "G", "M", "D"];
}

function sanitizeLandmarks(value: unknown): Record<string, ToothLandmarks> {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const result: Record<string, ToothLandmarks> = {};
  SUPPORTED_FDI.forEach((fdi) => {
    const rawTooth = source[fdi];
    if (!rawTooth || typeof rawTooth !== "object") return;
    const rawLandmarks = rawTooth as Record<string, unknown>;
    const clean: ToothLandmarks = {};
    allowedLandmarks(fdi).forEach((name) => {
      const raw = rawLandmarks[name];
      if (!raw || typeof raw !== "object") return;
      const landmark = raw as Partial<Landmark>;
      const centerIndex = landmark.centerIndex;
      const patchIndices = landmark.patchIndices;
      const coordinates = landmark.coordinates;
      if (typeof centerIndex !== "number" || !Number.isInteger(centerIndex) || centerIndex < 0 || centerIndex >= 1500) return;
      if (!Array.isArray(patchIndices) || patchIndices.length !== 10) return;
      if (!Array.isArray(coordinates) || coordinates.length !== 3) return;
      clean[name] = {
        centerIndex,
        patchIndices: patchIndices.filter((index): index is number => Number.isInteger(index) && index >= 0 && index < 1500),
        coordinates: coordinates as Point,
      };
      if (clean[name]!.patchIndices.length !== 10) delete clean[name];
    });
    if (Object.keys(clean).length) result[fdi] = clean;
  });
  return result;
}

function loadPersistedLandmarks(): Record<string, ToothLandmarks> {
  try {
    const raw = window.localStorage.getItem(LANDMARK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { datasetVersion?: string; landmarksByTooth?: unknown };
    return parsed.datasetVersion === CANONICAL_DATASET_VERSION
      ? sanitizeLandmarks(parsed.landmarksByTooth)
      : {};
  } catch {
    return {};
  }
}

function patchFor(points: Point[], centerIndex: number) {
  const center = points[centerIndex];
  return points
    .map((point, index) => ({ index, distance: Math.hypot(point[0] - center[0], point[1] - center[1], point[2] - center[2]) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 10)
    .map((item) => item.index);
}

function OrbitView({ center, radius }: { center: Vector3; radius: number }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.target.copy(center);
    camera.position.set(center.x + radius * 1.7, center.y + radius * 0.75, center.z + radius * 2.1);
    camera.near = Math.max(0.01, radius / 100);
    camera.far = radius * 20;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    return () => orbit.dispose();
  }, [camera, center, gl, radius]);
  return null;
}

function CanonicalPointCloud({
  points, landmarks, onPick,
}: { points: Point[]; landmarks: ToothLandmarks; onPick: (index: number) => void }) {
  const { camera, gl } = useThree();
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const center = useMemo(() => {
    const result = new Vector3();
    points.forEach((point) => result.add(new Vector3(...point)));
    return result.multiplyScalar(1 / points.length);
  }, [points]);
  const localPoints = useMemo(() => points.map((point) => new Vector3(...point).sub(center)), [center, points]);
  const radius = useMemo(() => Math.max(1, ...localPoints.map((point) => point.length())), [localPoints]);
  const selectedByIndex = useMemo(() => {
    const map = new Map<number, LandmarkName>();
    Object.entries(landmarks).forEach(([name, landmark]) => {
      if (!landmark) return;
      landmark.patchIndices.forEach((index) => map.set(index, name as LandmarkName));
    });
    return map;
  }, [landmarks]);
  const positions = useMemo(() => new Float32Array(localPoints.flatMap((point) => [point.x, point.y, point.z])), [localPoints]);
  const colors = useMemo(() => {
    const values: number[] = [];
    for (let index = 0; index < points.length; index += 1) {
      const color = new Color(selectedByIndex.has(index) ? LANDMARK_COLORS[selectedByIndex.get(index)!] : "#8b96a8");
      values.push(color.r, color.g, color.b);
    }
    return new Float32Array(values);
  }, [points.length, selectedByIndex]);
  const selectedMarkers = Object.entries(landmarks).filter((entry): entry is [LandmarkName, Landmark] => Boolean(entry[1]));
  const pickFromScreen = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const candidates = localPoints.map((point, index) => {
      const projected = point.clone().project(camera);
      const x = rect.left + (projected.x + 1) * 0.5 * rect.width;
      const y = rect.top + (-projected.y + 1) * 0.5 * rect.height;
      return { index, distance: Math.hypot(x - clientX, y - clientY), depth: projected.z };
    });
    const nearestDistance = Math.min(...candidates.map((candidate) => candidate.distance));
    const maxPixelDistance = 14;
    if (!Number.isFinite(nearestDistance) || nearestDistance > maxPixelDistance) return;
    const overlap = candidates.filter((candidate) => candidate.distance <= nearestDistance + 2.5);
    overlap.sort((a, b) => a.depth - b.depth || a.distance - b.distance);
    onPick(overlap[0].index);
  };
  const pointerDown = (event: ThreeEvent<PointerEvent>) => {
    pointerStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
  };
  const pointerUp = (event: ThreeEvent<PointerEvent>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const movement = Math.hypot(event.nativeEvent.clientX - start.x, event.nativeEvent.clientY - start.y);
    if (movement <= 5) pickFromScreen(event.nativeEvent.clientX, event.nativeEvent.clientY);
  };

  return (
    <group>
      <mesh
        onPointerDown={pointerDown}
        onPointerUp={pointerUp}
        onPointerCancel={() => { pointerStart.current = null; }}
      >
        <sphereGeometry args={[radius * 1.08, 24, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={Math.max(0.08, radius * 0.025)} vertexColors sizeAttenuation transparent opacity={0.78} />
      </points>
      {selectedMarkers.map(([name, landmark]) => (
        <mesh key={name} position={localPoints[landmark.centerIndex]}>
          <sphereGeometry args={[Math.max(0.14, radius * 0.045), 16, 12]} />
          <meshStandardMaterial color={LANDMARK_COLORS[name]} emissive={LANDMARK_COLORS[name]} emissiveIntensity={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[Math.max(0.012, radius * 0.006), 8, 8]} />
        <meshBasicMaterial color="#26354a" />
      </mesh>
      <OrbitView center={new Vector3()} radius={radius} />
    </group>
  );
}

function exportLandmarks(landmarksByTooth: Record<string, ToothLandmarks>, data: CanonicalPayload) {
  const teeth = SUPPORTED_FDI.map((fdi) => ({
    fdi,
    landmarks: Object.entries(landmarksByTooth[fdi] || {}).map(([name, landmark]) => ({
      landmark: name,
      center_point_index: landmark!.centerIndex,
      patch_point_indices: landmark!.patchIndices,
      canonical_coordinates: landmark!.coordinates,
    })),
  }));
  const payload = {
    schema: "bracket-landmarks-proof-v1",
    upstream: { repository: "SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images", commit: data.upstream_commit || PINNED_UPSTREAM_COMMIT },
    coordinate_space: "canonical_mean_ssm_points",
    teeth,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "bracket-landmarks-proof-v1.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ResearchLandmarkPicker() {
  const [data, setData] = useState<CanonicalPayload | null>(null);
  const [error, setError] = useState("");
  const [fdi, setFdi] = useState<string>(SUPPORTED_FDI[0]);
  const [active, setActive] = useState<LandmarkName>("O");
  const [landmarksByTooth, setLandmarksByTooth] = useState<Record<string, ToothLandmarks>>(loadPersistedLandmarks);
  const [history, setHistory] = useState<Record<string, ToothLandmarks[]>>({});
  const tooth = data?.teeth.find((item) => item.fdi === fdi);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANDMARK_STORAGE_KEY, JSON.stringify({
        datasetVersion: CANONICAL_DATASET_VERSION,
        landmarksByTooth,
      }));
    } catch {
      // Persistence is a convenience; annotation remains usable if storage is unavailable.
    }
  }, [landmarksByTooth]);

  useEffect(() => {
    if (!allowedLandmarks(fdi).includes(active)) setActive("O");
  }, [active, fdi]);

  useEffect(() => {
    fetch("/research/canonical-ssm-means.json")
      .then((response) => { if (!response.ok) throw new Error(`Canonical SSM data returned ${response.status}`); return response.json() as Promise<CanonicalPayload>; })
      .then((payload) => {
        if (payload.upstream_commit !== PINNED_UPSTREAM_COMMIT) throw new Error("Canonical SSM commit does not match the pinned research source.");
        const fdiSet = new Set(payload.teeth.map((item) => item.fdi));
        if (payload.teeth.length !== SUPPORTED_FDI.length || fdiSet.size !== SUPPORTED_FDI.length || SUPPORTED_FDI.some((item) => !fdiSet.has(item)) || payload.teeth.some((item) => item.points.length !== 1500)) throw new Error("Expected all 28 supported teeth with 1,500 canonical points each.");
        setData(payload);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load canonical SSM data."));
  }, []);

  const landmarks = landmarksByTooth[fdi] || {};
  const assignPoint = (index: number) => {
    if (!tooth) return;
    if (!allowedLandmarks(fdi).includes(active)) return;
    setHistory((current) => ({ ...current, [fdi]: [...(current[fdi] || []), landmarks] }));
    setLandmarksByTooth((current) => ({
      ...current,
      [fdi]: { ...landmarks, [active]: { centerIndex: index, patchIndices: patchFor(tooth.points, index), coordinates: tooth.points[index] } },
    }));
  };
  const undo = () => {
    const previous = history[fdi];
    if (!previous?.length) return;
    setLandmarksByTooth((current) => ({ ...current, [fdi]: previous[previous.length - 1] }));
    setHistory((current) => ({ ...current, [fdi]: previous.slice(0, -1) }));
  };
  const reset = () => {
    setHistory((current) => ({ ...current, [fdi]: [...(current[fdi] || []), landmarks] }));
    setLandmarksByTooth((current) => ({ ...current, [fdi]: {} }));
  };
  const clearAll = () => {
    if (!window.confirm("Clear every saved canonical landmark? This cannot be undone.")) return;
    setHistory({});
    setLandmarksByTooth({});
  };

  return (
    <main className="research-landmark-picker">
      <header className="research-landmark-picker__header">
        <div><span className="research-landmark-picker__eyebrow">RESEARCH ONLY · D6C-P3-0a</span><h1>Canonical clinical landmark picker</h1><p>Select semantic points once on the canonical SSM mean. No fitted case or bracket placement is involved.</p></div>
        <button className="research-landmark-picker__export" disabled={!data} onClick={() => data && exportLandmarks(landmarksByTooth, data)}>Export JSON</button>
      </header>
      <div className="research-landmark-picker__layout">
        <aside className="research-landmark-picker__panel">
          <label>Canonical tooth<select value={fdi} onChange={(event) => { const next = event.target.value; setFdi(next); if (!allowedLandmarks(next).includes(active)) setActive("O"); }}>{SUPPORTED_FDI.map((item) => <option key={item}>{item}</option>)}</select></label>
          <p className="research-landmark-picker__instruction">Choose a landmark below, then click one canonical SSM point. Clicking again changes that landmark.</p>
          <div className="research-landmark-picker__landmarks">{allowedLandmarks(fdi).map((name) => <button key={name} className={active === name ? "is-active" : ""} style={{ borderColor: LANDMARK_COLORS[name] }} onClick={() => setActive(name)}><strong>{name}</strong><span>{LANDMARK_HELP[name]}</span>{landmarks[name] && <small>index {landmarks[name]!.centerIndex} · patch {landmarks[name]!.patchIndices.length}</small>}</button>)}</div>
          <div className="research-landmark-picker__actions"><button onClick={undo} disabled={!history[fdi]?.length}>Undo</button><button onClick={reset}>Reset tooth</button><button onClick={clearAll}>Clear all</button></div>
          <p className="research-landmark-picker__note">Each selected centre keeps its original 0–1499 SSM point index. The stored patch is the 10 nearest canonical points; the clinician selects only the centre. Saved locally for this canonical dataset.</p>
          {error && <p className="research-landmark-picker__error">{error}</p>}
        </aside>
        <section className="research-landmark-picker__viewer" aria-label="Interactive canonical tooth viewer">
          {tooth ? <Canvas camera={{ fov: 38, position: [12, 8, 18] }} gl={{ antialias: true }}><color attach="background" args={["#f5f7fb"]} /><ambientLight intensity={1.8} /><directionalLight position={[8, 12, 10]} intensity={2.2} /><CanonicalPointCloud points={tooth.points} landmarks={landmarks} onPick={assignPoint} /></Canvas> : <div className="research-landmark-picker__loading">Loading canonical 1,500-point SSM data…</div>}
        </section>
      </div>
      <footer className="research-landmark-picker__footer">Active: <strong>{active}</strong> · {LANDMARK_HELP[active]} · upstream commit <code>{PINNED_UPSTREAM_COMMIT.slice(0, 12)}</code></footer>
    </main>
  );
}
