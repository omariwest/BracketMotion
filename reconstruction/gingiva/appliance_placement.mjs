// D6D-3 clearance input: the approved appliance placement, evaluated headlessly.
//
//   node reconstruction/gingiva/appliance_placement.mjs <case> <outDir>
//
// Read-only mirror of src/ClinicalViewer.tsx ApplianceIllustration (research model with a
// validated frame manifest, rest pose): frozen appliance GLBs from public/appliances, the
// same landmark frames, scale ratios, visual scales, bonding depth, surface projection,
// slot points and archwire tube. Nothing in the viewer, the appliances or the placement
// math is changed; the SHA-256 of ClinicalViewer.tsx is recorded so any later drift of
// the viewer code is detectable. Output (data/glTF frame): appliances-upper.glb,
// appliances-lower.glb (one mesh per appliance + the archwire) and appliance-placement.json.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const [, , caseId = "1", outDirArg] = process.argv;
const outDir = resolve(outDirArg || join(ROOT, `reconstruction/outputs/d6d-3-full-arch-gingiva/case${caseId}/_work`));
mkdirSync(outDir, { recursive: true });

// ---- constants copied verbatim from src/ClinicalViewer.tsx --------------------------------
const APPLIANCE_FILES = {
  standard: "BracketMotion_Twin_Standard_D2R2.glb",
  canineRight: "Canine_Right.glb", canineLeft: "Canine_Left.glb",
  premolarRight: "Premolar_Right.glb", premolarLeft: "Premolar_Left.glb",
  molarRight: "BracketMotion_D4B_Molar_Tube_Right.glb", molarLeft: "BracketMotion_D4B_Molar_Tube_Left.glb",
};
const APPLIANCE_KEYS = Object.keys(APPLIANCE_FILES);
const APPLIANCE_SLOT_Y = { standard: 4.8, canine: 4.8, premolar: 4.8, molar: 6.8 };
const APPLIANCE_SCALE_RATIO = { standard: 0.392, canine: 0.382, premolar: 0.404, molar: 0.425 };
const APPLIANCE_VISUAL_SCALE = {
  upper: { standard: 0.84, canine: 0.82, premolar: 0.76, molar: 0.86 },
  lower: { standard: 0.94, canine: 1.02, premolar: 0.76, molar: 0.86 },
};
const toothTypes = ["central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar"];
function fdiForToothId(id) {
  const match = /^(upper|lower)-(right|left)-(.+)$/.exec(id);
  if (!match) return null;
  const index = toothTypes.indexOf(match[3]);
  if (index < 0) return null;
  const quadrant = match[1] === "upper" ? (match[2] === "right" ? 1 : 2) : (match[2] === "left" ? 3 : 4);
  return String(quadrant * 10 + index + 1);
}
function isTooth(o) {
  const id = String(o.userData.structureId || o.name || "");
  return id.includes("incisor") || id.includes("canine") || id.includes("premolar") || id.includes("molar");
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const loadGlb = (path) => new Promise((res, rej) => {
  const buf = readFileSync(path);
  new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", res, rej);
});

function scaleForLandmark(source, tooth, measurementX, family) {
  const positions = tooth.geometry.getAttribute("position");
  const vertex = new THREE.Vector3();
  let near = Infinity, far = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(tooth.matrixWorld);
    const d = vertex.dot(measurementX); near = Math.min(near, d); far = Math.max(far, d);
  }
  const sourceWidth = new THREE.Box3().setFromObject(source).getSize(new THREE.Vector3()).x;
  return Math.max(0.00001, (far - near) * APPLIANCE_SCALE_RATIO[family] / Math.max(sourceWidth, 1e-6));
}

function projectLandmarkSurface(tooth, reference, facial, rayLength) {
  const normal = facial.clone().normalize();
  const probe = tooth.clone(false);
  probe.material = Array.isArray(tooth.material) ? tooth.material.map((m) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; })
    : (() => { const c = tooth.material.clone(); c.side = THREE.DoubleSide; return c; })();
  probe.matrixAutoUpdate = false;
  probe.matrixWorld.copy(tooth.matrixWorld);
  const ray = new THREE.Raycaster(reference.clone().addScaledVector(normal, rayLength), normal.clone().negate(), 0, rayLength * 2);
  const hits = ray.intersectObject(probe, false);
  return hits[0]?.point?.clone() || null;
}

const caseGlbPath = join(ROOT, `public/appliance-preview/case${caseId}.glb`);
const framesPath = join(ROOT, `public/appliance-preview/case${caseId}.appliance-frames.json`);
const caseBuf = readFileSync(caseGlbPath);
const manifest = JSON.parse(readFileSync(framesPath, "utf8"));
if (manifest.glb_sha256 !== sha(caseBuf)) throw new Error("frame manifest does not match the case GLB hash");
const frameManifest = new Map(manifest.teeth.map((t) => [t.fdi, t.frame]));

const library = {};
for (const key of APPLIANCE_KEYS) library[key] = (await loadGlb(join(ROOT, "public/appliances", APPLIANCE_FILES[key]))).scene;
const model = (await loadGlb(caseGlbPath)).scene;
model.updateWorldMatrix(true, true);

// ---- ApplianceIllustration setup (research model + manifest path) -------------------------
const teeth = new Map();
model.traverse((item) => {
  if (!item.isMesh || !isTooth(item)) return;
  const id = fdiForToothId(String(item.userData.structureId || item.name || ""));
  if (!id || teeth.has(id)) return;
  const box = new THREE.Box3().setFromObject(item);
  if (!box.isEmpty()) teeth.set(id, { tooth: item, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) });
});
const archCenters = { upper: new THREE.Vector3(), lower: new THREE.Vector3() };
const counts = { upper: 0, lower: 0 };
for (const [id, entry] of teeth) { const arch = Number(id[0]) <= 2 ? "upper" : "lower"; archCenters[arch].add(entry.center); counts[arch] += 1; }
for (const arch of ["upper", "lower"]) if (counts[arch]) archCenters[arch].divideScalar(counts[arch]);
const bondingDepth = new Map();
for (const key of APPLIANCE_KEYS) {
  const source = library[key];
  source.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(source);
  const extent = bounds.getSize(new THREE.Vector3());
  const sample = new THREE.Vector3();
  let centerDepth = -Infinity;
  source.traverse((child) => {
    if (!child.isMesh) return;
    const p = child.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      sample.fromBufferAttribute(p, i).applyMatrix4(child.matrixWorld);
      if (Math.abs(sample.x) <= extent.x * 0.18 && Math.abs(sample.y) <= extent.y * 0.15) centerDepth = Math.max(centerDepth, sample.z);
    }
  });
  bondingDepth.set(key, Number.isFinite(centerDepth) ? centerDepth : bounds.max.z);
}

const placed = [];
for (const [id, entry] of teeth) {
  const { tooth, center, size } = entry;
  const arch = Number(id[0]) <= 2 ? "upper" : "lower";
  const family = Number(id[1]) <= 2 ? "standard" : id[1] === "3" ? "canine" : Number(id[1]) <= 5 ? "premolar" : "molar";
  const gingival = new THREE.Vector3(0, arch === "upper" ? 1 : -1, 0);
  const landmark = frameManifest.get(id);
  const localZ = new THREE.Vector3(...landmark.facial).normalize().negate();
  const landmarkVertical = family === "molar" ? new THREE.Vector3(...landmark.long_axis).normalize().negate()
    : new THREE.Vector3(...landmark.long_axis).normalize();
  const landmarkLocalX = new THREE.Vector3().crossVectors(landmarkVertical, localZ).normalize();
  const measurementX = landmarkLocalX.clone();
  const crownGingival = new THREE.Vector3(...landmark.long_axis).normalize();   // manifest path overrides the PCA axis
  const vertical = family === "molar" ? crownGingival.clone().negate() : crownGingival;
  const localX = landmarkLocalX;
  const rightHand = family === "molar" ? localX.dot(new THREE.Vector3(...landmark.mesiodistal)) < 0
    : localX.dot(new THREE.Vector3(...landmark.mesiodistal)) >= 0;
  const sourceKey = family === "standard" ? "standard" : family + (rightHand ? "Right" : "Left");
  const source = library[sourceKey];
  const object = source.clone(true);
  const slotLocal = new THREE.Vector3(0, 0, -APPLIANCE_SLOT_Y[family]);
  const facialCentre = new THREE.Vector3(...landmark.facial_centre);
  let surface;
  if (family === "molar") {
    const support = new THREE.Vector3(...landmark.buccal_support);
    const facial = new THREE.Vector3(...landmark.facial).normalize();
    surface = facialCentre.addScaledVector(facial, support.clone().sub(facialCentre).dot(facial));
  } else {
    surface = projectLandmarkSurface(tooth, facialCentre, new THREE.Vector3(...landmark.facial), Math.max(size.length() * 2, 1));
    if (!surface) throw new Error(`surface projection failed for ${id}`);
  }
  const landmarkScale = scaleForLandmark(source, tooth, measurementX, family);
  const facial = new THREE.Vector3(...landmark.facial).normalize();
  const finalVisualScale = APPLIANCE_VISUAL_SCALE[arch][family];
  const padInset = (bondingDepth.get(sourceKey) - slotLocal.z) * landmarkScale * finalVisualScale;
  const slotPoint = surface.addScaledVector(facial, padInset);
  let world = new THREE.Matrix4().makeTranslation(slotPoint.x, slotPoint.y, slotPoint.z)
    .multiply(new THREE.Matrix4().makeBasis(localX, vertical, localZ))
    .multiply(new THREE.Matrix4().makeScale(landmarkScale, landmarkScale, landmarkScale))
    .multiply(new THREE.Matrix4().makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z));
  const visualScale = APPLIANCE_VISUAL_SCALE[arch][family];
  world = world.multiply(new THREE.Matrix4().makeTranslation(slotLocal.x, slotLocal.y, slotLocal.z))
    .multiply(new THREE.Matrix4().makeScale(visualScale, visualScale, visualScale))
    .multiply(new THREE.Matrix4().makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z));
  object.matrixAutoUpdate = false;
  object.matrix.copy(world);
  object.updateMatrixWorld(true);
  placed.push({ id, arch, family, sourceKey, object, world, slotWorld: slotLocal.clone().applyMatrix4(world) });
}

// ---- archwire (same ordering, curve and radius rule as the viewer's useFrame) ---------------
const wires = {};
for (const arch of ["upper", "lower"]) {
  const right = arch === "upper" ? "1" : "4";
  const rows = placed.filter((p) => p.arch === arch).sort((a, b) => {
    const ai = a.id[0] === right ? 8 - Number(a.id[1]) : 8 + Number(a.id[1]);
    const bi = b.id[0] === right ? 8 - Number(b.id[1]) : 8 + Number(b.id[1]);
    return ai - bi;
  });
  const points = rows.map((r) => r.slotWorld);
  const avgSpacing = points.slice(1).reduce((t, p, i) => t + p.distanceTo(points[i]), 0) / Math.max(1, points.length - 1);
  const radius = Math.max(0.002, Math.min(0.16, avgSpacing * 0.017));
  wires[arch] = { geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => p.clone()), false, "centripetal"),
    Math.max(40, points.length * 12), radius, 12, false), radius, order: rows.map((r) => r.id) };
}

// ---- minimal GLB writer (world-space positions + indices, one mesh per node) ---------------
function worldTriangles(object) {
  const pos = [], idx = [];
  object.traverse((child) => {
    if (!child.isMesh) return;
    const g = child.geometry.index ? child.geometry : child.geometry.toNonIndexed();
    const p = g.getAttribute("position");
    const base = pos.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(child.matrixWorld); pos.push(v.x, v.y, v.z); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  });
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
function writeGlb(path, items) {
  const chunks = []; let offset = 0;
  const json = { asset: { version: "2.0", generator: "BracketMotion D6D-3 appliance_placement.mjs" },
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
  for (const { name, pos, idx } of items) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
    const pb = Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), ib = Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: pb.length, target: 34962 }); chunks.push(pb); offset += pb.length;
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: ib.length, target: 34963 }); chunks.push(ib); offset += ib.length;
    const a = json.accessors.length;
    json.accessors.push({ bufferView: json.bufferViews.length - 2, componentType: 5126, count: pos.length / 3, type: "VEC3", min, max });
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5125, count: idx.length, type: "SCALAR" });
    json.meshes.push({ name, primitives: [{ attributes: { POSITION: a }, indices: a + 1 }] });
    json.nodes.push({ name, mesh: json.meshes.length - 1 }); json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  const bin = Buffer.concat(chunks); json.buffers.push({ byteLength: bin.length });
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const binP = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
  const header = Buffer.alloc(12); header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + js.length + 8 + binP.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binP.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  writeFileSync(path, Buffer.concat([header, jh, js, bh, binP]));
}

const report = { schema: "bracketmotion-d6d-3-appliance-placement-v1", case: caseId, three_revision: THREE.REVISION,
  clinical_viewer_sha256: sha(readFileSync(join(ROOT, "src/ClinicalViewer.tsx"))),
  case_glb_sha256: sha(caseBuf), frames_sha256: sha(readFileSync(framesPath)),
  appliance_sha256: Object.fromEntries(APPLIANCE_KEYS.map((k) => [k, sha(readFileSync(join(ROOT, "public/appliances", APPLIANCE_FILES[k])))])),
  appliances: {}, wires: {} };
for (const arch of ["upper", "lower"]) {
  const items = placed.filter((p) => p.arch === arch).map((p) => ({ name: `appliance_${p.id}_${p.sourceKey}`, ...worldTriangles(p.object) }));
  const w = wires[arch].geometry;
  items.push({ name: `archwire_${arch}`, pos: new Float32Array(w.getAttribute("position").array), idx: new Uint32Array(w.index.array) });
  writeGlb(join(outDir, `appliances-${arch}.glb`), items);
  report.wires[arch] = { radius: wires[arch].radius, order: wires[arch].order };
}
for (const p of placed) report.appliances[p.id] = { arch: p.arch, family: p.family, source: p.sourceKey,
  slot_world: p.slotWorld.toArray(), matrix_world: Array.from(p.world.elements) };
writeFileSync(join(outDir, "appliance-placement.json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ case: caseId, appliances: placed.length, wire_radius: { upper: wires.upper.radius, lower: wires.lower.radius } }));
