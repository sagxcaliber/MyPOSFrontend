import { useState, useEffect } from 'react';
import clsx from 'clsx';
import { CalendarClock, Banknote, Lock, CheckCircle2, PlayCircle } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Card, Badge, Button, Modal } from '../components/ui';
import { formatINR } from '../types';
import { reports as reportsApi, shift as shiftApi, type TodaySummary } from '../api/index';

export function ShiftDayClose() {
  const { shift, closeShift, openShift } = useStore();
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [openingCash, setOpeningCash] = useState('');
  const [openShiftError, setOpenShiftError] = useState('');
  const [closeShiftModal, setCloseShiftModal] = useState(false);
  const [countedCash, setCountedCash] = useState('');
  const [dayCloseModal, setDayCloseModal] = useState(false);
  const [dayCloseReason, setDayCloseReason] = useState('');
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [dayCloseMsg, setDayCloseMsg] = useState('');

  useEffect(() => {
    reportsApi.todaySummary().then(setSummary).catch(() => setSummary(null));
  }, [shift?.id]);

  const handleOpenShift = async () => {
    setOpenShiftError('');
    try {
      await openShift(Math.round(parseFloat(openingCash || '0') * 100));
      setOpenShiftModal(false);
      setOpeningCash('');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to open shift. Please try again.';
      setOpenShiftError(msg);
    }
  };

  const handleCloseShift = async () => {
    await closeShift(parseInt(countedCash) * 100);
    setCloseShiftModal(false);
    setCountedCash('');
  };

  const handleDayClose = async () => {
    if (!shift) return;
    try {
      await shiftApi.dayClose({
        business_date: shift.business_date,
        counted_cash_paise: shift.counted_cash_paise ?? 0,
        difference_reason: shift.counted_cash_paise !== shift.expected_cash_paise ? dayCloseReason : undefined,
      });
      setDayCloseMsg('Day closed successfully. All bills are now locked.');
      setDayCloseModal(false);
      setTimeout(() => setDayCloseMsg(''), 5000);
    } catch {
      setDayCloseMsg('Failed to close day. Please try again.');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-800">Shift & Day Close</h1>
        <p className="text-slate-500 mt-1">Manage cashier shifts and close the business day</p>
      </div>

      {dayCloseMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-700">
          {dayCloseMsg}
        </div>
      )}

      {/* Current shift */}
      {shift ? (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center">
                <CalendarClock className="w-5 h-5 text-brand-600" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800">Current Shift</h3>
                <p className="text-sm text-slate-500">Opened by {shift.opened_by_name} · {shift.business_date}</p>
              </div>
            </div>
            <Badge color={shift.status === 'open' ? 'green' : 'gray'} dot>{shift.status}</Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-400">Opening Cash</p>
              <p className="font-bold text-slate-700">{formatINR(shift.opening_cash_paise)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-400">Cash Payments</p>
              <p className="font-bold text-slate-700">{formatINR(shift.cash_payments_paise)}</p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3">
              <p className="text-xs text-emerald-500">Expected Cash</p>
              <p className="font-bold text-emerald-700">{formatINR(shift.expected_cash_paise)}</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-3">
              <p className="text-xs text-amber-500">Counted Cash</p>
              <p className="font-bold text-amber-700">{shift.counted_cash_paise ? formatINR(shift.counted_cash_paise) : '—'}</p>
            </div>
          </div>

          {shift.status === 'open' && (
            <Button className="w-full mt-4" onClick={() => setCloseShiftModal(true)}>
              <Banknote className="w-4 h-4" /> Close Shift
            </Button>
          )}
        </Card>
      ) : (
        <Card className="p-6 text-center">
          <CalendarClock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium mb-1">No shift is open</p>
          <p className="text-sm text-slate-400 mb-5">Start a shift to begin recording cash payments for the day.</p>
          <Button onClick={() => setOpenShiftModal(true)} className="mx-auto">
            <PlayCircle className="w-4 h-4" /> Open Shift
          </Button>
        </Card>
      )}

      {/* Day close */}
      {shift?.status === 'closed' && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
                <Lock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800">Day Summary</h3>
                <p className="text-sm text-slate-500">Review and lock all bills for {shift.business_date}</p>
              </div>
            </div>
          </div>

          {/* Day summary */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-400">Total Sales</p>
                <p className="font-bold text-slate-700">{formatINR(summary.total_sales_paise)}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-400">Bills</p>
                <p className="font-bold text-slate-700">{summary.bill_count}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-400">Voids</p>
                <p className="font-bold text-slate-700">{summary.void_count}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-400">Tax Collected</p>
                <p className="font-bold text-slate-700">{formatINR(summary.tax_total_paise)}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-400 mb-1">Expected Cash</p>
              <p className="font-bold text-slate-700">{formatINR(shift.expected_cash_paise)}</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-3">
              <p className="text-xs text-amber-500 mb-1">Counted Cash</p>
              <p className="font-bold text-amber-700">{formatINR(shift.counted_cash_paise ?? 0)}</p>
            </div>
          </div>
          {shift.counted_cash_paise !== null && shift.counted_cash_paise !== undefined && (
            <div className={clsx('rounded-xl p-3 mb-4', (shift.counted_cash_paise ?? 0) === shift.expected_cash_paise ? 'bg-emerald-50' : 'bg-amber-50')}>
              <p className="text-sm">Difference: <span className={clsx('font-bold', (shift.counted_cash_paise ?? 0) === shift.expected_cash_paise ? 'text-emerald-700' : 'text-amber-700')}>
                {(shift.counted_cash_paise ?? 0) === shift.expected_cash_paise ? '₹0' : formatINR((shift.counted_cash_paise ?? 0) - shift.expected_cash_paise)}
              </span></p>
            </div>
          )}

          <Button variant="outline" className="w-full" onClick={() => setDayCloseModal(true)}>
            <Lock className="w-4 h-4" /> Close Day
          </Button>
        </Card>
      )}

      {/* Open shift modal */}
      <Modal open={openShiftModal} onClose={() => { setOpenShiftModal(false); setOpeningCash(''); setOpenShiftError(''); }} title="Open Shift" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Enter the opening cash amount in the drawer to start the shift.</p>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Opening Cash (₹)</label>
            <input
              type="number"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="0.00"
              min="0"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg font-semibold focus:outline-none focus:border-brand-500"
              autoFocus
            />
          </div>
          {openShiftError && (
            <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{openShiftError}</p>
          )}
          <Button onClick={handleOpenShift} className="w-full">
            <PlayCircle className="w-4 h-4" /> Start Shift
          </Button>
        </div>
      </Modal>

      {/* Close shift modal */}
      <Modal open={closeShiftModal} onClose={() => { setCloseShiftModal(false); setCountedCash(''); }} title="Close Shift" size="sm">
        <div className="space-y-4">
          {shift && (
            <div className="bg-emerald-50 rounded-xl p-3">
              <p className="text-sm text-emerald-600">Expected Cash</p>
              <p className="text-2xl font-bold text-emerald-700">{formatINR(shift.expected_cash_paise)}</p>
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Counted Cash (₹)</label>
            <input
              type="number"
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              placeholder="0.00"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg font-semibold focus:outline-none focus:border-brand-500"
              autoFocus
            />
          </div>
          {countedCash && (
            (() => {
              const countedPaise = parseInt(countedCash) * 100;
              const diff = countedPaise - shift!.expected_cash_paise;
              return (
                <div className={clsx('rounded-xl p-3', diff === 0 ? 'bg-emerald-50' : 'bg-amber-50')}>
                  <p className="text-sm">Difference: <span className={clsx('font-bold', diff === 0 ? 'text-emerald-700' : 'text-amber-700')}>{formatINR(diff)}</span></p>
                </div>
              );
            })()
          )}
          <Button onClick={handleCloseShift} className="w-full" disabled={!countedCash}>
            <CheckCircle2 className="w-4 h-4" /> Confirm Close
          </Button>
        </div>
      </Modal>

      {/* Day close modal */}
      <Modal open={dayCloseModal} onClose={() => { setDayCloseModal(false); setDayCloseReason(''); }} title="Close Day" size="sm">
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-xl p-3">
            <p className="text-sm text-red-700">
              This will lock all bills for {shift?.business_date}. After day close, bills cannot be changed without owner approval to reopen.
            </p>
          </div>
          {shift && shift.counted_cash_paise !== shift.expected_cash_paise && (
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Reason for cash difference</label>
              <textarea
                value={dayCloseReason}
                onChange={(e) => setDayCloseReason(e.target.value)}
                placeholder="Explain the cash difference..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:border-amber-500"
                rows={3}
                autoFocus
              />
              <p className="text-xs text-slate-500 mt-2">
                Expected: {formatINR(shift.expected_cash_paise)} · Counted: {formatINR(shift.counted_cash_paise ?? 0)} · Diff: {formatINR((shift.counted_cash_paise ?? 0) - shift.expected_cash_paise)}
              </p>
            </div>
          )}
          <Button variant="outline" className="w-full" onClick={handleDayClose} disabled={!shift || (shift.counted_cash_paise !== null && shift.counted_cash_paise !== shift.expected_cash_paise && !dayCloseReason)}>
            <Lock className="w-4 h-4" /> Close Day
          </Button>
        </div>
      </Modal>
    </div>
  );
}
