export type Box = { x: number; y: number; w: number; h: number };
/** A line at `at`; axis x is a vertical line that runs from `from` to `to`. */
export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number };

const spans = {
  x: { start: 'x', size: 'w', crossStart: 'y', crossSize: 'h' },
  y: { start: 'y', size: 'h', crossStart: 'x', crossSize: 'w' },
} as const;

// Edges line up with edges and centres with centres.
function matches(box: Box, neighbour: Box, axis: 'x' | 'y') {
  const { start, size } = spans[axis];
  const edges = (item: Box) => [item[start], item[start] + item[size]];
  const centre = (item: Box) => item[start] + item[size] / 2;
  return [
    ...edges(box).flatMap((from) =>
      edges(neighbour).map((to) => ({ at: to, delta: to - from })),
    ),
    { at: centre(neighbour), delta: centre(neighbour) - centre(box) },
  ];
}

/** Move a box onto the closest edge or centre within the tolerance, if any. */
export function snapToNeighbours(
  box: Box,
  neighbours: Box[],
  tolerance: number,
): { x: number; y: number } {
  const nearest = (axis: 'x' | 'y') => {
    let best: number | undefined;
    for (const neighbour of neighbours)
      for (const { delta } of matches(box, neighbour, axis))
        if (
          Math.abs(delta) <= tolerance &&
          (best === undefined || Math.abs(delta) < Math.abs(best))
        )
          best = delta;
    return box[axis] + (best ?? 0);
  };
  return { x: nearest('x'), y: nearest('y') };
}

/** Lines through every edge or centre the box currently shares. */
export function alignmentGuides(box: Box, neighbours: Box[]): Guide[] {
  const guides = new Map<string, Guide>();
  for (const axis of ['x', 'y'] as const) {
    const { crossStart, crossSize } = spans[axis];
    for (const neighbour of neighbours)
      for (const { at, delta } of matches(box, neighbour, axis)) {
        if (Math.abs(delta) > 0.75) continue;
        const key = `${axis}${Math.round(at)}`;
        const current = guides.get(key);
        guides.set(key, {
          axis,
          at,
          from: Math.min(
            box[crossStart],
            neighbour[crossStart],
            current?.from ?? Infinity,
          ),
          to: Math.max(
            box[crossStart] + box[crossSize],
            neighbour[crossStart] + neighbour[crossSize],
            current?.to ?? -Infinity,
          ),
        });
      }
  }
  return [...guides.values()];
}
