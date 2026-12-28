import { z } from 'zod';
import {
  dashboardInput,
  type Dashboard,
  type DashboardGroup,
  type DashboardTile,
} from '../shared/model';
import { newId } from '../shared/id.js';
import { validTileLinks } from './tileLinks';
import { placementError } from './tilePlacement';
import { saveCanvasWidget } from './ungroupedCanvas';

// Copies travel as text through the system clipboard, so they can be pasted
// into another dashboard, tab or browser.
const FORMAT = 'phasepanel-tiles';
const envelope = z.object({
  format: z.literal(FORMAT),
  version: z.literal(1),
  group: z.unknown().optional(),
  widgets: z.unknown(),
  tileLinks: z.unknown().optional(),
});
export type CopiedTiles = {
  group?: DashboardGroup;
  widgets: DashboardTile[];
  tileLinks?: string[][];
};

export function copyTiles(
  dashboard: Dashboard,
  selection: { tileIds: string[] } | { groupId: string },
): string {
  const group =
    'groupId' in selection
      ? dashboard.groups?.find((item) => item.id === selection.groupId)
      : undefined;
  const widgets = dashboard.widgets.filter((widget) =>
    'groupId' in selection
      ? widget.groupId === selection.groupId
      : selection.tileIds.includes(widget.id),
  );
  const links = validTileLinks(dashboard.tileLinks, widgets);
  return JSON.stringify({
    format: FORMAT,
    version: 1,
    ...(group ? { group } : {}),
    widgets,
    ...(links.length ? { tileLinks: links } : {}),
  });
}

/** Undefined when the clipboard holds something other than copied tiles. */
export function readCopiedTiles(text: string): CopiedTiles | undefined {
  if (!text.includes(FORMAT)) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  const copied = envelope.safeParse(value);
  if (!copied.success) return undefined;
  const { group, widgets, tileLinks } = copied.data;
  // The dashboard schema checks everything that came from outside.
  const checked = dashboardInput.safeParse({
    name: 'Copied tiles',
    widgets: Array.isArray(widgets)
      ? widgets.map((widget) =>
          group || !widget || typeof widget !== 'object'
            ? widget
            : { ...widget, groupId: undefined },
        )
      : widgets,
    groups: group ? [group] : undefined,
    tileLinks,
  });
  if (!checked.success) return undefined;
  const ids = (widgets as { groupId?: string }[]).map((item) => item.groupId);
  return {
    group: checked.data.groups?.[0],
    widgets: checked.data.widgets.map((widget, index) => ({
      ...widget,
      groupId: ids[index],
    })),
    tileLinks: checked.data.tileLinks,
  };
}

export type PasteResult =
  | { dashboard: Dashboard; tileIds: string[]; groupId?: string }
  | { error: string };

/**
 * Paste with new IDs. Tiles go to `targetGroupId`, else to the group they came
 * from, else onto the canvas. `blocked` lists canvas areas taken by groups, in
 * the same units as standalone tiles.
 */
export function pasteTiles(
  dashboard: Dashboard,
  copied: CopiedTiles,
  {
    targetGroupId,
    root = null,
    blocked = [],
  }: {
    targetGroupId?: string;
    root?: HTMLElement | null;
    blocked?: { x: number; y: number; w: number; h: number }[];
  } = {},
): PasteResult {
  if (!copied.group && !copied.widgets.length)
    return { error: 'There are no tiles to paste.' };
  if (dashboard.widgets.length + copied.widgets.length > 100)
    return { error: 'A dashboard can hold up to 100 tiles.' };
  const groups = dashboard.groups ?? [];
  const ids = new Map(copied.widgets.map((widget) => [widget.id, newId()]));
  const tileIds = [...ids.values()];
  const links = [
    ...(dashboard.tileLinks ?? []),
    ...(copied.tileLinks ?? []).map((link) =>
      link.flatMap((id) => ids.get(id) ?? []),
    ),
  ];
  const finish = (next: Dashboard, groupId?: string): PasteResult => {
    const tileLinks = validTileLinks(links, next.widgets);
    return {
      dashboard: {
        ...next,
        tileLinks: tileLinks.length ? tileLinks : undefined,
      },
      tileIds,
      groupId,
    };
  };

  if (copied.group) {
    if (groups.length >= 50)
      return { error: 'A dashboard can hold up to 50 groups.' };
    const group = { ...structuredClone(copied.group), id: newId() };
    if (groups.some((item) => item.title === group.title))
      group.title = `${group.title.slice(0, 93)} (copy)`;
    // Do not cover a group that is already in the same place.
    while (
      group.placement &&
      groups.some(
        (item) =>
          item.placement &&
          Math.abs(item.placement.x - group.placement!.x) < 1 &&
          Math.abs(item.placement.y - group.placement!.y) < 1,
      )
    )
      group.placement = {
        ...group.placement,
        x: group.placement.x + 40,
        y: group.placement.y + 40,
      };
    return finish(
      {
        ...dashboard,
        groups: [...groups, group],
        widgets: [
          ...dashboard.widgets,
          ...copied.widgets.map((widget) => ({
            ...structuredClone(widget),
            id: ids.get(widget.id)!,
            groupId: group.id,
          })),
        ],
      },
      group.id,
    );
  }

  const exists = (id?: string) => groups.some((group) => group.id === id);
  const clones = copied.widgets.map((widget) => {
    const clone = { ...structuredClone(widget), id: ids.get(widget.id)! };
    const groupId = targetGroupId ?? widget.groupId;
    if (exists(groupId)) clone.groupId = groupId;
    else delete clone.groupId;
    return clone;
  });
  // Keep the copied arrangement where it is free, such as in a new dashboard.
  const free = clones.every((clone) => {
    const section = [...dashboard.widgets, ...clones]
      .filter((widget) => widget.groupId === clone.groupId)
      .map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
    if (!clone.groupId)
      section.push(
        ...blocked.map((box, index) => ({ id: `blocked-${index}`, ...box })),
      );
    return !placementError(section, new Set([clone.id]), {
      x: 0,
      y: 0,
      width: 12,
      maxY:
        !clone.groupId && dashboard.resolution
          ? (dashboard.resolution.height + 20) / 92
          : 10000,
    });
  });
  return finish(
    free
      ? { ...dashboard, widgets: [...dashboard.widgets, ...clones] }
      : clones.reduce(
          (next, clone) => saveCanvasWidget(next, clone, root),
          dashboard,
        ),
  );
}
