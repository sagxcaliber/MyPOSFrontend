import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, CircleDollarSign, MonitorSmartphone, Pencil, Plus,
  Settings2, Store, Users,
} from 'lucide-react';
import { admin as adminApi, type AdminPlan } from '../api/index';
import { Badge, Button, Card, Modal } from '../components/ui';
import { formatINR } from '../types';

type BillingCycle = 'monthly' | 'yearly' | 'one_time';

interface PlanForm {
  name: string;
  displayName: string;
  priceRupees: string;
  billingCycle: BillingCycle;
  maxOutlets: string;
  maxStaff: string;
  maxDevices: string;
  sortOrder: string;
  active: boolean;
  featuresJson: string;
}

const emptyPlanForm = (): PlanForm => ({
  name: '',
  displayName: '',
  priceRupees: '0',
  billingCycle: 'monthly',
  maxOutlets: '1',
  maxStaff: '5',
  maxDevices: '2',
  sortOrder: '0',
  active: true,
  featuresJson: '{\n  "support": "email"\n}',
});

function paiseToRupeesInput(paise: number): string {
  const rupees = Math.trunc(paise / 100);
  const remainder = Math.abs(paise % 100);
  return remainder ? `${rupees}.${String(remainder).padStart(2, '0')}` : String(rupees);
}

function formFromPlan(plan: AdminPlan): PlanForm {
  return {
    name: plan.name,
    displayName: plan.display_name,
    priceRupees: paiseToRupeesInput(plan.price_paise),
    billingCycle: plan.billing_cycle as BillingCycle,
    maxOutlets: String(plan.max_outlets),
    maxStaff: String(plan.max_staff),
    maxDevices: String(plan.max_devices),
    sortOrder: String(plan.sort_order),
    active: plan.is_active,
    featuresJson: JSON.stringify(plan.features ?? {}, null, 2),
  };
}

function parseRupeesToPaise(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0') || '0');
  return whole * 100 + fraction;
}

function parseNonNegativeInteger(value: string): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

export function PlanManagement() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingPlan, setEditingPlan] = useState<AdminPlan | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState<PlanForm>(emptyPlanForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadPlans = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.listPlans(true);
      setPlans(response.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load subscription plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadPlans(); }, []);

  const openCreate = () => {
    setEditingPlan(null);
    setForm(emptyPlanForm());
    setFormError('');
    setShowEditor(true);
  };

  const openEdit = (plan: AdminPlan) => {
    setEditingPlan(plan);
    setForm(formFromPlan(plan));
    setFormError('');
    setShowEditor(true);
  };

  const savePlan = async () => {
    const pricePaise = parseRupeesToPaise(form.priceRupees);
    const maxOutlets = parseNonNegativeInteger(form.maxOutlets);
    const maxStaff = parseNonNegativeInteger(form.maxStaff);
    const maxDevices = parseNonNegativeInteger(form.maxDevices);
    const sortOrder = parseNonNegativeInteger(form.sortOrder);

    if (!form.displayName.trim()) {
      setFormError('Plan name is required.');
      return;
    }
    if (!editingPlan && !form.name.trim()) {
      setFormError('Plan code is required. It is used as the permanent internal identifier.');
      return;
    }
    if (pricePaise === null || maxOutlets === null || maxStaff === null || maxDevices === null || sortOrder === null) {
      setFormError('Use non-negative whole numbers for limits and order, and a valid price with up to two decimal places.');
      return;
    }

    let features: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(form.featuresJson || '{}');
      if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error();
      features = parsed as Record<string, unknown>;
    } catch {
      setFormError('Configuration must be a valid JSON object, for example {"support":"priority"}.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        display_name: form.displayName.trim(),
        price_paise: pricePaise,
        billing_cycle: form.billingCycle,
        max_outlets: maxOutlets,
        max_staff: maxStaff,
        max_devices: maxDevices,
        sort_order: sortOrder,
        is_active: form.active,
        features,
      };
      if (editingPlan) {
        await adminApi.updatePlan(editingPlan.id, payload);
      } else {
        await adminApi.createPlan({ name: form.name, ...payload });
      }
      setShowEditor(false);
      await loadPlans();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save this plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={() => navigate('/admin')} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl hover:bg-slate-800" aria-label="Back to organizations">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-brand-600">
            <Settings2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-bold">Subscription Plans</p>
            <p className="text-xs text-slate-400">Platform configuration</p>
          </div>
        </div>
        <Button size="sm" className="min-h-11 flex-shrink-0" onClick={openCreate}>
          <Plus className="w-4 h-4" /> <span className="hidden sm:inline">New Plan</span><span className="sm:hidden">New</span>
        </Button>
      </div>

      <main className="mx-auto max-w-6xl space-y-5 p-4 sm:space-y-6 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-800 sm:text-2xl">Plan Catalog</h1>
            <p className="mt-1 text-sm text-slate-500">Control the plans admins can assign to organizations.</p>
          </div>
          <p className="text-sm text-slate-500">{plans.filter((plan) => plan.is_active).length} active of {plans.length}</p>
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          </div>
        )}

        {!loading && error && (
          <Card className="p-5 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void loadPlans()}>Try again</Button>
          </Card>
        )}

        {!loading && !error && plans.length === 0 && (
          <Card className="p-10 text-center">
            <CircleDollarSign className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-medium text-slate-700">No plans yet</p>
            <p className="mt-1 text-sm text-slate-500">Create the first plan to make it available during organization setup.</p>
            <Button className="mt-4" onClick={openCreate}><Plus className="w-4 h-4" /> Create Plan</Button>
          </Card>
        )}

        {!loading && !error && plans.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const configEntries = Object.entries(plan.features ?? {});
              return (
                <Card key={plan.id} className={`p-4 sm:p-5 ${plan.is_active ? '' : 'bg-slate-50/70'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{plan.name}</p>
                      <h2 className="mt-1 truncate text-lg font-semibold text-slate-800">{plan.display_name}</h2>
                    </div>
                    <Badge color={plan.is_active ? 'green' : 'gray'} dot>{plan.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>

                  <div className="mt-4 flex items-end justify-between border-y border-slate-100 py-3">
                    <div>
                      <p className="text-xs text-slate-400">Price</p>
                      <p className="mt-0.5 text-lg font-bold text-slate-800">{plan.price_paise > 0 ? formatINR(plan.price_paise) : 'Free'}</p>
                    </div>
                    <p className="text-sm text-slate-500 capitalize">{plan.billing_cycle.replace('_', ' ')}</p>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <Limit icon={<Store className="w-4 h-4" />} label="Outlets" value={plan.max_outlets} />
                    <Limit icon={<Users className="w-4 h-4" />} label="Staff" value={plan.max_staff} />
                    <Limit icon={<MonitorSmartphone className="w-4 h-4" />} label="Devices" value={plan.max_devices} />
                  </div>

                  <div className="mt-4 min-h-12 rounded-xl bg-slate-50 px-3 py-2">
                    <p className="text-xs text-slate-400">Configuration</p>
                    <p className="mt-0.5 truncate text-sm text-slate-600">
                      {configEntries.length === 0
                        ? 'No additional configuration'
                        : configEntries.slice(0, 2).map(([key, value]) => `${key}: ${String(value)}`).join(' · ')}
                      {configEntries.length > 2 ? ` · +${configEntries.length - 2} more` : ''}
                    </p>
                  </div>

                  <Button variant="outline" className="mt-4 w-full min-h-11" onClick={() => openEdit(plan)}>
                    <Pencil className="w-4 h-4" /> Edit plan
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Modal
        open={showEditor}
        onClose={() => { if (!saving) setShowEditor(false); }}
        title={editingPlan ? `Edit ${editingPlan.display_name}` : 'Create Subscription Plan'}
        size="xl"
      >
        <div className="space-y-5">
          <section className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Plan name *">
                <input
                  value={form.displayName}
                  onChange={(event) => setForm({ ...form, displayName: event.target.value })}
                  placeholder="e.g. Growth"
                  className="plan-input"
                  autoFocus
                />
              </FormField>
              <FormField label="Plan code *" hint={editingPlan ? 'Permanent internal identifier' : 'Generated as lowercase with underscores'}>
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="e.g. growth"
                  readOnly={!!editingPlan}
                  className="plan-input read-only:bg-slate-50 read-only:text-slate-500"
                />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Price (₹) *">
                <input value={form.priceRupees} onChange={(event) => setForm({ ...form, priceRupees: event.target.value })} inputMode="decimal" className="plan-input" />
              </FormField>
              <FormField label="Billing cycle *">
                <select value={form.billingCycle} onChange={(event) => setForm({ ...form, billingCycle: event.target.value as BillingCycle })} className="plan-input">
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="one_time">One time</option>
                </select>
              </FormField>
              <FormField label="Display order">
                <input value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} inputMode="numeric" className="plan-input" />
              </FormField>
              <div className="rounded-xl border border-slate-200 px-3 py-2.5">
                <p className="text-sm font-medium text-slate-600">Availability</p>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, active: !form.active })}
                  className={`mt-2 flex min-h-8 items-center gap-2 text-sm font-medium ${form.active ? 'text-emerald-700' : 'text-slate-500'}`}
                  aria-pressed={form.active}
                >
                  <span className={`relative h-5 w-9 rounded-full ${form.active ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${form.active ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                  {form.active ? 'Active' : 'Inactive'}
                </button>
              </div>
            </div>
          </section>

          <section className="border-t border-slate-100 pt-5">
            <h3 className="font-semibold text-slate-800">Plan Limits</h3>
            <p className="mt-1 text-sm text-slate-500">Set 0 when a plan should allow none of a resource.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <FormField label="Outlets">
                <input value={form.maxOutlets} onChange={(event) => setForm({ ...form, maxOutlets: event.target.value })} inputMode="numeric" className="plan-input" />
              </FormField>
              <FormField label="Staff">
                <input value={form.maxStaff} onChange={(event) => setForm({ ...form, maxStaff: event.target.value })} inputMode="numeric" className="plan-input" />
              </FormField>
              <FormField label="Devices">
                <input value={form.maxDevices} onChange={(event) => setForm({ ...form, maxDevices: event.target.value })} inputMode="numeric" className="plan-input" />
              </FormField>
            </div>
          </section>

          <section className="border-t border-slate-100 pt-5">
            <FormField label="Additional configuration (JSON)" hint="Any plan-specific settings, such as support level or enabled modules.">
              <textarea
                value={form.featuresJson}
                onChange={(event) => setForm({ ...form, featuresJson: event.target.value })}
                spellCheck={false}
                className="plan-input min-h-36 resize-y font-mono text-xs leading-5"
              />
            </FormField>
          </section>

          {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600" role="alert">{formError}</p>}

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-h-11 sm:w-36" disabled={saving} onClick={() => setShowEditor(false)}>Cancel</Button>
            <Button className="min-h-11 sm:w-40" disabled={saving} onClick={() => void savePlan()}>
              {saving ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : (editingPlan ? 'Save Changes' : 'Create Plan')}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Limit({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div>
      <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{icon}</div>
      <p className="mt-1 text-sm font-semibold text-slate-700">{value}</p>
      <p className="text-xs text-slate-400">{label}</p>
    </div>
  );
}

function FormField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-600">{label}</span>
      {hint && <span className="mt-0.5 block text-xs text-slate-400">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}
