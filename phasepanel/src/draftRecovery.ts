import { dashboardInput, type Dashboard } from '../shared/model';

// Unsaved edits are kept in this browser only, one draft per dashboard.
const PREFIX = 'phasepanel:draft:';
const CHANNEL = 'phasepanel-drafts';
export type StoredDraft = { savedAt: number; dashboard: Dashboard };

/** The part of a dashboard that is edited and sent to the server. */
export function dashboardBody(dashboard: Dashboard) {
  const { id: _id, revision: _revision, updatedAt: _at, ...body } = dashboard;
  return body;
}

export function storeDraft(dashboard: Dashboard, now = Date.now()) {
  try {
    localStorage.setItem(
      PREFIX + dashboard.id,
      JSON.stringify({ savedAt: now, dashboard }),
    );
  } catch {
    // Storage may be full or blocked. An older copy would be misleading.
    clearDraft(dashboard.id);
  }
}

export function clearDraft(id: string) {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Nothing was stored.
  }
}

export function readDraft(id: string): StoredDraft | undefined {
  try {
    const text = localStorage.getItem(PREFIX + id);
    if (!text) return undefined;
    const stored = JSON.parse(text) as StoredDraft;
    if (
      typeof stored.savedAt === 'number' &&
      stored.dashboard?.id === id &&
      Number.isInteger(stored.dashboard.revision) &&
      dashboardInput.safeParse(dashboardBody(stored.dashboard)).success
    )
      return stored;
    clearDraft(id);
  } catch {
    clearDraft(id);
  }
  return undefined;
}

/** Answer other tabs that ask whether this one is editing the dashboard. */
export function announceEditing(id: string) {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event) => {
    if (event.data?.ask === id) channel.postMessage({ editing: id });
  };
  return () => channel.close();
}

/** Whether another open tab is still editing, so its draft is not lost. */
export function editedElsewhere(id: string, wait = 200): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL);
    const finish = (answer: boolean) => {
      clearTimeout(timer);
      channel.close();
      resolve(answer);
    };
    const timer = setTimeout(() => finish(false), wait);
    channel.onmessage = (event) => {
      if (event.data?.editing === id) finish(true);
    };
    channel.postMessage({ ask: id });
  });
}
