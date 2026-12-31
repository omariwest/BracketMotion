// The public film's assembly: the frozen appliances on an arch drawn for this
// film (a catenary), with the wire, ligatures and chain made by the product's
// own modules. It reads no prepared case, tooth, gum or photograph.
//   node --import ./scripts/node-ts-resolve.mjs reconstruction/outputs/v1-04-landing-film/film/assembly.mjs <out folder>
import fs from "node:fs";
import path from "node:path";
import { Matrix4, TubeGeometry, Vector3 } from "three";
import { ARCHWIRE_SLOTS, ARCHWIRE_SEAT_GAP, archwireCurve, archwireReferenceRadius, archwireSeat, archwireSection } from "../../../../src/archwire.ts";
import { O_TIE_COLOURS, buildOTieGeometry, findOTieWireCrossings, oTieCrossingPlanes, oTieWireSection } from "../../../../src/oTies.ts";
import { STEEL_LIGATURE_FINISH, buildSteelLigatureGeometry, steelCrossingPlanes, steelLigatureRadius } from "../../../../src/steelLigatures.ts";
import { buildPowerChainGeometry, buildPowerChainModule, powerChainCrossingPlanes } from "../../../../src/powerChains.ts";

const out = path.resolve(process.argv[2]);
fs.mkdirSync(out, { recursive: true });

// Distance along the arch from the midline to each appliance, and the arch: a
// hanging chain. Round numbers chosen for the picture. Not measurements.
const ALONG = [4.2, 11.4, 18.6, 25.8, 33, 41.6, 51.4];
const C = 17.5; // catenary parameter
const SCALE = 0.112;

const at = (s) => { // arc length s from the middle: x = C asinh(s / C)
  const x = C * Math.asinh(s / C);
  const slope = Math.sinh(x / C);
  const point = new Vector3(x, 0, -C * (Math.cosh(x / C) - 1));
  const facial = new Vector3(slope, 0, 1).normalize();
  return { point, facial };
};
const teeth = [
  ...ALONG.map((s, i) => ({ fdi: `1${i + 1}`, s: -s })).reverse(),
  ...ALONG.map((s, i) => ({ fdi: `2${i + 1}`, s })),
];
const familyOf = (fdi) => (+fdi[1] <= 2 ? "standard" : fdi[1] === "3" ? "canine" : +fdi[1] <= 5 ? "premolar" : "molar");
const FILE = { standard: () => "BracketMotion_Twin_Standard_D2R2", canine: (l) => `Canine_${l}`, premolar: (l) => `Premolar_${l}`, molar: (l) => `BracketMotion_D4B_Molar_Tube_${l}` };

const reference = archwireReferenceRadius(teeth.map(({ s }) => at(s).point));
const section = archwireSection("016", reference);

const placed = teeth.map(({ fdi, s }) => {
  const family = familyOf(fdi);
  const { point, facial } = at(s);
  // The tube is authored upside down to the twins, as the viewer places it.
  const vertical = new Vector3(0, family === "molar" ? -1 : 1, 0);
  const localZ = facial.clone().negate();
  const localX = new Vector3().crossVectors(vertical, localZ).normalize();
  // +X is distal on a patient-right twin and mesial on a patient-right tube.
  const distal = new Vector3(s < 0 ? -1 : 1, 0, 0);
  const alike = localX.dot(distal) >= 0;
  const left = family === "molar" ? alike : !alike;
  const slot = ARCHWIRE_SLOTS[family];
  const seatZ = slot.kind === "lumen" ? slot.z : slot.z - ARCHWIRE_SEAT_GAP - section.radius / SCALE;
  const matrix = new Matrix4().makeBasis(localX, vertical, localZ).scale(new Vector3(SCALE, SCALE, SCALE)).setPosition(point)
    .multiply(new Matrix4().makeTranslation(0, 0, -seatZ));
  return { fdi, family, left: left && family !== "standard", matrix, file: FILE[family](left ? "Left" : "Right") };
});

const seats = placed.map((p) => archwireSeat(p.family, p.matrix, section));
const curve = archwireCurve(seats);
const meshes = [];
const write = (name, geometry, matrix = null) => {
  if (matrix) geometry.applyMatrix4(matrix);
  const p = geometry.getAttribute("position").array, i = geometry.getIndex().array;
  fs.writeFileSync(path.join(out, name + ".bin"), Buffer.concat([Buffer.from(new Float32Array(p).buffer), Buffer.from(new Uint32Array(i).buffer)]));
  meshes.push({ name, vertices: p.length / 3, indices: i.length });
};
// The approved centreline and radius; only the number of facets is raised, for macro.
write("wire", new TubeGeometry(curve, 2600, section.radius, 48, false));

const crossingsOf = (p, i, planes) => {
  const found = findOTieWireCrossings(curve, i, placed.length, p.matrix.clone().invert(), planes);
  const local = oTieWireSection(section, SCALE);
  return { plus: found.plus && { ...found.plus, ...local }, minus: found.minus && { ...found.minus, ...local } };
};
const steelRadius = steelLigatureRadius(reference) / SCALE;
const links = [];
placed.forEach((p, i) => {
  if (p.family === "molar") return;
  write("tie_" + p.fdi, buildOTieGeometry(p.family, p.left, crossingsOf(p, i, oTieCrossingPlanes(p.family, p.left))), p.matrix);
  write("steel_" + p.fdi, buildSteelLigatureGeometry(p.family, +p.fdi[0] === 2, steelRadius, crossingsOf(p, i, steelCrossingPlanes(p.family, steelRadius))), p.matrix);
  const crossings = crossingsOf(p, i, powerChainCrossingPlanes(p.family));
  links.push({ module: buildPowerChainModule(p.family, p.left, crossings), crossings, matrix: p.matrix, wireT: i / (placed.length - 1), linked: links.length > 0 });
});
write("chain", buildPowerChainGeometry(links, curve, section.radius));

fs.writeFileSync(path.join(out, "assembly.json"), JSON.stringify({
  scale: SCALE, wireRadius: section.radius, meshes,
  centreline: Array.from({ length: 401 }, (_, i) => curve.getPoint(i / 400).toArray()),
  appliances: placed.map((p) => ({ fdi: p.fdi, family: p.family, file: p.file, matrix: p.matrix.elements })),
  colours: { purple: O_TIE_COLOURS.purple.finish.color, pearl: O_TIE_COLOURS.pearl.finish.color, steel: STEEL_LIGATURE_FINISH.color },
}));
console.log(placed.length, "appliances, wire radius", section.radius.toFixed(4), "=", (section.radius / SCALE).toFixed(3), "local;", meshes.length, "meshes");
