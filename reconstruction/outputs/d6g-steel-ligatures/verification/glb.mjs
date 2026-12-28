// Shared GLB loader + inside test for the frozen bracket meshes (read-only).
import fs from "node:fs";
import { pathToFileURL } from "node:url";
export const repo = process.env.BM_REPO || "D:/Business/BracketMotion/BracketMotion-live/BracketMotion";
export const T = await import(pathToFileURL(`${repo}/node_modules/three/build/three.module.js`).href);

export function load(file) {
  const buf = fs.readFileSync(`${repo}/public/appliances/${file}`);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen + 8;
  const prim = json.meshes[0].primitives[0];
  const read = (i, float) => {
    const acc = json.accessors[i]; const view = json.bufferViews[acc.bufferView];
    const off = binStart + (view.byteOffset || 0) + (acc.byteOffset || 0);
    if (float) return new Float32Array(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * 12));
    const size = acc.componentType === 5125 ? 4 : 2;
    const raw = buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + acc.count * size);
    return size === 4 ? new Uint32Array(raw) : new Uint16Array(raw);
  };
  return { pos: read(prim.attributes.POSITION, true), idx: read(prim.indices, false), nodes: json.nodes, meshes: json.meshes.length };
}
export function mesh(file) {
  const m = load(file);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(m.pos, 3));
  g.setIndex(new T.BufferAttribute(m.idx, 1));
  g.computeBoundingBox();
  const o = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const ray = new T.Raycaster();
  const dirs = [new T.Vector3(0.0137, 0.0071, -1).normalize(), new T.Vector3(-0.011, 1, 0.017).normalize(), new T.Vector3(1, 0.013, -0.009).normalize()];
  // Majority parity over three skewed rays: robust inside test.
  const inside = (x, y, z) => {
    let votes = 0;
    for (const d of dirs) { ray.set(new T.Vector3(x, y, z), d); if (ray.intersectObject(o, false).length % 2 === 1) votes++; }
    return votes >= 2;
  };
  return { ...m, geometry: g, object: o, inside, box: g.boundingBox };
}
export const FILES = {
  standard: "BracketMotion_Twin_Standard_D2R2.glb",
  canineR: "Canine_Right.glb", canineL: "Canine_Left.glb",
  premolarR: "Premolar_Right.glb", premolarL: "Premolar_Left.glb",
};
