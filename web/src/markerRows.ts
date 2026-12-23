// Where the Thread trace puts its marker labels (4ztj): markers close in time would write their labels over each other.

/** A label's rough width in the chart's own units (16 px text, "▼ " before the words). */
const widthOf = (label: string): number => (label.length + 2) * 8.5;

/**
 * The row of each marker's label, 0 the lowest: the lowest row whose labels so far end before it starts. `x` is where the marker
 * stands, `end` whether its label runs leftwards from there (near the right edge).
 */
export function markerRows(markers: readonly { readonly x: number; readonly end: boolean; readonly label: string }[]): number[] {
  const rows: [number, number][][] = [];
  return markers.map((m) => {
    const w = widthOf(m.label);
    const span: [number, number] = m.end ? [m.x - w, m.x] : [m.x, m.x + w];
    let k = rows.findIndex((taken) => taken.every(([a, b]) => span[1] < a || span[0] > b));
    if (k < 0) {
      k = rows.length;
      rows.push([]);
    }
    rows[k]?.push(span);
    return k;
  });
}
