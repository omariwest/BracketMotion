// V1-04: BracketMotion's own icons for the clinical workspace, drawn on one
// 20-unit grid with one stroke. Always beside a label or on a named button.
const PATHS = {
  // Views: the teeth as each view shows them.
  Front: "M3 5.5h14M3 14.5h14M7.7 5.5V9M12.3 5.5V9M7.7 11v3.5M12.3 11v3.5M3 5.5V8q0 1.2 1.2 1.2h11.6Q17 9.2 17 8V5.5M3 14.5V12q0-1.2 1.2-1.2h11.6Q17 10.8 17 12v2.5",
  Right: "M5 3.5h9.5q2 0 2 2v3H8Q5 8.5 5 5.5zM5 16.5h9.5q2 0 2-2v-3H8q-3 0-3 3zM11 3.5v5M11 11.5v5",
  Left: "M15 3.5H5.5q-2 0-2 2v3H12q3 0 3-3zM15 16.5H5.5q-2 0-2-2v-3H12q3 0 3 3zM9 3.5v5M9 11.5v5",
  Upper: "M3.5 16V10.5a6.5 6.5 0 0 1 13 0V16M7.5 16v-5.5a2.5 2.5 0 0 1 5 0V16M3.5 16h4M12.5 16h4",
  Lower: "M3.5 4v5.5a6.5 6.5 0 0 0 13 0V4M7.5 4v5.5a2.5 2.5 0 0 0 5 0V4M3.5 4h4M12.5 4h4",
  // What is on the model.
  tooth: "M6.2 3C4.2 3 3.3 4.7 3.6 7c.3 2.2 1.2 3.3 1.5 5.5.3 2 .5 4.5 1.7 4.5 1.5 0 1.2-4.5 3.2-4.5s1.7 4.5 3.2 4.5c1.2 0 1.4-2.5 1.7-4.5.3-2.2 1.2-3.3 1.5-5.5.3-2.3-.6-4-2.6-4C12.3 3 11.5 4 10 4S7.7 3 6.2 3z",
  gums: "M2.5 5h15v5q-2.5 0-2.5 3-2 0-2.5-3-2 0-2.5 3-2 0-2.5-3-2 0-2.5 3-2.5 0-2.5-3z",
  brackets: "M4.5 4.5h4v3h3v-3h4v4h-11zM4.5 15.5h4v-3h3v3h4v-4h-11z",
  wire: "M2 12.5C5 6 8 7 10 10s5 4 8-2.5",
  ligatures: "M10 4.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11zM10 8a2 2 0 1 0 0 4 2 2 0 1 0 0-4z",
  chain: "M5 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5zM15 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5zM7.3 9h5.4M7.3 11h5.4",
  spring: "M2 10h2l1.5-4 2 8 2-8 2 8 2-8 2 8L17 10h1",
  elastics: "M5.2 3.8c2-1.6 3.9.2 5 2.4l5 7.5c1.3 2.3-1.4 4.2-3.2 2.3L5 8.3c-1.2-1.5-1.2-3.4.2-4.5z",
  bite: "M3 3.5v3q0 2 2 2h2.3q1.2 0 1.2-1.5 0 1.5 1.5 1.5T11.5 7q0 1.5 1.2 1.5H15q2 0 2-2v-3M3 16.5v-3q0-2 2-2h10q2 0 2 2v3",
  // Actions.
  ask: "M4.5 4h11q1.5 0 1.5 1.5v6q0 1.5-1.5 1.5H10l-3.5 3.2V13h-2Q3 13 3 11.5v-6Q3 4 4.5 4zM6.5 7.3h7M6.5 9.8h4.5",
  shown: "M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM10 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6z",
  hidden: "M3 3l14 14M8.2 5.2Q9 5 10 5c5 0 8 5 8 5s-.9 1.5-2.5 2.9M12.3 14.7Q11.2 15 10 15c-5 0-8-5-8-5s1.2-2 3.3-3.5M8.3 8.5a2.3 2.3 0 0 0 3.2 3.2",
  focus: "M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z",
  back: "M8 4 3.5 8.5 8 13M3.5 8.5H12a4.5 4.5 0 0 1 0 9H9",
  close: "M5 5l10 10M15 5 5 15",
  panel: "M3 4h14v12H3zM12.5 4v12",
  arrow: "M3.5 10h13M11 4.5l5.5 5.5-5.5 5.5",
  toward: "M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM10 9a1 1 0 1 0 0 2 1 1 0 1 0 0-2z",
  away: "M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM5.5 5.5l9 9M14.5 5.5l-9 9",
  turnIn: "M15.5 6.5A6.5 6.5 0 1 0 16.5 11M16.5 3v4h-4",
  turnOut: "M4.5 6.5A6.5 6.5 0 1 1 3.5 11M3.5 3v4h4",
  unfold: "M5 7.5l5 5 5-5",
  previous: "M12 4.5 6.5 10l5.5 5.5",
  next: "M8 4.5l5.5 5.5L8 15.5",
} as const;

export type ViewerIconName = keyof typeof PATHS;

export default function ViewerIcon({ name, className }: { name: ViewerIconName; className?: string }) {
  return (
    <svg className={`clinical-viewer__icon${className ? ` ${className}` : ""}`} viewBox="0 0 20 20" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
