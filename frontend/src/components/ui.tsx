import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, Check } from 'lucide-react';
import clsx from 'clsx';

// ---------- Button ----------
type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  outline: 'border border-slate-300 text-slate-700 hover:bg-slate-50 bg-white',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-xl',
  lg: 'px-6 py-3 text-base rounded-xl',
};

export function Button({ variant = 'primary', size = 'md', className, children, ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        'font-medium inline-flex items-center justify-center gap-2 transition-transform duration-75 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

// ---------- Badge ----------
type BadgeColor = 'green' | 'red' | 'amber' | 'blue' | 'gray' | 'purple' | 'brand';

interface BadgeProps {
  color: BadgeColor;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}

const badgeColors: Record<BadgeColor, string> = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  gray: 'bg-slate-100 text-slate-600 border-slate-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  brand: 'bg-brand-50 text-brand-700 border-brand-200',
};

const dotColors: Record<BadgeColor, string> = {
  green: 'bg-emerald-500',
  red: 'bg-red-500',
  amber: 'bg-amber-500',
  blue: 'bg-blue-500',
  gray: 'bg-slate-400',
  purple: 'bg-purple-500',
  brand: 'bg-brand-500',
};

export function Badge({ color, children, dot, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
        badgeColors[color],
        className,
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full', dotColors[color])} />}
      {children}
    </span>
  );
}

// ---------- Modal ----------
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Hide the X button and ignore clicks outside, so the modal can only be closed by its own actions. */
  hideClose?: boolean;
}

const modalSizes = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({ open, onClose, title, children, size = 'md', hideClose = false }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={hideClose ? undefined : onClose} />
      <div
        className={clsx(
          'relative bg-white rounded-2xl shadow-2xl w-full max-h-[90vh] max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-hidden flex flex-col animate-slide-up',
          modalSizes[size],
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-100">
          <h2 className="min-w-0 break-words text-base sm:text-lg font-semibold text-slate-800">{title}</h2>
          {!hideClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
}

// ---------- Card ----------
interface CardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function Card({ children, className, onClick }: CardProps) {
  return (
    <div
      onClick={onClick}
      className={clsx(
        'bg-white rounded-2xl border border-slate-200 shadow-sm',
        onClick && 'cursor-pointer hover:shadow-md hover:border-slate-300',
        className,
      )}
    >
      {children}
    </div>
  );
}

// ---------- StatCard ----------
interface StatCardProps {
  label: string;
  value: string;
  icon: ReactNode;
  accent?: 'brand' | 'green' | 'amber' | 'blue' | 'red';
}

export function StatCard({ label, value, icon, accent = 'brand' }: StatCardProps) {
  const accents = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    blue: 'bg-blue-50 text-blue-600',
    red: 'bg-red-50 text-red-600',
  };
  return (
    <Card className="p-3 md:p-5">
      <div className="flex items-center gap-2.5 md:gap-4">
        <div className={clsx('w-8 h-8 md:w-12 md:h-12 rounded-lg md:rounded-xl flex items-center justify-center flex-shrink-0 [&>svg]:w-4 [&>svg]:h-4 md:[&>svg]:w-6 md:[&>svg]:h-6', accents[accent])}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs md:text-sm text-slate-500 truncate">{label}</p>
          <p className="text-lg md:text-2xl font-bold text-slate-800 leading-tight">{value}</p>
        </div>
      </div>
    </Card>
  );
}

// ---------- Empty State ----------
interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
}

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
        {icon}
      </div>
      <p className="text-slate-600 font-medium">{title}</p>
      {description && <p className="text-sm text-slate-400 mt-1">{description}</p>}
    </div>
  );
}

// ---------- Dropdown ----------
export interface DropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface DropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

const PANEL_MAX_HEIGHT = 240;

/**
 * App-styled dropdown used instead of the browser's native <select>.
 * The list is rendered in a portal so it is never clipped by scrolling containers
 * (modals, bottom sheets) and flips upward when there is no room below.
 */
export function Dropdown({ value, onChange, options, placeholder = 'Select', disabled, className }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);

  const toggle = () => {
    if (open) return setOpen(false);
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const spaceBelow = window.innerHeight - r.bottom;
    const flipUp = spaceBelow < Math.min(PANEL_MAX_HEIGHT, options.length * 40 + 8) && r.top > spaceBelow;
    setPos(
      flipUp
        ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 4 }
        : { left: r.left, width: r.width, top: r.bottom + 4 },
    );
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!buttonRef.current?.contains(t) && !panelRef.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={clsx(
          'w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border bg-white text-sm text-left transition-colors',
          open ? 'border-brand-500' : 'border-slate-300',
          disabled && 'opacity-50 cursor-not-allowed',
          className,
        )}
      >
        <span className={clsx('truncate', selected ? 'text-slate-800 font-medium' : 'text-slate-400')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={clsx('w-4 h-4 text-slate-400 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open && pos && createPortal(
        <ul
          ref={panelRef}
          role="listbox"
          className="fixed z-[70] bg-white rounded-xl border border-slate-200 shadow-xl py-1 overflow-y-auto animate-fade-in"
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: PANEL_MAX_HEIGHT }}
        >
          {options.map((o) => (
            <li key={o.value} role="option" aria-selected={o.value === value} aria-disabled={o.disabled}>
              <button
                type="button"
                disabled={o.disabled}
                onClick={() => { onChange(o.value); setOpen(false); }}
                className={clsx(
                  'w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm text-left',
                  o.value === value ? 'bg-brand-50 text-brand-700 font-medium' : 'text-slate-700 hover:bg-slate-50',
                  o.disabled && 'opacity-40 cursor-not-allowed',
                )}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && <Check className="w-4 h-4 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}
