// D6D-2 browser-compatibility check: evaluate the skinned gingiva GLB with three.js itself.
//
//   node reconstruction/gingiva/three_skin_check.mjs <rigged.glb> <out.json>
//
// Uses the repository's own three.js (GLTFLoader, AnimationMixer, SkinnedMesh), i.e.
// the same code path the browser viewer would use. Positions are taken with
// SkinnedMesh.applyBoneTransform, which mirrors the GPU skinning shader.
import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const [, , glbPath, outPath] = process.argv;
const PHASES = [0.0, 0.25, 0.5, 0.75, 1.0];
const buf = readFileSync(glbPath);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

new GLTFLoader().parse(ab, "", (gltf) => {
  const scene = gltf.scene;
  let skinned = null;
  const crowns = {};
  scene.traverse((o) => {
    if (o.isSkinnedMesh) skinned = o;
    if (o.name && o.name.startsWith("Crown_")) crowns[o.name] = o;
  });
  if (!skinned) throw new Error("no SkinnedMesh in GLB");
  const pos = skinned.geometry.attributes.position;
  const out = { three_revision: THREE.REVISION, skinned_mesh: skinned.name, bones: skinned.skeleton.bones.map((b) => b.name),
                vertex_count: pos.count, clips: {} };
  const v = new THREE.Vector3();
  for (const clip of gltf.animations) {
    let t0 = Infinity, t1 = -Infinity;
    for (const tr of clip.tracks) { t0 = Math.min(t0, tr.times[0]); t1 = Math.max(t1, tr.times[tr.times.length - 1]); }
    const mixer = new THREE.AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const states = {};
    for (const ph of PHASES) {
      mixer.setTime(t0 + ph * (t1 - t0));
      scene.updateMatrixWorld(true);
      skinned.skeleton.update();
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        skinned.applyBoneTransform(i, v);
        v.applyMatrix4(skinned.matrixWorld);
        arr[3 * i] = v.x; arr[3 * i + 1] = v.y; arr[3 * i + 2] = v.z;
      }
      const cm = {};
      for (const [name, o] of Object.entries(crowns)) cm[name.replace(/\.\d+$/, "")] = Array.from(o.matrixWorld.elements);
      states[ph.toFixed(3)] = { gum: Buffer.from(arr.buffer).toString("base64"), crowns: cm };
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(scene);  // every clip ends at the rest pose, so the next clip starts from rest
    out.clips[clip.name] = { duration: clip.duration, time_range: [t0, t1], states };
  }
  writeFileSync(outPath, JSON.stringify(out));
  console.log(JSON.stringify({ three_revision: THREE.REVISION, clips: Object.keys(out.clips), vertex_count: pos.count }));
}, (err) => { console.error(err); process.exit(1); });
