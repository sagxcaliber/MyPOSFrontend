import { useState, useEffect } from 'react';
import { Store, Percent, Receipt, Lock, Shield, Database, Download, ToggleLeft } from 'lucide-react';
import { Card, Button, Badge } from '../components/ui';
import { useStore } from '../store/useStore';
import { settings as settingsApi } from '../api/index';
import clsx from 'clsx';

type Tab = 'outlet' | 'features' | 'tax' | 'receipt' | 'discounts' | 'pin' | 'backup';

const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'outlet', label: 'Outlet Profile', icon: <Store className="w-4 h-4" /> },
  { key: 'features', label: 'Features', icon: <ToggleLeft className="w-4 h-4" /> },
  { key: 'tax', label: 'Tax Settings', icon: <Percent className="w-4 h-4" /> },
  { key: 'receipt', label: 'Receipt', icon: <Receipt className="w-4 h-4" /> },
  { key: 'discounts', label: 'Discount Limits', icon: <Shield className="w-4 h-4" /> },
  { key: 'pin', label: 'PIN Policy', icon: <Lock className="w-4 h-4" /> },
  { key: 'backup', label: 'Backup & Export', icon: <Database className="w-4 h-4" /> },
];

export function Settings() {
  const [activeTab, setActiveTab] = useState<Tab>('outlet');
  const { outlet, dineIn, toggleDineIn, outletId, outletSettings } = useStore();
  const [saving, setSaving] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');

  // Local form state for outlet profile
  const [receiptFooter, setReceiptFooter] = useState(outlet?.receipt_footer ?? '');
  const [outletName, setOutletName] = useState(outlet?.name ?? '');
  const [outletAddress, setOutletAddress] = useState(outlet?.address_line ?? '');
  const [outletCity, setOutletCity] = useState(outlet?.city ?? '');
  const [taxMode, setTaxMode] = useState(outletSettings?.tax_mode ?? 'exclusive');
  const [maxPercent, setMaxPercent] = useState(outletSettings?.discount_limit_percent ?? 10);
  const [maxFlat, setMaxFlat] = useState(outletSettings?.discount_limit_paise ? outletSettings.discount_limit_paise / 100 : 500);
  const [pinMin, setPinMin] = useState(outletSettings?.pin_min_length ?? 4);
  const [pinMax, setPinMax] = useState(outletSettings?.pin_max_length ?? 6);
  const [pinTimeout, setPinTimeout] = useState(12);

  useEffect(() => {
    if (outlet) {
      setReceiptFooter(outlet.receipt_footer ?? '');
      setOutletName(outlet.name ?? '');
      setOutletAddress(outlet.address_line ?? '');
      setOutletCity(outlet.city ?? '');
    }
  }, [outlet]);

  useEffect(() => {
    if (outletSettings) {
      setTaxMode(outletSettings.tax_mode);
      setMaxPercent(outletSettings.discount_limit_percent);
      setMaxFlat(outletSettings.discount_limit_paise / 100);
      setPinMin(outletSettings.pin_min_length);
      setPinMax(outletSettings.pin_max_length);
    }
  }, [outletSettings]);

  const handleSaveOutlet = async () => {
    if (!outletId) return;
    setSaving(true);
    try {
      await settingsApi.updateSettings(outletId, {
        receipt_template: { footer: receiptFooter },
        outlet: { name: outletName, address_line: outletAddress, city: outletCity },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTax = async () => {
    if (!outletId) return;
    setSaving(true);
    try {
      await settingsApi.updateSettings(outletId, {
        tax_settings: { tax_mode: taxMode },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDiscounts = async () => {
    if (!outletId) return;
    setSaving(true);
    try {
      await settingsApi.updateSettings(outletId, {
        discount_limits: { max_percent: maxPercent, max_flat_paise: maxFlat * 100 },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async () => {
    if (!outletId) return;
    setSaving(true);
    try {
      await settingsApi.updateSettings(outletId, {
        pin_policy: { min_length: pinMin, max_length: pinMax, session_timeout_hours: pinTimeout },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = async () => {
    if (!outletId) return;
    setSaving(true);
    try {
      const res = await settingsApi.triggerBackup(outletId);
      setBackupMsg(res.message);
      setTimeout(() => setBackupMsg(''), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-800">Settings</h1>
        <p className="text-slate-500 mt-1">Configure your outlet preferences</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={clsx(
              'flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all',
              activeTab === tab.key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700',
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Outlet Profile */}
      {activeTab === 'outlet' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">Outlet Profile</h3>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Business Name" value={outletName} onChange={setOutletName} type="text" />
            <Field label="GSTIN" value={outlet?.gstin ?? ''} onChange={() => { /* TODO: Save GSTIN */ }} />
            <Field label="FSSAI Number" value={outlet?.fssai_number ?? ''} onChange={() => { /* TODO: Save FSSAI */ }} />
            <Field label="Timezone" value={outlet?.timezone ?? ''} onChange={() => { /* TODO: Save timezone */ }} />
            <Field label="Address" value={outletAddress} onChange={setOutletAddress} type="text" />
            <Field label="City" value={outletCity} onChange={setOutletCity} type="text" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Receipt Footer Text</label>
            <Field label="" value={receiptFooter} onChange={setReceiptFooter} type="textarea" />
          </div>
          <Button onClick={handleSaveOutlet} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </Card>
      )}

      {/* Features */}
      {activeTab === 'features' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">Service Mode</h3>
          <div className="space-y-1">
            <FeatureToggle
              label="Dine-In Service"
              description="Enables table service, floor view, kitchen screen, and table reservations. Turn off for takeaway-only or street food outlets — only Take Payment will be available."
              enabled={dineIn}
              onToggle={toggleDineIn}
            />
          </div>
          <div className={clsx('rounded-xl p-4', dineIn ? 'bg-emerald-50 border border-emerald-200' : 'bg-amber-50 border border-amber-200')}>
            <p className="text-sm font-medium text-slate-700">
              {dineIn ? 'Dine-In mode is on' : 'Quick Service mode is on'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {dineIn
                ? 'Floor View, Kitchen Screen, Table Reservations, and Send to Kitchen are all enabled.'
                : 'Floor View, Kitchen Screen, Table Reservations are hidden. Orders are takeaway only with direct payment.'}
            </p>
          </div>
        </Card>
      )}

      {/* Tax */}
      {activeTab === 'tax' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">Tax Settings</h3>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Tax Calculation Mode</label>
            <div className="flex gap-3">
              <label className={clsx('flex items-center gap-2 p-3 rounded-xl border-2 cursor-pointer', taxMode === 'exclusive' ? 'border-brand-500 bg-brand-50' : 'border-slate-200')}>
                <input type="radio" name="taxMode" className="accent-brand-600" checked={taxMode === 'exclusive'} onChange={() => setTaxMode('exclusive')} />
                <span className="text-sm font-medium text-slate-700">Exclusive (tax added to price)</span>
              </label>
              <label className={clsx('flex items-center gap-2 p-3 rounded-xl border-2 cursor-pointer', taxMode === 'included' ? 'border-brand-500 bg-brand-50' : 'border-slate-200')}>
                <input type="radio" name="taxMode" className="accent-brand-600" checked={taxMode === 'included'} onChange={() => setTaxMode('included')} />
                <span className="text-sm text-slate-500">Included (tax in price)</span>
              </label>
            </div>
          </div>
          <Button onClick={handleSaveTax} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </Card>
      )}

      {/* Receipt */}
      {activeTab === 'receipt' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">Receipt Template</h3>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Header Text</label>
            <input type="text" defaultValue={outlet?.name?.split('—')[0].trim() ?? ''} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Footer Text</label>
            <textarea value={receiptFooter} onChange={(e) => setReceiptFooter(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:border-brand-500" rows={2} />
          </div>
          <div className="bg-slate-50 rounded-xl p-4">
            <p className="text-xs text-slate-400 mb-2">Receipt Preview</p>
            <div className="bg-white rounded-lg p-4 text-center font-mono text-xs">
              <p className="font-bold text-sm">{outlet?.name?.split('—')[0].trim() ?? 'Outlet'}</p>
              <p>{outlet?.address_line ?? ''}, {outlet?.city ?? ''}</p>
              {outlet?.gstin && <p>GSTIN: {outlet.gstin}</p>}
              {outlet?.fssai_number && <p>FSSAI: {outlet.fssai_number}</p>}
              <p className="border-t border-dashed border-slate-200 my-2"></p>
              <p className="border-t border-dashed border-slate-200 my-2"></p>
              <p>{receiptFooter || 'Thank you!'}</p>
            </div>
          </div>
          <Button onClick={handleSaveOutlet} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </Card>
      )}

      {/* Discounts */}
      {activeTab === 'discounts' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">Discount Limits</h3>
          <p className="text-sm text-slate-500">Discounts above these limits require manager PIN approval</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Max Percentage (%)</label>
              <input type="number" value={maxPercent} onChange={(e) => setMaxPercent(Number(e.target.value))} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Max Flat Amount (₹)</label>
              <input type="number" value={maxFlat} onChange={(e) => setMaxFlat(Number(e.target.value))} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-amber-50 rounded-xl">
            <Shield className="w-5 h-5 text-amber-600" />
            <p className="text-sm text-amber-700">Discounts above {maxPercent}% or ₹{maxFlat} require manager PIN. All approvals are logged in the audit trail.</p>
          </div>
          <Button onClick={handleSaveDiscounts} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </Card>
      )}

      {/* PIN Policy */}
      {activeTab === 'pin' && (
        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-slate-800">PIN Policy</h3>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Min Length</label>
              <input type="number" value={pinMin} onChange={(e) => setPinMin(Number(e.target.value))} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Max Length</label>
              <input type="number" value={pinMax} onChange={(e) => setPinMax(Number(e.target.value))} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Session Timeout (hrs)</label>
              <input type="number" value={pinTimeout} onChange={(e) => setPinTimeout(Number(e.target.value))} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <Button onClick={handleSavePin} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </Card>
      )}

      {/* Backup & Export */}
      {activeTab === 'backup' && (
        <div className="space-y-4">
          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-slate-800">Database Backup</h3>
            <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-xl">
              <div className="flex items-center gap-2">
                <Badge color="green" dot>Auto-backup enabled</Badge>
              </div>
              <span className="text-sm text-slate-500">Last backup: Today, 3:00 AM</span>
            </div>
            {backupMsg && <p className="text-sm text-emerald-600">{backupMsg}</p>}
            <Button variant="outline" onClick={handleBackup} disabled={saving}>
              <Download className="w-4 h-4" /> {saving ? 'Starting…' : 'Trigger Manual Backup'}
            </Button>
          </Card>
          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-slate-800">Data Export</h3>
            <p className="text-sm text-slate-500">Download a full data export of your outlet's data</p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => outletId && settingsApi.exportData(outletId, 'json')}>
                <Download className="w-4 h-4" /> Export as JSON
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => outletId && settingsApi.exportData(outletId, 'csv')}>
                <Download className="w-4 h-4" /> Export as CSV
              </Button>
            </div>
            <div className="text-xs text-slate-400 space-y-1">
              <p>Includes: menu items, orders, bills, payments, invoices, staff, audit logs</p>
              <p>Format: ZIP archive with manifest file</p>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange?: (val: string) => void; type?: string }) {
  return (
    <div>
      <label className="text-sm font-medium text-slate-600 mb-1.5 block">{label}</label>
      {type === 'textarea' ? (
        <textarea
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:border-brand-500"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
        />
      )}
    </div>
  );
}

function FeatureToggle({ label, description, enabled, onToggle }: { label: string; description: string; enabled: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
      <div className="flex-1 pr-4">
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p className="text-xs text-slate-400 mt-0.5">{description}</p>
      </div>
      <button
        onClick={onToggle}
        className={clsx(
          'relative w-12 h-7 rounded-full transition-all flex-shrink-0',
          enabled ? 'bg-brand-600' : 'bg-slate-300',
        )}
      >
        <span
          className={clsx(
            'absolute top-1 w-5 h-5 rounded-full bg-white shadow-sm transition-all',
            enabled ? 'left-6' : 'left-1',
          )}
        />
      </button>
    </div>
  );
}
