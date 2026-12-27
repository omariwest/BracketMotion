// Facial profile of each frozen appliance at several mesiodistal positions:
// for each Y, all surface crossings along +Z through x. Shows where the slot is.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const repo = process.argv[2];
const T = await import(pathToFileURL(`${repo}/node_modules/three/build/three.module.js`).href);
const files = {
  standard: ["BracketMotion_Twin_Standard_D2R2.glb", 4.8],
  canineRight: ["Canine_Right.glb", 4.8],
  premolarRight: ["Premolar_Right.glb", 4.8],
};
function glbMeshes(path) {
  const buf = fs.readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen + 8;
  const read = (accIndex, float) => {
    const acc = json.accessors[accIndex];
    const view = json.bufferViews[acc.bufferView];
    const off = binStart + (view.byteOffset || 0) + (acc.byteOffset || 0);
    if (float) return new Float32Array(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * 12));
    const size = acc.componentType === 5125 ? 4 : 2;
    const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size);
    return size === 4 ? new Uint32Array(raw) : new Uint16Array(raw);
  };
  return json.meshes.flatMap((mesh) => mesh.primitives.map((prim) => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(read(prim.attributes.POSITION, true), 3));
    if (prim.indices !== undefined) g.setIndex(new T.BufferAttribute(read(prim.indices, false), 1));
    return new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  }));
}
const ray = new T.Raycaster();
for (const [key, [file, slotY]] of Object.entries(files)) {
  const meshes = glbMeshes(`${repo}/public/appliances/${file}`);
  console.log(`${key} (anchor z=${-slotY})`);
  for (const x of [0, 3]) {
    console.log(`  x=${x}: y -> z of crossings along +z`);
    for (let y = 5; y >= -5.01; y -= 0.5) {
      ray.set(new T.Vector3(x, y, -30), new T.Vector3(0, 0, 1));
      const hits = ray.intersectObjects(meshes, false).map((h) => h.point.z.toFixed(2));
      console.log(`    y=${y.toFixed(1).padStart(5)}  ${hits.slice(0, 6).join(" ")}`);
    }
  }
}
