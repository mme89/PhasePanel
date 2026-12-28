import type { DashboardTile } from '../shared/model';

/** Text tiles may have no label, so describe them by their content instead. */
export function tileName(widget: DashboardTile) {
  if (widget.label) return widget.label;
  return 'text' in widget
    ? `Text tile: ${widget.text.slice(0, 60)}`
    : 'Date/time tile';
}
