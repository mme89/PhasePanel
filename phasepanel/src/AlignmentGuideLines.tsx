import { createPortal } from 'react-dom';
import type { Box, Guide } from './alignmentGuides';

/** How close, in screen pixels, a dragged item must come to line up. */
export const GUIDE_DISTANCE = 6;

/**
 * The other tiles and groups on the canvas, in canvas pixels. `moving` lists
 * the tiles that follow the pointer, or the group that does.
 */
export function canvasNeighbours(
  canvas: HTMLElement,
  scale: number,
  moving: { tiles?: string[]; group?: string },
): Box[] {
  const origin = canvas.getBoundingClientRect();
  const own = moving.tiles?.length
    ? canvas
        .querySelector(`[data-testid="tile-${moving.tiles[0]}"]`)
        ?.closest('.group-frame')
    : canvas.querySelector(`[data-testid="group-frame-${moving.group}"]`);
  const ignored = new Set(moving.tiles?.map((id) => `tile-${id}`));
  return [
    ...canvas.querySelectorAll<HTMLElement>(
      '[data-testid^="tile-"], .group-viewport',
    ),
  ]
    .filter((node) => {
      if (node.classList.contains('group-viewport'))
        return node.parentElement !== own;
      if (ignored.has(node.dataset.testid!)) return false;
      const frame = node.closest('.group-frame');
      // Standalone items align with groups as a whole, not with their contents.
      return !frame || (Boolean(moving.tiles) && frame === own);
    })
    .map((node) => {
      const box = node.getBoundingClientRect();
      return {
        x: (box.left - origin.left) / scale,
        y: (box.top - origin.top) / scale,
        w: box.width / scale,
        h: box.height / scale,
      };
    });
}

export function AlignmentGuideLines({
  guides,
  canvas,
  scale,
}: {
  guides: Guide[];
  canvas: Element | null | undefined;
  scale: number;
}) {
  if (!guides.length || !canvas) return null;
  // Keep lines one and a half screen pixels wide at every zoom.
  const thickness = 1.5 / scale;
  return createPortal(
    guides.map((guide) => (
      <div
        key={`${guide.axis}${guide.at}`}
        className="alignment-guide"
        data-axis={guide.axis}
        aria-hidden="true"
        style={
          guide.axis === 'x'
            ? {
                left: guide.at - thickness / 2,
                top: guide.from,
                width: thickness,
                height: guide.to - guide.from,
              }
            : {
                left: guide.from,
                top: guide.at - thickness / 2,
                width: guide.to - guide.from,
                height: thickness,
              }
        }
      />
    )),
    canvas,
  );
}
