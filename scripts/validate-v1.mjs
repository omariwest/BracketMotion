import fs from "node:fs";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8")
  .replace(/\r\n/g, "\n")
  .replace(/\r/g, "\n");
const app = read("../src/App.tsx");
// What the panels used to repeat is said once, on the Clinical Disclaimer page.
const disclaimer = app.split("function ClinicalDisclaimerPage()")[1]?.split("function NotFoundPage()")[0] || "";
const caseSaving = read("../src/caseSaving.ts");
const css = read("../src/styles.css");
const dataLayer = read("../src/supabase.ts");
const ceph = read("../src/CephAnalysis.tsx");
const photoMatch = read("../src/photoMatch.ts");
const photoWorkspace = read("../src/PhotoMatchWorkspace.tsx");
const caseProgress = read("../src/caseProgress.ts");
const genericViewer = read("../src/ClinicalViewer.tsx");
const noSourceReview = photoWorkspace.split("if (!modelUrl) {")[1]?.split("const fitLabel =")[0] || "";
if (!genericViewer.includes("modelUrl: string;") || !genericViewer.includes("fetch(modelUrl") ||
    /MODEL_URL|modelUrl\s*(?:\|\||\?\?)|https?:\/\/[^"\s]+\.glb/i.test(genericViewer) ||
    !noSourceReview.includes("Patient 3D unavailable") || !noSourceReview.includes("current.previewUrl") ||
    /<ClinicalViewer|onApprovalChange|onPrepare|onStartReference|onFitChange/.test(noSourceReview)) {
  throw new Error("3D requires an explicit source. Missing geometry permits photo review only.");
}
const archwire = read("../src/archwire.ts");
const archwireSettings = read("../src/ArchwireSettings.tsx");
const viewerPopover = read("../src/ViewerPopover.tsx");
const oTies = read("../src/oTies.ts");
// D6G extended the D6F O-tie panel into one Ligatures control (git mv).
const ligatureSettings = read("../src/LigatureSettings.tsx");
const steelLigatures = read("../src/steelLigatures.ts");

// D6B: published appliance GLBs must be byte-identical to the frozen, founder-approved assets.
const approvedAppliances = [
  ["BracketMotion_Twin_Standard_D2R2.glb", "standard-twin/BracketMotion_Twin_Standard_D2R2.glb"],
  ["Canine_Right.glb", "canine/Canine_Right.glb"],
  ["Canine_Left.glb", "canine/Canine_Left.glb"],
  ["Premolar_Right.glb", "premolar/Premolar_Right.glb"],
  ["Premolar_Left.glb", "premolar/Premolar_Left.glb"],
  ["BracketMotion_D4B_Molar_Tube_Right.glb", "molar/BracketMotion_D4B_Molar_Tube_Right.glb"],
  ["BracketMotion_D4B_Molar_Tube_Left.glb", "molar/BracketMotion_D4B_Molar_Tube_Left.glb"],
];
for (const [served, frozen] of approvedAppliances) {
  const servedBytes = fs.readFileSync(new URL("../public/appliances/" + served, import.meta.url));
  const frozenBytes = fs.readFileSync(new URL("../frozen-assets/" + frozen, import.meta.url));
  if (!servedBytes.equals(frozenBytes)) {
    throw new Error("D6B validation failed: appliance is missing or differs from frozen source: " + served);
  }
}
for (const obsolete of ["function RoundedMetalBlock(", "function TwinBracketBody(", "function MolarBuccalTube("]) {
  if (genericViewer.includes(obsolete)) throw new Error("D6B validation failed: procedural appliance still exists.");
}
for (const required of ["toothRelative", "slotLocal", "slotRows", 'family === "molar"']) {
  if (!genericViewer.includes(required)) throw new Error("D6B validation failed: missing " + required);
}
// D6B-3: frozen appliance geometry must use the shared stainless presentation
// rather than the dark authored GLB materials, with a real key/fill/rim light setup.
for (const required of [
  'name: "BM_Stainless_Steel"',
  "child.material = applianceMaterial",
  "<ambientLight intensity={0.85}",
  "<directionalLight position={[0, 6, -7]} intensity={1.6}",
]) {
  if (!genericViewer.includes(required)) {
    throw new Error("D6B-3 validation failed: missing metallic rendering contract " + required);
  }
}

// D6C-1b: crown coverage is calibrated by arch and appliance family while
// scaling around the real slot/lumen anchor. Upper incisors/canine, premolars
// and molars remain frozen; only lower incisors and lower canine are increased.
for (const required of [
  "upper: { standard: 0.84, canine: 0.82, premolar: 0.76, molar: 0.86 }",
  "lower: { standard: 0.94, canine: 1.02, premolar: 0.76, molar: 0.86 }",
  "const visualScale = APPLIANCE_VISUAL_SCALE[arch][family]",
  ".makeTranslation(slotLocal.x, slotLocal.y, slotLocal.z)",
  ".makeScale(visualScale, visualScale, visualScale)",
  ".makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z)",
]) {
  if (!genericViewer.includes(required)) {
    throw new Error("D6C-1 validation failed: missing slot-anchored proportion calibration " + required);
  }
}

// D6C-P3: landmark placement is the only prepared-preview path. Generic
// models retain the conservative PCA fallback, but case-specific calibration
// must not remain in the production viewer.
for (const obsolete of [
  "APPROVED_CASE1_MATRICES",
  "CASE1_CANINE_ORIENTATION_CORRECTIONS",
  "case1Thirteen",
  "case1Sixteen",
  "blenderWorldToThree(",
]) {
  if (genericViewer.includes(obsolete)) {
    throw new Error("D6C-P3 validation failed: obsolete case-specific placement remains " + obsolete);
  }
}
for (const required of [
  "function crownFacialLongAxis(",
  "function projectLandmarkSurface(",
  "const landmarkLocalX = new Vector3().crossVectors(landmarkVertical, localZ).normalize();",
  "const finalVisualScale = APPLIANCE_VISUAL_SCALE[arch][family]",
  "onDiagnostic",
]) {
  if (!genericViewer.includes(required)) {
    throw new Error("D6C-P3 validation failed: missing landmark placement contract " + required);
  }
}
for (const rejected of [
  "const gingivalBand = new Vector3();",
  "const occlusalBand = new Vector3();",
  "const bandStart = size.y * 0.18;",
  "axis.addScaledVector(outward, -axis.dot(outward));",
]) {
  if (genericViewer.includes(rejected)) {
    throw new Error("D6C-2R1 validation failed: rejected D6C-2 band-axis logic remains " + rejected);
  }
}
if (genericViewer.includes("const distance = vertex.dot(localX);")) {
  throw new Error("D6C-2R1 validation failed: orientation must not alter D6C-1b width scaling.");
}

// D6B-4: the existing anchored wire must read as a smooth, restrained NiTi
// archwire rather than a dark generic tube. Routing/anchors remain unchanged.
// D6E moved the wire catalogue and centreline into src/archwire.ts; the
// approved finish, gauge and round tube are asserted there and exercised by
// scripts/test-archwire.mjs. BFP-1 replaced its single-point curve; see below.
for (const required of [
  'finish: { name: "BM_NiTi_Archwire", color: "#e2e6ea", metalness: 0.92, roughness: 0.1 }',
  "new TubeGeometry(curve, seats.length * ARCHWIRE_STEPS_PER_SPAN, section.radius, 12, false)",
  "return Math.max(0.002, Math.min(0.16, avgSpacing * 0.017));",
]) {
  if (!archwire.includes(required)) {
    throw new Error("D6B-4 validation failed: missing NiTi presentation contract " + required);
  }
}

// D6E: one wire, material and stable reference gauge per arch. The gauge is
// fixed at the original arrangement; live anchors only route the wire. A
// material change updates that arch's own uniforms; a rectangular section's
// roll follows the appliance slot axes and is part of the geometry key.
for (const [source, required] of [
  [genericViewer, "const wires = { upper: makeWire(), lower: makeWire() };"],
  [genericViewer, "new Mesh(new BufferGeometry(), new MeshStandardMaterial(ARCHWIRE_MATERIALS.niti.finish))"],
  [genericViewer, "restSlot: slotLocal.clone().applyMatrix4(world),"],
  [genericViewer, "wireReference[arch] = archwireReferenceRadius(appliances"],
  [genericViewer, ".sort(byArchSequence(arch)).map((item) => item.restSlot)"],
  [genericViewer, "archwireSection(spec.size, setup.wireReference[arch])"],
  [genericViewer, "const seats = ordered.map((item) => archwireSeat(item.family, item.model.matrix, section));"],
  [genericViewer, "const key = archwireGeometryKey(section, seats);"],
  [archwire, "axis: new Vector3().setFromMatrixColumn(matrix, 1).normalize(),"],
  [genericViewer, "if (setup.wireMaterials[arch].name !== finish.name) setup.wireMaterials[arch].setValues(finish);"],
  [genericViewer, "setup.wireMaterials[arch].dispose();"],
  [genericViewer, "<ArchwireSettings value={archwires} onChange={onArchwireChange} shown={shown}"],
  [archwire, '"016x022": { label: ".016 × .022", height: 0.016, depth: 0.022 }'],
  [archwire, '"019x025": { label: ".019 × .025", height: 0.019, depth: 0.025 }'],
  [archwire, 'export const DEFAULT_ARCHWIRE: ArchwireSpec = { material: "niti", size: "016" };'],
  [archwire, "if (axes[i].dot(axes[i - 1]) < 0) axes[i].negate();"],
  // D6F moved the radio group and popover behaviour into ViewerPopover.tsx,
  // shared with the O-tie control; the wire control must still use them.
  [viewerPopover, 'role="radiogroup"'],
  [archwireSettings, 'useViewerPopover, type Inspector } from "./ViewerPopover";'],
  [archwireSettings, "<Choice"],
  [archwireSettings, 'aria-haspopup="dialog"'],
  [disclaimer, "Wire sizes are nominal inches at an illustrative scale."],
  [app, "onArchwireChange={setArchwires}"],
  [app, 'import type { ArchwireSelection } from "./archwire";'],
]) {
  if (!source.includes(required)) throw new Error("D6E validation failed: missing archwire contract " + required);
}
for (const [failed, reason] of [
  [genericViewer.includes("avgSpacing") || genericViewer.includes("new TubeGeometry("),
    "the wire gauge must come from the rest reference, not live anchors"],
  [/makeWire\(\s*\w+\s*\)/.test(genericViewer), "wire materials must not be shared between arches"],
  [/from "\.\/archwire"/.test(app.replace('import type { ArchwireSelection } from "./archwire";', "")),
    "the main App bundle must stay free of three.js (type-only archwire import)"],
  [/\.envMap\b|envMap:|\.environment\b/.test(archwire), "wire finishes receive no environment"],
]) {
  if (failed) throw new Error("D6E validation failed: " + reason + ".");
}

// BFP-1: the wire's whole section is seated on the frozen slot's floor (or
// centred in the tube) and runs straight through every slot, for every tooth
// and case by one rule; ligatures, chains, springs and elastics read the same
// curve. scripts/test-archwire.mjs checks it against the frozen meshes.
for (const required of [
  'standard: { kind: "floor", z: -4.8, reach: 10.35 },',
  'canine: { kind: "floor", z: -4.8, reach: 9.4 },',
  'premolar: { kind: "floor", z: -4.608, reach: 9.45 },',
  'molar: { kind: "lumen", z: -6.8, reach: 18.75 },',
  "slot.z - ARCHWIRE_SEAT_GAP - halfDepth / scale",
  "export class ArchwireCurve extends Curve<Vector3>",
]) {
  if (!archwire.includes(required)) throw new Error("BFP-1 validation failed: missing seated archwire contract " + required);
}
for (const [failed, reason] of [
  [/CatmullRom/.test(archwire + genericViewer), "a curve through single points crosses rotated slots and cuts their metal"],
  [/["'][1-4][1-7]["']|caseId/.test(archwire), "the wire takes no tooth- or case-specific terms"],
]) {
  if (failed) throw new Error("BFP-1 validation failed: " + reason + ".");
}

// D6F: elastomeric O-ties on the 20 twin brackets only (never molar tubes),
// one session-local assignment per FDI, default none. Each tie takes its
// bracket's live matrix (scale applied once), is never picked, shows with the
// brackets layer, reads the same wire path whether or not the wire is shown,
// rebuilds only when its quantised wire crossing changes, and is disposed.
// Nothing may hide an intersection by transparency or render ordering.
// (Contracts D6G renamed or widened are carried in the D6G block below.)
for (const [source, required] of [
  [oTies, "return /^[1-4][1-5]$/.test(fdi);"],
  [oTies, "export const NO_LIGATURES: LigatureAssignments = Object.freeze({});"],
  [oTies, 'pearl: { label: "Pearl", finish: { name: "BM_OTie_Pearl"'],
  [genericViewer, 'if (family !== "molar") {'],
  [genericViewer, 'mesh.name = "BM_OTie_" + id;'],
  [genericViewer, "mesh.raycast = () => {};"],
  [genericViewer, 'const mirrored = sourceKey.endsWith("Left");'],
  [genericViewer, "tie.mesh.matrix.copy(item.model.matrix);"],
  [genericViewer, "tie.mesh.visible = brackets;"],
  [genericViewer, "if (geometryKey !== tie.key) {"],
  [genericViewer, "setup.tieMaterials.forEach((material) => material.dispose());"],
  [genericViewer, "ligatures = NO_LIGATURES"],
  [app, 'import type { LigatureAssignments } from "./oTies";'],
  [app, "useState<LigatureAssignments>({})"],
  [app, "onLigaturesChange={setLigatures}"],
]) {
  if (!source.includes(required)) throw new Error("D6F validation failed: missing O-tie contract " + required);
}
for (const [failed, reason] of [
  [/from "\.\/oTies"/.test(app.replace('import type { LigatureAssignments } from "./oTies";', "")),
    "the main App bundle must stay free of three.js (type-only oTies import)"],
  [/renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|\.envMap\b/.test(oTies + steelLigatures + genericViewer),
    "ligatures and appliances must not conceal intersections by render order, depth or transparency"],
  [!genericViewer.includes("O_TIE_COLOURS[ligature.colour].finish") || /applianceMaterial\.(color|setValues)/.test(genericViewer),
    "tie colours use their own materials; the approved steel and wire materials are unchanged"],
]) {
  if (failed) throw new Error("D6F validation failed: " + reason + ".");
}

// D6G: one conventional .010 stainless steel ligature style on the same 20
// twin brackets. One ligature per FDI (none, O-tie colour or steel), set by
// scope in one Ligatures control; replacing never stacks. Steel follows the
// bracket's live matrix like the O-tie, crosses the wire facially through the
// same live crossing, takes a gauge fixed per arch (independent of the wire
// selected), uses its own satin material, and rebuilds only when its type or
// crossing changes.
for (const [source, required] of [
  [oTies, 'export type Ligature = { type: "o-tie"; colour: OTieColour } | { type: "steel" };'],
  [oTies, "export function setLigatures("],
  [oTies, "export function ligatureSummary("],
  [steelLigatures, "export const STEEL_LIGATURE_INCHES = 0.010;"],
  [steelLigatures, "return (archwireReferenceRadius * STEEL_LIGATURE_INCHES) / REFERENCE_DIAMETER;"],
  [steelLigatures, 'name: "BM_Steel_Ligature"'],
  [genericViewer, "findOTieWireCrossings(curve, index, ordered.length, toLocal, planes)"],
  [genericViewer, "if (tie.key && tie.type === ligature.type && tie.pathKey === key && tie.pose.equals(item.model.matrix)) return;"],
  [genericViewer, "upper: steelLigatureRadius(wireReference.upper),"],
  [genericViewer, "buildSteelLigatureGeometry(tie.family, tie.steelMirrored, radius, crossings)"],
  [genericViewer, "<LigatureSettings value={ligatures} onChange={onLigaturesChange}"],
  [ligatureSettings, 'role="dialog" aria-label="Ligature settings"'],
  [ligatureSettings, "has a molar tube: no ligature."],
  [ligatureSettings, "setLigatures(value, teeth, STEEL_LIGATURE)"],
  [ligatureSettings, "setLigatures(value, teeth, null)"],
  [disclaimer, "Ligatures, chains, springs and elastics imply no force, activation, wear or outcome."],
]) {
  if (!source.includes(required)) throw new Error("D6G validation failed: missing steel ligature contract " + required);
}
for (const [failed, reason] of [
  [fs.existsSync(new URL("../src/OTieSettings.tsx", import.meta.url)), "one Ligatures control, not a second O-tie panel"],
  [/archwireFinish|BM_Stainless_Steel|applianceMaterial/.test(steelLigatures),
    "the steel ligature has its own material, separate from brackets and archwires"],
  [/archwires?\[|ArchwireSize|archwireSection/.test(steelLigatures.replace(/import[^;]+;/g, "")),
    "the ligature gauge is fixed per arch, never taken from the wire size selected"],
]) {
  if (failed) throw new Error("D6G validation failed: " + reason + ".");
}

// D6H: one continuous short-link elastomeric power chain per arch, over every
// twin bracket between two chosen teeth (never a molar tube, never across an
// absent bracket), session-local and off by default. It covers the stored
// ligatures without changing them, uses the O-tie colour materials, follows
// the live brackets and wire, is never picked, and rebuilds only when its
// span, the wire path or a chained bracket's pose changes.
const powerChains = read("../src/powerChains.ts");
const powerChainSettings = read("../src/PowerChainSettings.tsx");
for (const [source, required] of [
  [powerChains, "export const NO_POWER_CHAINS: PowerChainAssignments = Object.freeze({});"],
  [powerChains, "if (!ligatureEligible(fdi)) return null;"],
  [powerChains, "a chain cannot bridge it."],
  [powerChains, "export function visibleLigatures("],
  [powerChains, "export function buildPowerChainGeometry("],
  [genericViewer, "powerChains = NO_POWER_CHAINS"],
  [genericViewer, "visibleLigatures(ligatures, chainLayout.covered)"],
  [genericViewer, 'mesh.name = "BM_PowerChain_" + arch;'],
  [genericViewer, "chainMesh.visible = brackets;"],
  [genericViewer, 'chainMesh.material = tieMaterial({ type: "o-tie", colour: chain.colour });'],
  [genericViewer, "links.every((item, i) => build.poses[i].equals(item.model.matrix))) continue;"],
  [genericViewer, "<PowerChainSettings value={powerChains} onChange={onPowerChainsChange}"],
  [app, 'import type { PowerChainAssignments } from "./powerChains";'],
  [app, "useState<PowerChainAssignments>({})"],
  [powerChainSettings, 'role="dialog" aria-label="Power chain settings"'],
  [disclaimer, "Ligatures, chains, springs and elastics imply no force, activation, wear or outcome."],
  [ligatureSettings, "under the power chain"],
]) {
  if (!source.includes(required)) throw new Error("D6H validation failed: missing power chain contract " + required);
}
for (const [failed, reason] of [
  [/from "\.\/powerChains"/.test(app.replace('import type { PowerChainAssignments } from "./powerChains";', "")),
    "the main App bundle must stay free of three.js (type-only powerChains import)"],
  [/renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|\.envMap\b/.test(powerChains),
    "the power chain must not conceal intersections by render order, depth or transparency"],
  [/localStorage|sessionStorage|indexedDB/.test(powerChains + powerChainSettings),
    "power chains are session-local, never persisted"],
  [/force\s*[:=]|activation\s*[:=]|\bnewtons?\b|\bgrams?\b/i.test(powerChains.replace(/\/\/.*$/gm, "")),
    "no force or activation is computed"],
]) {
  if (failed) throw new Error("D6H validation failed: " + reason + ".");
}

// D6I: at most one illustrative open-coil spring per arch, between two
// neighbouring twin brackets, session-local and off by default. It is a
// continuous metallic helix around the live wire, seated against the facing
// attachments, never sharing an interval with a power chain (refused in both
// panels), never picked, hidden with its brackets or wire, and rebuilt only
// when its pair, the wire path, the attachments shown or a bracket pose change.
const coilSprings = read("../src/coilSprings.ts");
const coilSpringSettings = read("../src/CoilSpringSettings.tsx");
for (const [source, required] of [
  [coilSprings, "export const NO_COIL_SPRINGS: CoilSpringAssignments = Object.freeze({});"],
  [coilSprings, "a spring needs its own interval."],
  [coilSprings, "a chain cannot run over it."],
  [coilSprings, "export function planCoilSpring("],
  [coilSprings, "export function buildCoilSpringGeometry("],
  [coilSprings, 'name: "BM_Open_Coil_Spring"'],
  [genericViewer, "coilSprings = NO_COIL_SPRINGS"],
  [genericViewer, 'mesh.name = "BM_CoilSpring_" + arch;'],
  [genericViewer, "new MeshStandardMaterial(COIL_SPRING_FINISH)"],
  [genericViewer, 'setup.coils[arch].visible = brackets && archwire && fitState === "fits";'],
  [genericViewer, "build.poses[1].equals(ends[1].model.matrix)) return build.fit;"],
  [genericViewer, "<CoilSpringSettings value={coilSprings} onChange={onCoilSpringsChange}"],
  [app, 'import type { CoilSpringAssignments } from "./coilSprings";'],
  [app, "useState<CoilSpringAssignments>({})"],
  [coilSpringSettings, 'role="dialog" aria-label="Coil spring settings"'],
  [disclaimer, "Ligatures, chains, springs and elastics imply no force, activation, wear or outcome."],
  [powerChainSettings, "chainSpringConflict("],
]) {
  if (!source.includes(required)) throw new Error("D6I validation failed: missing open-coil spring contract " + required);
}
for (const [failed, reason] of [
  [/from "\.\/coilSprings"/.test(app.replace('import type { CoilSpringAssignments } from "./coilSprings";', "")),
    "the main App bundle must stay free of three.js (type-only coilSprings import)"],
  [/renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|\.envMap\b/.test(coilSprings),
    "the spring must not conceal intersections by render order, depth or transparency"],
  [/localStorage|sessionStorage|indexedDB/.test(coilSprings + coilSpringSettings),
    "coil springs are session-local, never persisted"],
  [/force\s*[:=]|activation\s*[:=]|\bnewtons?\b|\bgrams?\b/i.test(coilSprings.replace(/\/\/.*$/gm, "")),
    "no force or activation is computed"],
]) {
  if (failed) throw new Error("D6I validation failed: " + reason + ".");
}

// D6J: at most one illustrative interarch elastic per patient side between the
// real canine and first-molar hooks, session-local and off by default. One
// closed rubber loop, never picked, hidden with its brackets or either arch,
// and rebuilt only when its configuration or what it lies over changes. Where
// it cannot be shown credibly the choice is kept and explained.
const interarchElastics = read("../src/interarchElastics.ts");
const elasticSettings = read("../src/ElasticSettings.tsx");
for (const [source, required] of [
  [interarchElastics, "export const NO_INTERARCH_ELASTICS: InterarchElasticAssignments = Object.freeze({});"],
  [interarchElastics, 'right: { class2: { canine: "13", molar: "46" }, class3: { canine: "43", molar: "16" } },'],
  [interarchElastics, 'left: { class2: { canine: "23", molar: "36" }, class3: { canine: "33", molar: "26" } },'],
  [interarchElastics, "export function planInterarchElastic("],
  [interarchElastics, "export function buildInterarchElasticGeometry("],
  [interarchElastics, 'name: "BM_Interarch_Elastic"'],
  [genericViewer, "elastics = NO_INTERARCH_ELASTICS"],
  [genericViewer, 'mesh.name = "BM_InterarchElastic_" + side;'],
  [genericViewer, "new MeshStandardMaterial(INTERARCH_ELASTIC_FINISH)"],
  [genericViewer, 'setup.elastics[side].visible = brackets && state === "fits";'],
  [genericViewer, "nearby.every((item, i) => build.poses[i].equals(world(item)))) return build.fit;"],
  [genericViewer, "<ElasticSettings value={elastics} onChange={onElasticsChange}"],
  [app, 'import type { InterarchElasticAssignments } from "./interarchElastics";'],
  [app, "useState<InterarchElasticAssignments>({})"],
  [elasticSettings, 'role="dialog" aria-label="Interarch elastic settings"'],
  [disclaimer, "Ligatures, chains, springs and elastics imply no force, activation, wear or outcome."],
]) {
  if (!source.includes(required)) throw new Error("D6J validation failed: missing interarch elastic contract " + required);
}
for (const [failed, reason] of [
  [/from "\.\/interarchElastics"/.test(app.replace('import type { InterarchElasticAssignments } from "./interarchElastics";', "")),
    "the main App bundle must stay free of three.js (type-only interarchElastics import)"],
  [/renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|\.envMap\b/.test(interarchElastics),
    "an elastic must not conceal intersections by render order, depth or transparency"],
  [/localStorage|sessionStorage|indexedDB/.test(interarchElastics + elasticSettings),
    "elastics are session-local, never persisted"],
  [/force\s*[:=]|activation\s*[:=]|\bnewtons?\b|\bgrams?\b|\bounces?\b/i.test(interarchElastics.replace(/\/\/.*$/gm, "")),
    "no elastic force or activation is computed"],
  // D6K: a chain or spring mesh is remade by any edit in its arch.
  [/setup\.(chains|coils)\[arch\]\.geometry\.id/.test(genericViewer),
    "editing one side must not plan the other side's elastic again"],
]) {
  if (failed) throw new Error("D6J validation failed: " + reason + ".");
}

// BFP-3: the appliance preview is white, fits its presets to the free area
// without overriding the clinician's own camera, says when a choice is kept but
// not on show, and can be tried again after an interrupted load. The app's own
// photo workspace keeps its background and framing.
const viewerStatus = read("../src/viewerStatus.ts");
for (const [source, required] of [
  [genericViewer, '<color attach="background" args={["#ffffff"]} />'],
  [genericViewer, "toolbar={naturalAppearance ? toolbarRef : null}"],
  [genericViewer, "still && !transformRef.current?.dragging"],
  [genericViewer, "loadFrozenAppliances(attempt > 0)"],
  [genericViewer, 'assets === "failed"'],
  [genericViewer, "window.setTimeout(() => setSlow(true), SLOW_LOAD_MS)"],
  [app, "<ViewerLoadBoundary>"],
  [app, 'className="clinical-app is-preview"'],
  [viewerStatus, "brackets are hidden"],
  [archwireSettings, "outOfView(shown,"],
  [ligatureSettings, "outOfView(shown,"],
  [powerChainSettings, "outOfView(shown,"],
  [coilSpringSettings, "outOfView(shown,"],
  [elasticSettings, "outOfView(shown,"],
  [css, ".clinical-viewer--preview .clinical-viewer__toolbar button {"],
]) {
  if (!source.includes(required)) throw new Error("BFP-3 validation failed: missing viewer contract " + required);
}

// V1-01: the bite-raiser preview is the clinician's choice and never the
// starting state. One illustrative opening, the same for every case, turns the
// whole lower arch (crowns, gums and all it carries) as one body together with
// a composite pad on each lower first molar. The check is independent of what
// is in view, and nothing is diagnosed, prescribed, persisted or sent.
const biteRaisers = read("../src/biteRaisers.ts");
const biteSettings = read("../src/BiteSettings.tsx");
for (const [source, required] of [
  [biteRaisers, "export const BITE_OPENING = { degrees: 2, back: 1.8, up: 0.85 } as const;"],
  [biteRaisers, 'export const RAISER_TEETH = ["36", "46"] as const;'],
  [biteRaisers, 'name: "BM_Bite_Raiser_Composite"'],
  [genericViewer, "const base = tooth.userData.bmBase as StoredTransform | undefined;"],
  [genericViewer, "for (const part of [jaw, lowerTissue, setup.lower]) {"],
  [genericViewer, "setup.raisers[fdi].visible = Boolean(opening && molar?.tooth.visible);"],
  [genericViewer, "part.updateMatrixWorld(true);"],
  [genericViewer, "if (pad) obstacles.push({ points: pad.array, matrix: opening });"],
  [genericViewer, "const locked = readOnly || biteOpen;"],
  [genericViewer, "<BiteSettings value={bite} onChange={onBiteChange}"],
  [app, 'import type { Bite } from "./biteRaisers";'],
  [app, 'useState<Bite>("original")'],
  [biteSettings, 'role="dialog" aria-label="Bite settings"'],
  [biteSettings, "Within one arch · opening does not change this"],
  [biteSettings, "Check the bite against the records."],
  [biteSettings, "Bite-raiser preview"],
  [disclaimer, "It is not a prescribed height, and what is clear depends on that axis."],
  [disclaimer, "Contacts and overlaps are findings of the model, not of the patient"],
]) {
  if (!source.includes(required)) throw new Error("V1-01 validation failed: missing bite-raiser contract " + required);
}
for (const [failed, reason] of [
  [/from "\.\/biteRaisers"/.test(app.replace('import type { Bite } from "./biteRaisers";', "")),
    "the main App bundle must stay free of three.js (type-only biteRaisers import)"],
  [/renderOrder|depthTest|depthWrite|transparent|transmission|polygonOffset|\.envMap\b/.test(biteRaisers),
    "a pad must not conceal intersections by render order, depth or transparency"],
  [/localStorage|sessionStorage|indexedDB|fetch\(/.test(biteRaisers + biteSettings),
    "the bite is session-local, never persisted or sent"],
  [/setBite\("raised"\)|onBiteChange\?*\.*\("raised"\)/.test(app + genericViewer),
    "only the clinician opens the bite"],
]) {
  if (failed) throw new Error("V1-01 validation failed: " + reason + ".");
}
// V1-02: what cannot be drawn as the teeth stand cannot be applied, and says
// why. The answer is found from the geometry, in the browser, and is no advice:
// no wire is refused, no tooth or case is named, and no finding opens the bite.
for (const [source, required] of [
  [biteRaisers, "export const CROWN_LIMIT = 0.1;"],
  [viewerStatus, "export const canApply = (found: Availability | null) => Boolean(found && !found.checking && found.state !== \"unavailable\");"],
  [viewerStatus, "Opening the bite does not change this."],
  [genericViewer, "const clear = spring && spanClear(setup.spans.get(coilSpringFitKey(arch, spring))?.finding);"],
  [viewerPopover, "aria-disabled={option.disabled || undefined}"],
  [viewerPopover, "aria-label={`Inspect tooth ${fdi}`}"],
  [coilSpringSettings, "disabled={!check.ok || unchanged || !canApply(found)}"],
  [powerChainSettings, "disabled={!proposed || unchanged || !canApply(found)}"],
  [elasticSettings, "disabled: elastic !== chosen && !canApply(option),"],
  [biteSettings, "attachment conflicts"],
]) {
  if (!source.includes(required)) throw new Error("V1-02 validation failed: missing availability contract " + required);
}
if (/disabled/.test(archwireSettings)) throw new Error("V1-02 validation failed: every wire size and material stays available.");
if (/localStorage|sessionStorage|indexedDB|fetch\(|recommend|suitab|contraindicat/i.test(
  viewerStatus.replace("nothing about suitability", "") + viewerPopover)) {
  throw new Error("V1-02 validation failed: availability is a local finding, never stored, sent or advice.");
}
// V1-04: the workspace moves a tooth only by a named step or a handle that was
// asked for, keeps nothing until Keep, states no distance, and hides an
// appliance for a comparison without changing the choice.
const toothAdjust = read("../src/toothAdjust.ts");
const toothInspector = read("../src/ToothInspector.tsx");
const viewerFindings = read("../src/viewerFindings.ts");
const viewerMotion = read("../src/viewerMotion.ts");
const viewerFraming = read("../src/viewerFraming.ts");
for (const [source, required] of [
  [genericViewer, "handles={!naturalAppearance || handles}"],
  [genericViewer, "if (selected?.visible && !readOnly && handles) transform.attach(selected);"],
  [genericViewer, "if (preview && (preview.fdi !== selectedToothFdi || locked)) cancelPreview();"],
  [genericViewer, "if (preview) return;"],
  [genericViewer, "if (heldHandle.current) return;"],
  [genericViewer, "if (hidden.includes(\"spring\")) setup.coils[arch].visible = false;"],
  [genericViewer, "fly(saved, FLIGHT_MS, { done: () => {"],
  // Movement on the screen never reaches a finding: everything is worked out for
  // the bite and the free area that were chosen.
  [genericViewer, "swingOn(state.swing, target, performance.now(), prefersStill())"],
  [genericViewer, "matrix: crownWorld(item) }"],
  [genericViewer, "'[role=\"dialog\"]:not([data-leaving])'"],
  [viewerMotion, 'matchMedia("(prefers-reduced-motion: reduce)")'],
  [viewerFraming, "centred(model.left, model.right, area.left, area.right)"],
  [biteSettings, "A tooth you moved is part of it."],
  [genericViewer, "if (state.done || state.job) biteReport.current?.(null);"],
  [toothAdjust, "export const CLEAR_WITHIN = (35 * Math.PI) / 180;"],
  [toothInspector, "One step: 2% of the crown width"],
  [disclaimer, "Tooth steps are proportions of the model, not measured distances, and imply no root movement."],
  // Counts belong to the bite chosen and wait for the lower arch to arrive.
  [genericViewer, "const biteMoving = restingBite !== inspector.bite;"],
  [biteSettings, "aria-busy={moving}"],
  [css, `.clinical-viewer__bite-findings[aria-busy="true"] {\n  visibility: hidden;`],
  [genericViewer, "Photo-guided approximation · clinician review required"],
  [toothInspector, "Advanced · 3D handles"],
  [biteSettings, "Attachment conflicts"],
  [biteSettings, "Neighbouring crowns overlapping"],
  [biteSettings, "Upper and lower crowns overlapping"],
  [biteSettings, "None found between brackets or tubes and opposing teeth."],
]) {
  if (!source.includes(required)) throw new Error("V1-04 validation failed: missing workspace contract " + required);
}
if (/localStorage|sessionStorage|indexedDB|fetch\(|\bmm\b|millimet|recommend|suitab/i.test(toothAdjust + toothInspector + viewerFindings)) {
  throw new Error("V1-04 validation failed: a movement is an unmeasured local illustration, never stored, sent or advised.");
}
if (/["'][1-4][1-7]["']/.test(toothAdjust + toothInspector + viewerFindings)) {
  throw new Error("V1-04 validation failed: directions and findings come from the case, never from a named tooth.");
}
// V1-05: the assistant is one more hand on the viewer's own controls. It loads
// with the prepared viewer only, keeps and sends nothing, turns words into typed
// operations and never into code, and applies an appliance only on Approve.
const assistant = Object.fromEntries(["ViewerAssistant.tsx", "assistantLanguage.ts", "assistantWords.ts", "assistantGuess.ts", "assistantActions.ts", "assistantUndo.ts", "bubblePlacement.ts"]
  .map((name) => [name, read(`../src/${name}`)]));
for (const [source, required] of [
  [genericViewer, 'const ViewerAssistant = import.meta.env.DEV || import.meta.env.VITE_BM_RESEARCH_PREVIEW === "1"'],
  [genericViewer, 'lazy(() => import("./ViewerAssistant").catch(() => ({ default: () => null })))'],
  [assistant["assistantActions.ts"], "if (!scene.current || scene.resting !== scene.bite) return false;"],
  [assistant["assistantActions.ts"], "ready: !checking && all.every(({ found }) => canApply(found)),"],
  [assistant["assistantActions.ts"], "That is a treatment decision, and it is yours."],
  [assistant["ViewerAssistant.tsx"], "Preview, not applied"],
]) {
  if (!source.includes(required)) throw new Error("V1-05 validation failed: missing assistant contract " + required);
}
const assistantSource = Object.values(assistant).join("\n");
if (/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:|\beval\(|new Function|innerHTML|supabase|import\.meta\.env|console\./i.test(assistantSource)) {
  throw new Error("V1-05 validation failed: a request stays in the viewer and is never stored, sent or run.");
}
if (/["'](?:[1-4][1-8]|case\s?\d)["']/i.test(assistantSource)) {
  throw new Error("V1-05 validation failed: answers come from the model on show, never from a named tooth or case.");
}
if (/ViewerAssistant|assistantLanguage/.test(app)) throw new Error("V1-05 validation failed: only the prepared viewer loads the assistant.");
// D6D-4: stationary research gingiva is bound to the loaded crowns and frame
// manifest, added unchanged in the common frame, hidden when its arch leaves
// the rest pose, never pickable when hidden and never recentred like a tooth.
const researchGingiva = read("../src/researchGingiva.ts");
for (const [source, required] of [
  [genericViewer, "gingivaBindingProblem(mesh.userData, { ...binding, arch })"],
  [genericViewer, "frameSha256: await manifestDigests(manifestText)"],
  [genericViewer, "mesh.matrixWorld.equals(new Matrix4())"],
  [genericViewer, "archesAtRest(photoFit.offsets, photoFit.absent)"],
  [genericViewer, "object.raycast = isReferenceGingiva(object) ? () => {} : raycastWhenShown;"],
  [researchGingiva, 'bm_clinical_approval !== false'],
  [app, "gingiva={gingiva}"],
  [app, "isolateArchViews"],
]) {
  if (!source.includes(required)) throw new Error("D6D-4 validation failed: missing stationary gingiva contract " + required);
}
if (/gingiva[^\n]*\.(?:translate|scale|position\.(?:set|add)|applyMatrix4)\(/i.test(genericViewer)) {
  throw new Error("D6D-4 validation failed: stationary gingiva must not be repositioned in the viewer.");
}

// D6D-5: prepared research crowns render as dielectric enamel with smooth
// normals on the viewer copy; tooth selection only tints, and the inspection
// environment never reaches the approved steel or NiTi finishes.
const enamelBlock = genericViewer.split("const NATURAL_ENAMEL = {")[1]?.split("} as const;")[0] || "";
const selectionBlock = genericViewer.split("function SceneModel(")[1]?.split("return (")[0] || "";
for (const [source, required] of [
  [genericViewer, "object.material = new MeshStandardMaterial(NATURAL_ENAMEL);"],
  [genericViewer, "object.geometry.computeVertexNormals();"],
  [genericViewer, "function InspectionLighting("],
  [genericViewer, "{!naturalAppearance && <StudioLighting />}"],
  [enamelBlock, "metalness: 0,"],
  [app, "naturalAppearance"],
]) {
  if (!source.includes(required)) throw new Error("D6D-5 validation failed: missing natural material contract " + required);
}
if (selectionBlock.includes(".roughness =") || selectionBlock.includes("needsUpdate") ||
    /scene\.environment\s*=/.test(genericViewer) || /\.envMap\b/.test(genericViewer)) {
  throw new Error("D6D-5 validation failed: selection must not rewrite the finish and appliances must not receive the environment.");
}

// D6B: wire segments must follow the FDI arch, even when teeth are crowded or edited.
if (genericViewer.includes("a.pos.x - b.pos.x") ||
    !genericViewer.includes("const rightQuadrant = arch === \"upper\" ? \"1\" : \"4\";") ||
    !genericViewer.includes("return aIndex - bIndex;")) {
  throw new Error("D6B validation failed: wire must follow anatomical FDI ordering.");
}
// D6B-2: the provisional appliance must use real crown geometry and its
// bonding-center depth. Reject the old rotation-inflated AABB and rim seats.
for (const required of [
  "const towardDistal = distal && mesial",
  "const outward = new Vector3(towardDistal.z, 0, -towardDistal.x);",
  'const positions = tooth.geometry.getAttribute("position");',
  "const mdWidth = far - near;",
  "bondingDepth.get(sourceKey)!",
  "const slotPoint = surface.addScaledVector(outward, padInset);",
]) {
  if (!genericViewer.includes(required)) {
    throw new Error("D6B-2 validation failed: missing crown-relative placement: " + required);
  }
}
for (const obsolete of [
  "Math.abs(localX.x) * size.x + Math.abs(localX.z) * size.z",
  "(new Box3().setFromObject(source).max.z - slotLocal.z)",
  "padInset + mdWidth * 0.01",
]) {
  if (genericViewer.includes(obsolete)) {
    throw new Error("D6B-2 validation failed: old provisional placement remains: " + obsolete);
  }
}


const cephWorker = read("../src/cephInference.worker.ts");
const cephGeometry = read("../src/cephGeometry.ts");
const clinicalAI = read("../supabase/functions/bracketmotion-clinical-reasoning/index.ts");
const index = read("../index.html");
const manifest = JSON.parse(read("../public/manifest.webmanifest"));
const serviceWorker = read("../public/sw.js");
const finalBrandMark = read("../public/icons/bracketmotion-icon.svg");

function requireText(source, token, label) {
  if (!source.includes(token)) {
    throw new Error(`V1 validation failed: ${label} is missing (${token}).`);
  }
}

const clinicalRecordInputs = [
  "Patient label / case ID",
  "Patient and clinical history",
  "Chief complaint / treatment goal",
  "Medical history",
  "Dental / orthodontic history",
  "Allergies / habits / clinical notes",
  "Five intraoral photographs",
  "Facial photographs",
  "Radiographic records",
];
clinicalRecordInputs.forEach((token) => requireText(app, token, "clinical records input"));
if (app.includes("Additional clinical records") || app.includes("RecordStatus") || app.includes('"Local Case"')) {
  throw new Error("V1 validation failed: obsolete clinical record checklist or demo label remains.");
}
[
  'chiefComplaint: "Improve my smile."',
  'medicalHistory: "Not provided"',
  'dentalHistory: "Not provided"',
  'notes: "Not provided"',
  'placeholder="Patient name or case ID"',
].forEach((token) => requireText(app, token, "neutral new-case defaults"));

const recordPage = app.split("function CaseRecordsView(")[1]?.split("function FindingsView(")[0] || "";
const diagnosisPage = app.split("function FindingsView(")[1]?.split("type TreatmentPlanState")[0] || "";
const recordCards = ["case-details-title", "intraoral-photos-title", "facial-photos-title", "radiographs-title"];
const cardPositions = recordCards.map((id) => recordPage.indexOf(`aria-labelledby="${id}"`));
if (cardPositions.some((position) => position < 0) ||
    cardPositions.some((position, index) => index > 0 && position <= cardPositions[index - 1]) ||
    recordPage.includes('className="case-content-column"')) {
  throw new Error("V1 validation failed: Clinical Records grid must preserve natural mobile reading order.");
}
const rightColumn = diagnosisPage.lastIndexOf('className="case-content-column"');
const facial = diagnosisPage.indexOf('aria-labelledby="facial-title"');
const cephSection = diagnosisPage.indexOf('aria-labelledby="ceph-title"');
if (rightColumn < 0 || facial <= rightColumn || cephSection <= facial) {
  throw new Error("V1 validation failed: Diagnosis facial and cephalometry sections must keep their layout order.");
}
for (const removed of [
  'aria-labelledby="scope-screen-title"',
  'onScopeIssue',
  'ceph-tracing__clinical-fields',
  'Primary unsupported treatment need',
]) {
  if (diagnosisPage.includes(removed)) {
    throw new Error(`V1 validation failed: removed clinical UI returned (${removed}).`);
  }
}
for (const selector of [
  ".case-workflow-page__header {", ".case-section {",
  ".ai-review-card {", ".plan-blocked-card {", ".plan-strategy-grid {",
  ".plan-approval-panel {",
]) {
  // Match an actual top-level selector, not an earlier nested rule that ends in the same name.
  const start = css.indexOf("\n" + selector);
  const end = start < 0 ? -1 : css.indexOf("}", start);
  if (start < 0 || end < 0 || !css.slice(start, end).includes("width: min(1280px, 100%);")) {
    throw new Error(`V1 validation failed: workflow width is inconsistent (${selector}).`);
  }
}
if (!css.includes(".ceph-tracing__viewer {\n  display: grid;\n  grid-template-rows: minmax(0, 1fr);") ||
    !css.includes(".ceph-tracing__svg {\n  display: block;\n  width: 100%;\n  min-width: 0;\n  height: 100%;\n  min-height: 0;")) {
  throw new Error("V1 validation failed: cephalogram SVG must fit the bounded viewer without clipping.");
}
if (!css.includes("height: clamp(340px, calc(100dvh - 210px), 730px);") ||
    css.includes(".ceph-tracing__progress") ||
    ceph.includes('className="ceph-tracing__progress"') ||
    !ceph.includes('sessionActive ? () => void run() : onSignIn') ||
    !ceph.includes('busy ? progress || "Checking image…"') ||
    !ceph.includes('<span aria-live="polite">') || ceph.includes('<span role="status" aria-live="polite">') ||
    !ceph.includes('preserveAspectRatio="xMidYMid meet"') ||
    !cephWorker.includes('text: "Preparing analysis…"') ||
    !cephWorker.includes('text: "Finding landmarks…"') ||
    !cephWorker.includes('text: "Finishing tracing…"')) {
  throw new Error("V1 validation failed: cephalometric viewer size or inline progress has regressed.");
}
// R3: Only a high-confidence lateral-view classification may unlock local CephViT.
if (!app.includes('mode: "ceph_modality_check"') ||
    !app.includes("cephTrace.modalityVerified === true") ||
    !ceph.includes('const view = await onCheckModality(photo.file);') ||
    !ceph.includes('if (view !== "lateral_cephalogram")') ||
    !ceph.includes("modalityVerified: true") ||
    !ceph.includes("sessionActive ? () => void run() : onSignIn") ||
    !cephGeometry.includes("modalityVerified: boolean;") ||
    !clinicalAI.includes('body?.mode === "ceph_modality_check"') ||
    !clinicalAI.includes('responseJsonSchema: cephModalitySchema') ||
    !clinicalAI.includes('generated?.confidence !== "high"') ||
    !clinicalAI.includes('if (input.mode === "ceph_modality_check") {') ||
    ceph.indexOf('if (view !== "lateral_cephalogram")') >= ceph.indexOf('const worker = new Worker(') ||
    clinicalAI.indexOf("console.info(\"BM_STAGE auth_ok\");") >= clinicalAI.indexOf("const rawBody = await req.text();")) {
  throw new Error("V1 validation failed: panoramic/unknown radiographs must be rejected before CephViT.");
}

// R4: AI may flag image-grounded key-point concerns but cannot mutate geometry.
if (!app.includes('mode: "ceph_landmark_review"') ||
    !app.includes('ctx.strokeText(landmark') ||
    !app.includes('onReviewLandmarks={reviewCephLandmarks}') ||
    !ceph.includes('aiReview = await onReviewLandmarks(photo.file, points, width, height);') ||
    !ceph.includes('if (request !== runRef.current) return;') ||
    !ceph.includes('aiReview: { assessment: "stale", flags: [] }') ||
    !ceph.includes('ceph-tracing__quality-flags') ||
    !ceph.includes('Clinician approved') ||
    !ceph.includes('onClick={() => void recheckLandmarks()}') ||
    !cephGeometry.includes('export type CephQualityReview = {') ||
    !css.includes('.ceph-tracing__results-heading {') ||
    !css.includes('.ceph-tracing__quality {') ||
    !clinicalAI.includes('responseJsonSchema: cephLandmarkReviewSchema') ||
    !clinicalAI.includes('geometry_write_access: false') ||
    !clinicalAI.includes('if (input.mode === "ceph_landmark_review") {') ||
    !clinicalAI.includes('const assessment = flags.length > 0 ? "review_required"')) {
  throw new Error("V1 validation failed: R4 non-mutating image-based landmark review is incomplete.");
}
const cephResultHandler = ceph.split('worker.onmessage = async')[1]?.split('worker.onerror =')[0] || "";
if (!cephResultHandler.includes('setProgress("Reviewing landmark positions…");') ||
    cephResultHandler.indexOf('setProgress("Reviewing landmark positions…");') >= cephResultHandler.indexOf('onTraceChange({') ||
    cephResultHandler.includes('points: aiReview') ||
    !ceph.includes('if (!current || busy) return;')) {
  throw new Error("V1 validation failed: R4 landmark review must complete before display and cannot replace model points.");
}

// Founder review follow-up: full-box loading shimmer, explicit keyboard point focus,
// contextual empty plan state, and no raw Proffit source tokens in AI prose.
if (!ceph.includes('ceph-tracing__empty-result${busy ? " is-loading" : ""}') ||
    !ceph.includes('aria-busy={busy}') ||
    !ceph.includes('event.currentTarget.focus();') ||
    !ceph.includes('keyboard arrow keys for fine adjustment') ||
    !css.includes('.ceph-tracing__empty-result.is-loading {') ||
    !css.includes('animation: clinical-action-shimmer 1.5s ease-in-out infinite;') ||
    !app.includes('case-section plan-options-empty') ||
    !app.includes('cleanAiSourceMarkers(item.mechanics)') ||
    !css.includes('.plan-options-empty strong {') ||
    !clinicalAI.includes('function cleanClinicalProse(value: unknown') ||
    !clinicalAI.includes('mechanics: cleanClinicalProse(item?.mechanics') ||
    !clinicalAI.includes('source_ids: cleanSourceIds(item?.source_ids)') ||
    !clinicalAI.includes('NEVER put an ID such as [PROFFIT_2025_CH15_ALIGNMENT]')) {
  throw new Error("V1 validation failed: founder ceph/loading/plan typography or source-ID review regressions.");
}

const diagnosisSource = app.split("function FindingsView(")[1]?.split("function TreatmentPlanView(")[0] || "";
const planSource = app.split("function TreatmentPlanView(")[1]?.split("function AuthDialog(")[0] || "";
for (const [label, source, busy] of [
  ["Diagnosis", diagnosisSource, "diagnosisLoading"],
  ["Treatment", planSource, "suggestionsLoading"],
]) {
  if (!source.includes(`className="ai-review-gate" aria-busy={${busy}}`) ||
      !source.includes(`aria-busy={${busy}}`)) {
    throw new Error(`V1 validation failed: ${label} working button must expose progress state.`);
  }
}
if (!ceph.includes('aria-busy={busy} onClick={sessionActive ? () => void run() : onSignIn}') ||
    !css.includes('.ai-review-button[aria-busy="true"],') ||
    !css.includes('.ceph-tracing__actions > .app-quiet-button[aria-busy="true"]') ||
    !css.includes('animation: clinical-action-shimmer 1.45s linear infinite;') ||
    !css.includes('@keyframes clinical-action-shimmer')) {
  throw new Error("V1 validation failed: meaningful clinical action shimmer is missing.");
}
for (const id of ["diagnosis-draft-title", "occlusion-title", "oral-title", "facial-title"]) {
  requireText(diagnosisPage, `aria-labelledby="${id}" aria-busy={diagnosisLoading}`, "draft heading shimmer state");
}
if (!css.includes('.case-section[aria-busy="true"] .case-section__heading h2 {') ||
    !css.includes('background-clip: text;') ||
    !css.includes('animation: clinical-action-shimmer 1.45s linear infinite;') ||
    !css.includes('@media (prefers-reduced-motion: reduce)') ||
    css.includes(".scope-select") || css.includes(".scope-warning") ||
    css.includes(".ceph-tracing__clinical-fields") ||
    !ceph.includes('ceph-tracing__empty-result${busy ? " is-loading" : ""}') ||
    ceph.includes("ReactNode") || ceph.includes("{children}") ||
    !app.includes('Clinician-verified numeric measurements:')) {
  throw new Error("V1 validation failed: diagnosis shimmer and uncluttered measured cephalometry have regressed.");
}

if (css.includes(".case-workflow-page--split") || app.includes("case-workflow-page--split")) {
  throw new Error("V1 validation failed: obsolete split-layout overrides remain.");
}

const photoFirstGate = [
  'const missingCount = intraoralPhotoSlots.filter((slot) => !photos[slot.key]).length;',
  'const facialMissing = facialPhotoSlots.filter((slot) => !photos[slot.key]).length;',
  'const radiographsMissing = radiographSlots.filter((slot) => !photos[slot.key]).length;',
  'const caseDetailsReady =',
  'const planningReady = missingCount === 0 && facialMissing === 0 &&',
  'radiographsMissing === 0 && caseDetailsReady && !scopeIssue;',
  'if (section !== "Case" && !planningReady)',
  'intraoral: intraoralPhotoSlots.length - missingCount,',
  'facial: facialPhotoSlots.length - facialMissing,',
  'radiographs: radiographSlots.length - radiographsMissing,',
  'const caseDetailsReady = missingDetails.length === 0;',
  'recordsReady: planningReady,',
  'treatmentOpen: canOpenTreatment,',
  'checks={stepChecks(activeSection, caseFacts)}',
  'canAdvance={inspectorCanAdvance}',
  'cephTrace.modalityVerified === true &&',
  'const canOpenTreatment = planningReady && diagnosis.approved && cephVerified;',
  'activeSection === "Case" ? "Findings" : activeSection === "Findings" ? "Plan" : "Setup"',
  '(activeSection === "Findings" ? canOpenTreatment : planApproved)',
  'if ((section === "Plan" || section === "Setup" || section === "Stages") && !canOpenTreatment)',
  'if ((section === "Setup" || section === "Stages") && !planApproved)',
  'if (section === "Stages" && !setupApproved)',
  'photos: photoInputs,',
  'onApproveDiagnosis',
  'onAdvance={() => openSection(inspectorNextSection)}',
  'if (!canOpenTreatment || !plan.problemList.trim() || !plan.goals.trim()) return;',
  'if (!canOpenTreatment) {',
  'planningReady={canOpenTreatment}',
  'onApprove={approveTreatmentPlan}',
  'onOptionChange={updateTreatmentOption}',
];
photoFirstGate.forEach((token) => requireText(app, token, "photo-first clinical gate"));

// V1-04: work that is not saved is never dropped without asking, the last edit
// is saved before another case opens, and a closed step says what opens it.
[
  'const tabWork = imageCount > 0 || localWork;',
  'if (tabWork || saver.status() !== "saved") event.preventDefault();',
  'if (saved && !tabWork) run();',
  'leaveCase(() => void openSavedCase(savedCase.id))',
  'leaveCase(() => void startNewCase())',
  'leaveCase(openLocalCase)',
  'const saved = await saver.flush();',
  'if (request !== switchRequestRef.current) return;',
  'if (previousUserId && previousUserId !== userId) {',
  'if (!saveFailed && !(await onSave())) {',
  '`${title} needs patient 3D, which is unavailable.`',
  '`${title} opens when ${until}.`',
  'closed("Clinical Records is complete");',
  'closed("the diagnosis and the cephalometric measurements are approved");',
  'closed("a treatment plan is approved");',
  'closed("the 3D setup is approved");',
].forEach((token) => requireText(app, token, "case safeguards"));
if (/supabase|fetch\(|localStorage|sessionStorage|import /.test(caseProgress)) {
  throw new Error("V1-04 validation failed: case progress only puts the gates into words.");
}
// One module writes a case, one write at a time, for the account that owns it.
[
  'if (item.writing) return item.writing;',
  'item.confirmed = null;',
  'if (!open || open.owner !== owner || open.id !== id) return;',
].forEach((token) => requireText(caseSaving, token, "serialized case saving"));
[".eq(\"user_id\", userId)", 'throw new Error("CASE_NOT_FOUND")', "AbortSignal.timeout(SAVE_TIMEOUT_MS)"]
  .forEach((token) => requireText(dataLayer, token, "case saves of one account"));
if ((app.match(/saveBracketMotionCase/g) || []).length !== 2 || /supabase|fetch\(|localStorage|sessionStorage|import /.test(caseSaving)) {
  throw new Error("V1-04 validation failed: cases are saved through the save queue only.");
}
// A suggestion is not the patient's own account, and geometry that is not there
// is never called an approved setup.
requireText(app, "not confirmed as the patient's own words", "suggested chief complaint");
requireText(disclaimer, "Suggested record entries, including the chief complaint, are editable drafts.", "suggested entries");
if (app.includes('"3D setup approved"')) {
  throw new Error("V1-04 validation failed: no saved case is shown as set up in 3D without patient geometry.");
}
requireText(photoWorkspace, "Photo-guided approximation · clinician review required", "visible clinical boundary");
const cephChanges = app.split('onCephTraceChange={(next) => {')[1]?.split('onOpenRecords={() =>', 1)[0] || "";
const cephReapproval = cephChanges.split('onApproveCeph={(next) => {')[1] || "";
const cephEdits = cephChanges.split('onApproveCeph={(next) => {')[0] || "";
if (!cephEdits.includes('if (cephTrace?.approved) {') ||
    !cephEdits.includes('setDiagnosis((current) => ({ ...current, approved: false }));') ||
    !cephEdits.includes('setPlanApproved(false);') ||
    !cephReapproval.includes('setCephTrace(next);') ||
    cephReapproval.includes('setDiagnosis((current) => ({ ...current, approved: false }));') ||
    !ceph.includes('corrected: true, approved: false') ||
    !ceph.includes('if (trace) onTraceChange(null);') ||
    !app.includes('if (key !== "ceph" || photos.ceph) {')) {
  throw new Error("V1 validation failed: cephalometric approval and edited-landmark invalidation must preserve the review flow.");
}

["frontal", "upperOcclusal", "lowerOcclusal", "rightBuccal", "leftBuccal"].forEach((slot) => {
  requireText(app, `{ key: "${slot}",`, "five-photo input");
});
["Skeletal analysis", "Dental analysis", "Soft tissue analysis"].forEach((title) => {
  requireText(ceph, title, "cephalometric analysis group");
});
["SN_MP", "SN_PP", "PP_MP", "IMPA", "INTERINCISAL"].forEach((name) => {
  requireText(cephGeometry, name, "additional cephalometric measurement");
});
["sanitizePhotos", "inlineData", "diagnosisSchema", "gates.diagnosis_approved"].forEach((token) => {
  requireText(clinicalAI, token, "single Gemini clinical review");
});
if (ceph.includes("Initial model download") || ceph.includes("Source and attribution")) {
  throw new Error("V1 validation failed: clinical workspace contains developer metadata.");
}

// The complete ten-image case, facial/periodontal drafting and full-record plan must
// share the same validated request, while real patient files are never persisted by these checks.
for (const token of [
  'additional_photos: additionalPhotoInputs,',
  'const [photoInputs, additionalPhotoInputs] = await Promise.all([',
  'const structured = review?.structured_findings;',
  'setFindings((current) => {',
  'aria-labelledby="problem-list-title" aria-busy={suggestionsLoading}',
  'case-content-grid--records',
  'case-content-grid--diagnosis',
]) requireText(app, token, "complete-record AI drafting");
for (const token of [
  'sanitizeAdditionalPhotos', 'structured_findings: {', 'normalizeStructuredFindings',
  'input.additional_photos.length !== additionalSlots.length',
  'parts.push({ text: `Clinical record: ${labels[photo.slot]}.` });',
  'body?.mode === "diagnosis_draft"',
  'input.mode === "treatment_suggestions"',
  'clinicalCase',
]) requireText(clinicalAI, token, "multimodal diagnosis and treatment contract");
for (const token of [
  '.case-content-grid--records .case-photo-slot__preview',
  '.case-content-grid--diagnosis > .case-content-column:first-child',
  '.case-workflow-page--plan > .case-section[aria-busy="true"] .plan-objectives-grid textarea',
  '.photo-match__rail-title span{white-space:nowrap;',
]) requireText(css, token, "row alignment and full treatment shimmer");

// Photo-only product boundary and clinician-correctable three-column studio.
for (const [source, token, label] of [
  [app, 'mode: "photo_3d_match"', 'authenticated five-photo matching'],
  [app, 'setPhotoFit(normalizePhotoMatch(result.match))', 'AI match hydration'],
  [app, 'photoMatchRequestRef.current += 1;', 'stale draft invalidation'],
  [app, 'onPhotoFitChange={updatePhotoFit}', 'clinician-controlled edits'],
  [app, 'photos={references}', 'single clinical photo source'],
  [photoWorkspace, 'className="photo-match__studio"', 'complete 3D studio'],
  [photoWorkspace, 'Patient photographs', 'five-photo left rail'],
  [photoWorkspace, 'aria-label="Interactive three-dimensional dental model"', 'interactive model canvas'],
  [photoWorkspace, 'Tooth controls', 'clinician tools panel'],
  [photoWorkspace, 'Prepare 3D match', 'explicit AI trigger'],
  [photoWorkspace, 'confirmReplacement && !isStages', 'protected regeneration'],
  [photoWorkspace, 'readOnly={!fit || isStages}', 'approved stage view-only'],
  [photoWorkspace, 'showBrackets={showBrackets}', 'bracket illustration toggle'],
  [photoWorkspace, 'showArchwire={showArchwire}', 'wire illustration toggle'],
  [photoWorkspace, 'Approve 3D fit', 'explicit clinician acceptance'],
  [photoWorkspace, 'Mark tooth absent', 'clinician-only tooth absence'],
  [photoWorkspace, 'Start manual fit', 'manual fit for a supplied model'],
  [photoMatch, 'fdiForToothId', 'FDI-based tooth identification'],
  [genericViewer, 'ApplianceIllustration', 'generic appliance visualization'],
  [genericViewer, 'aria-label="3D camera view"', 'real five-view camera controls'],
  [genericViewer, 'readOnly={locked}', 'read-only stage controls'],
  [genericViewer, 'github.com/SJTUzhou/', 'prepared model source attribution'],
  [css, '.photo-match__studio{', 'bounded desktop photo/model/tool grid'],
  [css, '@media(max-width:620px)', 'mobile non-overflow layout'],
  [clinicalAI, 'body?.mode === "photo_3d_match"', 'existing authenticated backend'],
  [clinicalAI, 'automatic_tooth_removal: false', 'no model-driven tooth deletion'],
  [clinicalAI, 'normalizePhotoMatch(generated)', 'structured safe AI output'],
  [app, 'cleanAiSourceMarkers(old.mechanics)', 'clean older stored plan narrative'],
  [clinicalAI, 'cleanClinicalProse(item?.mechanics', 'source ID separation'],
]) requireText(source, token, label);
if (photoWorkspace.includes('photo-match__overview') ||
    photoWorkspace.includes('photo-match__scene-footer') ||
    photoWorkspace.includes('photo-match__scene-heading') ||
    photoWorkspace.includes('photo-match__disclosure') ||
    genericViewer.includes('clinical-viewer__hint') ||
    genericViewer.includes('clinical-viewer__selection') ||
    !genericViewer.includes('!readOnly && selected &&') ||
    !genericViewer.includes('bounds.radius * 2.55') ||
    !css.includes('height:clamp(525px,78dvh,850px)') ||
    !css.includes('.photo-match__header-actions .app-primary-action') ||
    !css.includes('.ceph-tracing__point.is-selected {') ||
    !css.includes('fill: #aebbc9;') ||
    !css.includes('.case-content-grid .case-section > .plan-approval-panel {')) {
  throw new Error("V1 validation failed: current compact 3D, landmark selection or diagnosis card separation regressed.");
}
if (fs.existsSync(new URL("../src/ScanWorkflow.tsx", import.meta.url)) ||
    app.includes("ScanWorkflow") || /\b(?:STL|PLY)\b/i.test(app) ||
    /\b(?:STL|PLY)\b/i.test(photoWorkspace) ||
    css.includes(".scan-workflow") ||
    dataLayer.includes("uploadBracketMotionScan") ||
    dataLayer.includes("downloadBracketMotionScan")) {
  throw new Error("V1 validation failed: the obsolete scanner product route must be absent.");
}

const representativeFamilies = [
  ["Class I crowding / non-extraction", [
    [app, "maxillaryCrowding"], [app, "mandibularCrowding"],
    [clinicalAI, "Initial alignment"], [photoWorkspace, "Photo findings ("],
  ]],
  ["Class I spacing", [
    [app, "maxillaryCrowding"], [clinicalAI, "Space closure"],
    [photoMatch, "spacing"], [photoWorkspace, "Tooth controls"],
  ]],
  ["First-premolar extraction decision", [
    [app, "plan.selectedOption"], [clinicalAI, "extractions"],
    [photoMatch, "first-premolar"],
  ]],
  ["Class II considerations", [
    [app, '"Class II"'], [app, "overjet"],
    [clinicalAI, "Interarch elastics"],
  ]],
  ["Deep bite considerations", [
    [app, "curveOfSpee"], [app, "overbite"],
    [cephGeometry, "ANB"],
  ]],
  ["Anterior open bite considerations", [
    [app, "overbite"], [app, "crossbite"],
    [clinicalAI, "vertical components"],
  ]],
];
for (const [name, checks] of representativeFamilies) {
  for (const [source, token] of checks) requireText(source, token, "clinical guidance coverage: " + name);
}
for (const [source, token] of [
  [app, "Clinical Plan Approval"],
  [photoWorkspace, "Approve 3D fit"],
  [app, 'if (section === "Stages" && !setupApproved)'],
  [disclaimer, 'Illustration only. No force or movement prediction.'],
]) requireText(source, token, "end-to-end clinician approval gate");

if (manifest.start_url !== "/app" || manifest.display !== "standalone") {
  throw new Error("V1 validation failed: PWA manifest start/display mode regressed.");
}
if (manifest.id !== "/app") {
  throw new Error("V1 validation failed: PWA manifest ID regressed.");
}
if (manifest.theme_color !== "#ffffff" || manifest.background_color !== "#ffffff" ||
    !index.includes('<meta name="theme-color" content="#ffffff" />')) {
  throw new Error("V1 validation failed: the page and the installed window share one white theme color.");
}
const approvedIconVersion = "?v=black-20261128";
const approvedFiles = [
  ["../public/favicon.ico", "../assets/BracketMotion-Icon-Kit/black/favicon.ico"],
  ["../public/icons/bracketmotion-icon.svg", "../assets/BracketMotion-Icon-Kit/black/bracketmotion-black.svg"],
  ["../public/icons/favicon-16.png", "../assets/BracketMotion-Icon-Kit/black/favicon-16x16.png"],
  ["../public/icons/favicon-32.png", "../assets/BracketMotion-Icon-Kit/black/favicon-32x32.png"],
  ["../public/icons/favicon-48.png", "../assets/BracketMotion-Icon-Kit/black/favicon-48x48.png"],
  ["../public/icons/icon-180.png", "../assets/BracketMotion-Icon-Kit/black/app-icon-180x180.png"],
  ["../public/icons/icon-192.png", "../assets/BracketMotion-Icon-Kit/black/app-icon-192x192.png"],
  ["../public/icons/icon-512.png", "../assets/BracketMotion-Icon-Kit/black/app-icon-512x512.png"],
];
for (const [served, approved] of approvedFiles) {
  const actual = fs.readFileSync(new URL(served, import.meta.url));
  const source = fs.readFileSync(new URL(approved, import.meta.url));
  if (!actual.equals(source)) {
    throw new Error(`V1 validation failed: published icon does not match approved black kit (${served}).`);
  }
}
for (const iconPath of [
  "/manifest.webmanifest", "/favicon.ico", "/icons/bracketmotion-icon.svg",
  "/icons/favicon-16.png", "/icons/favicon-32.png", "/icons/icon-180.png",
]) {
  requireText(index, `href="${iconPath}${approvedIconVersion}"`, "current favicon/manifest link");
}
if (serviceWorker.includes('bracketmotion-shell-v4') ||
    !serviceWorker.includes('const CACHE_NAME = "bracketmotion-shell-v5";')) {
  throw new Error("V1 validation failed: stale icon service worker cache.");
}
for (const iconPath of [
  "/manifest.webmanifest", "/favicon.ico", "/icons/bracketmotion-icon.svg",
  "/icons/favicon-16.png", "/icons/favicon-32.png", "/icons/favicon-48.png",
  "/icons/icon-180.png", "/icons/icon-192.png", "/icons/icon-512.png",
]) {
  requireText(serviceWorker, `"${iconPath}${approvedIconVersion}"`, "versioned cached icon");
}
for (const icon of manifest.icons) {
  if (!icon.src.endsWith(approvedIconVersion)) {
    throw new Error(`V1 validation failed: stale manifest icon URL (${icon.src}).`);
  }
}
requireText(finalBrandMark, "BracketMotion black standalone mark", "final BracketMotion brand mark");
if (finalBrandMark.includes("#6d4cf5")) {
  throw new Error("V1 validation failed: temporary purple favicon artwork is still active.");
}
// The public page: what it may promise, and what it may load.
const home = app.slice(app.indexOf("function HomePage()"), app.indexOf("function AppEntryPage("));
const film = read("../src/ProductFilm.tsx");
const viteConfig = read("../vite.config.ts");
const appEntry = read("../src/appEntry.ts");
for (const [source, token, label] of [
  [home, "See how the wire sits.", "approved headline"],
  [home, "A clinical workspace for conventional fixed-appliance orthodontics.", "approved supporting line"],
  [home, "From records to treatment planning.", "approved workflow heading"],
  [home, "Install it once.", "approved install heading"],
  [home, "Watch the film", "film action"],
  [home, "still in development", "honest 3D fitting status"],
  [home, "does not predict tooth movement", "movement boundary"],
  [app, "<p>Photo-guided approximation&nbsp;· clinician review required.</p>", "public clinical boundary"],
  [app, "https://www.linkedin.com/company/bracketmotion/", "LinkedIn account"],
  [app, "https://x.com/BracketMotion", "X account"],
  [app, "https://www.facebook.com/people/BracketMotion/61597614335653/", "Facebook account"],
  [app, "https://www.instagram.com/bracket_motion/", "Instagram account"],
  [app, 'target="_blank" rel="noopener noreferrer" aria-label={`BracketMotion on ${name}, opens in a new tab`}', "safe, named social links"],
  // A browser that is not supported never reaches an install prompt, whatever it offers.
  [appEntry, 'export const opensInstallPrompt = (route: InstallRoute) => route === "chrome" || route === "edge";', "supported install browsers"],
  [app, "if (!opensInstallPrompt(thisRoute())) return;", "install event of an unsupported browser"],
  [app, "if (installed || !opensInstallPrompt(thisRoute())) {", "eligibility before either install prompt"],
  [app, "return opensInstallPrompt(thisRoute()) &&", "eligibility of the newer install interface"],
  // Hiding a route is not enough: an ordinary build does not contain the files.
  [viteConfig, 'const RESEARCH_FOLDERS = ["appliance-preview", "research"];', "research data left out of ordinary builds"],
  [viteConfig, 'if (config.env.VITE_BM_RESEARCH_PREVIEW === "1") return;', "research data kept in the gated build"],
  [app, 'if (!appWindow) return <AppEntryPage account={accountLink} />;', "browser tabs never mount the workspace"],
  [app, 'if (path === "/app") return <AppEntry />;', "guarded /app route"],
  [film, "{wanted && !missing && (", "poster before and without the loop"],
  [film, 'id="film-text"', "text alternative of the silent film"],
  [film, "Try again", "film failure recovery"],
]) requireText(source, token, `public page: ${label}`);
for (const text of [home, index, JSON.stringify(manifest)]) {
  if (/patient-specific|patient's own dentition|see the movement|movement visualization|predicts? (the )?(movement|force)|\bin 3D\b/i.test(text)) {
    throw new Error("V1 validation failed: the public page promises patient-matched 3D or simulated treatment.");
  }
}
if (/appliance-preview|\.glb|ClinicalViewer/.test(home + film)) {
  throw new Error("V1 validation failed: the public page must not load clinical 3D or prepared cases.");
}
for (const file of ["opening-wide.mp4", "opening-tall.mp4", "opening-wide.webp", "opening-tall.webp", "opening-wide.jpg", "arch.webp", "film-poster.webp", "bracketmotion-film.mp4"]) {
  const size = fs.statSync(new URL("../public/film/" + file, import.meta.url)).size;
  const limit = file === "bracketmotion-film.mp4" ? 12e6 : file.endsWith(".mp4") ? 2.5e6 : 0.2e6;
  if (size < 5_000 || size > limit) throw new Error(`V1 validation failed: public film file out of bounds (${file}, ${size} bytes).`);
}
if (/film/.test(serviceWorker)) {
  throw new Error("V1 validation failed: the service worker must not cache the films.");
}

requireText(app, "NavigatorWithInstall", "modern browser install API");
requireText(app, "beforeinstallprompt", "legacy browser install fallback");
requireText(app, "installAvailable", "live install readiness state");
requireText(app, "Preparing install…", "install button pending state");
requireText(app, "Install BracketMotion", "install button primary action");
if (app.includes('<img src="/icons/bracketmotion-icon.svg"')) {
  throw new Error("V1 validation failed: favicon artwork must not be inserted into visible BracketMotion wordmarks.");
}
if (app.includes("Open web app")) {
  throw new Error("V1 validation failed: install fallback must not imitate installation by navigating to the web app.");
}
if (!manifest.icons?.some((icon) => icon.sizes === "192x192")) {
  throw new Error("V1 validation failed: 192x192 PWA icon missing.");
}
if (!manifest.icons?.some((icon) => icon.sizes === "512x512")) {
  throw new Error("V1 validation failed: 512x512 PWA icon missing.");
}
requireText(serviceWorker, 'fetch("/app"', "first-install app-shell cache");
requireText(serviceWorker, 'url.pathname.startsWith("/assets/")', "static asset cache");
if (serviceWorker.includes("supabase.co")) {
  throw new Error("V1 validation failed: service worker must not cache Supabase patient traffic.");
}

console.log(
  `BracketMotion V1 validation passed: ${representativeFamilies.length}/6 clinician-guidance guard families, ${clinicalRecordInputs.length} clinical record inputs, balanced workflow cards, complete ten-image Diagnosis gate, approved icon assets, approval gates, AI photo contract, ceph groups, and PWA invariants.`,
);
