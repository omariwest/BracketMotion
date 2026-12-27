// Stationary illustrative gingiva for the prepared research cases (D6D-4).
// The tissue was generated for the original crown arrangement only: it is not
// a biological prediction, physical units are unverified and clinical approval
// is false. These checks bind each tissue asset to the exact crown GLB and
// appliance frame manifest the viewer has loaded before anything is shown.
import type { PhotoToothOffset } from "./photoMatch";

export type GingivaArch = "upper" | "lower";
export const GINGIVA_ARCHES: readonly GingivaArch[] = ["upper", "lower"];

export const GINGIVA_SCHEMA = "bracketmotion-full-arch-gingiva-v1";
// Anatomical right-to-left order recorded by the generator in bm_arch_fdi.
export const GINGIVA_ARCH_FDI: Record<GingivaArch, string> = {
  upper: "17,16,15,14,13,12,11,21,22,23,24,25,26,27",
  lower: "47,46,45,44,43,42,41,31,32,33,34,35,36,37",
};

export type GingivaBinding = {
  caseId: string;
  arch: GingivaArch;
  crownSha256: string;
  // Digests of the loaded manifest text under each accepted line-ending form.
  frameSha256: readonly string[];
};

export function archForFdi(fdi: string): GingivaArch {
  return Number(fdi[0]) <= 2 ? "upper" : "lower";
}

async function sha256Text(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The committed manifests are stored with LF in Git but a Windows checkout
// (core.autocrlf) serves CRLF, which is what the generator hashed. Accept the
// same manifest under either line-ending form; any other change still differs.
export async function manifestDigests(text: string): Promise<string[]> {
  const lf = text.replace(/\r\n/g, "\n");
  const crlf = lf.replace(/\n/g, "\r\n");
  return [...new Set([await sha256Text(lf), await sha256Text(crlf)])];
}

// Returns null when the node metadata matches the expected binding, otherwise
// a short reason. Filenames are never trusted: only the embedded extras.
export function gingivaBindingProblem(extras: unknown, expected: GingivaBinding): string | null {
  if (!extras || typeof extras !== "object") return "tissue metadata is missing";
  const meta = extras as Record<string, unknown>;
  if (meta.bm_schema !== GINGIVA_SCHEMA) return "unsupported tissue schema";
  if (meta.bm_case !== expected.caseId) return `tissue belongs to case ${String(meta.bm_case)}`;
  if (meta.bm_arch !== expected.arch) return `tissue is for the ${String(meta.bm_arch)} arch`;
  if (meta.bm_arch_fdi !== GINGIVA_ARCH_FDI[expected.arch]) return "tissue tooth list does not match the arch";
  if (meta.bm_crown_glb_sha256 !== expected.crownSha256) return "tissue was generated for different crowns";
  if (typeof meta.bm_frames_sha256 !== "string" || !expected.frameSha256.includes(meta.bm_frames_sha256)) {
    return "tissue was generated for a different appliance frame manifest";
  }
  if (meta.bm_illustrative_soft_tissue_only !== true || meta.bm_not_biological_prediction !== true) {
    return "tissue is not marked illustrative";
  }
  if (meta.bm_clinical_approval !== false) return "tissue carries an unexpected clinical approval flag";
  if (meta.bm_units !== "unverified model units") return "tissue units are not marked unverified";
  return null;
}

const REST_TOLERANCE = 1e-4;

// The stationary tissue matches only the original arrangement. An arch stays
// valid while every one of its teeth is present and at its rest pose; a zeroed
// offset counts as restored, the mere presence of an entry does not.
export function archesAtRest(
  offsets: Record<string, PhotoToothOffset> | undefined,
  absent: readonly string[] | undefined,
): Record<GingivaArch, boolean> {
  const rest: Record<GingivaArch, boolean> = { upper: true, lower: true };
  for (const [fdi, edit] of Object.entries(offsets || {})) {
    if ([...edit.position, ...edit.rotation].some((value) => !(Math.abs(value) <= REST_TOLERANCE))) {
      rest[archForFdi(fdi)] = false;
    }
  }
  for (const fdi of absent || []) rest[archForFdi(fdi)] = false;
  return rest;
}
