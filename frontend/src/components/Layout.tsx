import { type ReactNode, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ListChecks, Table2, ClipboardList, ChefHat, Receipt,
  BarChart3, UtensilsCrossed, CalendarClock, ScrollText,
  Settings as SettingsIcon, LogOut, Menu as MenuIcon, X, Shield, ChevronUp, Plus, HelpCircle, KeyRound,
  Boxes,
} from 'lucide-react';
import clsx from 'clsx';
import { useStore } from '../store/useStore';
import type { Role } from '../types';
import { isNativeApp } from '../utils/native';
import { SetPinModal } from './SetPinModal';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  roles?: Role[];
  /** Hidden from the menu for now; the page itself still exists. */
  hidden?: boolean;
  /** Shown in the profile dropdown instead of the sidebar list. */
  inProfileMenu?: boolean;
  /** Pinned at the bottom of the sidebar menu, below the other items. */
  pinBottom?: boolean;
}

/** Screens available in the owner-only mobile app. */
const NATIVE_ROUTES = ['/dashboard', '/open-orders', '/orders', '/billing', '/reports', '/menu', '/inventory', '/audit', '/settings', '/help'];

const navItems: NavItem[] = [
  { to: '/open-orders', label: 'Open Orders', icon: <ListChecks className="w-5 h-5" />, roles: ['owner', 'manager', 'cashier', 'waiter'] },
  { to: '/floor', label: 'Floor View', icon: <Table2 className="w-5 h-5" />, roles: ['owner', 'manager', 'cashier', 'waiter'] },
  { to: '/orders', label: 'New Order', icon: <ClipboardList className="w-5 h-5" />, roles: ['owner', 'manager', 'cashier', 'waiter'] },
  { to: '/kitchen', label: 'Kitchen', icon: <ChefHat className="w-5 h-5" />, roles: ['owner', 'manager', 'kitchen', 'waiter'] },
  { to: '/billing', label: 'Billing', icon: <Receipt className="w-5 h-5" />, roles: ['owner', 'manager', 'cashier'] },
  { to: '/reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" />, roles: ['owner', 'manager'] },
  { to: '/menu', label: 'Menu', icon: <UtensilsCrossed className="w-5 h-5" />, roles: ['owner', 'manager'] },
  { to: '/inventory', label: 'Inventory', icon: <Boxes className="w-5 h-5" />, roles: ['owner', 'manager', 'kitchen'] },
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
  { to: '/shift', label: 'Shift & Day Close', icon: <CalendarClock className="w-5 h-5" />, roles: ['owner', 'manager', 'cashier'], hidden: true },
  { to: '/help', label: 'Help', icon: <HelpCircle className="w-5 h-5" />, pinBottom: true },
  { to: '/audit', label: 'Audit Log', icon: <ScrollText className="w-5 h-5" />, roles: ['owner', 'manager'], inProfileMenu: true },
  { to: '/settings', label: 'Settings', icon: <SettingsIcon className="w-5 h-5" />, roles: ['owner', 'manager'], inProfileMenu: true },
];

export function Layout({ children }: { children: ReactNode }) {
  const { currentStaff, role, outlet, logout, dineIn, isAdmin, enteredOrgId, exitOrg } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    if (isAdmin && enteredOrgId) {
      // Admin inside an org → exit back to admin dashboard
      exitOrg();
      navigate('/admin');
    } else {
      logout();
      navigate('/login');
    }
  };

  const visibleItems = navItems.filter((item) => {
    if (item.hidden) return false;
    if (isNativeApp && !NATIVE_ROUTES.includes(item.to)) return false;
    if (item.roles && (!role || !item.roles.includes(role))) return false;
    if (!dineIn && (item.to === '/kitchen' || item.to === '/floor')) return false;
    return true;
  });
  const canTakeOrders = visibleItems.some((item) => item.to === '/orders');

  return (
    <div className="app-shell flex bg-slate-50">
      {/* Mobile top bar */}
      <div className="app-topbar md:hidden fixed top-0 left-0 right-0 z-30 bg-slate-900 text-white flex items-center justify-between pb-3">
        <button onClick={() => navigate('/orders')} className="flex items-center gap-2" title="New Order">
          <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center p-1">
            <img src={`${import.meta.env.BASE_URL}logo-icon.png`} alt="MunimJiPos" className="w-full h-full object-contain" />
          </div>
          <div className="leading-tight text-left">
            <span className="font-bold text-sm block">MunimJiPos</span>
            <span className="text-[10px] text-slate-300 block truncate max-w-[140px]">{outlet?.name ?? 'Your Business'}</span>
          </div>
        </button>
        <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-slate-800">
          <MenuIcon className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 max-w-[85vw] bg-slate-900 text-white flex flex-col animate-slide-up pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-800">
              <button onClick={() => { setSidebarOpen(false); navigate('/orders'); }} className="flex items-center gap-2 text-left" title="New Order">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center p-1">
            <img src={`${import.meta.env.BASE_URL}logo-icon.png`} alt="MunimJiPos" className="w-full h-full object-contain" />
          </div>
                <div className="leading-tight">
                  <span className="font-bold block">MunimJiPos</span>
                  <span className="text-[10px] text-slate-300 block truncate max-w-[140px]">{outlet?.name ?? 'Your Business'}</span>
                </div>
              </button>
              <button onClick={() => setSidebarOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <SidebarContent
              visibleItems={visibleItems}
              currentStaff={currentStaff}
              role={role}
              outletName={outlet?.name ?? 'MunimJiPos'}
              onLogout={handleLogout}
              onNavigate={() => setSidebarOpen(false)}
              isAdmin={isAdmin}
              enteredOrgId={enteredOrgId}
            />
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-white flex-col flex-shrink-0">
        <SidebarContent
          visibleItems={visibleItems}
          currentStaff={currentStaff}
          role={role}
          outletName={outlet?.name ?? 'MunimJiPos'}
          onLogout={handleLogout}
          isAdmin={isAdmin}
          enteredOrgId={enteredOrgId}
        />
      </aside>

      {/* Main content */}
      <main className="app-main flex-1 min-w-0 overflow-hidden">{children}</main>

      {/* Floating "New Order" button, bottom-right for one-handed (thumb) use.
          Hidden on the New Order page itself and for roles that can't take orders. */}
      {canTakeOrders && location.pathname !== '/orders' && (
        <button
          onClick={() => {
            // A half-finished edit of an existing order would otherwise reopen in edit mode;
            // a new in-progress cart is kept as is.
            if (useStore.getState().editOrderId) useStore.getState().clearCart();
            navigate('/orders');
          }}
          aria-label="New Order"
          title="New Order"
          className={clsx(
            'fixed right-4 md:right-6 z-30 w-14 h-14 rounded-full bg-brand-600 text-white',
            'flex items-center justify-center shadow-lg shadow-brand-600/30',
            'transition-all hover:bg-brand-700 hover:shadow-xl active:scale-95',
            'bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-6',
            // Same spot on every screen. Only when a fixed bottom action bar is actually on screen
            // (Billing with a bill open, below lg) does it move up to clear the bar.
            'max-lg:[body:has(.billing-action-bar)_&]:bottom-[calc(5rem+env(safe-area-inset-bottom))]',
          )}
        >
          <Plus className="w-6 h-6" strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}

function SidebarContent({
  visibleItems,
  currentStaff,
  role,
  outletName,
  onLogout,
  onNavigate,
  isAdmin,
  enteredOrgId,
}: {
  visibleItems: NavItem[];
  currentStaff: { full_name: string } | null;
  role: string | null;
  outletName: string;
  onLogout: () => void;
  onNavigate?: () => void;
  isAdmin: boolean;
  enteredOrgId: string | null;
}) {
  const navigate = useNavigate();

  const renderLink = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
          isActive
            ? 'bg-brand-600 text-white'
            : 'text-slate-400 hover:bg-slate-800 hover:text-white',
        )
      }
    >
      {item.icon}
      {item.label}
    </NavLink>
  );

  return (
    <>
      {/* Logo + outlet (desktop only — mobile shows it in the overlay header).
          Clicking it jumps to the New Order page. */}
      <button
        onClick={() => navigate('/orders')}
        className="hidden md:flex w-full px-5 py-5 items-center gap-3 border-b border-slate-800 text-left transition-colors hover:bg-slate-800/60"
        title="New Order"
      >
        <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center p-1">
            <img src={`${import.meta.env.BASE_URL}logo-icon.png`} alt="MunimJiPos" className="w-full h-full object-contain" />
          </div>
        <div>
          <p className="font-bold text-sm tracking-tight">MunimJiPos</p>
          <p className="text-[10px] text-slate-400 truncate max-w-[160px]">{outletName}</p>
        </div>
      </button>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleItems.filter((item) => !item.inProfileMenu && !item.pinBottom).map(renderLink)}
      </nav>

      {/* Help: pinned to the bottom of the menu */}
      {visibleItems.some((item) => item.pinBottom) && (
        <div className="px-3 pb-2">
          {visibleItems.filter((item) => item.pinBottom).map(renderLink)}
        </div>
      )}

      {/* User profile: Audit Log, Settings and Logout live in this dropdown */}
      <ProfileMenu
        name={currentStaff?.full_name ?? ''}
        role={role}
        items={visibleItems.filter((item) => item.inProfileMenu)}
        onLogout={onLogout}
        onNavigate={onNavigate}
        exitsToAdmin={isAdmin && !!enteredOrgId}
      />
    </>
  );
}

function ProfileMenu({
  name,
  role,
  items,
  onLogout,
  onNavigate,
  exitsToAdmin,
}: {
  name: string;
  role: string | null;
  items: NavItem[];
  onLogout: () => void;
  onNavigate?: () => void;
  exitsToAdmin: boolean;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const [pinOpen, setPinOpen] = useState(false);

  const go = (to: string) => {
    setOpen(false);
    onNavigate?.();
    navigate(to);
  };

  return (
    <div ref={rootRef} className="relative px-3 py-4 border-t border-slate-800">
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-3 right-3 mb-2 rounded-xl bg-slate-800 border border-slate-700 shadow-xl py-1.5 animate-fade-in"
        >
          {items.map((item) => (
            <button
              key={item.to}
              role="menuitem"
              onClick={() => go(item.to)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-700 text-left"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
          {!exitsToAdmin && (
            <button
              role="menuitem"
              onClick={() => { setOpen(false); setPinOpen(true); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-700 text-left"
            >
              <KeyRound className="w-5 h-5" />
              Set login PIN
            </button>
          )}
          <div className="my-1 border-t border-slate-700" />
          <button
            role="menuitem"
            onClick={() => { setOpen(false); onLogout(); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-300 hover:bg-slate-700 text-left"
          >
            {exitsToAdmin ? <Shield className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
            {exitsToAdmin ? 'Exit to Admin Dashboard' : 'Logout'}
          </button>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left"
      >
        <div className="w-9 h-9 rounded-full bg-brand-600 flex items-center justify-center text-sm font-semibold shrink-0">
          {name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{name}</p>
          <p className="text-xs text-slate-400 capitalize">{role}</p>
        </div>
        <ChevronUp className={clsx('w-4 h-4 text-slate-400 transition-transform shrink-0', !open && 'rotate-180')} />
      </button>
      <SetPinModal open={pinOpen} onClose={() => setPinOpen(false)} />
    </div>
  );
}
