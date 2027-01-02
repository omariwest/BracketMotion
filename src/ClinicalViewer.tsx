import {
  Suspense,
  forwardRef,
  lazy,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  AmbientLight,
  Box3,
  type BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  Euler,
  MeshStandardMaterial,
  Matrix4,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Sphere,
  Vector3,
  type Intersection,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { fdiForToothId, type PhotoMatchState, type PhotoToothOffset } from "./photoMatch";
import {
  GINGIVA_ARCHES,
  archForFdi,
  archesAtRest,
  gingivaBindingProblem,
  manifestDigests,
  type GingivaArch,
} from "./researchGingiva";
import {
  ARCHWIRE_MATERIALS,
  DEFAULT_ARCHWIRES,
  archwireCurve,
  archwireFinish,
  archwireGeometryKey,
  archwireObstacle,
  archwireReferenceRadius,
  archwireSeat,
  archwireSection,
  buildArchwireGeometry,
  type ArchwireSeat,
  type ArchwireSelection,
  type ArchwireSlotFamily,
  type WireSection,
} from "./archwire";
import ArchwireSettings from "./ArchwireSettings";
import {
  LIGATURE_FDIS,
  NO_LIGATURES,
  O_TIE_COLOURS,
  buildOTieGeometry,
  findOTieWireCrossings,
  oTieCrossingPlanes,
  oTieGeometryKey,
  oTieWireSection,
  type Ligature,
  type LigatureAssignments,
  type OTieColour,
  type OTieFamily,
} from "./oTies";
import {
  STEEL_LIGATURE_FINISH,
  buildSteelLigatureGeometry,
  steelCrossingPlanes,
  steelLigatureGeometryKey,
  steelLigatureRadius,
} from "./steelLigatures";
import LigatureSettings from "./LigatureSettings";
import {
  NO_POWER_CHAINS,
  POWER_CHAIN_ARCHES,
  POWER_CHAIN_SEQUENCE,
  buildPowerChainGeometry,
  buildPowerChainModule,
  chainIntervalKey,
  chainIntervals,
  powerChainCrossingPlanes,
  powerChainLayout,
  powerChainModuleKey,
  visibleLigatures,
  type PowerChainArch,
  type PowerChainAssignments,
  type PowerChainBridgeCache,
  type PowerChainLayout,
  type PowerChainModule,
} from "./powerChains";
import PowerChainSettings from "./PowerChainSettings";
import {
  COIL_SPRING_ARCHES,
  COIL_SPRING_FINISH,
  COIL_SPRING_INTERVALS,
  NO_COIL_SPRINGS,
  attachmentSurfacePoints,
  buildCoilSpringGeometry,
  coilSpringDimensions,
  coilSpringFitKey,
  coilSpringLayout,
  coilSpringPairLabel,
  planCoilSpring,
  wireEnvelopeRadius,
  type CoilSpring,
  type CoilSpringArch,
  type CoilSpringAssignments,
  type CoilSpringDimensions,
  type CoilSpringEnd,
  type CoilSpringFitState,
} from "./coilSprings";
import CoilSpringSettings from "./CoilSpringSettings";
import {
  ELASTIC_CLASSES,
  ELASTIC_SIDES,
  INTERARCH_ELASTIC_ENDS,
  INTERARCH_ELASTIC_FINISH,
  NO_INTERARCH_ELASTICS,
  buildInterarchElasticGeometry,
  elasticFitKey,
  elasticSuspects,
  isElasticHookPoint,
  planInterarchElastic,
  surfacePoints,
  type ElasticClass,
  type ElasticFinding,
  type ElasticFitReport,
  type ElasticFitState,
  type ElasticHook,
  type ElasticObstacle,
  type ElasticSide,
  type InterarchElasticAssignments,
} from "./interarchElastics";
import ElasticSettings from "./ElasticSettings";
import {
  RAISER_FINISH,
  RAISER_OPPOSING,
  RAISER_TEETH,
  CrownSolid,
  BITE_OPENING,
  biteHinge,
  biteOpening,
  biteWire,
  buildRaiserGeometry,
  checkBite,
  checkPart,
  planRaiserPad,
  type Bite,
  type BiteContact,
  type BiteHinge,
  type BiteFindings,
  type BiteReport,
  type BiteTooth,
  type BiteWire,
  type PartCrown,
  type RaiserRests,
  type RaiserTooth,
} from "./biteRaisers";
import BiteSettings from "./BiteSettings";
import { freeAreas, placeView, type Area } from "./viewerFraming";
import { INSPECTOR_MS, between, eased, prefersStill, swingAt, swingOn, type Swing } from "./viewerMotion";
import { hiddenAt, spanClear, type HiddenPart, type HideableAppliance, type SpanFinding, type SpanReport, type ViewerShown } from "./viewerStatus";
import type { Choices, Evidence } from "./assistantActions";
import type { AssistantDesk, AssistantEyes, ViewerMoment } from "./ViewerAssistant";
import { ViewerDockContext, type Inspector, type ViewerDock, type ViewerTool } from "./ViewerPopover";
import ViewerIcon from "./ViewerIcons";
import ToothInspector, { type SeenDirection, type ToothPreview } from "./ToothInspector";
import {
  NO_OFFSET, adjustChoices, adjusted, isOffered, remember, sameOffset, stepRange, takeBack, toothName,
  type AdjustAxis, type AdjustDirection, type AdjustHistory,
} from "./toothAdjust";
import { choiceFindings, neighbourOverlaps, samePair, toothFindings, type ViewerFindings } from "./viewerFindings";
// Canonical founder-approved appliance inputs only. Historical appliance iterations are archived.

// V1-05: the assistant comes with the prepared viewer only, after everything the
// viewer itself needs. Without it every control works as before.
const ViewerAssistant = import.meta.env.DEV || import.meta.env.VITE_BM_RESEARCH_PREVIEW === "1"
  ? lazy(() => import("./ViewerAssistant").catch(() => ({ default: () => null }))) : null;

// Loading longer than this offers another try.
const SLOW_LOAD_MS = 12000;

type ViewName = "Front" | "Right" | "Left" | "Upper" | "Lower";
type TransformMode = "translate" | "rotate";

type StoredTransform = {
  position: Vector3;
  quaternion: Quaternion;
};

export type ClinicalViewerHandle = {
  setView: (view: ViewName) => void;
  showInitial: () => void;
  showTarget: () => void;
  previewMovement: () => void;
};

type Props = {
  onSelectionChange?: (label: string | null) => void;
  photoFit?: PhotoMatchState | null;
  onPhotoToothEdit?: (fdi: string, edit: PhotoToothOffset) => void;
  selectedFdi?: string | null;
  onSelectFdi?: (fdi: string | null) => void;
  readOnly?: boolean;
  showGingiva?: boolean;
  showBrackets?: boolean;
  showArchwire?: boolean;
  modelUrl: string;
  frameManifestUrl?: string; // Optional validated P3 appliance frame manifest
  gingiva?: GingivaSource; // Optional stationary tissue bound to this crown GLB and manifest
  isolateArchViews?: boolean; // Upper/Lower show only that arch, from its biting side
  naturalAppearance?: boolean; // Research crowns: enamel material and camera-relative inspection lighting
  onToggleLayer?: (layer: ViewerLayer) => void; // Shows the compact layer toggles
  archwires?: ArchwireSelection; // Per-arch wire material and nominal size; default .016 NiTi
  onArchwireChange?: (next: ArchwireSelection) => void; // Shows the wire settings
  ligatures?: LigatureAssignments; // Per-FDI O-tie or steel ligature on twin brackets; default none
  onLigaturesChange?: (next: LigatureAssignments) => void; // Shows the ligature settings
  powerChains?: PowerChainAssignments; // One short-link chain segment per arch; default none
  onPowerChainsChange?: (next: PowerChainAssignments) => void; // Shows the power chain settings
  coilSprings?: CoilSpringAssignments; // One open-coil spring per arch between neighbouring brackets; default none
  onCoilSpringsChange?: (next: CoilSpringAssignments) => void; // Shows the coil spring settings
  elastics?: InterarchElasticAssignments; // One interarch elastic per patient side; default none
  onElasticsChange?: (next: InterarchElasticAssignments) => void; // Shows the elastic settings
  bite?: Bite; // V1-01: the original bite, or the bite-raiser preview; default the original
  onBiteChange?: (next: Bite) => void; // Shows the bite control and checks the bite
  caseLabel?: string; // V1-04: what the workspace's heading says is open
};

export type ViewerLayer = "gingiva" | "brackets" | "archwire";
type GingivaSource = { caseId: string; urls: Record<GingivaArch, string> };
type StationaryTissue = {
  group: Group;
  arches: Record<GingivaArch, Mesh>;
  material: MeshStandardMaterial;
};

// Hidden teeth and tissue must not be picked: three.js raycasts invisible meshes.
function raycastWhenShown(this: Mesh, raycaster: Raycaster, intersects: Intersection[]) {
  for (let node: Object3D | null = this; node; node = node.parent) {
    if (!node.visible) return;
  }
  Mesh.prototype.raycast.call(this, raycaster, intersects);
}

function isTooth(object: Object3D) {
  const id = String(object.userData.structureId || object.name || "");
  return (
    id.includes("incisor") ||
    id.includes("canine") ||
    id.includes("premolar") ||
    id.includes("molar")
  );
}

function isReferenceGingiva(object: Object3D) {
  const id = String(object.userData.structureId || object.name || "");
  return id === "upper-gum" || id === "lower-gum";
}

function labelFor(object: Object3D | null) {
  if (!object) return null;
  const id = String(object.userData.structureId || object.name || "");
  if (!id) return "Selected tooth";
  return id
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// The research crown GLBs define no material and no normals, so GLTFLoader gives
// them its glTF default (fully metallic) with flat shading and a uniform vertex
// colour. Natural presentation replaces that on the viewer copy only: positions
// and triangles are untouched. A calibrated dielectric base colour replaces the
// placeholder vertex colour (235,230,219 in glTF's linear slot, which would read
// as a chalk-white 0.92 albedo); the copy's colour attribute carries only the
// generic shade progression below, so nothing is multiplied twice.
const NATURAL_ENAMEL = {
  name: "BM_Natural_Enamel",
  vertexColors: true, // generic shade progression only, see shadeEnamel
  color: "#e3d9c6",
  roughness: 0.3,
  metalness: 0,
} as const;
const NATURAL_GINGIVA = {
  name: "BM_Illustrative_Gingiva",
  color: "#c27d7a",
  roughness: 0.56,
  metalness: 0,
} as const;

// The same generic shade progression on every crown: a little warmer toward
// the cervical third, marginally cooler toward the incisal or occlusal third.
// It replaces the uniform placeholder colour on the viewer copy and implies no
// patient detail.
function shadeEnamel(geometry: BufferGeometry, cervicalUp: boolean) {
  const position = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const height = Math.max(max.y - min.y, 1e-6);
  const shade = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const t = (position.getY(i) - min.y) / height;
    const cervical = cervicalUp ? t : 1 - t;
    const warm = MathUtils.smoothstep(cervical, 0.45, 1);
    const cool = 1 - MathUtils.smoothstep(cervical, 0, 0.35);
    shade[i * 3] = 1 - 0.03 * warm - 0.04 * cool;
    shade[i * 3 + 1] = 1 - 0.08 * warm - 0.02 * cool;
    shade[i * 3 + 2] = 1 - 0.17 * warm;
  }
  geometry.setAttribute("color", new Float32BufferAttribute(shade, 3));
}

function cloneModel(source: Group, researchModel = false, naturalAppearance = false) {
  const copy = source.clone(true);

  copy.traverse((object) => {
    if (!(object instanceof Mesh)) return;

    if (!isTooth(object) && !isReferenceGingiva(object)) {
      object.visible = false;
      return;
    }

    // The original gingiva stays visible, but only shown teeth are selectable.
    object.raycast = isReferenceGingiva(object) ? () => {} : raycastWhenShown;

    const enamel = naturalAppearance && researchModel && isTooth(object);
    if (enamel) {
      (Array.isArray(object.material) ? object.material : [object.material])
        .forEach((material) => material.dispose());
      object.material = new MeshStandardMaterial(NATURAL_ENAMEL);
    } else if (Array.isArray(object.material)) {
      object.material = object.material.map((material) => material.clone());
    } else {
      object.material = object.material.clone();
    }
    // Earlier finish for the reference and correction viewers, applied once
    // rather than on every selection change.
    if (!enamel && isTooth(object)) {
      (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => {
        if (material instanceof MeshStandardMaterial) material.roughness = 0.55;
      });
    }

    if (researchModel) {
      // The original photo-derived GLB stores tooth vertices in arch coordinates.
      // Center only each tooth's OWN geometry; otherwise rotation swings it
      // around the world's origin instead of the crown.
      object.geometry.computeBoundingBox();
      const box = object.geometry.boundingBox;
      if (!box || box.isEmpty()) throw new Error("Research tooth has no finite crown bounds");
      const center = box.getCenter(new Vector3());
      const extent = box.getSize(new Vector3());
      object.geometry = object.geometry.clone();
      object.geometry.translate(-center.x, -center.y, -center.z);
      // Each crown is one closed, indexed surface with shared vertices and no
      // hard creases (under 0.06% of edges exceed 45°), so area-weighted vertex
      // normals resolve the faceting without splitting or moving any vertex.
      if (enamel) {
        if (!object.geometry.getAttribute("normal")) object.geometry.computeVertexNormals();
        const fdi = fdiForToothId(String(object.userData.structureId || object.name || ""));
        shadeEnamel(object.geometry, !fdi || archForFdi(fdi) === "upper");
      }
      object.position.add(center.multiply(object.scale).applyQuaternion(object.quaternion));
      object.userData.bmCorrectionLimit = Math.max(extent.x, extent.y, extent.z) * 0.4;
    }

    object.userData.bmBase = {
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    } satisfies StoredTransform;

    object.userData.bmTarget = {
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    } satisfies StoredTransform;
  });

  return copy;
}

// The lower crowns hang from one group, so the bite-raiser preview can turn the
// whole lower arch as one body. At rest it adds nothing to any position.
const LOWER_JAW = "BM_Lower_Jaw";
function addLowerJaw(model: Group) {
  const teeth: Mesh[] = [];
  model.traverse((object) => {
    if (!(object instanceof Mesh) || !isTooth(object)) return;
    const fdi = fdiForToothId(String(object.userData.structureId || object.name || ""));
    if (fdi && archForFdi(fdi) === "lower") teeth.push(object);
  });
  // The prepared crowns share one parent that adds no motion of its own, so the
  // opening, given in world space, applies to the group as it is.
  const shared = teeth[0]?.parent;
  if (!shared || teeth.some((tooth) => tooth.parent !== shared)) return;
  shared.updateWorldMatrix(true, false);
  if (!shared.matrixWorld.equals(new Matrix4())) return;
  const jaw = new Group();
  jaw.name = LOWER_JAW;
  jaw.matrixAutoUpdate = false;
  jaw.add(...teeth);
  shared.add(jaw);
}

function disposeModel(model: Group) {
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    materials.forEach((material) => material.dispose());
  });
}

async function fetchTissue(source: GingivaSource, signal: AbortSignal) {
  const entries = await Promise.all(GINGIVA_ARCHES.map(async (arch) => {
    const response = await fetch(source.urls[arch], { signal });
    if (!response.ok) throw new Error(`${arch} gums request failed with HTTP ${response.status}.`);
    return [arch, await response.arrayBuffer()] as const;
  }));
  return Object.fromEntries(entries) as Record<GingivaArch, ArrayBuffer>;
}

function disposeTissue(tissue: StationaryTissue) {
  GINGIVA_ARCHES.forEach((arch) => tissue.arches[arch].geometry.dispose());
  tissue.material.dispose();
}

// The R2 tissue is exported in the crown GLB's common frame with the lower-jaw
// pose already applied, so it is added unchanged: never recentred, rescaled,
// re-posed or attached to a tooth. Every arch must pass before any is shown.
async function buildStationaryTissue(
  buffers: Record<GingivaArch, ArrayBuffer>,
  binding: { caseId: string; crownSha256: string; frameSha256: string[] },
  crowns: Group,
): Promise<StationaryTissue> {
  // The GLBs carry no material: an illustrative soft-tissue finish, not observed tissue.
  const material = new MeshStandardMaterial(NATURAL_GINGIVA);
  const group = new Group();
  group.name = "BM_Stationary_Gingiva";
  const parsed: Mesh[] = [];
  try {
    crowns.updateWorldMatrix(true, true);
    const arches = {} as Record<GingivaArch, Mesh>;
    for (const arch of GINGIVA_ARCHES) {
      const gltf = await new GLTFLoader().parseAsync(buffers[arch], "").catch(() => {
        throw new Error(`${arch} gums file is not a readable GLB.`);
      });
      const meshes: Mesh[] = [];
      gltf.scene.traverse((item) => { if (item instanceof Mesh) meshes.push(item); });
      parsed.push(...meshes);
      if (meshes.length !== 1) throw new Error(`${arch} gums file must contain exactly one tissue mesh.`);
      const mesh = meshes[0];
      const problem = gingivaBindingProblem(mesh.userData, { ...binding, arch });
      if (problem) throw new Error(`${arch} gums rejected: ${problem}.`);
      gltf.scene.updateWorldMatrix(true, true);
      if (!mesh.matrixWorld.equals(new Matrix4())) {
        throw new Error(`${arch} gums carry an unexpected transform.`);
      }
      const geometry = mesh.geometry;
      if (!geometry.getAttribute("position")?.count || !geometry.getAttribute("normal")) {
        throw new Error(`${arch} gums geometry is incomplete.`);
      }
      geometry.computeBoundingBox();
      const tissueBox = geometry.boundingBox;
      const crownBox = new Box3();
      crowns.traverse((item) => {
        const fdi = item instanceof Mesh && isTooth(item)
          ? fdiForToothId(String(item.userData.structureId || item.name || "")) : null;
        if (fdi && archForFdi(fdi) === arch) crownBox.expandByObject(item);
      });
      if (!tissueBox || tissueBox.isEmpty() || ![tissueBox.min, tissueBox.max].every(
        (corner) => Number.isFinite(corner.x + corner.y + corner.z),
      ) || !tissueBox.intersectsBox(crownBox)) {
        throw new Error(`${arch} gums do not surround the ${arch} crowns.`);
      }
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((item) => item.dispose());
      mesh.material = material;
      mesh.raycast = raycastWhenShown;
      mesh.matrixAutoUpdate = false; // at its exported place, or turned with the lower arch
      group.add(mesh);
      arches[arch] = mesh;
    }
    return { group, arches, material };
  } catch (cause) {
    parsed.forEach((mesh) => mesh.geometry.dispose());
    material.dispose();
    throw cause;
  }
}

function SceneModel({
  model,
  selected,
  partner,
  onSelect,
}: {
  model: Group;
  selected: Object3D | null;
  partner: Object3D | null; // the crown the selected one is being compared with
  onSelect: (object: Object3D) => void;
}) {
  useEffect(() => {
    model.traverse((object) => {
      if (!(object instanceof Mesh) || !isTooth(object)) return;

      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      // Selection only tints: emissive is a uniform, so the finish is kept and
      // no shader is rebuilt.
      materials.forEach((material) => {
        if (!(material instanceof MeshStandardMaterial)) return;

        const selectedTooth = object === selected;
        const compared = object === partner;
        material.emissive.set(selectedTooth ? "#6d4cf5" : compared ? "#0f8f9d" : "#000000");
        material.emissiveIntensity = selectedTooth ? 0.34 : compared ? 0.26 : 0;
      });
    });
  }, [model, selected, partner]);

  return (
    <primitive
      object={model}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 5 || !isTooth(event.object)) return;
        event.stopPropagation();
        onSelect(event.object);
      }}
    />
  );
}

// Camera-space light set for natural enamel and tissue (camera looks down -Z,
// +Y up): the studio set below with less flat fill. That fill suited fully
// metallic crowns, which ignore it; dielectric enamel needs a stronger
// key-to-fill ratio to show its anatomy. A neutral hemisphere ground avoids a
// blue-grey cast on enamel facing away from the viewer's light. Key and back
// keep their direction and strength, so steel and NiTi highlights read as
// before.
const INSPECTION_LIGHTS = {
  ambient: 0.4,
  hemisphere: { sky: "#ffffff", ground: "#aaa8a6", intensity: 1.15 },
  directional: [
    { position: new Vector3(-5, 7, 8), intensity: 3.2 }, // key: above-left of the viewer
    { position: new Vector3(6, 3, 6), intensity: 1.2 }, // fill
    { position: new Vector3(0, 6, -7), intensity: 1.6 }, // back: edge separation
  ],
} as const;

// World-fixed studio lights of the reference and correction viewers, unchanged.
function StudioLighting() {
  return (
    <>
      <ambientLight intensity={0.85} />
      <hemisphereLight args={["#ffffff", "#9aa2b0", 1.35]} />
      <directionalLight position={[-5, 7, 8]} intensity={3.2} />
      <directionalLight position={[6, 3, 6]} intensity={1.8} />
      <directionalLight position={[0, 6, -7]} intensity={1.6} />
    </>
  );
}

// Natural presentation carries its lights with the camera: every preset and
// free-orbit angle receives the same light. No blackened far side, no change
// between presets, upper and lower arches equally readable from their biting
// sides. Direct lights only: an environment map cost about 10% of frame time
// on Intel UHD for a marginal difference on enamel.
function InspectionLighting() {
  const { camera } = useThree();
  const rig = useMemo(() => {
    const { ambient, hemisphere, directional } = INSPECTION_LIGHTS;
    const sky = new HemisphereLight(hemisphere.sky, hemisphere.ground, hemisphere.intensity);
    const lights = directional.map(({ intensity }) => new DirectionalLight("#ffffff", intensity));
    const group = new Group();
    group.add(new AmbientLight("#ffffff", ambient), sky, ...lights);
    return { group, sky, lights };
  }, []);

  useFrame(() => {
    const view = camera.quaternion;
    rig.sky.position.set(0, 1, 0).applyQuaternion(view);
    rig.lights.forEach((light, index) => {
      light.position.copy(INSPECTION_LIGHTS.directional[index].position).applyQuaternion(view);
    });
  });

  return <primitive object={rig.group} />;
}

// Frozen appliance geometry. Blender authoring coordinates are Z-up; GLB / Three.js are Y-up.
// This is a visual illustration, not a clinically calibrated bonding prescription.
type ApplianceKey =
  | "standard" | "canineRight" | "canineLeft"
  | "premolarRight" | "premolarLeft" | "molarRight" | "molarLeft";

const APPLIANCE_FILES: Record<ApplianceKey, string> = {
  standard: "BracketMotion_Twin_Standard_D2R2.glb",
  canineRight: "Canine_Right.glb",
  canineLeft: "Canine_Left.glb",
  premolarRight: "Premolar_Right.glb",
  premolarLeft: "Premolar_Left.glb",
  molarRight: "BracketMotion_D4B_Molar_Tube_Right.glb",
  molarLeft: "BracketMotion_D4B_Molar_Tube_Left.glb",
};
const APPLIANCE_KEYS = Object.keys(APPLIANCE_FILES) as ApplianceKey[];
const APPLIANCE_BASE = import.meta.env.BASE_URL + "appliances/";
const APPLIANCE_SLOT_Y = { standard: 4.8, canine: 4.8, premolar: 4.8, molar: 6.8 };
// Crown-relative visual ratios measured from the five accepted case-1 placement proofs.
// The research model uses uncalibrated units: these are not bracket prescriptions.
const APPLIANCE_SCALE_RATIO = { standard: 0.392, canine: 0.382, premolar: 0.404, molar: 0.425 };
const APPLIANCE_VISUAL_SCALE = {
  upper: { standard: 0.84, canine: 0.82, premolar: 0.76, molar: 0.86 },
  lower: { standard: 0.94, canine: 1.02, premolar: 0.76, molar: 0.86 },
};
type LandmarkFrame = {
  long_axis: number[];
  mesiodistal: number[];
  facial: number[];
  facial_centre: number[];
  buccal_support?: number[];
};

type FrameManifest = {
  schema: "bracketmotion-appliance-frames-v1";
  glb_sha256: string;
  fdi_order: string[];
  teeth: Array<{ fdi: string; frame: LandmarkFrame }>;
};

const FRAME_FDI_ORDER = [
  "11", "12", "13", "14", "15", "16", "17", "21", "22", "23", "24", "25", "26", "27",
  "31", "32", "33", "34", "35", "36", "37", "41", "42", "43", "44", "45", "46", "47",
];
const MOLAR_IDS = new Set(["16", "17", "26", "27", "36", "37", "46", "47"]);

function finiteVector(value: unknown, label: string): Vector3 {
  if (!Array.isArray(value) || value.length !== 3 || value.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
    throw new Error(`${label} must be three finite numbers.`);
  }
  return new Vector3(value[0], value[1], value[2]);
}

function validateFrameManifest(value: unknown, glbHash: string): Map<string, LandmarkFrame> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Appliance frame manifest must be a JSON object.");
  }
  const manifest = value as Partial<FrameManifest>;
  if (manifest.schema !== "bracketmotion-appliance-frames-v1") {
    throw new Error("Appliance frame manifest has an unsupported schema.");
  }
  if (manifest.glb_sha256 !== glbHash) {
    throw new Error("Appliance frame manifest does not match the supplied GLB hash.");
  }
  if (!Array.isArray(manifest.fdi_order) || manifest.fdi_order.length !== FRAME_FDI_ORDER.length ||
      manifest.fdi_order.some((fdi, index) => fdi !== FRAME_FDI_ORDER[index])) {
    throw new Error("Appliance frame manifest has the wrong 28-tooth FDI order.");
  }
  if (!Array.isArray(manifest.teeth) || manifest.teeth.length !== FRAME_FDI_ORDER.length) {
    throw new Error("Appliance frame manifest must contain exactly 28 teeth.");
  }

  const frames = new Map<string, LandmarkFrame>();
  manifest.teeth.forEach((entry, index) => {
    if (!entry || entry.fdi !== FRAME_FDI_ORDER[index] || frames.has(entry.fdi)) {
      throw new Error(`Appliance frame manifest has invalid tooth identity at index ${index}.`);
    }
    const frame = entry.frame;
    if (!frame || typeof frame !== "object") throw new Error(`FDI ${entry.fdi} is missing its frame.`);
    finiteVector(frame.long_axis, `FDI ${entry.fdi} long axis`);
    finiteVector(frame.mesiodistal, `FDI ${entry.fdi} mesiodistal direction`);
    finiteVector(frame.facial, `FDI ${entry.fdi} facial normal`);
    finiteVector(frame.facial_centre, `FDI ${entry.fdi} facial centre`);
    if (MOLAR_IDS.has(entry.fdi)) finiteVector(frame.buccal_support, `FDI ${entry.fdi} buccal support`);
    frames.set(entry.fdi, frame);
  });
  return frames;
}

// Browsers word a dropped connection differently ("Failed to fetch", "Load
// failed", "NetworkError ..."), always as a TypeError; none helps the reader.
function loadProblem(cause: unknown): string {
  if (cause instanceof TypeError && /fetch|network|load failed/i.test(cause.message)) {
    return "the download was interrupted. Check the connection and try again.";
  }
  return cause instanceof Error ? cause.message : String(cause);
}

async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

type AssetState = "loading" | "ready" | "failed";
let frozenAssetRequest: Promise<Record<ApplianceKey, Group>> | null = null;
let frozenAssetAbort = new AbortController();
function loadFrozenAppliances(afresh = false): Promise<Record<ApplianceKey, Group>> {
  if (!frozenAssetRequest || afresh) {
    // A stalled download would hold up the next one for the same file.
    frozenAssetAbort.abort();
    const { signal } = (frozenAssetAbort = new AbortController());
    const loader = new GLTFLoader();
    const request = Promise.all(APPLIANCE_KEYS.map(async (key) => {
      const response = await fetch(APPLIANCE_BASE + APPLIANCE_FILES[key], { signal });
      if (!response.ok) throw new Error(`${APPLIANCE_FILES[key]} request failed with HTTP ${response.status}.`);
      const gltf = await loader.parseAsync(await response.arrayBuffer(), "");
      return [key, gltf.scene] as const;
    })).then((entries) => Object.fromEntries(entries) as Record<ApplianceKey, Group>)
      .catch((error: unknown) => {
        if (frozenAssetRequest === request) frozenAssetRequest = null;
        throw error;
      });
    frozenAssetRequest = request;
  }
  return frozenAssetRequest;
}

function crownFacialLongAxis(
  tooth: Mesh,
  center: Vector3,
  measurementX: Vector3,
  arch: "upper" | "lower",
): Vector3 {
  const globalGingival = new Vector3(0, arch === "upper" ? 1 : -1, 0);
  const positions = tooth.geometry.getAttribute("position");
  if (!positions || positions.count < 3) return globalGingival;

  const vertex = new Vector3();
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(tooth.matrixWorld).sub(center);
    meanX += vertex.dot(measurementX);
    meanY += vertex.dot(globalGingival);
  }
  meanX /= positions.count;
  meanY /= positions.count;

  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(tooth.matrixWorld).sub(center);
    const x = vertex.dot(measurementX) - meanX;
    const y = vertex.dot(globalGingival) - meanY;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }

  // The rejected first D6C-2 used extreme top/bottom vertex bands. On the
  // faceted research crowns those bands can be asymmetric and over-rotate an
  // otherwise acceptable bracket. Use the whole crown silhouette instead,
  // and only correct a crown whose vertical axis is clearly dominant.
  if (yy <= xx * 1.1) return globalGingival;
  const rawAngle = 0.5 * Math.atan2(2 * xy, yy - xx);
  const maxCorrection = Math.PI / 18; // 10 degrees: D6C-1b pose remains the baseline.
  const angle = Math.max(-maxCorrection, Math.min(maxCorrection, rawAngle));
  return globalGingival.multiplyScalar(Math.cos(angle))
    .addScaledVector(measurementX, Math.sin(angle))
    .normalize();
}

function scaleForLandmark(source: Group, tooth: Mesh, measurementX: Vector3, family: "standard" | "canine" | "premolar" | "molar"): number {
  const positions = tooth.geometry.getAttribute("position");
  const vertex = new Vector3();
  let near = Infinity;
  let far = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(tooth.matrixWorld);
    const distance = vertex.dot(measurementX);
    near = Math.min(near, distance);
    far = Math.max(far, distance);
  }
  const mdWidth = far - near;
  const sourceWidth = new Box3().setFromObject(source).getSize(new Vector3()).x;
  return Math.max(0.00001, mdWidth * APPLIANCE_SCALE_RATIO[family] / Math.max(sourceWidth, 1e-6));
}

function projectLandmarkSurface(
  tooth: Mesh,
  reference: Vector3,
  facial: Vector3,
  rayLength: number,
): Vector3 | null {
  const normal = facial.clone().normalize();
  const probe = tooth.clone(false) as Mesh;
  const originalMaterial = tooth.material;
  const probeMaterials = (Array.isArray(originalMaterial) ? originalMaterial : [originalMaterial])
    .map((material) => {
      const clone = material.clone();
      clone.side = DoubleSide;
      return clone;
    });
  probe.material = Array.isArray(originalMaterial) ? probeMaterials : probeMaterials[0];
  probe.matrixAutoUpdate = false;
  probe.matrixWorld.copy(tooth.matrixWorld);
  probe.matrixWorldNeedsUpdate = false;

  const ray = new Raycaster(
    reference.clone().addScaledVector(normal, rayLength),
    normal.clone().negate(),
    0,
    rayLength * 2,
  );
  const hits = ray.intersectObject(probe, false);
  probeMaterials.forEach((material) => material.dispose());
  return hits[0]?.point?.clone() || null;
}

// The ligature (O-tie or steel) of one twin bracket, in the bracket's own
// frame: one mesh per bracket, so two ligatures can never stack. It takes the
// bracket's live matrix, and its shape follows where the wire crosses the
// bracket's mesial and distal planes. Shape and crossings are re-read only when
// the ligature type, the wire path or the bracket's pose changes; an
// unassigned bracket holds no ligature geometry.
type PlacedTie = {
  mesh: Mesh;
  family: OTieFamily;
  mirrored: boolean; // left GLB variant (O-tie)
  steelMirrored: boolean; // mesial is +X (left side of either arch): steel twist side
  planes: { plus: number; minus: number };
  type: Ligature["type"] | null; // type the current shape was built for
  key: string; // geometry key of the current shape, "" when released
  surface: Float32Array | null; // the current shape as an elastic's obstacle, once needed
  pathKey: string; // wire path the crossings were read from
  pose: Matrix4; // bracket matrix the crossings were read with
  module: PowerChainModule | null; // D6H power-chain module in this bracket's frame, kept while chained
};
// What one arch's power-chain mesh was last built from.
type ChainBuild = { range: string; pathKey: string; poses: Matrix4[]; bridges: PowerChainBridgeCache };
// What a D6I spring (or the proposal being checked) was last evaluated from:
// the pair, the wire path, both end brackets' poses and what is shown at
// each end. `fit` is null until evaluated.
type CoilBuild = { pair: string; pathKey: string; poses: [Matrix4, Matrix4]; ends: string; fit: CoilSpringFitState | null };
const emptyCoilBuild = (): CoilBuild => ({ pair: "", pathKey: "", poses: [new Matrix4(), new Matrix4()], ends: "", fit: null });
// What a D6J elastic (or a configuration being checked for the open control)
// was last planned from: what is shown on its side and the poses there, which
// also fix both wires' paths along it. `fit` is null until planned.
// `suspects` are the teeth still to be tried as the cause of a blocked path, and
// `by` the one found.
type ElasticBuild = {
  elastic: ElasticClass | null; key: string; poses: Matrix4[]; fit: ElasticFitState | null;
  tight: boolean; suspects: string[]; by: string | null;
  // V1-04: its shape in the bite it comes from and in the one it goes to, while
  // the lower arch is drawn on the way.
  passage: { from: ElasticShape; to: ElasticShape } | null;
};
type ElasticShape = { position: Float32Array; normal: Float32Array };
const elasticShape = ({ attributes }: BufferGeometry): ElasticShape =>
  ({ position: Float32Array.from(attributes.position.array), normal: Float32Array.from(attributes.normal.array) });
const emptyElasticBuild = (): ElasticBuild =>
  ({ elastic: null, key: "", poses: [], fit: null, tight: false, suspects: [], by: null, passage: null });
// V1-02: a spring or one interval of a chain whose way is to be looked at,
// whether or not it is drawn.
type SpanSubject = { key: string; kind: "spring" | "chain"; arch: GingivaArch; start: string; end: string };
type PlacedAppliance = {
  id: string;
  arch: "upper" | "lower";
  tooth: Mesh;
  model: Group;
  toothRelative: Matrix4;
  family: ArchwireSlotFamily; // which slot or lumen the wire is seated in
  restSlot: Vector3; // slot anchor with the tooth at its original position
  tie: PlacedTie | null; // twin brackets only; molar tubes take no ligature
  outline: () => Float32Array; // the frozen appliance's surface points in its own frame (D6I spring seating), sampled on first use
  mirrored: boolean; // left GLB variant
  // D6J: what an elastic must stay clear of here, sampled on first use: the
  // whole appliance or, where the elastic is hooked, the appliance without
  // that hook (both in the appliance's frame), and the crown's facial part (in
  // the tooth's).
  elasticSurface: (hooked: boolean) => Float32Array;
  crownSurface: () => Float32Array;
  // V1-01: the crown and the attachment as the bite check reads them, made on
  // first use.
  biteCrown: () => CrownSolid;
  bitePoints: () => Float32Array;
};
// V1-01: what the bite was last checked for, and what was found. The poses are
// those of every tooth present, shown or not, in its own arch's frame.
type BiteState = {
  axis: BiteHinge | null; // from the original crowns
  hinge: Matrix4 | null; // the illustrative opening about it
  swing: Swing | null; // how much of it is drawn; null before the first frame
  resting: Bite | null; // the bite drawn once it has arrived, as last reported
  poses: Map<string, Matrix4>;
  revision: number; // a new number whenever a pose or a wire size changes
  wires: string;
  changedAt: number;
  pads: { rests: RaiserRests } | { reason: string } | null; // null: not planned for these poses
  job: Generator<void, ViewerFindings> | null;
  done: boolean;
};
type ApplianceSetup = {
  group: Group;
  appliances: PlacedAppliance[];
  // One wire, material and reference gauge per arch: nothing is shared between arches.
  wires: Record<GingivaArch, Mesh>;
  wireMaterials: Record<GingivaArch, MeshStandardMaterial>;
  wireReference: Record<GingivaArch, number>;
  // Nominal .010 steel ligature radius per arch, from that arch's fixed gauge.
  ligatureRadius: Record<GingivaArch, number>;
  applianceMaterial: MeshStandardMaterial;
  // One shared material per O-tie colour and one for steel, made on first use.
  tieMaterials: Map<OTieColour | "steel", MeshStandardMaterial>;
  // D6H: one power-chain mesh per arch (modules and bridges, world space),
  // drawn in the shared elastomer colours.
  chains: Record<GingivaArch, Mesh>;
  chainBuilds: Record<GingivaArch, ChainBuild>;
  // D6I: one open-coil spring mesh per arch (world space) in its own satin
  // spring finish, its nominal size fixed per arch from that arch's gauge,
  // and the last evaluation of each applied spring and of the proposal.
  coils: Record<GingivaArch, Mesh>;
  coilMaterial: MeshStandardMaterial;
  coilDims: Record<GingivaArch, CoilSpringDimensions>;
  coilBuilds: Record<GingivaArch, CoilBuild>;
  // V1-02: what was last found for each spring and chain interval looked at,
  // with what it was found for; the search under way; and modules made only
  // to look at a chain that is not drawn.
  spans: Map<string, { stamp: string; finding: SpanFinding }>;
  spanJob: { key: string; stamp: string; steps: Generator<void, SpanFinding> } | null;
  spansDue: boolean;
  trialModules: Map<string, PowerChainModule>;
  // D6J: one interarch elastic mesh per patient side (world space), one shared
  // rubber material, the last plan of each, and of each configuration checked
  // for the open control.
  elastics: Record<ElasticSide, Mesh>;
  elasticMaterial: MeshStandardMaterial;
  elasticBuilds: Record<ElasticSide, ElasticBuild>;
  elasticProbes: Map<string, ElasticBuild>;
  // What the upper arch carries and what lies between the arches: hidden, but
  // kept up to date, while the other arch alone is in view.
  upper: Group;
  between: Group;
  // V1-01: everything the lower arch carries, turned with it; the composite
  // pads bonded to it; and the state of the bite check.
  lower: Group;
  raisers: Record<RaiserTooth, Mesh>;
  raiserMaterial: MeshStandardMaterial;
  bite: BiteState;
  diagnosticError: string | null;
};

function releaseCoil(setup: ApplianceSetup, arch: GingivaArch) {
  const mesh = setup.coils[arch];
  mesh.visible = false;
  if (!setup.coilBuilds[arch].pair) return;
  mesh.geometry.dispose();
  mesh.geometry = new BufferGeometry();
  setup.coilBuilds[arch] = emptyCoilBuild();
}

function makeCoil(arch: GingivaArch, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = "BM_CoilSpring_" + arch;
  mesh.visible = false;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}

function releaseElastic(setup: ApplianceSetup, side: ElasticSide) {
  const mesh = setup.elastics[side];
  mesh.visible = false;
  if (!setup.elasticBuilds[side].elastic) return;
  mesh.geometry.dispose();
  mesh.geometry = new BufferGeometry();
  setup.elasticBuilds[side] = emptyElasticBuild();
}

function makeElastic(side: ElasticSide, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = "BM_InterarchElastic_" + side;
  mesh.visible = false;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}

// The frozen appliance's surface in its own frame (hooks included), as points
// taken by `sample`: for seating a spring's end turns or clearing an elastic.
function applianceOutline(source: Group, sample: (positions: ArrayLike<number>, index: ArrayLike<number> | null) => Float32Array): Float32Array {
  source.updateWorldMatrix(true, true);
  const parts: Float32Array[] = [];
  source.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const geometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
    const index = geometry.getIndex();
    parts.push(sample(geometry.getAttribute("position").array, index ? index.array : null));
    geometry.dispose();
  });
  const merged = new Float32Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { merged.set(part, offset); offset += part.length; }
  return merged;
}

function releaseChain(setup: ApplianceSetup, arch: GingivaArch) {
  const mesh = setup.chains[arch];
  const build = setup.chainBuilds[arch];
  mesh.visible = false;
  if (!build.range) return;
  mesh.geometry.dispose();
  mesh.geometry = new BufferGeometry();
  setup.chainBuilds[arch] = { range: "", pathKey: "", poses: [], bridges: new Map() };
  setup.appliances.forEach((item) => { if (item.arch === arch && item.tie) item.tie.module = null; });
}

function makeChain(arch: GingivaArch, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = "BM_PowerChain_" + arch;
  mesh.visible = false;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}

function releaseTie(tie: PlacedTie) {
  tie.mesh.visible = false;
  if (!tie.key) return;
  tie.mesh.geometry.dispose();
  tie.mesh.geometry = new BufferGeometry();
  tie.type = null;
  tie.key = "";
  tie.surface = null;
  tie.pathKey = "";
}

function makeRaiser(fdi: RaiserTooth, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = "BM_BiteRaiser_" + fdi;
  mesh.visible = false;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}

// The axis the lower arch opens about, from the original crowns alone: editing
// a tooth never moves it.
function hingeFor(appliances: readonly PlacedAppliance[]): BiteHinge | null {
  const tips: Array<{ y: number; z: number }> = [];
  let front = -Infinity;
  let back = Infinity;
  const vertex = new Vector3();
  const rest = new Matrix4();
  for (const { id, arch, tooth } of appliances) {
    const base = tooth.userData.bmBase as StoredTransform | undefined;
    if (arch !== "lower" || !base) continue;
    rest.compose(base.position, base.quaternion, tooth.scale);
    const positions = tooth.geometry.getAttribute("position");
    const tip = { y: -Infinity, z: 0 };
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(rest);
      front = Math.max(front, vertex.z);
      back = Math.min(back, vertex.z);
      if (vertex.y > tip.y) Object.assign(tip, { y: vertex.y, z: vertex.z });
    }
    if (id === "31" || id === "41") tips.push(tip);
  }
  if (tips.length !== 2) return null;
  return biteHinge({ y: (tips[0].y + tips[1].y) / 2, z: (tips[0].z + tips[1].z) / 2 }, front - back);
}

function makeWire(): Mesh {
  const mesh = new Mesh(new BufferGeometry(), new MeshStandardMaterial(ARCHWIRE_MATERIALS.niti.finish));
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}

// The points of an xyz list that pass `test`.
function pointsWhere(points: Float32Array, test: (x: number, y: number, z: number) => boolean): Float32Array {
  const kept: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    if (test(points[i], points[i + 1], points[i + 2])) kept.push(points[i], points[i + 1], points[i + 2]);
  }
  return new Float32Array(kept);
}

// The crown's facial part as points in the tooth's own frame. Whatever passes
// facial to it never meets the rest.
function crownFacialSurface(tooth: Mesh, toothToAppliance: Matrix4): Float32Array {
  const index = tooth.geometry.getIndex();
  const e = toothToAppliance.elements;
  const unit = 1 / new Vector3().setFromMatrixColumn(toothToAppliance, 0).length();
  const points = surfacePoints(tooth.geometry.getAttribute("position").array, index ? index.array : null, 1.1 * unit);
  return pointsWhere(points, (x, y, z) => e[2] * x + e[6] * y + e[10] * z + e[14] < 12);
}

// Follow the anatomical FDI arch sequence, not world X: crowded or edited teeth
// must not reorder the wire or make it double back through unrelated brackets.
function byArchSequence(arch: GingivaArch) {
  const rightQuadrant = arch === "upper" ? "1" : "4";
  return (a: { id: string }, b: { id: string }) => {
    const aIndex = a.id[0] === rightQuadrant ? 8 - Number(a.id[1]) : 8 + Number(a.id[1]);
    const bIndex = b.id[0] === rightQuadrant ? 8 - Number(b.id[1]) : 8 + Number(b.id[1]);
    return aIndex - bIndex;
  };
}

// V1-01: how long a tooth must rest before the bite is checked again, and how
// much of a frame the check may take.
const BITE_CHECK_WAIT_MS = 250;
const BITE_CHECK_BUDGET_MS = 5;
const AT_REST = new Matrix4();

function ApplianceIllustration({
  model, fit, brackets, archwire, wireSpecs, ligatures, chains, springs, spans, onSpans,
  elastics, elasticProbe, onElasticFit,
  bite, onBite, onBiteRest, lowerTissue, hidden: taken, token, onLooked,
  researchModel, frameManifest, onDiagnostic, attempt, onAssets,
}: {
  model: Group;
  fit: PhotoMatchState | null;
  brackets: boolean;
  archwire: boolean;
  wireSpecs: ArchwireSelection;
  ligatures: LigatureAssignments; // shown individual ligatures: none on chain-covered brackets
  chains: PowerChainLayout["arches"]; // to draw: nothing of their own arch is in their way
  springs: Partial<Record<CoilSpringArch, CoilSpring>>; // applied springs whose brackets are present
  spans: readonly SpanSubject[]; // what to look at, in this order: applied, then the open control's choices
  onSpans?: (report: SpanReport) => void;
  elastics: InterarchElasticAssignments;
  elasticProbe: boolean; // the elastic control is open: check the other configurations too
  onElasticFit?: (report: ElasticFitReport) => void;
  bite: Bite | null; // null: no bite control, nothing is checked
  onBite?: (report: ViewerFindings | null) => void; // null while the bite is checked again
  onBiteRest?: (bite: Bite | null) => void; // the bite on the screen, null on the way to it
  hidden: readonly HiddenPart[]; // taken off the model for a comparison: still built, checked and avoided
  token: object; // stands for everything the checks depend on
  onLooked?: (token: object) => void; // once they have started from it: what they report is no older
  lowerTissue: Mesh | null;
  researchModel: boolean;
  frameManifest: Map<string, LandmarkFrame> | null;
  onDiagnostic?: (message: string | null) => void;
  attempt: number; // a new number loads the approved appliances again
  onAssets: (state: AssetState) => void;
}) {
  const [library, setLibrary] = useState<Record<ApplianceKey, Group> | null>(null);

  useEffect(() => {
    let cancelled = false;
    onAssets("loading");
    void loadFrozenAppliances(attempt > 0)
      .then((assets) => {
        if (cancelled) return;
        setLibrary(assets);
        onAssets("ready");
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        console.error("BracketMotion approved appliances failed to load:", cause instanceof Error ? cause.message : String(cause));
        onAssets("failed");
      });
    return () => { cancelled = true; };
  }, [attempt, onAssets]);

  const setup = useMemo<ApplianceSetup | null>(() => {
    if (!library) return null;
    model.updateWorldMatrix(true, true);
    const teeth = new Map<string, { tooth: Mesh; center: Vector3; size: Vector3 }>();
    model.traverse((item) => {
      if (!(item instanceof Mesh) || !isTooth(item)) return;
      const id = fdiForToothId(String(item.userData.structureId || item.name || ""));
      if (!id || teeth.has(id)) return;
      const box = new Box3().setFromObject(item);
      if (!box.isEmpty()) teeth.set(id, {
        tooth: item, center: box.getCenter(new Vector3()), size: box.getSize(new Vector3()),
      });
    });
    const group = new Group();
    const upper = new Group();
    const between = new Group();
    // The lower arch's appliances are placed and shaped in that arch's own
    // frame and turned with it as one body, so opening the bite rebuilds and
    // changes none of them.
    const lower = new Group();
    lower.name = "BM_Lower_Appliances";
    lower.matrixAutoUpdate = false;
    const carrier = { upper, lower };
    const jaw = model.getObjectByName(LOWER_JAW);
    if (jaw) {
      jaw.matrix.identity();
      jaw.updateMatrixWorld(true);
    }
    // Neutral stainless presentation for the frozen geometry. The source GLB
    // materials were too dark in the web viewer without an environment map.
    const applianceMaterial = new MeshStandardMaterial({
      name: "BM_Stainless_Steel",
      color: "#d4d8dd",
      metalness: 0.68,
      roughness: 0.24,
    });
    const wires = { upper: makeWire(), lower: makeWire() };
    group.add(upper, lower, between);
    upper.add(wires.upper);
    lower.add(wires.lower);
    const appliances: PlacedAppliance[] = [];
    let diagnosticError: string | null = null;
    const archCenters: Record<"upper" | "lower", Vector3> = {
      upper: new Vector3(), lower: new Vector3(),
    };
    const counts = { upper: 0, lower: 0 };
    for (const [id, entry] of teeth) {
      const arch = Number(id[0]) <= 2 ? "upper" : "lower";
      archCenters[arch].add(entry.center);
      counts[arch] += 1;
    }
    (["upper", "lower"] as const).forEach((arch) => {
      if (counts[arch]) archCenters[arch].divideScalar(counts[arch]);
    });

    // The pad is compound-contoured. Its most lingual bounding-box vertex is
    // at the rim, NOT at the bonding center; placing that rim at the central
    // enamel hit leaves the center visibly floating above the crown.
    const bondingDepth = new Map<ApplianceKey, number>();
    // Spring seating outlines are sampled once per frozen appliance, on the
    // first spring that needs one, so loading without springs costs nothing.
    const outlines = new Map<ApplianceKey, Float32Array>();
    const outlineOf = (key: ApplianceKey) => () => {
      let outline = outlines.get(key);
      if (!outline) {
        outline = key.startsWith("molar") ? new Float32Array(0) : applianceOutline(library[key], attachmentSurfacePoints);
        outlines.set(key, outline);
      }
      return outline;
    };
    const elasticSurfaces = new Map<string, Float32Array>();
    const elasticSurfaceOf = (key: ApplianceKey, mirrored: boolean) => (hooked: boolean): Float32Array => {
      const name = key + (hooked ? " without hook" : "");
      let surface = elasticSurfaces.get(name);
      if (!surface) {
        const hookFamily = key.startsWith("molar") ? "molar" : "canine";
        surface = hooked
          ? pointsWhere(elasticSurfaceOf(key, mirrored)(false),
            (x, y, z) => !isElasticHookPoint(hookFamily, mirrored ? -x : x, y, z))
          : applianceOutline(library[key], (positions, index) => surfacePoints(positions, index, 0.5));
        elasticSurfaces.set(name, surface);
      }
      return surface;
    };
    const biteSurfaces = new Map<ApplianceKey, Float32Array>();
    const bitePointsOf = (key: ApplianceKey) => () => {
      let surface = biteSurfaces.get(key);
      if (!surface) biteSurfaces.set(key, surface = applianceOutline(library[key], (positions, index) => surfacePoints(positions, index, 1.1)));
      return surface;
    };
    for (const key of APPLIANCE_KEYS) {
      const source = library[key];
      source.updateWorldMatrix(true, true);
      const bounds = new Box3().setFromObject(source);
      const extent = bounds.getSize(new Vector3());
      const sample = new Vector3();
      let centerDepth = -Infinity;
      source.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        const positions = child.geometry.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
          sample.fromBufferAttribute(positions, i).applyMatrix4(child.matrixWorld);
          if (Math.abs(sample.x) <= extent.x * 0.18 &&
              Math.abs(sample.y) <= extent.y * 0.15) {
            centerDepth = Math.max(centerDepth, sample.z);
          }
        }
      });
      bondingDepth.set(key, Number.isFinite(centerDepth) ? centerDepth : bounds.max.z);
    }

    for (const [id, entry] of teeth) {
      const { tooth, center, size } = entry;
      const arch: "upper" | "lower" = Number(id[0]) <= 2 ? "upper" : "lower";
      const family = Number(id[1]) <= 2 ? "standard"
        : id[1] === "3" ? "canine"
        : Number(id[1]) <= 5 ? "premolar" : "molar";
      const gingival = new Vector3(0, arch === "upper" ? 1 : -1, 0);
      const radial = center.clone().sub(archCenters[arch]).setY(0);
      if (radial.lengthSq() < 1e-8) radial.set(0, 0, 1);
      radial.normalize();

      const quadrant = id[0];
      const digit = Number(id[1]);
      const mesial = teeth.get(quadrant + String(digit - 1))?.center;
      const distal = teeth.get(quadrant + String(digit + 1))?.center;
      // A local neighbor tangent follows the buccal surface far better than
      // a line from the entire arch centroid, especially at premolars/molars.
      const towardDistal = distal && mesial ? distal.clone().sub(mesial)
        : distal ? distal.clone().sub(center)
        : mesial ? center.clone().sub(mesial)
        : new Vector3(-radial.z, 0, radial.x);
      towardDistal.setY(0);
      if (towardDistal.lengthSq() < 1e-8) towardDistal.set(-radial.z, 0, radial.x);
      towardDistal.normalize();
      const outward = new Vector3(towardDistal.z, 0, -towardDistal.x);
      if (outward.dot(radial) < 0) outward.negate();

      const localZ = frameManifest?.get(id)
        ? new Vector3(...frameManifest.get(id)!.facial).normalize().negate()
        : outward.clone().negate();
      // Generic models retain the conservative PCA fallback. Valid research
      // manifests use the transferred clinical frame below instead.
      const landmark = frameManifest?.get(id);
      const measurementVertical = family === "molar" ? gingival.clone().negate() : gingival;
      const landmarkVertical = landmark
        ? (family === "molar"
          ? new Vector3(...landmark.long_axis).normalize().negate()
          : new Vector3(...landmark.long_axis).normalize())
        : measurementVertical;
      const landmarkLocalX = new Vector3().crossVectors(landmarkVertical, localZ).normalize();
      const measurementX = landmark ? landmarkLocalX.clone()
        : new Vector3().crossVectors(measurementVertical, localZ).normalize();
      const crownGingival = family === "molar"
        ? gingival
        : crownFacialLongAxis(tooth, center, measurementX, arch);
      if (landmark) crownGingival.copy(new Vector3(...landmark.long_axis).normalize());
      const vertical = family === "molar" ? gingival.clone().negate() : crownGingival;
      if (landmark && family === "molar") vertical.copy(crownGingival).negate();
      const localX = landmark ? landmarkLocalX : new Vector3().crossVectors(vertical, localZ).normalize();
      const rightHand = landmark
        ? (family === "molar"
          ? localX.dot(new Vector3(...landmark.mesiodistal)) < 0
          : localX.dot(new Vector3(...landmark.mesiodistal)) >= 0)
        : family === "molar"
          ? measurementX.dot(towardDistal) < 0
          : measurementX.dot(towardDistal) >= 0;
      const sourceKey: ApplianceKey = family === "standard" ? "standard"
        : ((family + (rightHand ? "Right" : "Left")) as ApplianceKey);
      const source = library[sourceKey];
      const object = source.clone(true);
      object.name = "BM_Approved_" + family + "_" + id;
      object.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        child.raycast = () => {};
        child.material = applianceMaterial;
      });
      object.matrixAutoUpdate = false;

      const slotY = APPLIANCE_SLOT_Y[family];
      const slotLocal = new Vector3(0, 0, -slotY);
      let world: Matrix4;
      if (landmark) {
        const facialCentre = new Vector3(...landmark.facial_centre);
        let surface: Vector3 | null = null;
        if (family === "molar") {
          const support = new Vector3(...landmark.buccal_support!);
          const facial = new Vector3(...landmark.facial).normalize();
          // Buccal support contributes depth only. The frame centre retains the
          // clinical long-axis/mesiodistal position; the tube lumen never uses BG.
          surface = facialCentre.addScaledVector(facial, support.clone().sub(facialCentre).dot(facial));
        } else {
          surface = projectLandmarkSurface(
            tooth,
            facialCentre,
            new Vector3(...landmark.facial),
            Math.max(size.length() * 2, 1),
          );
          if (!surface) {
            diagnosticError = `Appliance surface projection failed for FDI ${id}; landmark placement was not used.`;
            continue;
          }
        }
        const landmarkScale = scaleForLandmark(source, tooth, measurementX, family);
        const facial = new Vector3(...landmark.facial).normalize();
        const finalVisualScale = APPLIANCE_VISUAL_SCALE[arch][family];
        const padInset = (bondingDepth.get(sourceKey)! - slotLocal.z) * landmarkScale * finalVisualScale;
        const slotPoint = surface.addScaledVector(facial, padInset);
        world = new Matrix4().makeTranslation(slotPoint.x, slotPoint.y, slotPoint.z)
          .multiply(new Matrix4().makeBasis(localX, vertical, localZ))
          .multiply(new Matrix4().makeScale(landmarkScale, landmarkScale, landmarkScale))
          .multiply(new Matrix4().makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z));
      } else {
        // The world AABB inflates widths on rotated and crowded crowns. Measure
        // actual mesh vertices along this tooth's mesiodistal frame instead.
        const positions = tooth.geometry.getAttribute("position");
        const vertex = new Vector3();
        let near = Infinity;
        let far = -Infinity;
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i).applyMatrix4(tooth.matrixWorld);
          const distance = vertex.dot(measurementX);
          near = Math.min(near, distance);
          far = Math.max(far, distance);
        }
        const mdWidth = far - near;
        const sourceWidth = new Box3().setFromObject(source).getSize(new Vector3()).x;
        const scale = Math.max(0.00001, mdWidth * APPLIANCE_SCALE_RATIO[family] / Math.max(sourceWidth, 1e-6));
        // Find the visible enamel surface, not the bounding-box corner.
        const rayLength = size.length() * 2;
        const facialRay = new Raycaster(
          center.clone().addScaledVector(outward, rayLength),
          outward.clone().negate(), 0, rayLength * 2,
        );
        const surface = facialRay.intersectObject(tooth, false)[0]?.point ||
          center.clone().addScaledVector(outward,
            (Math.abs(outward.x) * size.x + Math.abs(outward.z) * size.z) * 0.5);
        const padInset = (bondingDepth.get(sourceKey)! - slotLocal.z) * scale;
        // Place the actual bonding center against the facial enamel hit.
        const slotPoint = surface.addScaledVector(outward, padInset);
        world = new Matrix4().makeTranslation(slotPoint.x, slotPoint.y, slotPoint.z)
          .multiply(new Matrix4().makeBasis(localX, vertical, localZ))
          .multiply(new Matrix4().makeScale(scale, scale, scale))
          .multiply(new Matrix4().makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z));
      }
      // D6C-1: calibrate crown coverage without disturbing the clinically meaningful
      // slot/lumen point. Shrinking around slotLocal preserves the wire anchor exactly.
      const visualScale = APPLIANCE_VISUAL_SCALE[arch][family];
      world = world
        .multiply(new Matrix4().makeTranslation(slotLocal.x, slotLocal.y, slotLocal.z))
        .multiply(new Matrix4().makeScale(visualScale, visualScale, visualScale))
        .multiply(new Matrix4().makeTranslation(-slotLocal.x, -slotLocal.y, -slotLocal.z));

      // Store the pose relative to the UNEDITED tooth. Editing the tooth can never
      // leave an appliance at a stale world-space position.
      const base = tooth.userData.bmBase as StoredTransform | undefined;
      const toothBase = base
        ? new Matrix4().compose(base.position, base.quaternion, tooth.scale)
        : tooth.matrix.clone();
      const parentWorld = tooth.parent?.matrixWorld || new Matrix4();
      const baseWorld = parentWorld.clone().multiply(toothBase);
      const toothRelative = baseWorld.invert().multiply(world);
      object.matrix.copy(world);
      object.matrixWorldNeedsUpdate = true;
      carrier[arch].add(object);
      let tie: PlacedTie | null = null;
      const mirrored = sourceKey.endsWith("Left");
      if (family !== "molar") {
        // Hidden until assigned; never picked, so tooth selection and the
        // transform gizmo are unaffected.
        const mesh = new Mesh(new BufferGeometry(), applianceMaterial);
        mesh.name = "BM_OTie_" + id;
        mesh.visible = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => {};
        carrier[arch].add(mesh);
        // +X is distal on right-handed placements, so a left-handed one
        // (including the symmetric standard twin) puts mesial at +X.
        tie = {
          mesh, family, mirrored, steelMirrored: !rightHand, planes: oTieCrossingPlanes(family, mirrored),
          type: null, key: "", surface: null, pathKey: "", pose: new Matrix4(), module: null,
        };
      }
      let crown: Float32Array | null = null;
      let solid: CrownSolid | null = null;
      appliances.push({
        id, arch, tooth, model: object, toothRelative, family,
        restSlot: slotLocal.clone().applyMatrix4(world),
        tie,
        outline: outlineOf(sourceKey),
        mirrored,
        elasticSurface: elasticSurfaceOf(sourceKey, mirrored),
        crownSurface: () => (crown ??= crownFacialSurface(tooth, toothRelative.clone().invert())),
        biteCrown: () => (solid ??= new CrownSolid(
          tooth.geometry.getAttribute("position").array, tooth.geometry.getIndex()?.array ?? null)),
        bitePoints: bitePointsOf(sourceKey),
      });
    }
    // Each arch's nominal .016 gauge comes from its original arrangement and
    // stays fixed: editing, hiding or absent teeth never change the wire size.
    const wireReference = { upper: 0, lower: 0 };
    for (const arch of ["upper", "lower"] as const) {
      wireReference[arch] = archwireReferenceRadius(appliances
        .filter((item) => item.arch === arch).sort(byArchSequence(arch)).map((item) => item.restSlot));
    }
    const ligatureRadius = {
      upper: steelLigatureRadius(wireReference.upper),
      lower: steelLigatureRadius(wireReference.lower),
    };
    const wireMaterials = {
      upper: wires.upper.material as MeshStandardMaterial,
      lower: wires.lower.material as MeshStandardMaterial,
    };
    // Never picked; shown with the brackets once a chain is assigned.
    const chains = { upper: makeChain("upper", applianceMaterial), lower: makeChain("lower", applianceMaterial) };
    upper.add(chains.upper);
    lower.add(chains.lower);
    // D6I: never picked; shown with both its brackets and the wire.
    const coilMaterial = new MeshStandardMaterial(COIL_SPRING_FINISH);
    const coils = { upper: makeCoil("upper", coilMaterial), lower: makeCoil("lower", coilMaterial) };
    upper.add(coils.upper);
    lower.add(coils.lower);
    // D6J: never picked; shown with both its hooks.
    const elasticMaterial = new MeshStandardMaterial(INTERARCH_ELASTIC_FINISH);
    const elasticMeshes = { right: makeElastic("right", elasticMaterial), left: makeElastic("left", elasticMaterial) };
    between.add(elasticMeshes.right, elasticMeshes.left);
    // V1-01: never picked; shown only with the opening they illustrate.
    const raiserMaterial = new MeshStandardMaterial(RAISER_FINISH);
    const raisers = { 36: makeRaiser("36", raiserMaterial), 46: makeRaiser("46", raiserMaterial) };
    lower.add(raisers[36], raisers[46]);
    return {
      group, appliances, wires, wireMaterials, wireReference, ligatureRadius, applianceMaterial,
      tieMaterials: new Map(), chains,
      chainBuilds: {
        upper: { range: "", pathKey: "", poses: [], bridges: new Map() },
        lower: { range: "", pathKey: "", poses: [], bridges: new Map() },
      },
      coils, coilMaterial,
      coilDims: { upper: coilSpringDimensions(wireReference.upper), lower: coilSpringDimensions(wireReference.lower) },
      coilBuilds: { upper: emptyCoilBuild(), lower: emptyCoilBuild() },
      spans: new Map(), spanJob: null, spansDue: false, trialModules: new Map(),
      elastics: elasticMeshes, elasticMaterial,
      elasticBuilds: { right: emptyElasticBuild(), left: emptyElasticBuild() },
      elasticProbes: new Map(),
      upper, between, lower, raisers, raiserMaterial,
      bite: { axis: null, hinge: null, swing: null, resting: null, poses: new Map(), revision: 0, wires: "", changedAt: 0, pads: null, job: null, done: false },
      diagnosticError,
    };
  }, [model, library, researchModel, frameManifest]);

  useEffect(() => () => {
    if (!setup) return;
    for (const arch of ["upper", "lower"] as const) {
      setup.wires[arch].geometry.dispose();
      setup.wireMaterials[arch].dispose();
    }
    setup.appliances.forEach((item) => item.tie?.mesh.geometry.dispose());
    setup.chains.upper.geometry.dispose();
    setup.chains.lower.geometry.dispose();
    setup.coils.upper.geometry.dispose();
    setup.coils.lower.geometry.dispose();
    setup.coilMaterial.dispose();
    setup.elastics.right.geometry.dispose();
    setup.elastics.left.geometry.dispose();
    setup.elasticMaterial.dispose();
    setup.raisers[36].geometry.dispose();
    setup.raisers[46].geometry.dispose();
    setup.raiserMaterial.dispose();
    setup.tieMaterials.forEach((material) => material.dispose());
    setup.applianceMaterial.dispose();
  }, [setup]);

  useEffect(() => {
    onDiagnostic?.(setup?.diagnosticError || null);
  }, [onDiagnostic, setup]);

  const tieMaterial = (ligature: Ligature) => {
    const name = ligature.type === "steel" ? "steel" : ligature.colour;
    let material = setup!.tieMaterials.get(name);
    if (!material) {
      material = new MeshStandardMaterial(ligature.type === "steel"
        ? STEEL_LIGATURE_FINISH : O_TIE_COLOURS[ligature.colour].finish);
      setup!.tieMaterials.set(name, material);
    }
    return material;
  };
  const toLocal = useMemo(() => new Matrix4(), []);
  const column = useMemo(() => new Vector3(), []);
  // What is found is reported to the controls only when it changes.
  const spansFound = useRef(onSpans);
  useEffect(() => { spansFound.current = onSpans; }, [onSpans]);
  const spanReport = useRef("");
  useEffect(() => { spanReport.current = ""; }, [setup]);
  // D6J: likewise for the elastics.
  const elasticFit = useRef(onElasticFit);
  useEffect(() => { elasticFit.current = onElasticFit; }, [onElasticFit]);
  const elasticReport = useRef("");
  useEffect(() => { elasticReport.current = ""; }, [setup]);
  const biteReport = useRef(onBite);
  useEffect(() => { biteReport.current = onBite; }, [onBite]);
  useEffect(() => { biteReport.current?.(null); }, [setup]);
  const toArch = useMemo(() => new Matrix4(), []);

  // V1-01. A tooth's matrix in its own arch's frame, in which the lower arch
  // never moves: the world itself for the upper arch and in the original bite.
  const archMatrix = (item: PlacedAppliance, target: Matrix4) => {
    const holder = item.tooth.parent;
    return holder?.name === LOWER_JAW && holder.parent
      ? target.multiplyMatrices(holder.parent.matrixWorld, item.tooth.matrix)
      : target.copy(item.tooth.matrixWorld);
  };

  // The bite as `checkBite` reads it: every tooth present, whatever is in view.
  const biteTeeth = (state: BiteState, only?: readonly string[]): BiteTooth[] => setup!.appliances.flatMap((item) => {
    const pose = !only || only.includes(item.id) ? state.poses.get(item.id) : undefined;
    return pose ? [{
      fdi: item.id, arch: item.arch, crown: item.biteCrown(),
      crownPoints: item.tooth.geometry.getAttribute("position").array, crownToArch: pose,
      attachmentPoints: item.bitePoints(), attachmentToArch: pose.clone().multiply(item.toothRelative),
    }] : [];
  });
  // Both pads or neither: the arch is only drawn open where both are believable.
  const planRaisers = (state: BiteState) => {
    const teeth = biteTeeth(state, RAISER_TEETH.flatMap((fdi) => [fdi, ...RAISER_OPPOSING[fdi]]));
    const rests: RaiserRests = { 36: [], 46: [] };
    let reason = state.hinge ? "" : "the lower front teeth are incomplete";
    for (const fdi of RAISER_TEETH) {
      const mesh = setup!.raisers[fdi];
      mesh.geometry.dispose();
      mesh.geometry = new BufferGeometry();
      if (reason) continue;
      const fitted = planRaiserPad(fdi, teeth, state.hinge!);
      if (fitted.ok) {
        mesh.geometry = buildRaiserGeometry(fitted.pad);
        rests[fdi] = fitted.pad.contacts;
      } else reason = fitted.reason;
    }
    state.pads = reason ? { reason } : { rests };
    return state.pads;
  };
  const biteJob = function* (state: BiteState): Generator<void, ViewerFindings> {
    // Crowns are filed one at a time, on the first check only.
    for (const item of setup!.appliances) {
      if (!state.poses.has(item.id)) continue;
      item.biteCrown();
      yield;
    }
    const teeth = biteTeeth(state);
    const wires: BiteWire[] = [];
    for (const arch of ["upper", "lower"] as const) {
      const ordered = setup!.appliances.filter((item) => item.arch === arch && state.poses.has(item.id)).sort(byArchSequence(arch));
      if (ordered.length < 2) continue;
      const section = archwireSection(wireSpecs[arch].size, setup!.wireReference[arch]);
      wires.push(biteWire(arch, ordered.map((item) => item.id), ordered.map((item) =>
        archwireSeat(item.family, state.poses.get(item.id)!.clone().multiply(item.toothRelative), section)), section));
      yield;
    }
    const original: BiteFindings = yield* checkBite(teeth, wires, null);
    const pads = state.pads ?? planRaisers(state);
    yield;
    const report: BiteReport = {
      original,
      raised: "reason" in pads ? pads : { findings: yield* checkBite(teeth, wires, state.hinge), rests: pads.rests },
    };
    // The bite's own answer never waits for the neighbours'.
    biteReport.current?.(report);
    yield;
    return { ...report, neighbours: yield* neighbourOverlaps(teeth) };
  };

  // Where every tooth present stands, in view or not, and when that last
  // changed: everything checked at rest is checked for these poses.
  const followPoses = () => {
    const state = setup!.bite;
    let moved = false;
    for (const item of setup!.appliances) {
      const pose = state.poses.get(item.id);
      if (fit?.absent.includes(item.id)) {
        if (pose) moved = state.poses.delete(item.id);
        continue;
      }
      archMatrix(item, toArch);
      if (pose?.equals(toArch)) continue;
      state.poses.set(item.id, toArch.clone());
      moved = true;
    }
    if (moved) state.pads = null;
    const wires = wireSpecs.upper.size + wireSpecs.lower.size;
    if (moved || state.wires !== wires) {
      // An unfinished check may already have given the bite's own answer.
      if (state.done || state.job) biteReport.current?.(null);
      Object.assign(state, { wires, changedAt: performance.now(), revision: state.revision + 1, job: null, done: false });
      setup!.trialModules.clear();
    }
  };

  // Keeps the check up to date and returns the opening to show, or null. The
  // pads and the opening are read here once, so they always change together.
  const followBite = (): Matrix4 | null => {
    const state = setup!.bite;
    if (!bite || !model.getObjectByName(LOWER_JAW)) return null;
    const now = performance.now();
    state.axis ??= hingeFor(setup!.appliances);
    state.hinge ??= state.axis && biteOpening(state.axis);
    // Choosing the preview never waits for the check; the check itself waits
    // until an edit has come to rest and then takes a little of each frame.
    if (bite === "raised" && !state.pads) planRaisers(state);
    if (!state.done && !setup!.spansDue && (state.job || now - state.changedAt > BITE_CHECK_WAIT_MS)) {
      state.job ??= biteJob(state);
      while (performance.now() - now < BITE_CHECK_BUDGET_MS) {
        const step = state.job.next();
        if (!step.done) continue;
        Object.assign(state, { job: null, done: true });
        biteReport.current?.(step.value);
        break;
      }
    }
    return bite === "raised" && state.pads && "rests" in state.pads ? state.hinge : null;
  };

  const looked = useRef({ token, frames: 0, told: false });

  useFrame(() => {
    if (!setup) return;
    model.updateWorldMatrix(true, true);
    followPoses();
    const opening = followBite();
    // The bite on show is `opening`, and everything below is worked out for it.
    // Only what is drawn takes its time to get there.
    const state = setup.bite;
    const target = opening ? 1 : 0;
    state.swing = state.swing ? swingOn(state.swing, target, performance.now(), prefersStill()) : swingAt(target);
    const { at: drawn, share } = state.swing;
    const passing = share < 1;
    const resting: Bite | null = passing ? null : opening ? "raised" : "original";
    if (state.resting !== resting) {
      state.resting = resting;
      onBiteRest?.(resting);
    }
    // Long enough since the last change for what is not on show to be checked.
    const rested = performance.now() - setup.bite.changedAt > BITE_CHECK_WAIT_MS;
    // The whole lower arch as one body: crowns, gums, and all it carries.
    const jaw = model.getObjectByName(LOWER_JAW);
    const motion = passing && state.axis ? biteOpening(state.axis, BITE_OPENING.degrees * drawn) : opening ?? AT_REST;
    for (const part of [jaw, lowerTissue, setup.lower]) {
      if (!part || part.matrix.equals(motion)) continue;
      part.matrix.copy(motion);
      part.updateMatrixWorld(true);
    }
    const world = (item: PlacedAppliance) =>
      opening && item.arch === "lower" ? opening.clone().multiply(item.model.matrix) : item.model.matrix;
    const crownWorld = (item: PlacedAppliance) => {
      const pose = state.poses.get(item.id)!;
      return opening && item.arch === "lower" ? opening.clone().multiply(pose) : pose;
    };
    for (const fdi of RAISER_TEETH) {
      const molar = setup.appliances.find((item) => item.id === fdi);
      setup.raisers[fdi].visible = Boolean(opening && molar?.tooth.visible);
      // The pads stay on their teeth until the arch has closed.
      if (passing && drawn > 0 && state.pads && "rests" in state.pads) setup.raisers[fdi].visible = Boolean(molar?.tooth.visible);
    }
    // An arch out of view is hidden as a whole. Its appliances still follow the
    // teeth, so that a choice there can be checked and nothing about it changes.
    for (const arch of ["upper", "lower"] as const) {
      setup[arch].visible = setup.appliances.some((item) => item.arch === arch && item.tooth.visible);
    }
    setup.between.visible = setup.upper.visible && setup.lower.visible;
    const slotRows = { upper: [] as PlacedAppliance[], lower: [] as PlacedAppliance[] };
    // Each arch's present appliances and wire path, kept for the D6I springs below.
    const wirePaths: Partial<Record<GingivaArch, { ordered: PlacedAppliance[]; seats: ArchwireSeat[]; section: WireSection; key: string; radius: number; solid?: ElasticObstacle }>> = {};
    for (const attachment of setup.appliances) {
      const present = !fit?.absent.includes(attachment.id);
      attachment.model.visible = brackets && present && attachment.tooth.visible;
      // A tie is shown below, with its bracket, once its shape follows the wire.
      if (attachment.tie) {
        if (ligatures[attachment.id]) attachment.tie.mesh.visible = false;
        else releaseTie(attachment.tie);
      }
      if (!present) continue;
      attachment.model.matrix.multiplyMatrices(archMatrix(attachment, toArch), attachment.toothRelative);
      attachment.model.matrixWorldNeedsUpdate = true;
      slotRows[attachment.arch].push(attachment);
    }
    // A bracket's place in a chain: where the wire crosses it there and the
    // module that asks for.
    const chainSeat = (item: PlacedAppliance, ordered: PlacedAppliance[], section: WireSection, curve: ReturnType<typeof archwireCurve> | null | undefined) => {
      const tie = item.tie!;
      const index = ordered.indexOf(item);
      toLocal.copy(item.model.matrix).invert();
      const local = oTieWireSection(section, column.setFromMatrixColumn(item.model.matrix, 0).length());
      const at = curve
        ? findOTieWireCrossings(curve, index, ordered.length, toLocal, powerChainCrossingPlanes(tie.family))
        : { plus: null, minus: null };
      const crossings = {
        plus: at.plus && { ...at.plus, ...local },
        minus: at.minus && { ...at.minus, ...local },
      };
      return { crossings, moduleKey: powerChainModuleKey(tie.family, tie.mirrored, crossings), wireT: index / Math.max(1, ordered.length - 1) };
    };
    for (const arch of ["upper", "lower"] as const) {
      const wire = setup.wires[arch];
      const spec = wireSpecs[arch];
      const section = archwireSection(spec.size, setup.wireReference[arch]);
      // A finish change only updates uniforms on this arch's own material.
      const finish = archwireFinish(spec.material, section.kind === "rectangular");
      if (setup.wireMaterials[arch].name !== finish.name) setup.wireMaterials[arch].setValues(finish);
      const ordered = slotRows[arch].sort(byArchSequence(arch));
      wire.visible = archwire && ordered.length >= 2;
      // The wire is seated by its own section in each live slot or lumen.
      const seats = ordered.map((item) => archwireSeat(item.family, item.model.matrix, section));
      const key = archwireGeometryKey(section, seats);
      wirePaths[arch] = { ordered, seats, section, key, radius: wireEnvelopeRadius(section) };
      if (wire.visible && wire.userData.pathKey !== key) {
        wire.userData.pathKey = key;
        const next = buildArchwireGeometry(seats, section);
        wire.geometry.dispose();
        wire.geometry = next;
      }

      // Ligatures read the same wire path whether the wire is shown or hidden,
      // so hiding the wire leaves each one exactly where it was.
      let curve: ReturnType<typeof archwireCurve> | null | undefined;
      ordered.forEach((item, index) => {
        const tie = item.tie;
        const ligature = tie && ligatures[item.id];
        if (!tie || !ligature) return;
        tie.mesh.matrix.copy(item.model.matrix);
        tie.mesh.matrixWorldNeedsUpdate = true;
        tie.mesh.material = tieMaterial(ligature);
        tie.mesh.visible = brackets;
        if (tie.key && tie.type === ligature.type && tie.pathKey === key && tie.pose.equals(item.model.matrix)) return;
        if (curve === undefined) curve = ordered.length >= 2 ? archwireCurve(seats) : null;
        toLocal.copy(item.model.matrix).invert();
        const scale = column.setFromMatrixColumn(item.model.matrix, 0).length();
        const local = oTieWireSection(section, scale);
        const steel = ligature.type === "steel";
        // The steel gauge is fixed per arch in world units; in this bracket's
        // frame it scales with the bracket.
        const radius = setup.ligatureRadius[arch] / scale;
        const planes = steel ? steelCrossingPlanes(tie.family, radius) : tie.planes;
        const at = curve
          ? findOTieWireCrossings(curve, index, ordered.length, toLocal, planes)
          : { plus: null, minus: null };
        const crossings = {
          plus: at.plus && { ...at.plus, ...local },
          minus: at.minus && { ...at.minus, ...local },
        };
        const geometryKey = steel
          ? steelLigatureGeometryKey(tie.family, tie.steelMirrored, radius, crossings)
          : oTieGeometryKey(tie.family, tie.mirrored, crossings);
        if (geometryKey !== tie.key) {
          const next = steel
            ? buildSteelLigatureGeometry(tie.family, tie.steelMirrored, radius, crossings)
            : buildOTieGeometry(tie.family, tie.mirrored, crossings);
          tie.mesh.geometry.dispose();
          tie.mesh.geometry = next;
          tie.key = geometryKey;
          tie.surface = null;
        }
        tie.type = ligature.type;
        tie.pathKey = key;
        tie.pose.copy(item.model.matrix);
      });

      // D6H power chain: one module per shown bracket of the span, bridged
      // only between anatomical neighbours that are both shown, so a hidden
      // tooth never leaves a floating connector. Rebuilt only when the span,
      // the wire path (anchors and section) or a chained bracket's pose
      // changes; a colour change swaps the shared material.
      const chain = chains[arch];
      const links = chain ? ordered.filter((item) => item.tie && chain.teeth.includes(item.id)) : [];
      if (!chain || !links.length) {
        releaseChain(setup, arch);
        continue;
      }
      const chainMesh = setup.chains[arch];
      const build = setup.chainBuilds[arch];
      chainMesh.material = tieMaterial({ type: "o-tie", colour: chain.colour });
      chainMesh.visible = brackets;
      const range = links.map((item) => item.id).join(",");
      if (build.range === range && build.pathKey === key &&
          links.every((item, i) => build.poses[i].equals(item.model.matrix))) continue;
      if (curve === undefined) curve = ordered.length >= 2 ? archwireCurve(seats) : null;
      const wireHalfDepth = section.kind === "round" ? section.radius : section.halfDepth;
      const chainLinks = links.map((item, i) => {
        const tie = item.tie!;
        const { crossings, moduleKey, wireT } = chainSeat(item, ordered, section, curve);
        if (tie.module?.key !== moduleKey) tie.module = buildPowerChainModule(tie.family, tie.mirrored, crossings);
        const previous = links[i - 1];
        return {
          module: tie.module, crossings, matrix: item.model.matrix, wireT,
          linked: Boolean(previous) && ordered.indexOf(previous) === ordered.indexOf(item) - 1 &&
            chain.teeth.indexOf(item.id) - chain.teeth.indexOf(previous.id) === 1,
        };
      });
      const next = buildPowerChainGeometry(chainLinks, curve, wireHalfDepth, build.bridges);
      chainMesh.geometry.dispose();
      chainMesh.geometry = next;
      setup.chainBuilds[arch] = { range, pathKey: key, poses: links.map((item) => item.model.matrix.clone()), bridges: build.bridges };
    }

    // D6I open-coil springs, after the ligatures and chain modules they seat
    // against. An applied spring is evaluated again only when its pair, the
    // wire path, either end bracket's pose or what is shown at either end
    // changes. It is drawn with its brackets and the wire. Too little room, or
    // (V1-02, below) a crown of its own arch in the way, keeps the assignment
    // but draws nothing, and leaves nothing for an elastic to avoid, until it
    // can be drawn again.
    const shownAt = (arch: GingivaArch, item: PlacedAppliance) => {
      const tie = item.tie;
      if (!tie) return { key: "-", points: null };
      if (chains[arch]?.teeth.includes(item.id)) return { key: "c" + (tie.module?.key ?? ""), points: tie.module?.positions ?? null };
      if (ligatures[item.id] && tie.key) return { key: "t" + tie.key, points: tie.mesh.geometry.getAttribute("position").array };
      return { key: "-", points: null };
    };
    // A spring's two brackets, what is shown at them, and its plan between them.
    const springAt = (arch: GingivaArch, spring: CoilSpring) => {
      const path = wirePaths[arch];
      const ordered = path?.ordered ?? [];
      const ia = ordered.findIndex((item) => item.id === spring.start);
      if (!path || ia < 0 || ordered[ia + 1]?.id !== spring.end) return null;
      const ends = [ordered[ia], ordered[ia + 1]] as const;
      const shown = ends.map((item) => shownAt(arch, item));
      const end = (i: 0 | 1): CoilSpringEnd => {
        const { points } = shown[i];
        return { matrix: ends[i].model.matrix, obstacles: points ? [ends[i].outline(), points] : [ends[i].outline()] };
      };
      const last = Math.max(1, ordered.length - 1);
      return {
        path, ends, endsKey: shown.map((item) => item.key).join("|"),
        plan: () => planCoilSpring(archwireCurve(path.seats), ia / last, (ia + 1) / last, end(0), end(1), setup.coilDims[arch], path.radius),
      };
    };
    const evaluate = (arch: GingivaArch, spring: CoilSpring, build: CoilBuild, mesh: Mesh) => {
      const place = springAt(arch, spring);
      if (!place) return null;
      const { path, ends, endsKey } = place;
      const pair = `${spring.start}-${spring.end}`;
      if (build.fit && build.pair === pair && build.pathKey === path.key && build.ends === endsKey &&
          build.poses[0].equals(ends[0].model.matrix) && build.poses[1].equals(ends[1].model.matrix)) return build.fit;
      const result = place.plan();
      mesh.geometry.dispose();
      mesh.geometry = result.ok ? buildCoilSpringGeometry(result.plan) : new BufferGeometry();
      build.pair = pair;
      build.pathKey = path.key;
      build.ends = endsKey;
      build.poses[0].copy(ends[0].model.matrix);
      build.poses[1].copy(ends[1].model.matrix);
      build.fit = result.ok ? "fits" : "room";
      return build.fit;
    };
    const roomNow: Record<string, boolean> = {}; // of the springs drawn, at once
    for (const arch of ["upper", "lower"] as const) {
      const spring = springs[arch];
      const clear = spring && spanClear(setup.spans.get(coilSpringFitKey(arch, spring))?.finding);
      const fitState = clear ? evaluate(arch, spring, setup.coilBuilds[arch], setup.coils[arch]) : null;
      if (!spring || !fitState) {
        releaseCoil(setup, arch);
        continue;
      }
      roomNow[coilSpringFitKey(arch, spring)] = fitState === "fits";
      setup.coils[arch].visible = brackets && archwire && fitState === "fits";
    }

    // V1-02: whether each spring and chain interval asked for runs into a
    // crown. Looked at once the teeth are at rest, a little of each frame, and
    // again only when what it depends on changes: a pose or wire size, or what
    // a spring seats against. Until then the last answer is marked as such.
    const spanSteps = function* ({ kind, arch, start, end }: SpanSubject): Generator<void, SpanFinding> {
      const between = coilSpringPairLabel({ start, end });
      const parts: Array<{ at: string; points: Float32Array }> = [];
      if (kind === "spring") {
        const result = springAt(arch, { start, end })!.plan();
        if (!result.ok) return { own: [], original: [], raised: [], room: false };
        yield;
        parts.push({ at: between, points: buildCoilSpringGeometry(result.plan).getAttribute("position").array as Float32Array });
      } else {
        const { ordered, seats, section } = wirePaths[arch]!;
        const curve = archwireCurve(seats);
        const links = [];
        for (const fdi of [start, end]) {
          const item = ordered.find(({ id }) => id === fdi)!;
          const tie = item.tie!;
          const { crossings, moduleKey, wireT } = chainSeat(item, ordered, section, curve);
          const module = [tie.module, setup.trialModules.get(moduleKey)].find((made) => made?.key === moduleKey)
            ?? buildPowerChainModule(tie.family, tie.mirrored, crossings);
          setup.trialModules.set(moduleKey, module);
          links.push({ module, crossings, matrix: item.model.matrix, wireT, linked: fdi === end });
          yield;
        }
        const points = buildPowerChainGeometry(links, curve, section.kind === "round" ? section.radius : section.halfDepth)
          .getAttribute("position").array as Float32Array;
        const rim = links[0].module.positions.length; // one module's points, then the other's, then the ribbon's
        parts.push({ at: start, points: points.subarray(0, rim) }, { at: end, points: points.subarray(rim, rim * 2) },
          { at: between, points: points.subarray(rim * 2) });
      }
      yield;
      const crowns: PartCrown[] = setup.appliances.flatMap((item) => {
        const pose = setup.bite.poses.get(item.id);
        if (!pose) return [];
        const { geometry } = item.tooth;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const ball = geometry.boundingSphere!.clone().applyMatrix4(pose);
        return [{ fdi: item.id, arch: item.arch, centre: ball.center, radius: ball.radius, crownToArch: pose, solid: item.biteCrown }];
      });
      return { ...(yield* checkPart(parts, arch, crowns, setup.bite.hinge)), room: true };
    };
    const asked = spans.flatMap((subject) => {
      const place = springAt(subject.arch, subject);
      return place ? [{ subject, stamp: `${setup.bite.revision}|${subject.kind === "spring" ? place.endsKey : ""}` }] : [];
    });
    const due = asked.filter(({ subject, stamp }) => setup.spans.get(subject.key)?.stamp !== stamp);
    if (!due.some(({ subject, stamp }) => setup.spanJob?.key === subject.key && setup.spanJob.stamp === stamp)) setup.spanJob = null;
    const began = performance.now();
    while (rested && due.length && performance.now() - began < BITE_CHECK_BUDGET_MS) {
      setup.spanJob ??= { key: due[0].subject.key, stamp: due[0].stamp, steps: spanSteps(due[0].subject) };
      const { key, stamp, steps } = setup.spanJob;
      const step = steps.next();
      if (!step.done) continue;
      setup.spans.set(key, { stamp, finding: step.value });
      setup.spanJob = null;
      due.splice(due.findIndex(({ subject }) => subject.key === key), 1);
    }
    setup.spansDue = due.length > 0;
    const spansNow: Record<string, SpanFinding> = {};
    for (const { subject: { key }, stamp } of asked) {
      const known = setup.spans.get(key);
      if (!known) continue;
      spansNow[key] = { ...known.finding, room: roomNow[key] ?? known.finding.room, ...(known.stamp === stamp ? {} : { checking: true }) };
    }
    const reported = JSON.stringify(spansNow);
    if (reported !== spanReport.current) {
      spanReport.current = reported;
      spansFound.current?.(spansNow);
    }

    // D6J interarch elastics, last: they lie over everything above. One is
    // planned again only when its configuration, or a pose, wire size or
    // attachment shown on its side changes, never for the camera or a hidden
    // layer. It is drawn with its brackets, where both arches are in view;
    // where it cannot be drawn credibly the assignment stays and nothing is
    // drawn until it can be again.
    // Both hooks turn by the same share, so the elastic between them does too.
    // One without a shape in both bites is drawn once the arch has arrived.
    const followPassage = (build: ElasticBuild, mesh: Mesh, current: boolean) => {
      if (passing && !build.passage) mesh.visible = false;
      if (!build.passage || !current) return;
      const { from, to } = build.passage;
      for (const name of ["position", "normal"] as const) {
        const attribute = mesh.geometry.getAttribute(name) as BufferAttribute;
        const values = attribute.array as Float32Array;
        if (passing) for (let i = 0; i < values.length; i++) values[i] = between(from[name][i], to[name][i], share);
        else values.set(to[name]);
        attribute.needsUpdate = true;
      }
      if (!passing) build.passage = null;
    };
    const elasticStates: Record<string, ElasticFinding> = {};
    let planned = false;
    for (const side of ELASTIC_SIDES) {
      const assigned = elastics[side];
      if (!assigned) releaseElastic(setup, side);
      else setup.elastics[side].visible = false;
      if (!assigned && !elasticProbe) continue;
      const nearby = (["upper", "lower"] as const).flatMap((arch) => (wirePaths[arch]?.ordered ?? [])
        .filter((item) => (item.id[0] === "1" || item.id[0] === "4") === (side === "right")));
      // A chain or spring mesh is remade by any edit in its arch, so it is known
      // here by its span or pair: its shape on this side then follows from the
      // chain modules, ligatures and poses here.
      const layout = [
        wirePaths.upper?.radius, wirePaths.upper?.ordered.length, wirePaths.lower?.radius, wirePaths.lower?.ordered.length,
        ...nearby.map((item) => [item.id, item.tie && ligatures[item.id] ? item.tie.mesh.geometry.id : "", item.tie?.module?.key ?? ""].join(":")),
        ...(["upper", "lower"] as const).flatMap((arch) =>
          [setup.chainBuilds[arch].range, setup.coilBuilds[arch].pair, setup.coilBuilds[arch].fit]),
      ].join("|");
      // The path as things stand or, to find what blocks it, `without` one tooth.
      const plan = (elastic: ElasticClass, build: ElasticBuild, now: boolean, without?: string) => {
        const ends = INTERARCH_ELASTIC_ENDS[side][elastic];
        const canine = nearby.find((item) => item.id === ends.canine);
        const molar = nearby.find((item) => item.id === ends.molar);
        if (!canine || !molar) return null;
        if (!without && build.fit && build.elastic === elastic && build.key === layout &&
            nearby.every((item, i) => build.poses[i].equals(world(item)))) return build.fit;
        if (!now) return null;
        const obstacles: ElasticObstacle[] = nearby.flatMap((item) => {
          // The central incisors only steer the wire here.
          if (item.id[1] === "1" || item.id === without) return [];
          const list = [
            { points: item.elasticSurface(item === canine || item === molar), matrix: world(item) },
            { points: item.crownSurface(), matrix: crownWorld(item) },
          ];
          if (item.tie && ligatures[item.id]) {
            // Its surface, not its vertices: they stand far apart along a
            // straight steel strand.
            const { attributes, index } = item.tie.mesh.geometry;
            item.tie.surface ??= surfacePoints(attributes.position.array, index ? index.array : null, 0.5);
            list.push({ points: item.tie.surface, matrix: world(item) });
          }
          return list;
        });
        for (const arch of ["upper", "lower"] as const) {
          const path = wirePaths[arch];
          const placed = arch === "lower" ? opening : null;
          // The wire's own section: the same whether it is shown.
          if (path && path.seats.length >= 2) {
            path.solid ??= { ...archwireObstacle(path.seats, path.section), matrix: placed };
            obstacles.push(path.solid);
          }
          for (const mesh of [setup.chains[arch], setup.coils[arch]]) {
            const shape = mesh.geometry.getAttribute("position");
            if (shape) obstacles.push({ points: shape.array, matrix: placed });
          }
        }
        // The pad on show on this side; its shape follows from the poses above.
        const pad = opening && setup.raisers[side === "right" ? 46 : 36].geometry.getAttribute("position");
        if (pad) obstacles.push({ points: pad.array, matrix: opening });
        const hook = (item: PlacedAppliance, family: ElasticHook["family"]): ElasticHook =>
          ({ family, mirrored: item.mirrored, matrix: world(item) });
        const result = planInterarchElastic(hook(canine, "canine"), hook(molar, "molar"), obstacles);
        planned = true;
        if (without) {
          if (result.ok) Object.assign(build, { by: without, suspects: [] });
          return build.fit;
        }
        const before = passing && build.fit === "fits" && result.ok && build.elastic === elastic && build === setup.elasticBuilds[side]
          ? elasticShape(setup.elastics[side].geometry) : null;
        build.elastic = elastic;
        build.key = layout;
        build.poses = nearby.map((item) => world(item).clone());
        build.fit = result.ok ? "fits" : result.reason;
        build.tight = result.ok && result.plan.clearance < 0;
        build.by = null;
        build.suspects = build.fit === "blocked" ? elasticSuspects(ends).filter((fdi) => nearby.some(({ id }) => id === fdi)) : [];
        if (build === setup.elasticBuilds[side]) {
          const mesh = setup.elastics[side];
          mesh.geometry.dispose();
          mesh.geometry = result.ok ? buildInterarchElasticGeometry(result.plan) : new BufferGeometry();
          build.passage = before && { from: before, to: elasticShape(mesh.geometry) };
        }
        return build.fit;
      };
      for (const elastic of ELASTIC_CLASSES) {
        const name = elasticFitKey(side, elastic);
        const probe = elastic !== assigned;
        if (probe && !elasticProbe) continue;
        if (probe && !setup.elasticProbes.has(name)) setup.elasticProbes.set(name, emptyElasticBuild());
        const build = probe ? setup.elasticProbes.get(name)! : setup.elasticBuilds[side];
        // The one on show follows a drag. The choices not in use, and one out of
        // view, wait for the teeth to rest: at most one plan per frame.
        const state = plan(elastic, build, probe ? rested && !planned : setup.between.visible || rested);
        if (!probe) setup.elastics[side].visible = brackets && state === "fits";
        if (!probe) followPassage(build, setup.elastics[side], state !== null);
        if (state === "blocked" && build.suspects.length && rested && !planned) plan(elastic, build, true, build.suspects.shift());
        if (!build.fit || build.elastic !== elastic) continue;
        elasticStates[name] = {
          fit: build.fit, ...(build.by ? { by: build.by } : {}), ...(build.tight ? { tight: true } : {}), ...(state ? {} : { checking: true }),
          ...(build.fit === "blocked" && build.suspects.length ? { naming: true } : {}),
        };
      }
    }
    const elasticsReported = JSON.stringify(elasticStates);
    if (elasticsReported !== elasticReport.current) {
      elasticReport.current = elasticsReported;
      elasticFit.current?.(elasticStates);
    }

    // On the second frame of the same: the first may come before the teeth have
    // been put where they were moved to.
    if (looked.current.token !== token) looked.current = { token, frames: 0, told: false };
    else if (++looked.current.frames > 1 && onLooked && !looked.current.told) {
      looked.current.told = true;
      onLooked(token);
    }

    // V1-04: a comparison only leaves something undrawn. Everything above has
    // already treated it as it is, so nothing else changes and it comes back as
    // it was.
    if (!taken.length) return;
    for (const arch of ["upper", "lower"] as const) {
      const hidden = hiddenAt(taken, arch);
      for (const item of setup.appliances) if (item.arch === arch && item.tie && hidden.includes("ligatures")) item.tie.mesh.visible = false;
      if (hidden.includes("chain")) setup.chains[arch].visible = false;
      if (hidden.includes("spring")) setup.coils[arch].visible = false;
    }
    for (const side of ELASTIC_SIDES) if (hiddenAt(taken, side).includes("elastics")) setup.elastics[side].visible = false;
  });

  return setup ? <primitive object={setup.group} /> : null;
}

// How far attachments stand off the crowns, as a share of the crowns' radius.
const ATTACHMENT_ROOM = 0.05;
// V1-04, the appliance preview: how near a preset may come, in model radii; the
// height kept at the top of the stage for the selected tooth's name (CSS px);
// and how long the camera takes to a tooth and back.
const WORKSPACE_NEAREST = 1.95;
const STAGE_TOP = 40;
const FLIGHT_MS = 380;

// Where the camera stands: `shift` is how far the picture is moved aside for an
// open panel, `fitted` the free area that was worked out for.
type Framing = { position: Vector3; target: Vector3; shift: [number, number]; fitted: string };
export type CameraMoves = {
  // To a tooth, or to two that overlap: from their facial side or, to see a
  // movement along that direction, from beside it. Where the camera stood is kept.
  // `span`: the first and last tooth of something that runs between them.
  focus: (fdis: readonly string[], from: "facial" | "beside", span?: boolean) => void;
  back: () => void; // exactly there again
  // V1-05: where the camera stands or is on its way to, with what it may go back
  // to, and the way there again later.
  keep: () => CameraKept | null;
  restore: (kept: CameraKept) => void;
};
type Placed = { nonce: number; view: ViewName; bounds: object; position: Vector3; canvas: string };
export type CameraKept = { at: Framing; saved: Framing | null; placed: Placed | null; nearest: number };

// Gives the assistant the camera of each frame, once it has been placed.
function AssistantView({ eyes }: { eyes: RefObject<AssistantEyes | null> }) {
  const { camera, size } = useThree();
  useFrame(() => eyes.current?.(camera, size.width, size.height));
  return null;
}

function ViewerControls({
  model,
  selected,
  mode,
  view,
  viewNonce,
  onToothEdit,
  readOnly = false,
  researchModel = false,
  tissue = null,
  occlusalViews = false,
  toolbar = null,
  handles = true,
  onDrag,
  frames = null,
  moves,
  onAway,
}: {
  model: Group;
  selected: Object3D | null;
  mode: TransformMode;
  view: ViewName;
  viewNonce: number;
  onToothEdit?: (fdi: string, edit: PhotoToothOffset) => void;
  readOnly?: boolean;
  researchModel?: boolean;
  tissue?: StationaryTissue | null;
  occlusalViews?: boolean;
  toolbar?: RefObject<HTMLDivElement | null> | null; // Fits the presets to the space the toolbar and an open panel leave
  handles?: boolean; // Whether a selected tooth carries the 3D handles
  onDrag?: (at: "start" | "end") => void; // A drag of the handles; "end" only if the tooth moved
  frames?: Map<string, LandmarkFrame> | null;
  moves?: RefObject<CameraMoves | null>;
  onAway?: (away: boolean) => void; // The camera has left a framing it can return to
}) {
  const { camera, gl, scene, size } = useThree();
  const orbitRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const selectedRef = useRef<Object3D | null>(selected);
  // The preset the camera stands at or is on its way to, and the canvas it was
  // fitted to.
  const placedRef = useRef<Placed | null>(null);
  const editRef = useRef(onToothEdit);
  useEffect(() => { editRef.current = onToothEdit; }, [onToothEdit]);
  const dragRef = useRef(onDrag);
  useEffect(() => { dragRef.current = onDrag; }, [onDrag]);
  const awayRef = useRef(onAway);
  useEffect(() => { awayRef.current = onAway; }, [onAway]);
  const shiftRef = useRef<[number, number]>([0, 0]);
  const savedRef = useRef<Framing | null>(null);
  const flightRef = useRef<{ from: Framing; to: Framing; started: number; ms: number; fitting?: boolean; done?: () => void } | null>(null);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  // Fits the current preset again, while the camera still stands at it.
  const refitRef = useRef<() => void>(() => undefined);

  const bounds = useMemo(() => {
    const box = new Box3();

    model.traverse((object) => {
      if (object instanceof Mesh && isTooth(object)) {
        box.expandByObject(object);
      }
    });

    if (box.isEmpty()) {
      box.setFromObject(model);
    }
    // Close inspection keeps the crown-based zoom limit; framing includes the
    // complete stationary tissue (shown or not) so its bases are never clipped.
    const toothRadius = Math.max(1, box.getSize(new Vector3()).length() / 2);
    if (tissue) box.expandByObject(tissue.group);

    const center = box.getCenter(new Vector3());
    const radius = Math.max(1, box.getSize(new Vector3()).length() / 2);
    return { center, radius, toothRadius };
  }, [model, tissue]);

  // Crown and gum surface points per arch at the original positions, for
  // fitting a preset: enough of them to outline the model.
  const outline = useMemo(() => {
    if (!toolbar) return null;
    const arches: Record<GingivaArch, Float32Array[]> = { upper: [], lower: [] };
    const sample = (mesh: Mesh, arch: GingivaArch) => {
      const position = mesh.geometry.getAttribute("position");
      const step = Math.max(1, Math.floor(position.count / 400));
      const points = new Float32Array(Math.ceil(position.count / step) * 3);
      const vertex = new Vector3();
      for (let i = 0; i * step < position.count; i++) {
        vertex.fromBufferAttribute(position, i * step).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3);
      }
      arches[arch].push(points);
    };
    model.updateWorldMatrix(true, true);
    model.traverse((object) => {
      if (!(object instanceof Mesh) || !isTooth(object)) return;
      const fdi = fdiForToothId(String(object.userData.structureId || object.name || ""));
      if (fdi) sample(object, archForFdi(fdi));
    });
    if (tissue) GINGIVA_ARCHES.forEach((arch) => sample(tissue.arches[arch], arch));
    return arches;
  }, [model, tissue, toolbar]);

  // The canvas below the selected tooth's name, and the inspector over it. A
  // notice comes and goes over the model without moving it.
  const [free, setFree] = useState<{ canvas: Area; panel: Area | null } | null>(null);
  useEffect(() => {
    const bar = toolbar?.current;
    if (!bar) return;
    const read = () => {
      const origin = gl.domElement.getBoundingClientRect();
      // Where it comes to rest, however far it has still to slide. To the half
      // pixel: measured on the move it differs by a hair, and would be fitted again.
      const within = (element: Element): Area => {
        const box = element.getBoundingClientRect();
        const { m41: aside, m42: down } = new DOMMatrixReadOnly(getComputedStyle(element).transform);
        const [left, top, right, bottom] = [
          box.left - aside - origin.left, box.top - down - origin.top,
          box.right - aside - origin.left, box.bottom - down - origin.top,
        ].map((edge) => Math.round(edge * 2) / 2);
        return { left, top, right, bottom };
      };
      const panel = bar.querySelector('[role="dialog"]:not([data-leaving])');
      const next = {
        canvas: { left: 0, right: origin.width, top: STAGE_TOP, bottom: origin.height },
        panel: panel ? within(panel) : null,
      };
      setFree((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };
    read();
    const resized = new ResizeObserver(read);
    resized.observe(bar);
    resized.observe(gl.domElement);
    const panels = new MutationObserver(read); // a panel opening or closing
    panels.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-leaving"] });
    return () => {
      resized.disconnect();
      panels.disconnect();
    };
  }, [toolbar, gl.domElement]);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.enablePan = true;
    orbit.rotateSpeed = 0.65;
    orbit.zoomSpeed = 0.8;
    orbit.panSpeed = 0.6;
    orbit.minDistance = bounds.toothRadius * 1.15;
    orbit.maxDistance = bounds.radius * 7;
    orbit.target.copy(bounds.center);
    orbitRef.current = orbit;

    const transform = new TransformControls(camera, gl.domElement);
    transform.setMode(mode);
    transform.setSize(0.72);
    scene.add(transform.getHelper());
    transformRef.current = transform;

    // The clinician's own hand on the camera always wins. A fit that a mere
    // press has stopped is finished once the hand lets go.
    let stopped = false;
    const onOrbitStart = () => {
      stopped = Boolean(flightRef.current?.fitting && placedRef.current);
      if (stopped) placedRef.current!.position.copy(camera.position);
      flightRef.current = null;
    };
    const onOrbitEnd = () => { if (stopped) refitRef.current(); };
    orbit.addEventListener("start", onOrbitStart);
    orbit.addEventListener("end", onOrbitEnd);

    let moved = false;
    const onMouseDown = () => {
      onOrbitStart();
      orbit.enabled = false;
      moved = false;
      dragRef.current?.("start");
    };
    const onMouseUp = () => {
      orbit.enabled = true;
      refitRef.current();
      if (moved) dragRef.current?.("end");
    };
    const onObjectChange = () => {
      const current = selectedRef.current;
      if (!current || !isTooth(current)) return;
      moved = true;
      const fdi = fdiForToothId(String(current.userData.structureId || current.name || ""));
      const base = current.userData.bmBase as StoredTransform | undefined;
      if (fdi && base && editRef.current) {
        const shift = current.position.clone().sub(base.position);
        const localRotation = new Euler().setFromQuaternion(
          base.quaternion.clone().invert().multiply(current.quaternion), "XYZ",
        );
        const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
        const limit = researchModel
          ? Number(current.userData.bmCorrectionLimit) || 0.24 : 0.24;
        const edit: PhotoToothOffset = {
          position: [clamp(shift.x, limit), clamp(shift.y, limit), clamp(shift.z, limit)],
          rotation: [clamp(localRotation.x, researchModel ? 0.55 : 0.32),
            clamp(localRotation.y, researchModel ? 0.55 : 0.32),
            clamp(localRotation.z, researchModel ? 0.55 : 0.32)],
        };
        current.position.copy(base.position).add(new Vector3(...edit.position));
        current.quaternion.copy(base.quaternion).multiply(
          new Quaternion().setFromEuler(new Euler(...edit.rotation)),
        );
        current.userData.bmTarget = {
          position: current.position.clone(),
          quaternion: current.quaternion.clone(),
        } satisfies StoredTransform;
        editRef.current(fdi, edit);
      }
    };

    transform.addEventListener("mouseDown", onMouseDown);
    transform.addEventListener("mouseUp", onMouseUp);
    transform.addEventListener("objectChange", onObjectChange);

    return () => {
      transform.detach();
      transform.removeEventListener("mouseDown", onMouseDown);
      transform.removeEventListener("mouseUp", onMouseUp);
      transform.removeEventListener("objectChange", onObjectChange);
      scene.remove(transform.getHelper());
      transform.dispose();
      orbit.removeEventListener("start", onOrbitStart);
      orbit.removeEventListener("end", onOrbitEnd);
      orbit.dispose();
      flightRef.current = null;
      transformRef.current = null;
      orbitRef.current = null;
    };
  }, [bounds.center, bounds.radius, bounds.toothRadius, camera, gl.domElement, scene, researchModel]);

  useEffect(() => {
    const orbit = orbitRef.current;
    const transform = transformRef.current;
    if (!orbit || !transform) return;

    transform.setMode(mode);
    if (selected?.visible && !readOnly && handles) transform.attach(selected);
    else transform.detach();
  }, [mode, selected, readOnly, handles]);

  // Moves the picture aside in the canvas without turning the camera.
  const setShift = (x: number, y: number) => {
    shiftRef.current = [x, y];
    if (!(camera instanceof PerspectiveCamera)) return;
    if (x || y) camera.setViewOffset(size.width, size.height, -x, -y, size.width, size.height);
    else camera.clearViewOffset();
  };
  const fitted = JSON.stringify([free, size.width, size.height]);
  const fittedRef = useRef(fitted);
  fittedRef.current = fitted;
  const standing = (): Framing => ({
    position: camera.position.clone(), target: orbitRef.current!.target.clone(), shift: [...shiftRef.current], fitted,
  });
  const fly = (to: Framing, ms: number, more: { fitting?: boolean; done?: () => void } = {}) => {
    const orbit = orbitRef.current!;
    // What is left of the last turn is spent now, so it cannot carry on later.
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = true;
    flightRef.current = { from: standing(), to, started: performance.now() - (prefersStill() ? ms : 0), ms, ...more };
  };

  useEffect(() => {
    const orbit = orbitRef.current;
    if (!orbit) return;

    // Occlusal inspection looks at each arch from its biting side (upper from
    // below, lower from above) with the patient's right on the viewer's left.
    // Keeping the camera Y-up and just in front of the orbit pole puts the
    // upper incisors at the top and the lower at the bottom, and free orbit
    // from there stays upright. The generic viewer keeps its views.
    const occlusal = view === "Upper" || view === "Lower";
    const upright = occlusalViews && occlusal;
    const upperY = occlusalViews ? -1 : 1;
    const direction =
      view === "Right"
        ? new Vector3(-1, 0, 0)
        : view === "Left"
          ? new Vector3(1, 0, 0)
          : view === "Upper"
            ? new Vector3(0, upperY, upright ? 0.002 : 0)
            : view === "Lower"
              ? new Vector3(0, -upperY, upright ? 0.002 : 0)
              : new Vector3(0, 0, 1);
    direction.normalize();

    // The usual distance, or as far back and aside as the free area needs. Beside
    // an inspector that opens or closes the model moves along with it.
    const place = (ease: boolean) => {
      let distance = bounds.radius * 2.55;
      let shift: [number, number] | null = null;
      if (outline && free && camera instanceof PerspectiveCamera) {
        distance = bounds.radius * WORKSPACE_NEAREST;
        const back = direction;
        const right = new Vector3().crossVectors(camera.up, back).normalize();
        const placement = placeView({
          points: view === "Upper" ? outline.upper : view === "Lower" ? outline.lower : [...outline.upper, ...outline.lower],
          centre: bounds.center, right, up: new Vector3().crossVectors(back, right), back,
          fov: camera.fov, width: size.width, height: size.height,
          areas: freeAreas(free.canvas, free.panel),
          preferred: distance, farthest: bounds.radius * 7, pad: bounds.toothRadius * ATTACHMENT_ROOM,
        });
        distance = placement.distance;
        shift = placement.shift;
      }
      const position = bounds.center.clone().addScaledVector(direction, distance);
      if (ease && shift) fly({ position, target: bounds.center.clone(), shift, fitted }, INSPECTOR_MS, { fitting: true });
      else {
        flightRef.current = null;
        if (shift) setShift(...shift);
        orbit.target.copy(bounds.center);
        camera.position.copy(position);
        camera.lookAt(bounds.center);
        orbit.update();
      }
      placedRef.current = { nonce: viewNonce, view, bounds, position, canvas };
    };
    const canvas = free ? JSON.stringify([free.canvas, size.width, size.height]) : "";

    camera.up.set(
      0,
      occlusal && !upright ? 0 : 1,
      occlusal && !upright ? (view === "Upper" ? -1 : 1) : 0,
    );

    // A preset is taken when it is chosen. Afterwards a new free area fits it
    // again only if the camera was not turned, moved or zoomed since, and never
    // under a tooth being dragged.
    refitRef.current = () => {
      const placed = placedRef.current;
      const chosen = !placed || placed.nonce !== viewNonce || placed.view !== view || placed.bounds !== bounds;
      const still = placed && (flightRef.current?.fitting || (camera.position.distanceTo(placed.position) < bounds.radius * 1e-3 &&
        orbit.target.distanceTo(bounds.center) < bounds.radius * 1e-3));
      if (chosen) {
        // A preset is a new framing, not one to come back from.
        flightRef.current = null;
        savedRef.current = null;
        orbit.minDistance = bounds.toothRadius * 1.15;
        awayRef.current?.(false);
      }
      if (chosen || (toolbar && still && !transformRef.current?.dragging)) place(!chosen && canvas !== "" && placed!.canvas === canvas);
    };
    refitRef.current();
  }, [bounds, outline, free, size.width, size.height, camera, view, viewNonce, occlusalViews, toolbar]);

  // V1-04: to a tooth and back.
  useEffect(() => {
    if (!moves || !toolbar) return;
    moves.current = {
      focus: (fdis, from, span = false) => {
        const ball = new Sphere().makeEmpty();
        let crown = 0;
        model.traverse((object) => {
          if (!(object instanceof Mesh) || !isTooth(object) || !fdis.includes(fdiForToothId(String(object.userData.structureId || object.name || "")) ?? "")) return;
          object.updateWorldMatrix(true, false);
          if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
          const own = object.geometry.boundingSphere!.clone().applyMatrix4(object.matrixWorld);
          crown = Math.max(crown, own.radius);
          ball.union(own);
        });
        const turned = fdis.flatMap((fdi) => frames?.get(fdi) ?? []);
        if (ball.isEmpty() || turned.length !== fdis.length || !free || !(camera instanceof PerspectiveCamera) || !orbitRef.current) return;
        const direction = turned.reduce((sum, frame) => sum.add(new Vector3(...frame.facial).setY(0).normalize()), new Vector3()).normalize();
        if (from === "beside") {
          direction.multiplyScalar(0.62).addScaledVector(new Vector3(...turned[0].mesiodistal).setY(0).normalize(), -0.78);
        }
        // A little from the biting side, or level between two arches.
        const arches = new Set(fdis.map(archForFdi));
        const biting = arches.size > 1 ? 0 : arches.has("upper") ? -1 : 1;
        direction.y = biting * (from === "beside" ? 0.3 : 0.12);
        direction.normalize();
        // The crown and the one on either side, in the middle of the free area.
        const area = freeAreas(free.canvas, free.panel)
          .reduce((a, b) => ((b.right - b.left) * (b.bottom - b.top) > (a.right - a.left) * (a.bottom - a.top) ? b : a));
        // A span needs its height less than its length.
        const room = Math.min(area.right - area.left, (area.bottom - area.top) * (span ? 1.3 : 1)) / 2;
        const reach = span ? ball.radius + crown * 0.9 : ball.radius * (fdis.length > 1 ? 1.5 : 2.3);
        const focal = size.height / 2 / Math.tan((camera.fov * Math.PI) / 360);
        const target = ball.center.clone();
        // A fit under way counts as finished: that is where Back leads.
        savedRef.current ??= flightRef.current?.fitting ? flightRef.current.to : standing();
        awayRef.current?.(true);
        const position = target.clone().addScaledVector(direction, (focal * reach) / room);
        orbitRef.current.minDistance = Math.min(orbitRef.current.minDistance, position.distanceTo(target) * 0.5);
        fly({
          target, position,
          shift: [(area.left + area.right - size.width) / 2, (area.top + area.bottom - size.height) / 2], fitted,
        }, FLIGHT_MS);
      },
      back: () => {
        const saved = savedRef.current;
        if (!saved || !orbitRef.current) return;
        fly(saved, FLIGHT_MS, { done: () => {
          savedRef.current = null;
          orbitRef.current!.minDistance = bounds.toothRadius * 1.15;
          awayRef.current?.(false);
          // A preset left in another free area is fitted to this one.
          if (saved.fitted !== fittedRef.current) refitRef.current();
        } });
      },
      keep: () => (orbitRef.current ? {
        at: flightRef.current?.to ?? standing(), saved: savedRef.current, placed: placedRef.current && { ...placedRef.current }, nearest: orbitRef.current.minDistance,
      } : null),
      restore: ({ at, saved, placed, nearest }) => {
        if (!orbitRef.current) return;
        savedRef.current = saved;
        placedRef.current = placed;
        awayRef.current?.(Boolean(saved));
        orbitRef.current.minDistance = Math.min(orbitRef.current.minDistance, nearest);
        fly(at, FLIGHT_MS, { done: () => {
          orbitRef.current!.minDistance = nearest;
          if (at.fitted !== fittedRef.current) refitRef.current();
        } });
      },
    };
    return () => { moves.current = null; };
  });

  useFrame(() => {
    const flight = flightRef.current;
    const orbit = orbitRef.current;
    if (flight && orbit) {
      const { from, to } = flight;
      const passed = Math.min(1, (performance.now() - flight.started) / flight.ms);
      const share = eased(passed);
      if (passed === 1) {
        orbit.target.copy(to.target);
        camera.position.copy(to.position);
        setShift(...to.shift);
        flightRef.current = null;
        flight.done?.();
      } else {
        const [a, b] = [from, to].map(({ position, target }) => position.clone().sub(target));
        const turn = new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
        orbit.target.lerpVectors(from.target, to.target, share);
        camera.position.copy(a).applyQuaternion(new Quaternion().slerp(turn, share))
          .setLength(MathUtils.lerp(a.length(), b.length(), share)).add(orbit.target);
        setShift(MathUtils.lerp(from.shift[0], to.shift[0], share), MathUtils.lerp(from.shift[1], to.shift[1], share));
      }
    }
    orbit?.update();
  });

  return null;
}

// V1-04: names the selected tooth beside its crown and, once a direction is
// chosen, stands an arrow at either end of it, outside the crown. Drawn over the
// canvas from the camera of the same frame; nothing here is part of the model.
function ToothMarker({ tooth, arch, frame, direction, marker, onSeen }: {
  tooth: Object3D | null;
  arch: GingivaArch;
  frame: LandmarkFrame | null;
  direction: AdjustDirection | null;
  marker: RefObject<SVGSVGElement | null>;
  onSeen?: (seen: SeenDirection | null) => void;
}) {
  const { camera, size } = useThree();
  const reported = useRef("");
  const seenRef = useRef(onSeen);
  useEffect(() => { seenRef.current = onSeen; }, [onSeen]);
  // How far the crown reaches along an axis from its middle, as it stood when
  // the direction was chosen.
  const reach = useMemo(() => {
    if (!(tooth instanceof Mesh) || !frame) return null;
    tooth.updateWorldMatrix(true, false);
    const position = tooth.geometry.getAttribute("position");
    const centre = new Vector3().setFromMatrixPosition(tooth.matrixWorld);
    const vertex = new Vector3();
    const along = (axis: Vector3) => {
      const ends: [number, number] = [0, 0];
      for (let i = 0; i < position.count; i += 3) {
        const at = vertex.fromBufferAttribute(position, i).applyMatrix4(tooth.matrixWorld).sub(centre).dot(axis);
        ends[0] = Math.min(ends[0], at);
        ends[1] = Math.max(ends[1], at);
      }
      return ends;
    };
    const facial = new Vector3(...frame.facial).normalize();
    const long = new Vector3(...frame.long_axis).normalize();
    const mesial = new Vector3(...frame.mesiodistal).normalize().negate();
    return {
      facial, long, facialEnd: along(facial)[1], longEnd: along(long)[1],
      // A turn is shown at the crown's mesial side, which it carries in or out.
      from: direction?.about ? mesial.multiplyScalar(along(mesial)[1] * 0.9) : new Vector3(),
      ends: direction ? (direction.about ? [-0.15, 0.15] : along(direction.along)) : [0, 0],
    };
  }, [tooth, frame, direction]);

  useFrame(() => {
    const svg = marker.current;
    if (!svg) return;
    const tag = svg.querySelector<SVGGElement>(".clinical-viewer__tag");
    const arrows = svg.querySelectorAll<SVGGElement>(".clinical-viewer__end");
    const report = (seen: SeenDirection | null) => {
      const next = JSON.stringify(seen);
      if (next === reported.current) return;
      reported.current = next;
      seenRef.current?.(seen);
    };
    const shown = Boolean(tooth && reach && tooth.visible);
    tag?.toggleAttribute("hidden", !shown);
    if (!shown || !tooth || !reach) { report(null); return; }
    const centre = new Vector3().setFromMatrixPosition(tooth.matrixWorld);
    const onScreen = (offset: Vector3) => {
      const at = centre.clone().add(offset).project(camera);
      return { x: ((at.x + 1) / 2) * size.width, y: ((1 - at.y) / 2) * size.height };
    };
    const middle = onScreen(new Vector3());
    // Beyond the gingival end of the crown or, seen from its biting side, beyond
    // its facial one.
    const ways = [reach.long.clone().multiplyScalar(reach.longEnd), reach.facial.clone().multiplyScalar(reach.facialEnd)].map((offset) => {
      const at = onScreen(offset);
      return { at, length: Math.hypot(at.x - middle.x, at.y - middle.y) };
    });
    const { at: edge, length } = ways[0].length > ways[1].length * 0.6 ? ways[0] : ways[1];
    const reachOut = length > 1 ? 20 / length : 0;
    const x = edge.x + (edge.x - middle.x) * reachOut;
    const y = edge.y + (edge.y - middle.y) * reachOut + (length > 1 ? 0 : arch === "upper" ? -24 : 24);
    tag?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    if (!direction) { report(null); return; }

    // The direction as it runs on the screen, against how long it would be seen
    // from beside it.
    const sight = centre.clone().sub(camera.position);
    const away = direction.along.dot(sight.clone().normalize());
    const focal = size.height / 2 / Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360);
    const [low, high] = reach.ends.map((end) => onScreen(reach.from.clone().addScaledVector(direction.along, end)));
    const run = { x: high.x - low.x, y: high.y - low.y };
    const seenLength = Math.hypot(run.x, run.y);
    const whole = ((reach.ends[1] - reach.ends[0]) * focal) / sight.length();
    const endOn = seenLength < whole * 0.4;
    const angle = Math.round((Math.atan2(-run.y, run.x) * 180) / Math.PI / 45) * 45;
    report({ angle: angle === -180 ? 180 : angle, depth: endOn ? (away > 0 ? "away" : "toward") : null });
    arrows.forEach((arrow, i) => {
      arrow.toggleAttribute("hidden", endOn);
      if (endOn) return;
      const from = i ? high : low;
      const sign = i ? 1 : -1;
      const [dx, dy] = [(run.x / seenLength) * sign, (run.y / seenLength) * sign];
      const [ax, ay] = [from.x + dx * 26, from.y + dy * 26];
      arrow.setAttribute("transform", `translate(${ax.toFixed(1)} ${ay.toFixed(1)})`);
      // Where an arrow would cover the number, the number stands on the crown.
      if (Math.hypot(ax - x, ay - y) < 34) tag?.setAttribute("transform", `translate(${middle.x.toFixed(1)} ${middle.y.toFixed(1)})`);
      arrow.querySelector("path")?.setAttribute("transform", `rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)})`);
      const label = arrow.querySelector("text");
      const side = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0;
      label?.setAttribute("text-anchor", side > 0 ? "start" : side < 0 ? "end" : "middle");
      label?.setAttribute("x", String(side * 20));
      label?.setAttribute("y", String(side ? 4 : dy > 0 ? 30 : -21));
    });
  });

  return null;
}

function MovementAnimator({
  selected,
  animationNonce,
}: {
  selected: Object3D | null;
  animationNonce: number;
}) {
  const animation = useRef<{
    object: Object3D;
    start: StoredTransform;
    target: StoredTransform;
    elapsed: number;
  } | null>(null);

  useEffect(() => {
    if (!selected || !isTooth(selected) || animationNonce === 0) return;

    const base = selected.userData.bmBase as StoredTransform | undefined;
    const storedTarget = selected.userData.bmTarget as StoredTransform | undefined;
    if (!base || !storedTarget) return;

    const target = {
      position: storedTarget.position.clone(),
      quaternion: storedTarget.quaternion.clone(),
    };

    const unchanged =
      target.position.distanceTo(base.position) < 0.001 &&
      1 - Math.abs(target.quaternion.dot(base.quaternion)) < 0.0001;

    if (unchanged) {
      target.position.x += 0.18;
      target.position.y += 0.06;
      target.quaternion.multiply(
        new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.12),
      );
      selected.userData.bmTarget = {
        position: target.position.clone(),
        quaternion: target.quaternion.clone(),
      } satisfies StoredTransform;
    }

    selected.position.copy(base.position);
    selected.quaternion.copy(base.quaternion);

    animation.current = {
      object: selected,
      start: {
        position: base.position.clone(),
        quaternion: base.quaternion.clone(),
      },
      target,
      elapsed: 0,
    };
  }, [animationNonce, selected]);

  useFrame((_, delta) => {
    const current = animation.current;
    if (!current) return;

    current.elapsed += delta;
    const progress = Math.min(1, current.elapsed / 1.15);
    const eased = 1 - Math.pow(1 - progress, 3);

    current.object.position.lerpVectors(
      current.start.position,
      current.target.position,
      eased,
    );
    current.object.quaternion
      .copy(current.start.quaternion)
      .slerp(current.target.quaternion, eased);

    if (progress >= 1) animation.current = null;
  });

  return null;
}

// V1-04: where the inspector has a place of its own beside the model. Below
// this it opens over the model when something is chosen (see styles.css).
const WIDE_WORKSPACE = "(min-width: 1100px) and (min-height: 520px)";
// Settings that a tooth picked on the model is meant for.
const TAKES_A_TOOTH: readonly ViewerTool[] = ["ligatures", "chain", "spring"];
const fdiOf = (object: Object3D | null) => (object ? fdiForToothId(String(object.userData.structureId || object.name || "")) : null);
const inArchOrder = (a: string, b: string) => Number(a[0] > "2") - Number(b[0] > "2") ||
  (/^[14]/.test(a) ? -Number(a[1]) : Number(a[1])) - (/^[14]/.test(b) ? -Number(b[1]) : Number(b[1]));

const ClinicalViewer = forwardRef<ClinicalViewerHandle, Props>(
  function ClinicalViewer({
    onSelectionChange, photoFit, onPhotoToothEdit, selectedFdi, onSelectFdi,
    readOnly = false, showGingiva = true, showBrackets = false, showArchwire = false,
    modelUrl, frameManifestUrl, gingiva, isolateArchViews = false, naturalAppearance = false,
    onToggleLayer, archwires = DEFAULT_ARCHWIRES, onArchwireChange,
    ligatures = NO_LIGATURES, onLigaturesChange,
    powerChains = NO_POWER_CHAINS, onPowerChainsChange,
    coilSprings = NO_COIL_SPRINGS, onCoilSpringsChange,
    elastics = NO_INTERARCH_ELASTICS, onElasticsChange,
    bite = "original", onBiteChange, caseLabel,
  }, ref) {
    const [model, setModel] = useState<Group | null>(null);
    const [tissue, setTissue] = useState<StationaryTissue | null>(null);
    const [gingivaError, setGingivaError] = useState<string | null>(null);
    const [selected, setSelected] = useState<Object3D | null>(null);
    const [mode, setMode] = useState<TransformMode>("translate");
    const [view, setView] = useState<ViewName>("Front");
    const [viewNonce, setViewNonce] = useState(0);
    const [animationNonce, setAnimationNonce] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0); // a new number loads the case again
    const [slow, setSlow] = useState(false);
    const [assets, setAssets] = useState<AssetState>("loading");
    const [assetAttempt, setAssetAttempt] = useState(0);
    const toolbarRef = useRef<HTMLDivElement | null>(null);
    const [frameManifest, setFrameManifest] = useState<Map<string, LandmarkFrame> | null>(null);
    const [placementError, setPlacementError] = useState<string | null>(null);
    const researchModel = Boolean(modelUrl);
    const gingivaCase = gingiva?.caseId;
    const gingivaUpperUrl = gingiva?.urls.upper;
    const gingivaLowerUrl = gingiva?.urls.lower;

    useEffect(() => {
      let cancelled = false;
      let loaded: Group | null = null;
      let loadedTissue: StationaryTissue | null = null;
      const abort = new AbortController();
      const tissueSource: GingivaSource | null = gingivaCase && gingivaUpperUrl && gingivaLowerUrl
        ? { caseId: gingivaCase, urls: { upper: gingivaUpperUrl, lower: gingivaLowerUrl } } : null;

      async function loadModel() {
        setLoading(true);
        setError(null);
        setSelected(null);
        setModel(null);
        setTissue(null);
        setGingivaError(null);
        setFrameManifest(null);
        setPlacementError(null);
        // Optional tissue downloads alongside the crowns but is only validated against them.
        const tissueRequest = tissueSource ? fetchTissue(tissueSource, abort.signal) : null;
        tissueRequest?.catch(() => undefined);

        try {
          if (!modelUrl) throw new Error("No model is available for this case.");
          const response = await fetch(modelUrl, { signal: abort.signal });
          if (!response.ok) {
            throw new Error(`Model request failed with HTTP ${response.status}.`);
          }

          const data = await response.arrayBuffer();
          // The approved appliances follow the crowns and gums at once rather
          // than waiting for the scene, but never compete with them for a slow
          // connection. A failure is met, and reported, when the scene asks.
          if (naturalAppearance) {
            void Promise.allSettled([tissueRequest])
              .then(() => (cancelled ? null : loadFrozenAppliances())).catch(() => undefined);
          }
          let validatedFrames: Map<string, LandmarkFrame> | null = null;
          let crownSha256: string | null = null;
          let manifestText: string | null = null;
          if (frameManifestUrl) {
            const manifestResponse = await fetch(frameManifestUrl, { signal: abort.signal });
            if (!manifestResponse.ok) {
              throw new Error(`Appliance frame manifest request failed with HTTP ${manifestResponse.status}.`);
            }
            manifestText = await manifestResponse.text();
            let manifestJson: unknown;
            try {
              manifestJson = JSON.parse(manifestText);
            } catch (cause) {
              throw new Error(`Appliance frame manifest is not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
            }
            crownSha256 = await sha256Hex(data);
            validatedFrames = validateFrameManifest(manifestJson, crownSha256);
          }
          const gltf = await new GLTFLoader().parseAsync(data, "");
          loaded = cloneModel(gltf.scene, researchModel, naturalAppearance);
          if (researchModel && naturalAppearance) addLowerJaw(loaded);
          if (researchModel) {
            const fdis = new Set<string>();
            loaded.traverse((item) => {
              if (item instanceof Mesh) {
                const fdi = fdiForToothId(String(item.userData.structureId || item.name || ""));
                if (fdi) fdis.add(fdi);
              }
            });
            if (fdis.size !== 28) throw new Error("Research GLB must contain 28 identifiable FDI teeth");
            if (validatedFrames && [...validatedFrames.keys()].some((fdi) => !fdis.has(fdi))) {
              throw new Error("Appliance frame manifest tooth identities do not match the GLB.");
            }
          }

          // Invalid tissue never blocks a valid crown and appliance viewer,
          // and no other case's tissue is ever substituted.
          let tissueProblem: string | null = null;
          if (tissueRequest) {
            try {
              if (!crownSha256 || !manifestText) {
                throw new Error("gums need a validated appliance frame manifest.");
              }
              loadedTissue = await buildStationaryTissue(await tissueRequest, {
                caseId: tissueSource!.caseId,
                crownSha256,
                frameSha256: await manifestDigests(manifestText),
              }, loaded);
            } catch (cause) {
              tissueProblem = loadProblem(cause);
              if (!cancelled) console.warn("BracketMotion stationary gums unavailable:", tissueProblem);
            }
          }

          if (cancelled) {
            disposeModel(loaded);
            if (loadedTissue) disposeTissue(loadedTissue);
            return;
          }

          setModel(loaded);
          setTissue(loadedTissue);
          setGingivaError(tissueProblem);
          setFrameManifest(validatedFrames);
        } catch (cause) {
          if (!cancelled) {
            const problem = loadProblem(cause);
            setError(problem.charAt(0).toUpperCase() + problem.slice(1));
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }

      void loadModel();

      return () => {
        cancelled = true;
        abort.abort();
        if (loaded) disposeModel(loaded);
        if (loadedTissue) disposeTissue(loadedTissue);
      };
    }, [modelUrl, frameManifestUrl, researchModel, naturalAppearance,
      gingivaCase, gingivaUpperUrl, gingivaLowerUrl, attempt]);

    // A stalled download never fails by itself: say so and offer another try.
    const waiting = loading || (Boolean(model) && assets === "loading");
    useEffect(() => {
      setSlow(false);
      if (!waiting) return;
      const timer = window.setTimeout(() => setSlow(true), SLOW_LOAD_MS);
      return () => window.clearTimeout(timer);
    }, [waiting, loading, attempt, assetAttempt]);

    useEffect(() => {
      if (!model) return;
      model.traverse((object) => {
        if (isReferenceGingiva(object)) object.visible = showGingiva;
      });
    }, [model, showGingiva]);

    // Edits are relative to the supplied geometry.
    useEffect(() => {
      if (!model || !photoFit) return;
      model.traverse((object) => {
        if (!(object instanceof Mesh) || !isTooth(object)) return;
        const fdi = fdiForToothId(String(object.userData.structureId || object.name || ""));
        const base = object.userData.bmBase as StoredTransform | undefined;
        if (!fdi || !base) return;
        const edit = photoFit.offsets[fdi];
        object.position.copy(base.position);
        object.quaternion.copy(base.quaternion);
        if (edit) {
          object.position.add(new Vector3(...edit.position));
          object.quaternion.multiply(new Quaternion().setFromEuler(new Euler(...edit.rotation)));
        }
      });
    }, [model, photoFit]);

    // Upper/Lower inspection isolates one arch by explicit FDI membership. It
    // never changes the clinical absent-tooth list; appliances and wires follow
    // their tooth's visibility.
    const [bothArches, setBothArches] = useState(false); // a pair across the arches is being looked at
    const isolatedArch: GingivaArch | null = !isolateArchViews || bothArches ? null
      : view === "Upper" ? "upper" : view === "Lower" ? "lower" : null;
    useEffect(() => {
      if (!model) return;
      model.traverse((object) => {
        if (!(object instanceof Mesh) || !isTooth(object)) return;
        const fdi = fdiForToothId(String(object.userData.structureId || object.name || ""));
        if (!fdi) return;
        object.visible = !photoFit?.absent.includes(fdi) &&
          (!isolatedArch || archForFdi(fdi) === isolatedArch);
      });
    }, [model, photoFit, isolatedArch]);

    useEffect(() => {
      if (!isolatedArch || !selected) return;
      const fdi = fdiForToothId(String(selected.userData.structureId || selected.name || ""));
      if (fdi && archForFdi(fdi) !== isolatedArch) {
        setSelected(null);
        onSelectFdi?.(null);
      }
    }, [isolatedArch, selected, onSelectFdi]);

    // Stationary tissue fits only the original crown arrangement: an arch with
    // an edited or absent tooth hides its tissue until it is back at rest.
    const restArches = useMemo(
      () => photoFit ? archesAtRest(photoFit.offsets, photoFit.absent) : { upper: false, lower: false },
      [photoFit],
    );
    useEffect(() => {
      if (!tissue) return;
      GINGIVA_ARCHES.forEach((arch) => {
        tissue.arches[arch].visible = showGingiva && restArches[arch] &&
          (!isolatedArch || isolatedArch === arch);
      });
    }, [tissue, showGingiva, restArches, isolatedArch]);
    const editedArches = GINGIVA_ARCHES.filter((arch) =>
      tissue && photoFit && showGingiva && !restArches[arch] && (!isolatedArch || isolatedArch === arch));
    const gingivaNotice = gingivaError
      ? `Gums unavailable · ${gingivaError}`
      : editedArches.length
        ? `${editedArches.length === 2 ? "Upper and lower" : editedArches[0] === "upper" ? "Upper" : "Lower"} gums hidden: they fit the original tooth positions only. Reset edited teeth to restore.`
        : null;

    useEffect(() => {
      if (!model || !photoFit || selectedFdi === undefined) return;
      let tooth: Object3D | null = null;
      if (selectedFdi) model.traverse((object) => {
        if (isTooth(object) &&
          fdiForToothId(String(object.userData.structureId || object.name || "")) === selectedFdi) {
          tooth = object;
        }
      });
      setSelected(tooth);
    }, [model, Boolean(photoFit), selectedFdi]);

    // As a click on the tooth itself.
    const selectTooth = (fdi: string) => {
      model?.traverse((object) => {
        if (isTooth(object) && fdiForToothId(String(object.userData.structureId || object.name || "")) === fdi) setSelected(object);
      });
      onSelectFdi?.(fdi);
    };

    const selectedLabel = labelFor(selected);
    const selectedToothFdi = selected
      ? fdiForToothId(String(selected.userData.structureId || selected.name || "")) : null;

    // Teeth a ligature scope can address: present twin-bracketed teeth, in FDI order.
    const modelFdis = useMemo(() => {
      const fdis = new Set<string>();
      model?.traverse((object) => {
        const fdi = isTooth(object) ? fdiForToothId(String(object.userData.structureId || object.name || "")) : null;
        if (fdi) fdis.add(fdi);
      });
      return fdis;
    }, [model]);
    const bracketedFdis = useMemo(
      () => LIGATURE_FDIS.filter((fdi) => modelFdis.has(fdi) && !photoFit?.absent.includes(fdi)),
      [modelFdis, photoFit],
    );
    // V1-02: what the scene found for each spring and chain interval it was
    // asked about: the applied ones first, then every one the open control
    // offers on its arch.
    const [chainProbe, setChainProbe] = useState<PowerChainArch | null>(null);
    const [springProbe, setSpringProbe] = useState<CoilSpringArch | null>(null);
    const [spanFit, setSpanFit] = useState<SpanReport>({});
    useEffect(() => { setSpanFit({}); }, [model]);
    // V1-05: appliances the assistant is previewing are drawn and checked in place
    // of the applied ones, which stay as they are until the clinician approves.
    const [proposed, setProposed] = useState<Choices | null>(null);
    const drawnChains = proposed?.chains ?? powerChains;
    const drawnSprings = proposed?.springs ?? coilSprings;
    const drawnElastics = proposed?.elastics ?? elastics;
    const [evidence, setEvidence] = useState<Evidence | null>(null); // what an answer is waiting for
    const springLayout = useMemo(() => coilSpringLayout(drawnSprings, bracketedFdis), [drawnSprings, bracketedFdis]);
    const askedSpans = useMemo(() => {
      const asked = new Map<string, SpanSubject>();
      const ask = (kind: SpanSubject["kind"], arch: GingivaArch, pairs: readonly CoilSpring[]) => pairs.forEach(({ start, end }) => {
        const key = kind === "chain" ? chainIntervalKey(arch, start, end) : coilSpringFitKey(arch, { start, end });
        asked.set(key, { key, kind, arch, start, end });
      });
      const applied = powerChainLayout(drawnChains, bracketedFdis).arches;
      POWER_CHAIN_ARCHES.forEach((arch) => ask("chain", arch, chainIntervals(applied[arch]?.teeth ?? [])));
      COIL_SPRING_ARCHES.forEach((arch) => ask("spring", arch, springLayout[arch] ? [springLayout[arch]] : []));
      if (chainProbe) ask("chain", chainProbe, chainIntervals(POWER_CHAIN_SEQUENCE[chainProbe]));
      if (springProbe) ask("spring", springProbe, COIL_SPRING_INTERVALS[springProbe]);
      evidence?.spans?.forEach((span) => asked.set(span.key, span));
      return [...asked.values()];
    }, [drawnChains, springLayout, bracketedFdis, chainProbe, springProbe, evidence]);
    // D6H: a chain covers its brackets' individual ligatures while it is on;
    // the stored ligature assignments are never changed by a chain. One that
    // cannot be drawn is left out whole, so its brackets show their own again.
    const chainLayout = useMemo(() => {
      const { arches } = powerChainLayout(drawnChains, bracketedFdis);
      const clear = POWER_CHAIN_ARCHES.filter((arch) => chainIntervals(arches[arch]?.teeth ?? [])
        .every(({ start, end }) => spanClear(spanFit[chainIntervalKey(arch, start, end)])));
      return powerChainLayout(Object.fromEntries(clear.map((arch) => [arch, drawnChains[arch]])), bracketedFdis);
    }, [drawnChains, bracketedFdis, spanFit]);
    const shownLigatures = useMemo(() => visibleLigatures(ligatures, chainLayout.covered), [ligatures, chainLayout]);
    const coveredFdis = useMemo(() => bracketedFdis.filter((fdi) => chainLayout.covered.has(fdi)), [bracketedFdis, chainLayout]);
    // What the settings may say is on show: a choice outside it is kept.
    const [hidden, setHidden] = useState<readonly HiddenPart[]>([]);
    const shown: ViewerShown = { brackets: showBrackets, wire: showArchwire, isolated: isolatedArch, loaded: assets === "ready", hidden };
    // V1-04: a changed choice is always shown again, so none is ever made unseen.
    // Unless the assistant has just put a choice back as it was, hidden or not.
    const puttingBack = useRef(false);
    const showAgain = (part: HideableAppliance) => {
      if (puttingBack.current) return;
      setHidden((now) => (now.some((item) => item.split(":")[0] === part) ? now.filter((item) => item.split(":")[0] !== part) : now));
    };
    useEffect(() => showAgain("ligatures"), [ligatures]);
    useEffect(() => showAgain("chain"), [powerChains]);
    useEffect(() => showAgain("spring"), [coilSprings]);
    useEffect(() => showAgain("elastics"), [elastics]);
    useEffect(() => { puttingBack.current = false; });
    // D6J: teeth present for an elastic's hooks (the tubes too), whether its
    // control is open, and what the scene could draw.
    const presentFdis = useMemo(
      () => [...modelFdis].filter((fdi) => !photoFit?.absent.includes(fdi)), [modelFdis, photoFit]);
    const [elasticProbe, setElasticProbe] = useState(false);
    const [elasticFit, setElasticFit] = useState<ElasticFitReport>({});
    useEffect(() => { setElasticFit({}); }, [model]);
    // V1-01: what the bite check found, null while it runs. Teeth are edited in
    // the original bite only: in the preview the pads and the opening belong to
    // the teeth as they stand.
    const [biteReport, setBiteReport] = useState<ViewerFindings | null>(null);
    // The bite the model has come to rest in; null while the lower arch moves.
    const [restingBite, setRestingBite] = useState<Bite | null>("original");
    const biteOpen = Boolean(onBiteChange) && bite === "raised";
    const locked = readOnly || biteOpen;
    // V1-02: how a finding is looked at from any of the controls: its tooth is
    // selected and seen from its own side. Only the clinician's own press on the
    // bite comparison changes the bite.
    const inspector: Inspector = {
      selectedFdi: selectedToothFdi,
      inspect: (fdi) => {
        inspectFrom(fdi);
        setView(Number(fdi[1]) < 3 ? "Front" : fdi[0] === "1" || fdi[0] === "4" ? "Right" : "Left");
        setViewNonce((value) => value + 1);
      },
      bite: biteOpen && !(biteReport && "reason" in biteReport.raised) ? "raised" : "original",
      onBiteChange,
    };
    const biteMoving = restingBite !== inspector.bite;

    // V1-04: the one inspector. "context" shows what the selection calls for: the
    // selected tooth or, where there is room, the findings.
    const [wide, setWide] = useState(() => window.matchMedia(WIDE_WORKSPACE).matches);
    useEffect(() => {
      const query = window.matchMedia(WIDE_WORKSPACE);
      const follow = () => {
        setWide(query.matches);
        // A sheet closed on a narrow window leaves no empty side on a wide one.
        if (query.matches) setTool((now) => now ?? "context");
      };
      query.addEventListener("change", follow);
      return () => query.removeEventListener("change", follow);
    }, []);
    const [tool, setTool] = useState<ViewerTool | "context" | null>("context");
    const openTool = tool !== "context" ? tool : selectedToothFdi ? "tooth" : wide ? "bite" : null;
    // The inspector slides in when it opens and out when it closes; one page
    // gives way to the next at once.
    const [panel, setPanel] = useState<{ open: ViewerTool | null; leaving: ViewerTool | null; arriving: boolean }>({ open: openTool, leaving: null, arriving: false });
    if (panel.open !== openTool) {
      setPanel({ open: openTool, leaving: openTool || prefersStill() ? null : panel.open, arriving: !panel.open && !panel.leaving });
    }
    useEffect(() => {
      if (!panel.leaving) return;
      const timer = window.setTimeout(() => setPanel((now) => ({ ...now, leaving: null })), INSPECTOR_MS + 40);
      return () => window.clearTimeout(timer);
    }, [panel.leaving]);
    const refocus = useRef<ViewerTool | null>(null);
    const closeTool = tool === "context" ? (wide || !openTool ? null : () => setTool(null))
      : tool && (() => setTool(wide ? "context" : null));

    // A tooth clicked in the model, or on empty space none. While a movement is
    // being previewed a click changes nothing: it is kept or cancelled first.
    // Letting go of a 3D handle over a crown is not a click on it.
    const heldHandle = useRef(false);
    const pick = (object: Object3D | null) => {
      if (preview) return;
      if (heldHandle.current) return;
      setSelected(object);
      onSelectFdi?.(fdiOf(object));
      if (object) setTool((now) => (now === null ? (wide ? null : "context") : now !== "context" && TAKES_A_TOOTH.includes(now) ? now : "context"));
    };
    // A tooth chosen in the findings or a control's explanation leaves them open.
    const inspectFrom = (fdi: string) => {
      setTool(openTool);
      selectTooth(fdi);
    };

    // One movement at a time: `preview` is what the steps so far have done to the
    // tooth, `from` where it stood before them.
    const [axis, setAxis] = useState<AdjustAxis | null>(null);
    const [preview, setPreview] = useState<(ToothPreview & { from: PhotoToothOffset }) | null>(null);
    const [history, setHistory] = useState<AdjustHistory>({});
    const [handles, setHandles] = useState(false);
    const [seen, setSeen] = useState<SeenDirection | null>(null);
    const [away, setAway] = useState(false);
    const moves = useRef<CameraMoves | null>(null);
    const markerRef = useRef<SVGSVGElement | null>(null);
    const partnerRef = useRef<SVGSVGElement | null>(null);
    // Two overlapping crowns seen together, from the findings; the same press, or
    // Back, returns to where the camera was. The findings stay where they are.
    const [pair, setPair] = useState<BiteContact | null>(null);
    const lookAtPair = (next: BiteContact) => {
      if (pair && samePair(pair, next)) {
        if (away) moves.current?.back();
        else setPair(null);
        return;
      }
      setBothArches(archForFdi(next.fdi) !== archForFdi(next.against) || (bothArches && away));
      inspectFrom(next.fdi);
      setPair(next);
      moves.current?.focus([next.fdi, next.against], "facial");
    };
    useEffect(() => {
      if (pair && pair.fdi !== selectedToothFdi) setPair(null);
    }, [pair, selectedToothFdi]);
    const partner = useMemo(() => {
      let found: Object3D | null = null;
      if (pair) model?.traverse((object) => { if (isTooth(object) && fdiOf(object) === pair.against) found = object; });
      return found;
    }, [model, pair]);
    const offsetOf = (fdi: string) => photoFit?.offsets[fdi] ?? NO_OFFSET;
    const offsetsNow = useRef(photoFit?.offsets);
    offsetsNow.current = photoFit?.offsets;
    const dragged = useRef<{ fdi: string; from: PhotoToothOffset } | null>(null);
    const choices = useMemo(
      () => (naturalAppearance && frameManifest && selectedToothFdi ? adjustChoices(selectedToothFdi, frameManifest) : []),
      [naturalAppearance, frameManifest, selectedToothFdi],
    );
    const chosen = choices.find((choice) => choice.axis === axis);
    // The arrows stand on the model only while the inspector explains them.
    const direction = !locked && isOffered(chosen) && (preview || openTool === "tooth") ? chosen : null;
    // The crown's own width and original orientation, from the model.
    const crown = useMemo(() => {
      const base = selected?.userData.bmBase as StoredTransform | undefined;
      const frame = selectedToothFdi && frameManifest?.get(selectedToothFdi);
      if (!(selected instanceof Mesh) || !base || !frame) return null;
      const across = new Vector3(...frame.mesiodistal).normalize().applyQuaternion(base.quaternion.clone().invert());
      const position = selected.geometry.getAttribute("position");
      const vertex = new Vector3();
      let [near, far] = [Infinity, -Infinity];
      for (let i = 0; i < position.count; i++) {
        const at = vertex.fromBufferAttribute(position, i).multiply(selected.scale).dot(across);
        near = Math.min(near, at);
        far = Math.max(far, at);
      }
      return {
        width: far - near, base: base.quaternion,
        limits: { position: Number(selected.userData.bmCorrectionLimit) || 0.24, rotation: 0.55 },
      };
    }, [selected, selectedToothFdi, frameManifest]);
    const from = selectedToothFdi ? preview?.from ?? offsetOf(selectedToothFdi) : NO_OFFSET;
    const range = useMemo<[number, number]>(
      () => (direction && crown ? stepRange(from, direction, crown.width, crown.base, crown.limits) : [0, 0]),
      [direction, crown, from],
    );
    const steps = preview?.steps ?? 0;
    const takeSteps = (next: number) => {
      if (!direction || !crown || !selectedToothFdi) return;
      const within = Math.max(range[0], Math.min(range[1], next));
      if (within === steps) return;
      setPreview(within ? { fdi: selectedToothFdi, axis: direction.axis, steps: within, from } : null);
      onPhotoToothEdit?.(selectedToothFdi, adjusted(from, direction, within, crown.width, crown.base));
    };
    const cancelPreview = () => {
      if (!preview) return;
      onPhotoToothEdit?.(preview.fdi, preview.from);
      setPreview(null);
    };
    const keepPreview = () => {
      if (!preview) return;
      setHistory((now) => remember(now, preview.fdi, preview.from));
      setPreview(null);
    };
    const changeTooth = (fdi: string, next: PhotoToothOffset) => {
      setHistory((now) => remember(now, fdi, offsetOf(fdi)));
      onPhotoToothEdit?.(fdi, next);
    };
    const undoTooth = selectedToothFdi && history[selectedToothFdi]?.length ? () => {
      const last = takeBack(history, selectedToothFdi);
      if (!last) return;
      setHistory(last.history);
      onPhotoToothEdit?.(selectedToothFdi, last.offset);
    } : null;
    // Selecting a tooth never readies a movement, and a preview never outlives
    // the selection or the bite it was made in.
    useEffect(() => {
      setAxis(null);
      setHandles(false);
    }, [selectedToothFdi]);
    useEffect(() => {
      if (preview && (preview.fdi !== selectedToothFdi || locked)) cancelPreview();
    }, [preview, selectedToothFdi, locked]);
    const movedTeeth = useMemo(
      () => Object.entries(photoFit?.offsets ?? {}).filter(([, offset]) => !sameOffset(offset, NO_OFFSET)).map(([fdi]) => fdi).sort(inArchOrder),
      [photoFit],
    );
    const teethInView = useMemo(
      () => presentFdis.filter((fdi) => !isolatedArch || archForFdi(fdi) === isolatedArch).sort(inArchOrder), [presentFdis, isolatedArch]);

    const escape = useRef(() => undefined as void);
    const assistantEscape = useRef<(() => boolean) | null>(null);
    escape.current = () => {
      if (preview) cancelPreview();
      else if (!toolbarRef.current?.querySelector('[role="dialog"]')?.contains(document.activeElement) && assistantEscape.current?.()) return;
      else if (pair && away) moves.current?.back();
      else if (closeTool) {
        refocus.current = openTool;
        closeTool();
      } else if (selected) pick(null);
    };
    useEffect(() => {
      if (!naturalAppearance) return;
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        escape.current();
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, [naturalAppearance]);

    // Its eye is on while any of it is on the model.
    const hideable = (part: HideableAppliance, places: ReadonlyArray<"upper" | "lower" | "right" | "left">) => {
      if (!places.length) return {};
      const on = places.some((place) => !hiddenAt(hidden, place).includes(part));
      return {
        [part]: { on, toggle: () => setHidden((now) => [...now.filter((item) => item.split(":")[0] !== part), ...(on ? [part] : [])]) },
      };
    };
    const tiedArches = GINGIVA_ARCHES.filter((arch) => Object.keys(ligatures).some((fdi) => archForFdi(fdi) === arch));
    const dock: ViewerDock = {
      open: openTool, leaving: panel.leaving, arriving: panel.arriving, refocus,
      toggle: (next) => {
        if (openTool !== next) setTool(next);
        else closeTool?.();
      },
      close: closeTool && (() => { refocus.current = openTool; closeTool(); }),
      layers: {
        ...(onToggleLayer ? { wire: { on: showArchwire, toggle: () => onToggleLayer("archwire") } } : {}),
        ...hideable("ligatures", tiedArches),
        ...hideable("chain", POWER_CHAIN_ARCHES.filter((arch) => powerChains[arch])),
        ...hideable("spring", COIL_SPRING_ARCHES.filter((arch) => coilSprings[arch])),
        ...hideable("elastics", ELASTIC_SIDES.filter((side) => elastics[side])),
      },
    };
    const hiddenNow = [
      ...(([["gingiva", "Gums", showGingiva || !tissue], ["brackets", "Brackets", showBrackets], ["archwire", "Archwire", showArchwire]] as const)
        .filter(([, , on]) => !on).map(([layer, name]) => ({ name, show: () => onToggleLayer?.(layer) }))),
      ...hidden.map((item) => {
        const [part, place] = item.split(":") as [HideableAppliance, string | undefined];
        const name = { ligatures: "Ligatures", chain: "Power chain", spring: "Coil spring", elastics: "Elastics" }[part];
        return { name: place ? `${name}, ${place}` : name, show: () => setHidden((now) => now.filter((other) => other !== item)) };
      }),
    ];
    const heldChoices = useMemo(() => choiceFindings({
      powerChains, coilSprings, elastics, spanFit, elasticFit, bracketed: bracketedFdis, present: presentFdis, bite: inspector.bite,
    }), [powerChains, coilSprings, elastics, spanFit, elasticFit, bracketedFdis, presentFdis, inspector.bite]);

    // V1-05: what the assistant sees of the viewer and may do in it: only what the
    // controls here do, and to put back what it changed.
    const looking = useMemo(() => ({}), [model, photoFit, bite, archwires, shownLigatures, chainLayout, springLayout, askedSpans, drawnElastics, elasticProbe, evidence]);
    const basis = useMemo(() => ({}), [model, photoFit, bite, archwires, ligatures, powerChains, coilSprings, elastics]);
    const [lookedAt, setLookedAt] = useState<object | null>(null);
    const eyes = useRef<AssistantEyes | null>(null);
    const moment = (): ViewerMoment => ({
      camera: moves.current?.keep() ?? null, view, viewNonce, bothArches, selected: selectedToothFdi, tool, hidden,
      layers: { gingiva: showGingiva, brackets: showBrackets, archwire: showArchwire }, bite, chains: powerChains, springs: coilSprings, elastics,
    });
    const desk: AssistantDesk | null = ViewerAssistant && naturalAppearance && onBiteChange && onToggleLayer && photoFit && model && assets !== "loading" ? {
      model, wide, away, openTool, eyes, escape: assistantEscape,
      changed: basis,
      edits: photoFit.offsets,
      scene: {
        teeth: presentFdis, bracketed: bracketedFdis, selected: selectedToothFdi, view, shown,
        gums: !tissue ? "none" : showGingiva ? "shown" : "hidden", gumsHeld: editedArches,
        tied: { upper: tiedArches.includes("upper"), lower: tiedArches.includes("lower") },
        chains: powerChains, springs: coilSprings, elastics,
        bite: inspector.bite, resting: restingBite, report: biteReport, spanFit, elasticFit, held: heldChoices,
        failed: assets === "failed", current: lookedAt === looking, moving: Boolean(preview),
      },
      moment,
      put: ({ camera, view: toView, viewNonce: toNonce, bothArches: both, selected: fdi, tool: toTool, hidden: toHidden, layers, bite: toBite, chains, springs, elastics: toElastics }) => {
        if (camera) moves.current?.restore(camera);
        if (toView !== undefined) setView(toView);
        if (toNonce !== undefined) setViewNonce(toNonce);
        if (both !== undefined) setBothArches(both);
        if (fdi) selectTooth(fdi);
        else if (fdi === null) { setSelected(null); onSelectFdi?.(null); }
        if (toTool !== undefined) setTool(toTool);
        if (layers) (Object.keys(layers) as Array<keyof typeof layers>).forEach((layer) => { if (layers[layer] !== moment().layers[layer]) onToggleLayer(layer); });
        if (toBite && toBite !== bite) onBiteChange(toBite);
        if (chains || springs || toElastics) puttingBack.current = true;
        if (chains) onPowerChainsChange?.(chains);
        if (springs) onCoilSpringsChange?.(springs);
        if (toElastics) onElasticsChange?.(toElastics);
        if (toHidden) setHidden(toHidden);
      },
      look: (fdis, select) => {
        setBothArches(fdis.some((fdi) => isolatedArch && archForFdi(fdi) !== isolatedArch) || (bothArches && away));
        if (select && fdis.length === 1) {
          if (!wide) setTool((now) => (now === "context" ? null : now));
          selectTooth(fdis[0]);
        }
        moves.current?.focus(fdis, "facial", fdis.length > 1);
      },
      turnTo: (next) => {
        setView((now) => next ?? now);
        setViewNonce((value) => value + 1);
      },
      back: () => moves.current?.back(),
      open: setTool,
      propose: setProposed,
      apply: ({ chains, springs, elastics: next }) => {
        if (chains !== powerChains) onPowerChainsChange?.(chains);
        if (springs !== coilSprings) onCoilSpringsChange?.(springs);
        if (next !== elastics) onElasticsChange?.(next);
      },
      ask: setEvidence,
    } : null;

    useEffect(() => {
      onSelectionChange?.(selectedLabel);
    }, [onSelectionChange, selectedLabel]);

    const showInitial = () => {
      if (!selected) return;
      const base = selected.userData.bmBase as StoredTransform | undefined;
      if (!base) return;
      selected.position.copy(base.position);
      selected.quaternion.copy(base.quaternion);
    };

    const showTarget = () => {
      if (!selected) return;
      const target = selected.userData.bmTarget as StoredTransform | undefined;
      if (!target) return;
      selected.position.copy(target.position);
      selected.quaternion.copy(target.quaternion);
    };

    const previewMovement = useCallback(() => {
      if (!selected) return;
      setAnimationNonce((value) => value + 1);
    }, [selected]);

    useImperativeHandle(
      ref,
      () => ({
        setView(nextView) {
          setView(nextView);
          setViewNonce((value) => value + 1);
        },
        showInitial,
        showTarget,
        previewMovement,
      }),
      [selected],
    );

    return (
      <div className={`clinical-viewer${naturalAppearance ? " clinical-viewer--preview" : ""}`}>
        {loading && (
          <div className="clinical-viewer__message" role="status">
            <span className="clinical-loader" aria-hidden="true" />
            <strong>Loading dental reference</strong>
            {slow && (
              <>
                <span>This is taking longer than usual. The connection may be slow or interrupted.</span>
                <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
              </>
            )}
          </div>
        )}

        {error && (
          <div className="clinical-viewer__message is-error" role="alert">
            <strong>3D reference unavailable</strong>
            <span>{error}</span>
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
          </div>
        )}

        {placementError && (
          <div className="clinical-viewer__message is-error" role="alert">
            <strong>Appliance placement unavailable</strong>
            <span>{placementError}</span>
          </div>
        )}

        {model && !error && (
          <ViewerDockContext.Provider value={dock}>
            <div className="clinical-viewer__stage" onPointerDownCapture={() => { heldHandle.current = false; }}>
            <Canvas
              camera={{ fov: 35, near: 0.01, far: 1000 }}
              dpr={[1, 1.5]}
              onPointerMissed={() => pick(null)}
            >
              {/* White measured clearest around the natural materials (BFP-3). */}
              <color attach="background" args={["#ffffff"]} />
              {/* Reference and correction viewers keep the lights fixed in the world. */}
              {!naturalAppearance && <StudioLighting />}
              <SceneModel
                model={model}
                selected={selected}
                partner={partner}
                onSelect={pick}
              />
              {tissue && (
                // Visible tissue occludes teeth behind it and is never a selection
                // target; a click on it behaves like a click on empty space.
                <primitive
                  object={tissue.group}
                  onClick={(event: ThreeEvent<MouseEvent>) => {
                    event.stopPropagation();
                    if (event.delta > 2) return;
                    pick(null);
                  }}
                />
              )}
              <ApplianceIllustration
                model={model} fit={photoFit ?? null}
                brackets={showBrackets} archwire={showArchwire} wireSpecs={archwires}
                ligatures={shownLigatures} chains={chainLayout.arches}
                springs={springLayout} spans={askedSpans} onSpans={setSpanFit}
                elastics={drawnElastics} elasticProbe={elasticProbe || Boolean(evidence?.elastics?.length)} onElasticFit={setElasticFit}
                bite={onBiteChange ? bite : null} onBite={setBiteReport} onBiteRest={setRestingBite} lowerTissue={tissue?.arches.lower ?? null} hidden={hidden}
                token={looking} onLooked={evidence ? setLookedAt : undefined}
                researchModel={researchModel}
                frameManifest={frameManifest}
                onDiagnostic={setPlacementError}
                attempt={assetAttempt} onAssets={setAssets}
              />
              <ViewerControls
                model={model}
                selected={selected}
                mode={mode}
                view={view}
                viewNonce={viewNonce}
                onToothEdit={photoFit && !readOnly ? onPhotoToothEdit : undefined}
                readOnly={locked}
                researchModel={researchModel}
                tissue={tissue}
                occlusalViews={isolateArchViews}
                toolbar={naturalAppearance ? toolbarRef : null}
                handles={!naturalAppearance || handles}
                onDrag={(at) => {
                  heldHandle.current = true;
                  if (at === "start") dragged.current = selectedToothFdi ? { fdi: selectedToothFdi, from: offsetOf(selectedToothFdi) } : null;
                  else if (dragged.current) {
                    const { fdi, from: before } = dragged.current;
                    setHistory((now) => remember(now, fdi, before));
                  }
                }}
                frames={frameManifest} moves={moves}
                onAway={(next) => {
                  setAway(next);
                  if (next) return;
                  setPair(null);
                  setBothArches(false);
                }}
              />
              {desk && <AssistantView eyes={eyes} />}
              {naturalAppearance && <InspectionLighting />}
              {naturalAppearance && (
                <ToothMarker tooth={selected} arch={selectedToothFdi ? archForFdi(selectedToothFdi) : "upper"}
                  frame={(selectedToothFdi && frameManifest?.get(selectedToothFdi)) || null}
                  direction={direction} marker={markerRef} onSeen={setSeen} />
              )}
              {pair && (
                <ToothMarker tooth={partner} arch={archForFdi(pair.against)} frame={frameManifest?.get(pair.against) ?? null}
                  direction={null} marker={partnerRef} />
              )}
              {!photoFit && <MovementAnimator selected={selected} animationNonce={animationNonce} />}
            </Canvas>
            {naturalAppearance && selectedToothFdi && (
              // The arrows repeat the inspector's step buttons beside the crown.
              <svg className="clinical-viewer__marker" ref={markerRef} aria-hidden="true">
                <g className={`clinical-viewer__tag${preview ? " is-preview" : ""}`}>
                  <rect x={preview ? -44 : -15} y={-10} width={preview ? 88 : 30} height={20} rx={4} />
                  <text textAnchor="middle" y={4}>{selectedToothFdi}{preview ? " · preview" : ""}</text>
                </g>
                {direction && ([0, 1] as const).map((end) => (
                  <g key={end} className={`clinical-viewer__end${steps === range[end] ? " is-off" : ""}`}
                    onClick={() => takeSteps(steps + (end ? 1 : -1))}>
                    <circle className="clinical-viewer__end-reach" r={20} />
                    <circle r={13} />
                    <path d="M-5.5 0h10M1 -4l4 4-4 4" />
                    <text>{direction.ends[end]}</text>
                  </g>
                ))}
              </svg>
            )}
            {pair && (
              <svg className="clinical-viewer__marker is-partner" ref={partnerRef} aria-hidden="true">
                <g className="clinical-viewer__tag">
                  <rect x={-15} y={-10} width={30} height={20} rx={4} />
                  <text textAnchor="middle" y={4}>{pair.against}</text>
                </g>
              </svg>
            )}
            {naturalAppearance && (selectedToothFdi || away) && (
              <div className="clinical-viewer__focusbar">
                {selectedToothFdi && (
                  <>
                    <strong>{pair ? `${pair.fdi} / ${pair.against}` : selectedToothFdi}</strong>
                    <span className="clinical-viewer__focus-name">{pair ? "Overlapping crowns" : toothName(selectedToothFdi)}</span>
                    {preview && openTool !== "tooth" && (
                      <>
                        <span className="clinical-viewer__focus-preview">Preview</span>
                        <button type="button" className="clinical-viewer__keep" onClick={keepPreview}>Keep movement</button>
                        <button type="button" onClick={cancelPreview}>Cancel movement</button>
                      </>
                    )}
                    {!pair && (
                      <button type="button" aria-label={`Focus on tooth ${selectedToothFdi}`} onClick={() => moves.current?.focus([selectedToothFdi], "facial")}>
                        <ViewerIcon name="focus" />Focus
                      </button>
                    )}
                  </>
                )}
                {away && (
                  <button type="button" aria-label="Back to previous view" onClick={() => moves.current?.back()}>
                    <ViewerIcon name="back" />Back<span className="clinical-viewer__focus-more">to previous view</span>
                  </button>
                )}
              </div>
            )}
            {ViewerAssistant && desk && <Suspense fallback={null}><ViewerAssistant desk={desk} /></Suspense>}
            </div>
            {naturalAppearance && (
              <span className="clinical-viewer__sr-only" role="status">
                {selectedToothFdi ? `Tooth ${selectedToothFdi} selected, ${toothName(selectedToothFdi).toLowerCase()}` : "No tooth selected"}
              </span>
            )}

            <div className="clinical-viewer__toolbar" ref={toolbarRef}>
              {naturalAppearance && (
                <div className="clinical-viewer__brand">
                  <span className="wordmark__text">bracket<strong>motion</strong></span>
                  {caseLabel && <span className="clinical-viewer__case">{caseLabel}</span>}
                </div>
              )}
              <div className="clinical-viewer__views" role="group" aria-label="3D camera view">
                {(["Front", "Right", "Left", "Upper", "Lower"] as const).map((cameraView) => (
                  <button type="button" key={cameraView}
                    className={cameraView === view ? "is-active" : ""}
                    aria-pressed={cameraView === view}
                    onClick={() => {
                      setView(cameraView);
                      setViewNonce((value) => value + 1);
                    }}>
                    {naturalAppearance && <ViewerIcon name={cameraView} />}
                    {cameraView}
                  </button>
                ))}
              </div>
              {naturalAppearance && wide && (
                <button type="button" className={`clinical-viewer__panel-toggle${openTool ? " is-active" : ""}`}
                  aria-pressed={Boolean(openTool)} title={openTool ? "Hide the inspector" : "Show the inspector"}
                  onClick={() => setTool(openTool ? null : "context")}>
                  <ViewerIcon name="panel" />Inspector
                </button>
              )}
              {onToggleLayer && (
                <div className="clinical-viewer__layers" role="group" aria-label="Model layers">
                  <ToothInspector fdi={selectedToothFdi} teeth={teethInView} moved={movedTeeth}
                    onSelect={(fdi) => {
                      if (fdi) selectTooth(fdi);
                      else {
                        setTool("tooth");
                        setSelected(null);
                        onSelectFdi?.(null);
                      }
                    }}
                    choices={choices} axis={axis} onAxis={(next) => { setHandles(false); setAxis(next); }}
                    steps={steps} range={range} seen={direction && seen} onSteps={takeSteps} onKeep={keepPreview} onCancel={cancelPreview}
                    onTurn={() => selectedToothFdi && moves.current?.focus([selectedToothFdi], axis === "facial" || axis === "turn" ? "beside" : "facial")}
                    undo={undoTooth}
                    onReset={selectedToothFdi && !sameOffset(offsetOf(selectedToothFdi), NO_OFFSET) ? () => changeTooth(selectedToothFdi, NO_OFFSET) : null}
                    atBiteLock={biteOpen} onReturnBite={() => onBiteChange?.("original")}
                    handles={handles ? mode : null}
                    onHandles={(next) => {
                      setAxis(null);
                      setHandles(Boolean(next));
                      if (next) setMode(next);
                    }}
                    findings={selectedToothFdi && !biteMoving && biteReport?.neighbours ? toothFindings(selectedToothFdi, biteReport, inspector.bite) : null} />
                  <span className="clinical-viewer__group-title" aria-hidden="true">On the model</span>
                  {([
                    ["gingiva", "Gums", "gums", showGingiva && Boolean(tissue)],
                    ["brackets", "Brackets", "brackets", showBrackets],
                  ] as const).map(([layer, label, icon, on]) => (
                    <button type="button" key={layer}
                      className={`clinical-viewer__row-button clinical-viewer__layer${on ? " is-on" : ""}`}
                      aria-pressed={on} title={on ? "Hide on the model" : "Show on the model"}
                      disabled={layer === "gingiva" && !tissue}
                      onClick={() => onToggleLayer(layer)}>
                      <ViewerIcon name={icon} />
                      <span className="clinical-viewer__row-name">{label}</span>
                      <ViewerIcon name={on ? "shown" : "hidden"} />
                    </button>
                  ))}
                  {onArchwireChange && <ArchwireSettings value={archwires} onChange={onArchwireChange} shown={shown}
                    crossings={biteReport?.original.sameArch} inspector={inspector} />}
                  {onLigaturesChange && (
                    <LigatureSettings value={ligatures} onChange={onLigaturesChange}
                      bracketed={bracketedFdis} selectedFdi={selectedToothFdi} covered={coveredFdis} shown={shown} />
                  )}
                  {onPowerChainsChange && (
                    <PowerChainSettings value={powerChains} onChange={onPowerChainsChange}
                      bracketed={bracketedFdis} selectedFdi={selectedToothFdi} springs={coilSprings} shown={shown}
                      fit={spanFit} onProbe={setChainProbe} inspector={inspector} />
                  )}
                  {onCoilSpringsChange && (
                    <CoilSpringSettings value={coilSprings} onChange={onCoilSpringsChange}
                      bracketed={bracketedFdis} selectedFdi={selectedToothFdi} chains={powerChains}
                      fit={spanFit} onProbe={setSpringProbe} shown={shown} inspector={inspector} />
                  )}
                  {onElasticsChange && (
                    <ElasticSettings value={elastics} onChange={onElasticsChange}
                      present={presentFdis} fit={elasticFit} onProbe={setElasticProbe} shown={shown} inspector={inspector} />
                  )}
                  {onBiteChange && (
                    <>
                      <span className="clinical-viewer__group-title" aria-hidden="true">Review</span>
                      <BiteSettings value={bite} onChange={onBiteChange} report={biteReport} choices={heldChoices} hidden={hiddenNow}
                        selectedFdi={selectedToothFdi} onSelectFdi={inspectFrom} moving={biteMoving} moved={movedTeeth} pair={pair} onPair={lookAtPair}
                        shown={shown} inspector={inspector} />
                    </>
                  )}
                </div>
              )}
              <div className="clinical-viewer__notices">
              {gingivaNotice && (
                <p className={`clinical-viewer__notice${gingivaError ? " is-error" : ""}`}
                  role={gingivaError ? "alert" : "status"}>
                  <span>
                    {gingivaNotice}
                    {gingivaError && <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>}
                  </span>
                </p>
              )}
              {(assets === "failed" || (assets === "loading" && slow)) && (
                <p className={`clinical-viewer__notice${assets === "failed" ? " is-error" : ""}`}
                  role={assets === "failed" ? "alert" : "status"}>
                  <span>
                    Brackets, wires and attachments {assets === "failed" ? "did not load" : "are still loading"}. Your choices are kept.
                    <button type="button" onClick={() => setAssetAttempt((value) => value + 1)}>Try again</button>
                  </span>
                </p>
              )}
              </div>
            </div>
            {!naturalAppearance && !readOnly && selected && (
            <div className="clinical-viewer__controls">
              <div className="clinical-viewer__control-group">
                <button
                  className={`viewer-mode-button${mode === "translate" ? " is-active" : ""}`}
                  type="button"
                  disabled={!selected}
                  onClick={() => setMode("translate")}
                >
                  Move
                </button>
                <button
                  className={`viewer-mode-button${mode === "rotate" ? " is-active" : ""}`}
                  type="button"
                  disabled={!selected}
                  onClick={() => setMode("rotate")}
                >
                  Rotate
                </button>
                <button
                  className="viewer-mode-button"
                  type="button"
                  disabled={!selected}
                  onClick={photoFit && selectedToothFdi
                    ? () => onPhotoToothEdit?.(selectedToothFdi, { position: [0, 0, 0], rotation: [0, 0, 0] })
                    : showInitial}
                >
                  {photoFit ? "Reset tooth" : "Initial"}
                </button>
                {!photoFit && (
                  <>
                    <button className="viewer-mode-button" type="button" disabled={!selected}
                      onClick={showTarget}>Target</button>
                    <button className="viewer-preview-button" type="button" disabled={!selected}
                      onClick={previewMovement}>Preview movement</button>
                  </>
                )}
              </div>
            </div>
            )}

            {researchModel && (
              <a className="clinical-viewer__credit"
                href="https://github.com/SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images"
                target="_blank" rel="noreferrer">
                {gingiva
                  ? "Photo-guided approximation · clinician review required · illustrative gums · SJTU five-photo research model"
                  : "Public research approximation · SJTU five-photo model · clinician correction required"}
              </a>
            )}

          </ViewerDockContext.Provider>
        )}
      </div>
    );
  },
);

export default ClinicalViewer;
