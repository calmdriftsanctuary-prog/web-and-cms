'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  CheckCircle2,
  Sparkles,
  CreditCard,
  AlertCircle,
} from 'lucide-react';

interface Treatment {
  id: string;
  title: string;
  duration_minutes: number;
  price_gbp: number;
}

interface AvailabilityWindow {
  id: string;
  window_date: string;
  start_time: string;
  end_time: string;
  all_treatments: boolean;
  treatment_ids: string[];
  notes: string | null;
}

interface BookingRow {
  id: string;
  client_name: string;
  client_email: string;
  start_time: string;
  end_time: string;
  status: string;
  deposit_paid?: number;
  balance_due?: number;
  balance_paid_at?: string | null;
  voucher_code?: string | null;
  voucher_amount_applied?: number;
  treatments?: { title?: string } | null;
}

export default function V2AdminCalendarPage() {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [windows, setWindows] = useState<AvailabilityWindow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Add-window form state
  const [windowDate, setWindowDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  });
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('17:00');
  const [allTreatments, setAllTreatments] = useState(true);
  const [selectedTreatmentIds, setSelectedTreatmentIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [creatingWindow, setCreatingWindow] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [winRes, bookRes] = await Promise.all([
        fetch('/api/v2/availability-windows'),
        fetch('/api/admin/bookings'),
      ]);

      const winData = await winRes.json();
      const bookData = await bookRes.json();

      if (winRes.ok) {
        setWindows(Array.isArray(winData.windows) ? winData.windows : []);
      }
      if (bookRes.ok) {
        setTreatments(Array.isArray(bookData.treatments) ? bookData.treatments : []);
        setBookings(Array.isArray(bookData.bookings) ? bookData.bookings : []);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load v2 calendar data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleTreatmentSelection = (id: string) => {
    setSelectedTreatmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!allTreatments && selectedTreatmentIds.length === 0) {
      setErrorMessage('Select at least one treatment or tick "All treatments".');
      return;
    }

    setCreatingWindow(true);
    try {
      const res = await fetch('/api/v2/availability-windows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          window_date: windowDate,
          start_time: startTime,
          end_time: endTime,
          all_treatments: allTreatments,
          treatment_ids: allTreatments ? [] : selectedTreatmentIds,
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not create availability window.');
      }

      setSuccessMessage(`Availability window added for ${windowDate} (${startTime}–${endTime}).`);
      setNotes('');
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save window.');
    } finally {
      setCreatingWindow(false);
    }
  };

  const handleDeleteWindow = async (id: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/v2/availability-windows?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete window.');
      }
      setWindows((prev) => prev.filter((w) => w.id !== id));
      setSuccessMessage('Availability window removed.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete window.');
    }
  };

  const handleMarkBalancePaid = async (bookingId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setMarkingPaidId(bookingId);
    try {
      const res = await fetch('/api/v2/bookings/mark-balance-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId,
          paymentMethod: 'stripe_tap_to_pay',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not mark balance as paid.');
      }

      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? { ...b, balance_due: 0, balance_paid_at: data.balance_paid_at }
            : b
        )
      );
      setSuccessMessage('Remaining balance marked as paid (Stripe Tap to Pay).');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update balance status.');
    } finally {
      setMarkingPaidId(null);
    }
  };

  const formatTimeShort = (t: string) => (t ? t.slice(0, 5) : '');

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#2C332B] font-sans py-10 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#E5E7EB] pb-6 gap-4">
          <div>
            <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Calm Drift Sanctuary · v2 Preview (/v2/admin/calendar)</span>
            </span>
            <h1 className="font-serif text-3xl md:text-4xl text-[#2C332B] mt-1">
              Availability Windows &amp; Balances
            </h1>
            <p className="text-xs text-[#6B7280] mt-1">
              Closed by default unless an open window is added below. Isolated from live December 2026 admin.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <Link
              href="/v2/book"
              className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:bg-gray-50 transition"
            >
              Preview /v2/book
            </Link>
            <Link
              href="/v2/vouchers"
              className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#2C332B] hover:bg-gray-50 transition"
            >
              /v2/vouchers
            </Link>
          </div>
        </header>

        {errorMessage && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Section 1: Add Availability Window */}
        <section className="bg-white p-6 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-[#F3F4F6] pb-3">
            <Calendar className="w-4 h-4 text-[#693F00]" />
            <h2 className="font-serif text-xl text-[#2C332B]">Open a New Availability Window</h2>
          </div>

          <form onSubmit={handleCreateWindow} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={windowDate}
                  onChange={(e) => setWindowDate(e.target.value)}
                  className="w-full p-2.5 border border-[#E5E7EB] rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full p-2.5 border border-[#E5E7EB] rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full p-2.5 border border-[#E5E7EB] rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center space-x-2 text-xs font-semibold text-[#2C332B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allTreatments}
                  onChange={(e) => setAllTreatments(e.target.checked)}
                  className="h-4 w-4 text-[#693F00]"
                />
                <span>Allow all treatments in this window</span>
              </label>

              {!allTreatments && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {treatments.map((t) => {
                    const checked = selectedTreatmentIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTreatmentSelection(t.id)}
                        className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
                          checked
                            ? 'bg-[#693F00] text-white border-[#693F00]'
                            : 'bg-[#FAF9F6] text-[#2C332B] border-[#E5E7EB]'
                        }`}
                      >
                        {t.title}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Optional Internal Note
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Saturday morning studio opening"
                  className="w-full p-2.5 border border-[#E5E7EB] rounded-xl text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={creatingWindow}
                className="px-5 py-2.5 bg-[#693F00] hover:bg-[#523100] text-white rounded-xl text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{creatingWindow ? 'Saving...' : 'Add Window'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Section 2: Open Availability Windows List */}
        <section className="bg-white p-6 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#693F00]" />
              <h2 className="font-serif text-xl text-[#2C332B]">Open Windows ({windows.length})</h2>
            </div>
          </div>

          {loading ? (
            <p className="text-xs text-[#6B7280]">Loading windows...</p>
          ) : windows.length === 0 ? (
            <p className="text-xs text-[#6B7280]">
              No open windows yet. Add a window above and then test that date on{' '}
              <Link href="/v2/book" className="text-[#693F00] underline">
                /v2/book
              </Link>
              .
            </p>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {windows.map((win) => (
                <div
                  key={win.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#2C332B]">
                      {win.window_date} · {formatTimeShort(win.start_time)} –{' '}
                      {formatTimeShort(win.end_time)}
                    </p>
                    <p className="text-[#6B7280]">
                      {win.all_treatments
                        ? 'All treatments allowed'
                        : `${win.treatment_ids.length} selected treatment(s)`}
                      {win.notes ? ` · ${win.notes}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteWindow(win.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 self-start sm:self-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Upcoming Bookings & One-Click Balance Settlement */}
        <section className="bg-white p-6 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-[#F3F4F6] pb-3">
            <CreditCard className="w-4 h-4 text-[#693F00]" />
            <h2 className="font-serif text-xl text-[#2C332B]">
              Bookings &amp; Tap to Pay Balances
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-[#6B7280]">Loading bookings...</p>
          ) : bookings.length === 0 ? (
            <p className="text-xs text-[#6B7280]">No bookings found.</p>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {bookings.slice(0, 20).map((b) => {
                const balanceDue = Number(b.balance_due || 0);
                const depositPaid = Number(b.deposit_paid || 0);
                const isSettled = Boolean(b.balance_paid_at) || balanceDue <= 0;
                const formattedStart = b.start_time
                  ? new Date(b.start_time).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';

                return (
                  <div
                    key={b.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#2C332B]">
                        {b.client_name} — {b.treatments?.title || 'Treatment'}
                      </p>
                      <p className="text-[#6B7280]">
                        {formattedStart} · Deposit paid: £{depositPaid.toFixed(2)} · Balance due:{' '}
                        <strong>£{balanceDue.toFixed(2)}</strong>
                        {b.voucher_code ? ` · Voucher: ${b.voucher_code}` : ''}
                      </p>
                    </div>

                    {isSettled ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold self-start sm:self-center">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Paid / Settled</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={markingPaidId === b.id}
                        onClick={() => handleMarkBalancePaid(b.id)}
                        className="px-4 py-2 rounded-xl bg-[#2C332B] hover:bg-[#1f241e] text-white font-semibold uppercase tracking-wider disabled:opacity-50 self-start sm:self-center cursor-pointer"
                      >
                        {markingPaidId === b.id
                          ? 'Updating...'
                          : `Mark £${balanceDue.toFixed(2)} Paid`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
