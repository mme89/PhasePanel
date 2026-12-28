import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** A toolbar button that discloses a small panel of related actions. */
export function ToolbarMenu({
  label,
  panelLabel,
  primary = false,
  disabled = false,
  children,
}: {
  label: string;
  panelLabel: string;
  primary?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);
  return (
    <div
      className="toolbar-menu"
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        // Escape closes only the menu, not the canvas selection behind it.
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        setOpen(false);
        trigger.current?.focus();
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={primary ? 'primary' : undefined}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        {label} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          id={panelId}
          className="toolbar-menu-panel"
          role="group"
          aria-label={panelLabel}
          onClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) return;
            // Dialogs return focus to whatever had it when they opened, so
            // hand it to the trigger before this panel is removed.
            trigger.current?.focus();
            setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
