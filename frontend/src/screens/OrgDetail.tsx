import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Building2, Store, Users, CreditCard, Activity, Plus,
  Save, Pause, Play, Pencil, Trash2,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import {
  admin as adminApi,
  type AdminOrgDetail,
  type AdminPlan,
  type AdminSubscription,
  type AdminInvoice,
} from '../api/index';
import { Card, Button, Badge, Modal, Dropdown } from '../components/ui';
import { formatINR } from '../types';
import clsx from 'clsx';

type Tab = 'overview' | 'outlets' | 'staff' | 'billing';

interface OrgAnalytics {
  orders_today: number;
  bills_today: number;
  active_staff: number;
  active_devices: number;
  last_login_at: string | null;
  total_outlets: number;
  total_staff: number;
  mtd_revenue_paise: number;
}

type StaffRow = AdminOrgDetail['staff'][0];

export function OrgDetail() {
  const { id: orgId } = useParams<{ id: string }>();
  const { enterOrg } = useStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('overview');
  const [org, setOrg] = useState<AdminOrgDetail | null>(null);
  const [analytics, setAnalytics] = useState<OrgAnalytics | null>(null);
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [subscription, setSubscription] = useState<AdminSubscription | null>(null);
  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSuspendConfirm, setShowSuspendConfirm] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [suspendError, setSuspendError] = useState('');
  const [planToAssign, setPlanToAssign] = useState<AdminPlan | null>(null);
  const [assigningPlan, setAssigningPlan] = useState(false);
  const [planError, setPlanError] = useState('');
  const [invoiceToMarkPaid, setInvoiceToMarkPaid] = useState<AdminInvoice | null>(null);
  const [markingInvoicePaid, setMarkingInvoicePaid] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  // Org edit
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');

  // Add outlet modal
  const [showAddOutlet, setShowAddOutlet] = useState(false);
  const [outletForm, setOutletForm] = useState({ name: '', city: '', address_line: '', state_code: '', gstin: '', fssai_number: '' });

  // Add staff modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffOutletId, setStaffOutletId] = useState('');
  const [staffForm, setStaffForm] = useState({ full_name: '', role: 'cashier', email: '', mobile_e164: '', pin: '' });
  const [staffError, setStaffError] = useState('');

  // Edit staff modal
  const [showEditStaff, setShowEditStaff] = useState(false);
  const [editStaffTarget, setEditStaffTarget] = useState<StaffRow | null>(null);
  const [editStaffForm, setEditStaffForm] = useState({ full_name: '', role: '', pin: '', is_active: true });

  // Delete outlet modal
  const [deleteOutletTarget, setDeleteOutletTarget] = useState<AdminOrgDetail['outlets'][0] | null>(null);
  const [deletingOutlet, setDeletingOutlet] = useState(false);
  const [deleteOutletError, setDeleteOutletError] = useState('');

  // Delete staff modal
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<StaffRow | null>(null);
  const [deletingStaff, setDeletingStaff] = useState(false);
  const [deleteStaffError, setDeleteStaffError] = useState('');

  async function loadData() {
    if (!orgId) return;
    setLoading(true);
    try {
      const [detail, an, sub, pl] = await Promise.allSettled([
        adminApi.getOrganization(orgId),
        adminApi.orgAnalytics(orgId),
        adminApi.getSubscription(orgId),
        adminApi.listPlans(),
      ]);
      if (detail.status === 'fulfilled') {
        setOrg(detail.value);
        setEditName(detail.value.name);
        setEditSlug(detail.value.slug);
      }
      if (an.status === 'fulfilled') setAnalytics(an.value as OrgAnalytics);
      if (sub.status === 'fulfilled') {
        setSubscription(sub.value.subscription);
        setInvoices(sub.value.invoices);
      }
      if (pl.status === 'fulfilled') setPlans(pl.value.items);
    } finally { setLoading(false); }
  }

  useEffect(() => { loadData(); }, [orgId]);

  const handleSaveOrg = async () => {
    if (!orgId) return;
    setSaving(true);
    try { await adminApi.updateOrganization(orgId, { name: editName, slug: editSlug }); await loadData(); }
    finally { setSaving(false); }
  };

  const confirmSuspend = async () => {
    if (!orgId) return;
    setSuspending(true);
    setSuspendError('');
    try {
      await adminApi.updateOrgStatus(orgId, 'suspended');
      setShowSuspendConfirm(false);
      await loadData();
    } catch (err) {
      setSuspendError(err instanceof Error ? err.message : 'Failed to suspend organization');
    } finally {
      setSuspending(false);
    }
  };
  const handleActivate = async () => { if (!orgId) return; await adminApi.updateOrgStatus(orgId, 'active'); await loadData(); };

  const handleAddOutlet = async () => {
    if (!orgId || !outletForm.name) return;
    try {
      await adminApi.createOutlet(orgId, {
        name: outletForm.name,
        city: outletForm.city || undefined,
        address_line: outletForm.address_line || undefined,
        state_code: outletForm.state_code || undefined,
        gstin: outletForm.gstin || undefined,
        fssai_number: outletForm.fssai_number || undefined,
      });
      setShowAddOutlet(false);
      setOutletForm({ name: '', city: '', address_line: '', state_code: '', gstin: '', fssai_number: '' });
      await loadData();
    } catch { /* */ }
  };

  const handleAddStaff = async () => {
    if (!orgId || !staffOutletId || !staffForm.full_name) return;
    if (!staffForm.email && !staffForm.mobile_e164) {
      setStaffError('Provide at least one of email or mobile so the staff member can be identified');
      return;
    }
    setStaffError('');
    try {
      await adminApi.createStaff(orgId, staffOutletId, {
        full_name: staffForm.full_name,
        role: staffForm.role,
        email: staffForm.email || undefined,
        mobile_e164: staffForm.mobile_e164 || undefined,
        pin: staffForm.pin || undefined,
      });
      setShowAddStaff(false);
      setStaffForm({ full_name: '', role: 'cashier', email: '', mobile_e164: '', pin: '' });
      await loadData();
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to add staff');
    }
  };

  const openEditStaff = (s: StaffRow) => {
    setEditStaffTarget(s);
    setEditStaffForm({ full_name: s.full_name, role: s.role, pin: '', is_active: s.is_active });
    setShowEditStaff(true);
  };

  const handleEditStaff = async () => {
    if (!orgId || !editStaffTarget) return;
    setSaving(true);
    try {
      await adminApi.updateStaff(orgId, editStaffTarget.outlet_id, editStaffTarget.user_id, {
        full_name: editStaffForm.full_name || undefined,
        role: editStaffForm.role || undefined,
        is_active: editStaffForm.is_active,
        pin: editStaffForm.pin || undefined,
      });
      setShowEditStaff(false);
      setEditStaffTarget(null);
      await loadData();
    } catch { /* */ } finally { setSaving(false); }
  };

  const handleDeleteOutlet = async () => {
    if (!orgId || !deleteOutletTarget) return;
    setDeletingOutlet(true);
    setDeleteOutletError('');
    try {
      await adminApi.deleteOutlet(orgId, deleteOutletTarget.id);
      setDeleteOutletTarget(null);
      await loadData();
    } catch (err) {
      setDeleteOutletError(err instanceof Error ? err.message : 'Failed to delete outlet');
    } finally { setDeletingOutlet(false); }
  };

  const handleDeleteStaff = async () => {
    if (!orgId || !deleteStaffTarget) return;
    setDeletingStaff(true);
    setDeleteStaffError('');
    try {
      await adminApi.deleteStaff(orgId, deleteStaffTarget.user_id);
      setDeleteStaffTarget(null);
      await loadData();
    } catch (err) {
      setDeleteStaffError(err instanceof Error ? err.message : 'Failed to delete staff');
    } finally { setDeletingStaff(false); }
  };

  const confirmPlanChange = async () => {
    if (!orgId || !planToAssign) return;
    setAssigningPlan(true);
    setPlanError('');
    try {
      await adminApi.assignPlan(orgId, { plan_id: planToAssign.id });
      setPlanToAssign(null);
      await loadData();
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to change plan');
    } finally {
      setAssigningPlan(false);
    }
  };

  const confirmInvoicePayment = async () => {
    if (!orgId || !invoiceToMarkPaid) return;
    setMarkingInvoicePaid(true);
    setPaymentError('');
    try {
      await adminApi.markInvoicePaid(orgId, invoiceToMarkPaid.id);
      setInvoiceToMarkPaid(null);
      await loadData();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setMarkingInvoicePaid(false);
    }
  };

  const handleExtendTrial = async (days: number) => { if (!orgId) return; await adminApi.updateSubscription(orgId, { extend_trial_days: days }); await loadData(); };
  const handleEnterOrg = async () => { if (!orgId) return; try { await enterOrg(orgId); navigate('/'); } catch { /* */ } };

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!org) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <p className="text-slate-500">Organization not found</p>
    </div>
  );

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4" /> },
    { key: 'outlets', label: 'Outlets', icon: <Store className="w-4 h-4" /> },
    { key: 'staff', label: `Staff (${org.staff.length})`, icon: <Users className="w-4 h-4" /> },
    { key: 'billing', label: 'Billing', icon: <CreditCard className="w-4 h-4" /> },
  ];

  const subStatusColors: Record<string, 'green' | 'amber' | 'red' | 'gray'> = {
    active: 'green', trialing: 'amber', past_due: 'red', cancelled: 'gray', suspended: 'red',
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <div className="bg-slate-900 text-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button onClick={() => navigate('/admin')} className="p-2 rounded-lg hover:bg-slate-800 flex-shrink-0" aria-label="Back to organizations">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-600 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-sm sm:text-base leading-snug break-words line-clamp-2">{org.name}</p>
            <p className="text-xs text-slate-400 truncate">{org.slug} · {org.status}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
          {org.status === 'suspended'
            ? <Button variant="outline" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={handleActivate}><Play className="w-3.5 h-3.5" /> Activate</Button>
            : <Button variant="ghost" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => { setSuspendError(''); setShowSuspendConfirm(true); }}><Pause className="w-3.5 h-3.5" /> Suspend</Button>}
          <Button size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={handleEnterOrg}>Enter Org</Button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-xl p-1 sm:flex sm:overflow-x-auto" role="tablist" aria-label="Organization sections">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              role="tab" aria-selected={tab === t.key}
              className={clsx('flex items-center justify-center sm:justify-start gap-2 px-2 sm:px-4 py-3 sm:py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all',
                tab === t.key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>

        {/* ── Overview ── */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {analytics && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
                <MetricCard label="Orders Today" value={analytics.orders_today} icon={<Activity className="w-5 h-5" />} color="blue" />
                <MetricCard label="Bills Today" value={analytics.bills_today} icon={<CreditCard className="w-5 h-5" />} color="green" />
                <MetricCard label="Active Staff" value={analytics.active_staff} icon={<Users className="w-5 h-5" />} color="brand" />
                <MetricCard label="Active Devices" value={analytics.active_devices} icon={<Store className="w-5 h-5" />} color="purple" />
              </div>
            )}
            <Card className="p-4 sm:p-6 space-y-4">
              <h3 className="font-semibold text-slate-800">Organization Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Name</label>
                  <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Slug</label>
                  <input type="text" value={editSlug} onChange={(e) => setEditSlug(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Timezone</label>
                  <input type="text" value={org.default_timezone} readOnly className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Created</label>
                  <input type="text" value={new Date(org.created_at).toLocaleDateString('en-IN')} readOnly className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50" />
                </div>
              </div>
              <Button onClick={handleSaveOrg} disabled={saving}>
                {saving ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <><Save className="w-4 h-4" /> Save Changes</>}
              </Button>
            </Card>
            {subscription && (
              <Card className="p-4 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-slate-800">Subscription</h3>
                  <Badge color={subStatusColors[subscription.status]} dot>{subscription.status}</Badge>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div><p className="text-xs text-slate-400">Plan</p><p className="font-medium text-slate-700">{subscription.plan_display_name}</p></div>
                  <div><p className="text-xs text-slate-400">Price</p><p className="font-medium text-slate-700">{subscription.price_paise > 0 ? `${formatINR(subscription.price_paise)}/${subscription.billing_cycle}` : 'Free'}</p></div>
                  <div><p className="text-xs text-slate-400">Trial Ends</p><p className="font-medium text-slate-700">{subscription.trial_ends_at ? new Date(subscription.trial_ends_at).toLocaleDateString('en-IN') : '—'}</p></div>
                  <div><p className="text-xs text-slate-400">Limits</p><p className="font-medium text-slate-700 text-sm">{subscription.max_outlets} outlets · {subscription.max_staff} staff</p></div>
                </div>
                <Button variant="outline" size="sm" className="mt-4" onClick={() => setTab('billing')}>Manage Billing →</Button>
              </Card>
            )}
          </div>
        )}

        {/* ── Outlets ── */}
        {tab === 'outlets' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="font-semibold text-slate-800">Outlets ({org.outlets.length})</h3>
              <Button size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => setShowAddOutlet(true)}><Plus className="w-4 h-4" /> Add Outlet</Button>
            </div>
            {org.outlets.length === 0
              ? <Card className="p-8 text-center"><p className="text-slate-400">No outlets yet</p></Card>
              : <div className="space-y-3">
                  {org.outlets.map((o) => (
                    <Card key={o.id} className="p-4">
                      <div className="flex items-start sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 break-words">{o.name}</p>
                          <p className="text-sm text-slate-500 break-words">{[o.address_line, o.city, o.state_code].filter(Boolean).join(', ')}</p>
                          {o.gstin && <p className="text-xs text-slate-400 mt-1">GSTIN: {o.gstin}</p>}
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge color={o.is_active ? 'green' : 'gray'} dot>{o.is_active ? 'Active' : 'Inactive'}</Badge>
                          <button onClick={() => { setDeleteOutletError(''); setDeleteOutletTarget(o); }}
                            className="p-2.5 min-w-11 min-h-11 flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors flex-shrink-0"
                            title="Delete outlet">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
            }
          </div>
        )}

        {/* ── Staff ── */}
        {tab === 'staff' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="font-semibold text-slate-800">Staff ({org.staff.length})</h3>
              <Button size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => { setStaffOutletId(org.outlets[0]?.id ?? ''); setShowAddStaff(true); }}>
                <Plus className="w-4 h-4" /> Add Staff
              </Button>
            </div>
            {org.staff.length === 0
              ? <Card className="p-8 text-center"><p className="text-slate-400">No staff yet</p></Card>
              : (
                <>
                  <div className="space-y-3 lg:hidden">
                    {org.staff.map((s) => (
                      <Card key={`${s.user_id}-${s.outlet_id}`} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 break-words">{s.full_name}</p>
                            <p className="text-sm text-slate-500 break-all mt-0.5">{s.email ?? 'No email'}</p>
                          </div>
                          <Badge color={s.is_active ? 'green' : 'gray'} dot>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-slate-100">
                          <div>
                            <p className="text-xs text-slate-400">Role</p>
                            <p className="text-sm text-slate-700 capitalize mt-0.5">{s.role}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs text-slate-400">Outlet</p>
                            <p className="text-sm text-slate-700 break-words mt-0.5">{s.outlet_name}</p>
                          </div>
                        </div>
                        <div className="flex gap-2 mt-3">
                          <button onClick={() => openEditStaff(s)}
                            className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
                            aria-label={`Edit ${s.full_name}`}>
                            <Pencil className="w-4 h-4" /> Edit
                          </button>
                          <button onClick={() => { setDeleteStaffError(''); setDeleteStaffTarget(s); }}
                            className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-red-100 text-sm font-medium text-red-600 hover:bg-red-50"
                            aria-label={`Delete ${s.full_name}`}>
                            <Trash2 className="w-4 h-4" /> Delete
                          </button>
                        </div>
                      </Card>
                    ))}
                  </div>
                  <Card className="hidden lg:block overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[850px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100">
                        <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Name</th>
                        <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Role</th>
                        <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Outlet</th>
                        <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Email</th>
                        <th className="text-center text-sm font-medium text-slate-500 py-3 px-4">Status</th>
                        <th className="text-right text-sm font-medium text-slate-500 py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {org.staff.map((s) => (
                        <tr key={`${s.user_id}-${s.outlet_id}`} className="border-b border-slate-50 hover:bg-slate-50/50">
                          <td className="py-3 px-4 text-sm font-medium text-slate-700">{s.full_name}</td>
                          <td className="py-3 px-4 text-sm text-slate-600 capitalize">{s.role}</td>
                          <td className="py-3 px-4 text-sm text-slate-600">{s.outlet_name}</td>
                          <td className="py-3 px-4 text-sm text-slate-500">{s.email ?? '—'}</td>
                          <td className="py-3 px-4 text-center">
                            <Badge color={s.is_active ? 'green' : 'gray'} dot>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button onClick={() => openEditStaff(s)}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-brand-600 transition-colors"
                              title="Edit staff">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => { setDeleteStaffError(''); setDeleteStaffTarget(s); }}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                              title="Delete staff">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                      </table>
                    </div>
                  </Card>
                </>
              )
            }
          </div>
        )}

        {/* ── Billing ── */}
        {tab === 'billing' && (
          <div className="space-y-6">
            <Card className="p-4">
              {subscription ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Current subscription</p>
                        <p className="truncate font-semibold text-slate-800">{subscription.plan_display_name}</p>
                        <p className="text-sm text-slate-500">{subscription.price_paise > 0 ? `${formatINR(subscription.price_paise)}/${subscription.billing_cycle}` : 'Free'}</p>
                      </div>
                    </div>
                    <Badge color={subStatusColors[subscription.status]} dot>{subscription.status}</Badge>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-slate-400">Allowance</p>
                      <p className="mt-0.5 font-medium text-slate-700">{subscription.max_outlets} outlets · {subscription.max_staff} staff</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Devices</p>
                      <p className="mt-0.5 font-medium text-slate-700">{subscription.max_devices}</p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-xs text-slate-400">{subscription.status === 'trialing' ? 'Trial ends' : 'Paid through'}</p>
                      <p className="mt-0.5 font-medium text-slate-700">
                        {subscription.status === 'trialing'
                          ? (subscription.trial_ends_at ? new Date(subscription.trial_ends_at).toLocaleDateString('en-IN') : '—')
                          : (subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString('en-IN') : 'Not recorded')}
                      </p>
                    </div>
                  </div>
                </>
              ) : <p className="text-slate-500 text-sm">No subscription found.</p>}
              {subscription?.status === 'trialing' && (
                <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-100 sm:flex-row">
                  <Button variant="outline" size="sm" onClick={() => handleExtendTrial(7)}>+7 days</Button>
                  <Button variant="outline" size="sm" onClick={() => handleExtendTrial(14)}>+14 days</Button>
                </div>
              )}
            </Card>

            <Card className="p-4 sm:p-6">
              <div className="mb-4">
                <h3 className="font-semibold text-slate-800">Change Plan</h3>
                <p className="mt-1 text-sm text-slate-500">Paid plans create a pending invoice. Record payment after funds are received.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {plans.map((p) => {
                  const isCurrent = subscription?.plan_id === p.id;
                  return (
                    <button key={p.id} onClick={() => { if (!isCurrent) { setPlanError(''); setPlanToAssign(p); } }} disabled={isCurrent}
                      className={clsx('text-left p-4 rounded-xl border-2 transition-all',
                        isCurrent ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-brand-300 cursor-pointer')}>
                      <p className="font-semibold text-slate-800">{p.display_name}</p>
                      <p className="text-lg font-bold text-slate-800 mt-1">{p.price_paise > 0 ? formatINR(p.price_paise) : 'Free'}</p>
                      <p className="text-xs text-slate-400 mt-1">{p.max_outlets} outlets · {p.max_staff} staff</p>
                      {isCurrent && <span className="inline-block mt-2 text-xs text-brand-600 font-medium">Current</span>}
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card className="p-4 sm:p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Invoice History</h3>
              {invoices.length === 0
                ? <p className="text-slate-400 text-sm">No invoices yet</p>
                : (
                  <>
                    <div className="space-y-3 lg:hidden">
                      {invoices.map((inv) => (
                        <Card key={inv.id} className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-slate-400">Invoice date</p>
                              <p className="text-sm text-slate-700 mt-0.5">{new Date(inv.created_at).toLocaleDateString('en-IN')}</p>
                              <p className="text-lg font-bold text-slate-800 mt-2">{formatINR(inv.amount_paise)}</p>
                            </div>
                            <Badge color={inv.status === 'paid' ? 'green' : inv.status === 'pending' ? 'amber' : 'red'}>{inv.status}</Badge>
                          </div>
                          <div className="mt-3 pt-3 border-t border-slate-100">
                            <p className="text-xs text-slate-400">Billing period</p>
                            <p className="text-sm text-slate-600 break-words mt-0.5">{inv.period_start} → {inv.period_end}</p>
                          </div>
                          {inv.status === 'pending' && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="mt-3 w-full"
                              onClick={() => { setPaymentError(''); setInvoiceToMarkPaid(inv); }}
                            >
                              Record payment
                            </Button>
                          )}
                        </Card>
                      ))}
                    </div>
                    <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full min-w-[680px]">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="text-left text-sm font-medium text-slate-500 py-2 px-2">Date</th>
                        <th className="text-right text-sm font-medium text-slate-500 py-2 px-2">Amount</th>
                        <th className="text-left text-sm font-medium text-slate-500 py-2 px-2">Period</th>
                        <th className="text-center text-sm font-medium text-slate-500 py-2 px-2">Status</th>
                        <th className="text-right text-sm font-medium text-slate-500 py-2 px-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-slate-50">
                          <td className="py-3 px-2 text-sm text-slate-600">{new Date(inv.created_at).toLocaleDateString('en-IN')}</td>
                          <td className="py-3 px-2 text-sm font-medium text-slate-700 text-right">{formatINR(inv.amount_paise)}</td>
                          <td className="py-3 px-2 text-sm text-slate-500">{inv.period_start} → {inv.period_end}</td>
                          <td className="py-3 px-2 text-center">
                            <Badge color={inv.status === 'paid' ? 'green' : inv.status === 'pending' ? 'amber' : 'red'}>{inv.status}</Badge>
                          </td>
                          <td className="py-3 px-2 text-right">
                            {inv.status === 'pending' && (
                              <Button variant="outline" size="sm" onClick={() => { setPaymentError(''); setInvoiceToMarkPaid(inv); }}>
                                Record payment
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                    </div>
                  </>
                )
              }
            </Card>
          </div>
        )}
      </div>

      {/* Suspend organization confirmation */}
      <Modal
        open={showSuspendConfirm}
        onClose={() => { if (!suspending) setShowSuspendConfirm(false); }}
        title="Suspend organization?"
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex-shrink-0"><Pause className="w-5 h-5 text-amber-600" /></div>
            <p className="text-sm text-amber-900">
              Suspending <strong>{org.name}</strong> blocks staff access at all its outlets until you activate it again. Its data will remain in place.
            </p>
          </div>
          {suspendError && <p className="text-sm text-red-600" role="alert">{suspendError}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" disabled={suspending} onClick={() => setShowSuspendConfirm(false)}>
              Cancel
            </Button>
            <Button variant="danger" className="flex-1" disabled={suspending} onClick={confirmSuspend}>
              {suspending
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <><Pause className="w-4 h-4" /> Suspend organization</>}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Subscription plan confirmation */}
      <Modal
        open={!!planToAssign}
        onClose={() => { if (!assigningPlan) setPlanToAssign(null); }}
        title="Change subscription plan?"
        size="sm"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-brand-100 bg-brand-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-brand-700">New plan</p>
            <p className="mt-1 text-lg font-semibold text-slate-800">{planToAssign?.display_name}</p>
            <p className="mt-1 text-sm text-slate-600">
              {planToAssign && planToAssign.price_paise > 0
                ? `${formatINR(planToAssign.price_paise)}/${planToAssign.billing_cycle} · ${planToAssign.max_outlets} outlets · ${planToAssign.max_staff} staff`
                : `${planToAssign?.max_outlets} outlet${planToAssign?.max_outlets === 1 ? '' : 's'} · ${planToAssign?.max_staff} staff`}
            </p>
          </div>
          <p className="text-sm text-slate-600">
            {planToAssign && planToAssign.price_paise > 0
              ? 'This changes the organization plan and creates a pending invoice. You can record payment once funds have been received.'
              : 'This changes the organization to the free trial plan.'}
          </p>
          {planError && <p className="text-sm text-red-600" role="alert">{planError}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" disabled={assigningPlan} onClick={() => setPlanToAssign(null)}>
              Cancel
            </Button>
            <Button className="flex-1" disabled={assigningPlan} onClick={confirmPlanChange}>
              {assigningPlan
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : 'Confirm plan change'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Manual platform invoice settlement */}
      <Modal
        open={!!invoiceToMarkPaid}
        onClose={() => { if (!markingInvoicePaid) setInvoiceToMarkPaid(null); }}
        title="Record payment?"
        size="sm"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">Invoice amount</p>
            <p className="mt-1 text-xl font-semibold text-slate-800">{invoiceToMarkPaid ? formatINR(invoiceToMarkPaid.amount_paise) : ''}</p>
            <p className="mt-1 text-sm text-slate-600">
              {invoiceToMarkPaid?.period_start} → {invoiceToMarkPaid?.period_end}
            </p>
          </div>
          <p className="text-sm text-slate-600">
            Confirm only after payment has been received outside this system. This records the invoice as paid and updates the subscription’s paid-through date.
          </p>
          {paymentError && <p className="text-sm text-red-600" role="alert">{paymentError}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" disabled={markingInvoicePaid} onClick={() => setInvoiceToMarkPaid(null)}>
              Cancel
            </Button>
            <Button variant="success" className="flex-1" disabled={markingInvoicePaid} onClick={confirmInvoicePayment}>
              {markingInvoicePaid
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : 'Record payment'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add outlet modal */}
      <Modal open={showAddOutlet} onClose={() => setShowAddOutlet(false)} title="Add Outlet">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Outlet Name *</label>
            <input type="text" value={outletForm.name} onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" autoFocus />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">City</label>
              <input type="text" value={outletForm.city} onChange={(e) => setOutletForm({ ...outletForm, city: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">State Code</label>
              <input type="text" value={outletForm.state_code} onChange={(e) => setOutletForm({ ...outletForm, state_code: e.target.value.toUpperCase() })}
                maxLength={2} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">GSTIN</label>
              <input type="text" value={outletForm.gstin} onChange={(e) => setOutletForm({ ...outletForm, gstin: e.target.value.toUpperCase() })}
                maxLength={15} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">FSSAI</label>
              <input type="text" value={outletForm.fssai_number} onChange={(e) => setOutletForm({ ...outletForm, fssai_number: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <Button className="w-full" onClick={handleAddOutlet}><Plus className="w-4 h-4" /> Add Outlet</Button>
        </div>
      </Modal>

      {/* Add staff modal */}
      <Modal open={showAddStaff} onClose={() => { setShowAddStaff(false); setStaffError(''); }} title="Add Staff">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Outlet *</label>
            <Dropdown
              value={staffOutletId}
              onChange={setStaffOutletId}
              placeholder="Select outlet"
              options={org.outlets.map((o) => ({ value: o.id, label: o.name }))}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Full Name *</label>
            <input type="text" value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" autoFocus />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Role</label>
              <Dropdown
                value={staffForm.role}
                onChange={(role) => setStaffForm({ ...staffForm, role })}
                options={['owner', 'manager', 'cashier', 'waiter', 'kitchen'].map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">PIN</label>
              <input type="text" value={staffForm.pin} onChange={(e) => setStaffForm({ ...staffForm, pin: e.target.value })}
                placeholder="e.g. 1234" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <div className="p-3 bg-amber-50 rounded-xl">
            <p className="text-xs text-amber-700 font-medium mb-2">At least one of email or mobile is required — this is how staff are identified at login.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Email</label>
                <input type="email" value={staffForm.email} onChange={(e) => { setStaffForm({ ...staffForm, email: e.target.value }); setStaffError(''); }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Mobile</label>
                <input type="text" value={staffForm.mobile_e164} onChange={(e) => { setStaffForm({ ...staffForm, mobile_e164: e.target.value }); setStaffError(''); }}
                  placeholder="+919876543210" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
            </div>
          </div>
          {staffError && <p className="text-red-500 text-sm">{staffError}</p>}
          <Button className="w-full" onClick={handleAddStaff} disabled={!staffForm.full_name || (!staffForm.email && !staffForm.mobile_e164)}>
            <Plus className="w-4 h-4" /> Add Staff
          </Button>
        </div>
      </Modal>

      {/* Delete outlet modal */}
      <Modal open={!!deleteOutletTarget} onClose={() => setDeleteOutletTarget(null)} title="Delete Outlet">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Delete <strong>{deleteOutletTarget?.name}</strong>? Its staff access and devices will be deactivated and
            the outlet will no longer appear. Past orders and bills are kept.
          </p>
          {deleteOutletError && <p className="text-sm text-red-600">{deleteOutletError}</p>}
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteOutletTarget(null)}>Cancel</Button>
            <Button variant="danger" className="flex-1" onClick={handleDeleteOutlet} disabled={deletingOutlet}>
              {deletingOutlet
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <><Trash2 className="w-4 h-4" /> Delete</>}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete staff modal */}
      <Modal open={!!deleteStaffTarget} onClose={() => setDeleteStaffTarget(null)} title="Delete Staff">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Delete <strong>{deleteStaffTarget?.full_name}</strong>? They will lose access to every outlet and cannot log in again.
            Their past orders and bills are kept.
          </p>
          {deleteStaffError && <p className="text-sm text-red-600">{deleteStaffError}</p>}
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteStaffTarget(null)}>Cancel</Button>
            <Button variant="danger" className="flex-1" onClick={handleDeleteStaff} disabled={deletingStaff}>
              {deletingStaff
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <><Trash2 className="w-4 h-4" /> Delete</>}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit staff modal */}
      <Modal open={showEditStaff} onClose={() => setShowEditStaff(false)} title={editStaffTarget ? `Edit — ${editStaffTarget.full_name}` : 'Edit Staff'}>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Full Name</label>
            <input type="text" value={editStaffForm.full_name} onChange={(e) => setEditStaffForm({ ...editStaffForm, full_name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" autoFocus />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Role</label>
              <Dropdown
                value={editStaffForm.role}
                onChange={(role) => setEditStaffForm({ ...editStaffForm, role })}
                options={['owner', 'manager', 'cashier', 'waiter', 'kitchen'].map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">New PIN <span className="text-slate-400 font-normal">(leave blank to keep)</span></label>
              <input type="text" value={editStaffForm.pin} onChange={(e) => setEditStaffForm({ ...editStaffForm, pin: e.target.value })}
                placeholder="e.g. 1234" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
            <div>
              <p className="text-sm font-medium text-slate-700">Active</p>
              <p className="text-xs text-slate-400">Inactive staff cannot log in</p>
            </div>
            <button onClick={() => setEditStaffForm({ ...editStaffForm, is_active: !editStaffForm.is_active })}
              className={clsx('relative w-12 h-7 rounded-full transition-all flex-shrink-0', editStaffForm.is_active ? 'bg-brand-600' : 'bg-slate-300')}>
              <span className={clsx('absolute top-1 w-5 h-5 rounded-full bg-white shadow-sm transition-all', editStaffForm.is_active ? 'left-6' : 'left-1')} />
            </button>
          </div>
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setShowEditStaff(false)}>Cancel</Button>
            <Button className="flex-1" onClick={handleEditStaff} disabled={saving}>
              {saving ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <><Save className="w-4 h-4" /> Save</>}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function MetricCard({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
  };
  return (
    <Card className="p-4">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${colors[color]}`}>{icon}</div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-bold text-slate-800 text-lg">{value}</p>
    </Card>
  );
}
