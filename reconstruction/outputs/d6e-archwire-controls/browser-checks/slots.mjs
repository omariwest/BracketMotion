// Read-only analysis of the frozen appliance GLBs. From the wire anchor
// (local x, 0, -slotY) rays go along ±Y (slot height walls) and ±Z (slot base
// toward the pad / opening) against the real triangles, at several positions
// along the slot (local X). Prints distances in GLB units.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const repo = process.argv[2];
const T = await import(pathToFileURL(`${repo}/node_modules/three/build/three.module.js`).href);
const files = {
  standard: ["BracketMotion_Twin_Standard_D2R2.glb", 4.8],
  canineRight: ["Canine_Right.glb", 4.8],
  premolarRight: ["Premolar_Right.glb", 4.8],
  molarRight: ["BracketMotion_D4B_Molar_Tube_Right.glb", 6.8],
};
function glbMeshes(path) {
  const buf = fs.readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen + 8;
  const read = (accIndex, comps, ctor) => {
    const acc = json.accessors[accIndex];
    const view = json.bufferViews[acc.bufferView];
    const off = binStart + (view.byteOffset || 0) + (acc.byteOffset || 0);
    if (ctor === Float32Array) return new Float32Array(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * comps * 4));
    const size = acc.componentType === 5125 ? 4 : 2;
    const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size);
    return size === 4 ? new Uint32Array(raw) : new Uint16Array(raw);
  };
  const meshes = [];
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(read(prim.attributes.POSITION, 3, Float32Array), 3));
    if (prim.indices !== undefined) g.setIndex(new T.BufferAttribute(read(prim.indices, 1, null), 1));
    meshes.push(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })));
  }
  return meshes;
}
const ray = new T.Raycaster();
for (const [key, [file, slotY]] of Object.entries(files)) {
  const meshes = glbMeshes(`${repo}/public/appliances/${file}`);
  const box = new T.Box3(); meshes.forEach((m) => box.expandByObject(m));
  console.log(`${key}: bounds x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)} z ${box.min.z.toFixed(2)}..${box.max.z.toFixed(2)}`);
  const half = box.max.x;
  for (const fx of [-0.8, -0.5, -0.2, 0, 0.2, 0.5, 0.8]) {
    const o = new T.Vector3(fx * half, 0, -slotY);
    const d = {};
    for (const [name, dir] of [["+y", [0, 1, 0]], ["-y", [0, -1, 0]], ["+z(pad)", [0, 0, 1]], ["-z(open)", [0, 0, -1]], ["+x", [1, 0, 0]]]) {
      ray.set(o, new T.Vector3(...dir));
      const hit = ray.intersectObjects(meshes, false)[0];
      d[name] = hit ? hit.distance.toFixed(2) : "-";
    }
    // Is the anchor inside solid? count crossings along +z to infinity (odd => inside)
    ray.set(o, new T.Vector3(0, 0.0001, -1).normalize());
    console.log(`  x=${o.x.toFixed(2).padStart(6)} ` + Object.entries(d).map(([k, v]) => `${k} ${v}`).join("  "));
  }
}
