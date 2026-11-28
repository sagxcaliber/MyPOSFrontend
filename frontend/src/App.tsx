import { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from './store/useStore';
import { LOGIN_NOTICE_KEY } from './api/client';
import { Layout } from './components/Layout';
import { Login } from './screens/Login';
import { Dashboard } from './screens/Dashboard';
import { FloorView } from './screens/FloorView';
import { OpenOrders } from './screens/OpenOrders';
import { OrderEntry } from './screens/OrderEntry';
import { KitchenScreen } from './screens/KitchenScreen';
import { Billing } from './screens/Billing';
import { Help } from './screens/Help';
import { Reports } from './screens/Reports';
import { MenuManagement } from './screens/MenuManagement';
import { ShiftDayClose } from './screens/ShiftDayClose';
import { AuditLog } from './screens/AuditLog';
import { Settings } from './screens/Settings';
import { AdminDashboard } from './screens/AdminDashboard';
import { OrgDetail } from './screens/OrgDetail';
import { PlanManagement } from './screens/PlanManagement';
import { InventoryManagement } from './screens/InventoryManagement';
import { PublicInvoice } from './screens/PublicInvoice';
import { useSse } from './hooks/useSse';
import { NetworkGate } from './components/NetworkGate';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const isBootstrapping = useStore((s) => s.isBootstrapping);

  if (isBootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-slate-500 text-sm">Loading…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

/** Landing page after login: Open Orders (the kitchen role has no access to it, so it lands on Kitchen). */
function HomeRedirect() {
  const role = useStore((s) => s.role);
  return <Navigate to={role === 'kitchen' ? '/kitchen' : '/open-orders'} replace />;
}

function AppRoutes() {
  const isAdmin = useStore((s) => s.isAdmin);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const isBootstrapping = useStore((s) => s.isBootstrapping);
  const logout = useStore((s) => s.logout);
  const navigate = useNavigate();

  // Session expiry is broadcast by the API client (client.ts) on any 401. Handling it
  // here with a router navigation avoids a full page reload, which previously caused
  // an infinite bootstrap → 401 → reload loop when a saved token had expired.
  useEffect(() => {
    const onSessionExpired = () => {
      sessionStorage.setItem(LOGIN_NOTICE_KEY, 'Session expired. Please log in again.');
      logout();
      navigate('/login', { replace: true });
    };
    window.addEventListener('myposs:session-expired', onSessionExpired);
    return () => window.removeEventListener('myposs:session-expired', onSessionExpired);
  }, [logout, navigate]);

  // Connect to SSE for real-time updates (only when in a specific org)
  useSse();

  // Leaving the order screen drops an order that was open for editing, so the edit state never lingers.
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === '/orders' && pathname !== '/orders' && useStore.getState().editOrderId) {
      useStore.getState().clearCart();
    }
    previousPath.current = pathname;
  }, [pathname]);

  return (
    <Routes>
      {/* Already signed in (saved token still valid): skip the login screen */}
      <Route path="/login" element={
        isBootstrapping ? (
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isAuthenticated ? <Navigate to="/" replace />
          : isAdmin ? <Navigate to="/admin" replace />
          : <Login />
      } />

      {/* Admin dashboard — shown when isAdmin and not entered into an org */}
      <Route path="/admin" element={
        isBootstrapping ? (
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isAdmin && !isAuthenticated ? <AdminDashboard /> : <Navigate to="/login" replace />
      } />
      <Route path="/admin/organizations/:id" element={
        isBootstrapping ? (
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isAdmin && !isAuthenticated ? <OrgDetail /> : <Navigate to="/login" replace />
      } />
      <Route path="/admin/plans" element={
        isBootstrapping ? (
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isAdmin && !isAuthenticated ? <PlanManagement /> : <Navigate to="/login" replace />
      } />

      {/* Customer invoice link from SMS: public, no login */}
      <Route path="/invoice/:token" element={<PublicInvoice />} />

      <Route path="/" element={<ProtectedRoute><HomeRedirect /></ProtectedRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/open-orders" element={<ProtectedRoute><OpenOrders /></ProtectedRoute>} />
      <Route path="/floor" element={<ProtectedRoute><FloorView /></ProtectedRoute>} />
      <Route path="/orders" element={<ProtectedRoute><OrderEntry /></ProtectedRoute>} />
      <Route path="/kitchen" element={<ProtectedRoute><KitchenScreen /></ProtectedRoute>} />
      <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
      <Route path="/menu" element={<ProtectedRoute><MenuManagement /></ProtectedRoute>} />
      <Route path="/inventory" element={<ProtectedRoute><InventoryManagement /></ProtectedRoute>} />
      <Route path="/shift" element={<ProtectedRoute><ShiftDayClose /></ProtectedRoute>} />
      <Route path="/audit" element={<ProtectedRoute><AuditLog /></ProtectedRoute>} />
      <Route path="/help" element={<ProtectedRoute><Help /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to={isAdmin && !isAuthenticated ? "/admin" : "/"} replace />} />
    </Routes>
  );
}

export default function App() {
  const bootstrap = useStore((s) => s.bootstrap);

  // On mount, try to restore session from localStorage
  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <NetworkGate>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppRoutes />
      </BrowserRouter>
    </NetworkGate>
  );
}
