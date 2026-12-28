import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { DashboardTile } from '../shared/model';

/**
 * Inside this context a Modal opens as a panel beside the canvas instead of a
 * dialog on top of it, and tile editors report their edits while they happen.
 */
export const TilePanelContext = createContext<
  | {
      slot: HTMLElement | null;
      onPreview: (tile: DashboardTile | undefined) => void;
    }
  | undefined
>(undefined);

/** Show a valid edit on the canvas before it is applied. */
export function useTilePreview(tile: DashboardTile | undefined) {
  const onPreview = useContext(TilePanelContext)?.onPreview;
  const value = tile && JSON.stringify(tile);
  // Editors fill in defaults, so compare with their first result rather than
  // with the stored tile. Opening the settings alone is then not a change.
  const initial = useRef<string>(undefined);
  useEffect(() => {
    if (!onPreview) return;
    if (value !== undefined) initial.current ??= value;
    // Keep the last valid preview while a field is incomplete.
    if (value === undefined) return;
    onPreview(value === initial.current ? undefined : JSON.parse(value));
  }, [value, onPreview]);
}

type ModalProps = {
  children: ReactNode;
  onClose: () => void;
  labelledBy: string;
  className?: string;
};

export function Modal(props: ModalProps) {
  const panel = useContext(TilePanelContext);
  if (!panel) return <DialogModal {...props} />;
  return panel.slot && createPortal(<Panel {...props} />, panel.slot);
}

function Panel({ children, onClose, labelledBy }: ModalProps) {
  // Read while rendering: a field with autoFocus has the focus afterwards.
  const [previous] = useState(
    () => document.activeElement as HTMLElement | null,
  );
  useEffect(() => {
    return () => {
      // Leave the focus alone if it has already moved on, such as to the
      // settings of another tile.
      if (!document.activeElement || document.activeElement === document.body)
        previous?.focus();
    };
  }, []);
  return (
    <div
      className="tile-panel"
      role="dialog"
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.stopPropagation();
        onClose();
      }}
    >
      {children}
    </div>
  );
}

function DialogModal({ children, onClose, labelledBy, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      className={`modal-shell ${className ?? ''}`}
      aria-labelledby={labelledBy}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
