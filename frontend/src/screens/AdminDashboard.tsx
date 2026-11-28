import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2, Plus, Store, LogOut, ChevronRight, CheckCircle2,
  Pause, Play, Shield, TrendingUp, AlertTriangle, DollarSign,
  Trash2, Settings2,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { admin as adminApi, type AdminOrg } from '../api/index';
import { Card, Button, Badge, Modal } from '../components/ui';
import { formatINR } from '../types';

interface PlatformStats {
  total_orgs: number;
  active_orgs: number;
  trial_orgs: number;
  suspended_orgs: number;
  total_revenue_paise: number;
  expiring_trials: number;
}

export function AdminDashboard() {
  const { adminName, enterOrg, exitOrg, logout } = useStore();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');

  const [form, setForm] = useState({
    name: '', owner_name: '', owner_email: '', owner_password: '',
    outlet_name: '', address_line: '', city: '', state_code: '',
    gstin: '', fssai_number: '', receipt_footer: 'Thank you!',
  });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const [orgsRes, statsRes] = await Promise.allSettled([
        adminApi.listOrganizations(),
        adminApi.dashboard(),
      ]);
      if (orgsRes.status === 'fulfilled') setOrgs(orgsRes.value.items);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const handleEnter = async (orgId: string) => {
    try { await enterOrg(orgId); navigate('/'); } catch { /* */ }
  };

  const handleEdit = (orgId: string) => navigate(`/admin/organizations/${orgId}`);

  const handleActivate = async (orgId: string) => {
    await adminApi.updateOrgStatus(orgId, 'active');
    await loadData();
  };

  const [suspendModalOrg, setSuspendModalOrg] = useState<AdminOrg | null>(null);
  const [suspending, setSuspending] = useState(false);
  const [suspendError, setSuspendError] = useState('');
  const [deleteModalOrg, setDeleteModalOrg] = useState<AdminOrg | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmSuspend = async () => {
    if (!suspendModalOrg) return;
    setSuspending(true);
    setSuspendError('');
    try {
      await adminApi.updateOrgStatus(suspendModalOrg.id, 'suspended');
      setSuspendModalOrg(null);
      await loadData();
    } catch (err) {
      setSuspendError(err instanceof Error ? err.message : 'Failed to suspend organization');
    } finally {
      setSuspending(false);
    }
  };

  const handleDelete = async (orgId: string) => {
    setDeleting(true);
    try {
      await adminApi.deleteOrg(orgId, { confirm: true, reason: 'Manual deletion by super admin' });
      await loadData();
      setDeleteModalOrg(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete organization');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreate = async () => {
    if (!form.name || !form.owner_name || !form.owner_email || !form.owner_password || !form.outlet_name) {
      setError('Please fill in all required fields'); return;
    }
    setCreating(true); setError('');
    try {
      await adminApi.createOrganization({
        name: form.name, owner_name: form.owner_name, owner_email: form.owner_email,
        owner_password: form.owner_password, outlet_name: form.outlet_name,
        address_line: form.address_line || undefined, city: form.city || undefined,
        state_code: form.state_code || undefined, gstin: form.gstin || undefined,
        fssai_number: form.fssai_number || undefined, receipt_footer: form.receipt_footer || undefined,
      });
      setShowCreate(false);
      setForm({ name: '', owner_name: '', owner_email: '', owner_password: '', outlet_name: '', address_line: '', city: '', state_code: '', gstin: '', fssai_number: '', receipt_footer: 'Thank you!' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally { setCreating(false); }
  };

  const handleExit = () => { exitOrg(); logout(); navigate('/login'); };

  const statusColors: Record<string, 'green' | 'amber' | 'red' | 'gray'> = {
    active: 'green', trial: 'amber', suspended: 'red', closed: 'gray',
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <div className="bg-slate-900 text-white px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-600 flex items-center justify-center flex-shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm sm:text-base truncate">MunimJiPos Platform Admin</p>
            <p className="text-xs text-slate-400">{adminName ?? 'Super Admin'}</p>
          </div>
        </div>
        <button onClick={handleExit} className="flex items-center justify-center gap-2 min-h-11 px-2 sm:px-3 text-slate-400 hover:text-white transition-colors flex-shrink-0">
          <LogOut className="w-4 h-4" /> <span>Exit</span>
        </button>
      </div>

      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
        {/* Stats cards */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
            <StatCard label="Total Orgs" value={String(stats.total_orgs)} icon={<Building2 className="w-5 h-5" />} color="brand" />
            <StatCard label="Active" value={String(stats.active_orgs)} icon={<CheckCircle2 className="w-5 h-5" />} color="green" />
            <StatCard label="On Trial" value={String(stats.trial_orgs)} icon={<TrendingUp className="w-5 h-5" />} color="blue" />
            <StatCard label="Suspended" value={String(stats.suspended_orgs)} icon={<Pause className="w-5 h-5" />} color="amber" />
            <StatCard label="Revenue (MTD)" value={formatINR(stats.total_revenue_paise)} icon={<DollarSign className="w-5 h-5" />} color="purple" />
            <StatCard label="Expiring Soon" value={String(stats.expiring_trials)} icon={<AlertTriangle className="w-5 h-5" />} color="red" />
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Organizations</h1>
            <p className="text-slate-500 mt-1">{orgs.length} hotel chains registered</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => navigate('/admin/plans')}>
              <Settings2 className="w-4 h-4" /> Plans
            </Button>
            <Button className="min-h-11 w-full sm:w-auto" onClick={() => setShowCreate(true)}>
              <Plus className="w-4 h-4" /> New Organization
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search organizations..."
            className="w-full pl-4 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500 bg-white"
          />
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {/* Org list */}
        {!loading && orgs.length === 0 && (
          <Card className="p-12 text-center">
            <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No organizations yet. Create one to get started.</p>
          </Card>
        )}

        {!loading && orgs.length > 0 && (
          <div className="space-y-3">
            {orgs
              .filter((o) => !search || o.name.toLowerCase().includes(search.toLowerCase()))
              .map((org) => (
              <Card key={org.id} className="p-4 sm:p-5 hover:shadow-md transition-all">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start sm:items-center gap-3 sm:gap-4 flex-1 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-brand-50 flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-6 h-6 text-brand-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-800 break-words">{org.name}</h3>
                        <Badge color={statusColors[org.status]} dot>{org.status}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-slate-500">
                        <span className="flex items-center gap-1"><Store className="w-3.5 h-3.5" /> {org.outlet_count} outlet{org.outlet_count !== 1 ? 's' : ''}</span>
                        <span>Created {new Date(org.created_at).toLocaleDateString('en-IN')}</span>
                        {org.trial_ends_at && org.status === 'trial' && (
                          <span className="text-amber-600">Trial ends {new Date(org.trial_ends_at).toLocaleDateString('en-IN')}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:justify-end sm:flex-shrink-0">
                    {org.status === 'suspended' ? (
                      <Button variant="outline" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => handleActivate(org.id)}>
                        <Play className="w-3.5 h-3.5" /> Activate
                      </Button>
                    ) : org.status === 'active' || org.status === 'trial' ? (
                      <Button variant="ghost" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => { setSuspendError(''); setSuspendModalOrg(org); }}>
                        <Pause className="w-3.5 h-3.5" /> Suspend
                      </Button>
                    ) : null}
                    <Button variant="outline" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => handleEdit(org.id)}>
                      Manage
                    </Button>
                    <Button size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0" onClick={() => handleEnter(org.id)}>
                      Enter <ChevronRight className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="sm" className="w-full min-h-11 sm:w-auto sm:min-h-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                      onClick={() => setDeleteModalOrg(org)}>
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Suspend org confirmation */}
      <Modal
        open={!!suspendModalOrg}
        onClose={() => { if (!suspending) setSuspendModalOrg(null); }}
        title="Suspend organization?"
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600" />
            <p className="text-sm text-amber-900">
              Suspending <strong>{suspendModalOrg?.name}</strong> blocks staff access at all its outlets until you activate it again. Its data will remain in place.
            </p>
          </div>
          {suspendError && <p className="text-sm text-red-600" role="alert">{suspendError}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="outline" className="flex-1" disabled={suspending} onClick={() => setSuspendModalOrg(null)}>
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

      {/* Delete org modal */}
      <Modal open={!!deleteModalOrg} onClose={() => setDeleteModalOrg(null)} title="Delete Organization">
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <AlertTriangle className="w-6 h-6 text-red-600 mb-2" />
            <p className="text-sm text-red-700 font-medium mb-2">Warning: This action cannot be undone!</p>
            <p className="text-xs text-red-600">
              Deleting <strong>{deleteModalOrg?.name}</strong> will permanently remove:
            </p>
            <ul className="text-xs text-red-500 list-disc list-inside mt-2 space-y-1">
              <li>All outlets and their tables, floor sections</li>
              <li>All menu items, categories, tax rates</li>
              <li>All orders, bills, and payments</li>
              <li>All staff accounts and permissions</li>
              <li>All day closes, shift records, and audit logs</li>
              <li>All customer data and consent records</li>
            </ul>
            <p className="text-xs text-red-500 mt-2">
              This will permanently delete all data from the database. There is no way to recover this data.
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Delete confirmation</label>
            <p className="text-sm text-slate-500 mb-2">
              Type <code className="bg-slate-100 px-1.5 py-0.5 rounded text-red-600 font-mono text-xs">DELETE {deleteModalOrg?.name}</code> to confirm:
            </p>
            <input
              type="text"
              id="delete-confirm-input"
              placeholder={`DELETE ${deleteModalOrg?.name}`}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-red-500"
              autoFocus
            />
          </div>
          {deleting ? (
            <div className="flex justify-center py-3">
              <div className="w-5 h-5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setDeleteModalOrg(null)}>Cancel</Button>
              <Button variant="danger" className="flex-1"
                onClick={() => {
                  const confirmInput = (document.getElementById('delete-confirm-input') as HTMLInputElement).value;
                  if (confirmInput === `DELETE ${deleteModalOrg?.name}`) {
                    handleDelete(deleteModalOrg!.id);
                  } else {
                    alert('Confirmation text does not match. Please type the exact text shown above.');
                  }
                }}>
                <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete Permanently
              </Button>
            </div>
          )}
        </div>
      </Modal>

      {/* Create org modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create New Organization" size="xl">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Organization Name *</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Grand Hotel Group" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" autoFocus />
          </div>
          <div className="border-t border-slate-100 pt-4">
            <p className="text-sm font-medium text-slate-700 mb-3">Owner Account</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Full Name *</label>
                <input type="text" value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  placeholder="Vikram Singh" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Email *</label>
                <input type="email" value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })}
                  placeholder="owner@grandhotel.com" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Password *</label>
                <input type="text" value={form.owner_password} onChange={(e) => setForm({ ...form, owner_password: e.target.value })}
                  placeholder="Set owner's login password" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <p className="text-sm font-medium text-slate-700 mb-3">First Outlet (Hotel Location)</p>
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Outlet Name *</label>
                <input type="text" value={form.outlet_name} onChange={(e) => setForm({ ...form, outlet_name: e.target.value })}
                  placeholder="Grand Hotel — Bengaluru" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Address</label>
                  <input type="text" value={form.address_line} onChange={(e) => setForm({ ...form, address_line: e.target.value })}
                    placeholder="MG Road" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">City</label>
                  <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Bengaluru" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">State Code</label>
                  <input type="text" value={form.state_code} onChange={(e) => setForm({ ...form, state_code: e.target.value.toUpperCase() })}
                    placeholder="KA" maxLength={2} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">GSTIN</label>
                  <input type="text" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    placeholder="29ABCDE1234F1Z5" maxLength={15} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">FSSAI Number</label>
                  <input type="text" value={form.fssai_number} onChange={(e) => setForm({ ...form, fssai_number: e.target.value })}
                    placeholder="10020065000123" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600 mb-1.5 block">Receipt Footer</label>
                  <input type="text" value={form.receipt_footer} onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
                    placeholder="Thank you!" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
                </div>
              </div>
            </div>
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button className="flex-1" onClick={handleCreate} disabled={creating}>
              {creating ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto" />
              ) : (
                <><Plus className="w-4 h-4" /> Create Organization</>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-purple-50 text-purple-600',
  };
  return (
    <Card className="p-4">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${colors[color]}`}>{icon}</div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-bold text-slate-800 text-sm">{value}</p>
    </Card>
  );
}
