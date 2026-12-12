// Photo-based model state is an illustrative reference, never a scan or measured reconstruction.
export type PhotoObservation = {
  fdi: string;
  appearance: "rotated" | "labial_displacement" | "lingual_displacement" |
    "spacing" | "crowding" | "possible_absent";
  confidence: "clear" | "uncertain";
  note: string;
};
export type PhotoToothOffset = {
  position: [number, number, number];
  rotation: [number, number, number];
};
export type PhotoMatchState = {
  version: 1;
  upperArch: "ovoid" | "narrow" | "broad" | "uncertain";
  lowerArch: "ovoid" | "narrow" | "broad" | "uncertain";
  observations: PhotoObservation[];
  limitations: string[];
  offsets: Record<string, PhotoToothOffset>;
  absent: string[];
  approved: boolean;
  source: "five_intraoral_photos" | "unmodified_reference";
};

const toothTypes = [
  "central-incisor", "lateral-incisor", "canine", "first-premolar",
  "second-premolar", "first-molar", "second-molar",
] as const;

export const permanentFdi = [1, 2, 3, 4].flatMap((quadrant) =>
  Array.from({ length: 7 }, (_, index) => String(quadrant * 10 + index + 1)),
);

export function toothIdForFdi(fdi: string): string | null {
  if (!permanentFdi.includes(fdi)) return null;
  const quadrant = Number(fdi[0]);
  const index = Number(fdi[1]) - 1;
  const jaw = quadrant <= 2 ? "upper" : "lower";
  const side = quadrant === 1 || quadrant === 4 ? "right" : "left";
  return `${jaw}-${side}-${toothTypes[index]}`;
}

export function fdiForToothId(id: string): string | null {
  const match = /^(upper|lower)-(right|left)-(.+)$/.exec(id);
  if (!match) return null;
  const index = toothTypes.indexOf(match[3] as typeof toothTypes[number]);
  if (index < 0) return null;
  const quadrant = match[1] === "upper"
    ? (match[2] === "right" ? 1 : 2)
    : (match[2] === "left" ? 3 : 4);
  return String(quadrant * 10 + index + 1);
}

export function emptyPhotoMatch(): PhotoMatchState {
  return {
    version: 1, upperArch: "uncertain", lowerArch: "uncertain",
    observations: [], limitations: [],
    offsets: {}, absent: [], approved: false, source: "unmodified_reference",
  };
}

export function normalizePhotoMatch(data: unknown): PhotoMatchState {
  const body = data && typeof data === "object" ? data as Record<string, unknown> : {};
  const arch = (value: unknown): PhotoMatchState["upperArch"] =>
    value === "ovoid" || value === "narrow" || value === "broad" ? value : "uncertain";
  const appearances: PhotoObservation["appearance"][] = [
    "rotated", "labial_displacement", "lingual_displacement", "spacing", "crowding", "possible_absent",
  ];
  const observations: PhotoObservation[] = [];
  const seen = new Set<string>();
  for (const value of Array.isArray(body.observations) ? body.observations : []) {
    const item = value as Record<string, unknown>;
    const fdi = String(item?.fdi ?? "");
    const appearance = item?.appearance as PhotoObservation["appearance"];
    if (!toothIdForFdi(fdi) || !appearances.includes(appearance) || seen.has(fdi)) continue;
    observations.push({
      fdi, appearance,
      confidence: item.confidence === "clear" ? "clear" : "uncertain",
      note: typeof item.note === "string" ? item.note.slice(0, 170) : "",
    });
    seen.add(fdi);
    if (observations.length >= 10) break;
  }
  const offsets: PhotoMatchState["offsets"] = {};
  for (const item of observations) {
    if (item.confidence !== "clear") continue;
    // Illustrative, deliberately small labiolingual hints only. No inferred mm or
    // rotational direction. Clinician must correct or reset every suggestion.
    if (item.appearance === "labial_displacement") {
      offsets[item.fdi] = { position: [0, 0, 0.035], rotation: [0, 0, 0] };
    } else if (item.appearance === "lingual_displacement") {
      offsets[item.fdi] = { position: [0, 0, -0.035], rotation: [0, 0, 0] };
    }
  }
  return {
    version: 1,
    upperArch: arch(body.upper_arch),
    lowerArch: arch(body.lower_arch),
    observations,
    limitations: Array.isArray(body.limitations)
      ? body.limitations.filter((value): value is string => typeof value === "string").slice(0, 4).map(v => v.slice(0, 220))
      : [],
    offsets, absent: [], approved: false, source: "five_intraoral_photos",
  };
}
