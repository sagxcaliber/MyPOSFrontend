import { useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound } from 'lucide-react';
import { Modal, Button } from './ui';
import { auth as authApi } from '../api/index';
import { ApiError } from '../api/client';

/** Lets the signed-in user set or change their own 4–6 digit login PIN. Asks for the account password first. */
export function SetPinModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const reset = () => {
    setPassword(''); setPin(''); setConfirm(''); setError(''); setDone(false);
  };
  const close = () => { if (!saving) { reset(); onClose(); } };
  const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4,6}$/.test(pin)) return setError('PIN must be 4 to 6 digits.');
    if (pin !== confirm) return setError('The two PINs do not match.');
    if (!password) return setError('Enter your current password.');
    setSaving(true);
    try {
      await authApi.setMyPin(password, pin);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not save the PIN. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500';

  // Rendered on <body> so the sidebar (which can be transformed or clipped) doesn't trap the dialog.
  return createPortal(
    <Modal open={open} onClose={close} title="Set login PIN" size="sm">
      {done ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center">
            <KeyRound className="w-6 h-6 text-emerald-600" />
          </div>
          <p className="text-sm text-slate-600">Your PIN is saved. Use it next time you sign in with PIN at this outlet.</p>
          <Button className="w-full" onClick={close}>Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-xs text-slate-500">Choose a 4 to 6 digit PIN. Avoid easy ones like 1234 or 0000.</p>
          <input
            type="password" inputMode="numeric" autoComplete="new-password" placeholder="New PIN"
            value={pin} onChange={(e) => setPin(digitsOnly(e.target.value))} className={input} autoFocus
          />
          <input
            type="password" inputMode="numeric" autoComplete="new-password" placeholder="Confirm new PIN"
            value={confirm} onChange={(e) => setConfirm(digitsOnly(e.target.value))} className={input}
          />
          <input
            type="password" autoComplete="current-password" placeholder="Current password"
            value={password} onChange={(e) => setPassword(e.target.value)} className={input}
          />
          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save PIN'}</Button>
        </form>
      )}
    </Modal>,
    document.body,
  );
}
