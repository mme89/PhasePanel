import { useEffect, useRef, useState, type PointerEvent } from 'react';

export type MarqueeBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};
type Point = { x: number; y: number };

const boxBetween = (a: Point, b: Point): MarqueeBox => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/**
 * Drag across free canvas to select the tiles the box touches. Positions are
 * viewport coordinates, so zoom and group scale need no conversion.
 */
export function useMarquee(
  enabled: boolean,
  onSelect: (ids: string[], add: boolean) => void,
) {
  const [box, setBox] = useState<MarqueeBox>();
  const cancel = useRef<(() => void) | undefined>(undefined);
  // The click that ends a drag must not clear the new selection.
  const dragged = useRef(false);
  useEffect(() => () => cancel.current?.(), []);
  useEffect(() => {
    if (!enabled) cancel.current?.();
  }, [enabled]);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (
      !enabled ||
      event.button !== 0 ||
      event.pointerType === 'touch' ||
      target.closest('.react-grid-item, .group-position-handle, button, a')
    )
      return;
    // A press on the scrollbar scrolls.
    const area = target.getBoundingClientRect();
    if (
      target.matches('.canvas-edit-viewport') &&
      (event.clientX > area.left + target.clientWidth ||
        event.clientY > area.top + target.clientHeight)
    )
      return;
    cancel.current?.();
    const root = event.currentTarget;
    const pointer = event.pointerId;
    const start = { x: event.clientX, y: event.clientY };
    let active = false;
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', key, true);
      cancel.current = undefined;
      setBox(undefined);
    };
    const move = (moved: globalThis.PointerEvent) => {
      if (moved.pointerId !== pointer) return;
      const next = boxBetween(start, { x: moved.clientX, y: moved.clientY });
      if (!active && Math.hypot(next.width, next.height) < 5) return;
      active = true;
      setBox(next);
    };
    const up = (ended: globalThis.PointerEvent) => {
      if (ended.pointerId !== pointer) return;
      stop();
      if (!active) return;
      dragged.current = true;
      setTimeout(() => (dragged.current = false));
      const area = boxBetween(start, { x: ended.clientX, y: ended.clientY });
      const ids = [
        ...root.querySelectorAll<HTMLElement>('[data-testid^="tile-"]'),
      ]
        .filter((tile) => {
          const rect = tile.getBoundingClientRect();
          return (
            rect.left < area.left + area.width &&
            rect.right > area.left &&
            rect.top < area.top + area.height &&
            rect.bottom > area.top
          );
        })
        .map((tile) => tile.dataset.testid!.slice('tile-'.length));
      onSelect(ids, ended.shiftKey);
    };
    const key = (pressed: KeyboardEvent) => {
      if (pressed.key !== 'Escape') return;
      pressed.preventDefault();
      pressed.stopPropagation();
      stop();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', key, true);
    cancel.current = stop;
  }
  return { box, onPointerDown, wasDragged: () => dragged.current };
}
