import { useState } from 'react';
import { MessageSquare, Copy, Check } from 'lucide-react';
import { billing as billingApi } from '../api/index';
import { ApiError } from '../api/client';
import { Button } from './ui';

/** `sms:` link that opens the phone's own SMS app with the number and text filled in. */
export function smsHref(phone: string | null, message: string): string {
  const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  return `sms:${phone ?? ''}${isIos ? '&' : '?'}body=${encodeURIComponent(message)}`;
}

/**
 * Inline "Send by SMS" for a paid bill: asks for the customer's number, creates a 30-minute
 * invoice link and opens this phone's SMS app with the message ready to send.
 * Expands in place, so it works inside an existing popup or bottom sheet.
 */
export function SendInvoiceSms({ billId, defaultPhone }: { billId: string; defaultPhone?: string | null }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<{ phone: string | null; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await billingApi.createInvoiceLink(billId, phone.trim() || undefined);
      setReady({ phone: res.phone, message: res.message });
      window.location.href = smsHref(res.phone, res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not create the invoice link. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <Button variant="outline" className="w-full" onClick={() => { setPhone(defaultPhone ?? ''); setOpen(true); }}>
        <MessageSquare className="w-4 h-4" /> Send by SMS
      </Button>
    );
  }

  if (ready) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
        <p className="text-xs text-slate-600">
          Your SMS app opens with the invoice link. Press send there. The link works for 30 minutes.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={smsHref(ready.phone, ready.message)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <MessageSquare className="w-4 h-4" /> Open SMS
          </a>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(ready.message);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch { /* clipboard unavailable */ }
            }}
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="rounded-xl border border-slate-200 p-3 space-y-2"
      onSubmit={(e) => { e.preventDefault(); void send(); }}
    >
      <label className="text-xs font-medium text-slate-600 block">Customer mobile number</label>
      <input
        type="tel"
        inputMode="tel"
        autoFocus
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="98765 43210"
        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} disabled={sending}>Cancel</Button>
        <Button type="submit" size="sm" disabled={sending}>
          <MessageSquare className="w-4 h-4" /> {sending ? 'Preparing…' : 'Send'}
        </Button>
      </div>
    </form>
  );
}
