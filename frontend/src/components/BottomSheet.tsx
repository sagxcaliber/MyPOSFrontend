import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import clsx from 'clsx';

export interface SheetContext {
  /** True when the sheet is in its compact preview state. */
  collapsed: boolean;
  /** Animate the sheet away and call `onClose`. */
  dismiss: () => void;
}

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  /** Rendered under the drag handle. Dragging it moves the sheet. */
  header: (ctx: SheetContext) => ReactNode;
  /** Scrollable content. It scrolls on its own and does not move the footer. */
  body: (ctx: SheetContext) => ReactNode;
  /** Sticky bottom section (already padded for the mobile safe area). */
  footer: (ctx: SheetContext) => ReactNode;
  /** Height of the collapsed state in px. */
  collapsedHeight?: number;
  /** Locks the sheet open: no dragging, backdrop dismiss or Esc. Used while a payment is in progress. */
  locked?: boolean;
  /** Extra classes for the wrapper, e.g. `md:hidden` to make it mobile-only. */
  className?: string;
}

const EXPANDED_RATIO = 0.92;
const DISMISS_DISTANCE = 80; // px dragged below the collapsed height that dismisses the sheet
const FLING_SPEED = 0.5; // px/ms

/**
 * Modal bottom sheet with three states: expanded, collapsed (compact preview) and dismissed.
 * Drag the handle/header (touch or mouse), tap the handle to toggle, press Esc or tap the
 * backdrop to dismiss. Page scrolling is locked while it is open.
 */
export function BottomSheet(props: BottomSheetProps) {
  // Mount the inner component only while open so its state resets on every open.
  return props.open ? <SheetInner {...props} /> : null;
}

function SheetInner({ onClose, header, body, footer, collapsedHeight = 250, locked = false, className }: BottomSheetProps) {
  const [vh, setVh] = useState(() => window.innerHeight);
  const [userSnap, setSnap] = useState<'expanded' | 'collapsed'>('expanded');
  const snap = locked ? 'expanded' : userSnap;
  const [dragY, setDragY] = useState<number | null>(null); // null = not dragging
  const [closing, setClosing] = useState(false);
  const drag = useRef({ startY: 0, startT: 0, lastY: 0, lastT: 0, speed: 0, moved: false });

  const expandedPx = Math.round(vh * EXPANDED_RATIO);
  const collapsedPx = Math.min(collapsedHeight, expandedPx);

  // Lock page scroll while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dismiss = () => {
    setClosing(true);
    window.setTimeout(onClose, 220);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) {
        setClosing(true);
        window.setTimeout(onClose, 220);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, locked]);

  // Height follows the finger between collapsed and expanded; dragging further down slides the sheet away.
  const base = snap === 'expanded' ? expandedPx : collapsedPx;
  const raw = base - (dragY ?? 0);
  const height = Math.min(Math.max(raw, collapsedPx), expandedPx);
  const translate = closing ? height + 40 : raw < collapsedPx ? collapsedPx - raw : 0;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Let buttons, inputs and selects inside the header keep working.
    if (locked || (e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    drag.current = { startY: e.clientY, startT: now, lastY: e.clientY, lastT: now, speed: 0, moved: false };
    setDragY(0);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragY === null) return;
    const now = performance.now();
    const d = drag.current;
    if (now > d.lastT) d.speed = (e.clientY - d.lastY) / (now - d.lastT);
    d.lastY = e.clientY;
    d.lastT = now;
    if (Math.abs(e.clientY - d.startY) > 4) d.moved = true;
    setDragY(e.clientY - d.startY);
  };

  const endDrag = () => {
    if (dragY === null) return;
    const d = drag.current;
    setDragY(null);

    if (!d.moved) {
      // A tap on the handle toggles between the two open states.
      setSnap((s) => (s === 'expanded' ? 'collapsed' : 'expanded'));
      return;
    }
    if (translate > DISMISS_DISTANCE || (translate > 0 && d.speed > FLING_SPEED)) {
      dismiss();
      return;
    }
    if (d.speed < -FLING_SPEED) setSnap('expanded');
    else if (d.speed > FLING_SPEED) setSnap('collapsed');
    else setSnap(height > (collapsedPx + expandedPx) / 2 ? 'expanded' : 'collapsed');
  };

  const dragging = dragY !== null;
  const collapsed = snap === 'collapsed';
  const ctx: SheetContext = { collapsed, dismiss };
  const footerContent = footer(ctx);

  return (
    <div className={clsx('fixed inset-0 z-40', className)}>
      <div
        className={clsx('absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200', closing ? 'opacity-0' : 'animate-fade-in')}
        onClick={locked ? undefined : dismiss}
      />
      <div
        role="dialog"
        aria-modal="true"
        className="absolute inset-x-0 bottom-0 bg-white rounded-t-3xl shadow-2xl flex flex-col overflow-hidden"
        style={{
          height,
          transform: `translateY(${translate}px)`,
          transition: dragging ? 'none' : 'height 250ms ease, transform 220ms ease',
        }}
      >
        {/* Drag zone: handle + header */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={clsx('shrink-0 select-none', !locked && 'cursor-grab active:cursor-grabbing')}
          style={{ touchAction: 'none' }}
        >
          <div className="flex justify-center pt-2.5 pb-1">
            <span className="w-10 h-1.5 rounded-full bg-slate-300" />
          </div>
          {header(ctx)}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" style={locked ? { paddingBottom: 'env(safe-area-inset-bottom)' } : undefined}>{body(ctx)}</div>

        {footerContent && (
          <div className="shrink-0 border-t border-slate-100 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
            {footerContent}
          </div>
        )}
      </div>
    </div>
  );
}
