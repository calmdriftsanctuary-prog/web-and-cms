'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Calendar, Clock, Sparkles, CheckCircle2, Ticket, ShieldCheck, AlertCircle } from 'lucide-react';

interface Treatment {
  id: string;
  title: string;
  duration_minutes: number;
  price_gbp: number;
}

interface SlotOption {
  time: string;
  startTime: string;
  endTime: string;
}

const FIXED_DEPOSIT_GBP = 10;

export default function V2BookPage() {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [selectedTreatmentId, setSelectedTreatmentId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  });

  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsMessage, setSlotsMessage] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotOption | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [voucherCode, setVoucherCode] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [depositAccepted, setDepositAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkoutStatus, setCheckoutStatus] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      setCheckoutStatus(params.get('status'));
    }

    fetch('/api/admin/bookings?bookings=false')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.treatments) && data.treatments.length > 0) {
          setTreatments(data.treatments);
          setSelectedTreatmentId(data.treatments[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedTreatmentId || !selectedDate) return;

    let cancelled = false;
    setLoadingSlots(true);
    setSlots([]);
    setSelectedSlot(null);
    setSlotsMessage(null);

    fetch(
      `/api/v2/slots?date=${encodeURIComponent(selectedDate)}&treatmentId=${encodeURIComponent(
        selectedTreatmentId
      )}`
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.error) {
          setSlotsMessage(data.error);
          setSlots([]);
        } else {
          setSlots(Array.isArray(data.slots) ? data.slots : []);
          setSlotsMessage(data.message || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlotsMessage('Unable to load availability right now. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTreatmentId, selectedDate]);

  const selectedTreatment = treatments.find((t) => t.id === selectedTreatmentId);
  const treatmentPrice = Number(selectedTreatment?.price_gbp || 0);
  const standardDeposit = Math.min(FIXED_DEPOSIT_GBP, treatmentPrice);
  const standardBalance = Math.max(0, Number((treatmentPrice - standardDeposit).toFixed(2)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedSlot) {
      setErrorMessage('Please select an available appointment time slot.');
      return;
    }

    if (!depositAccepted) {
      setErrorMessage(
        'Please confirm that you understand the £10.00 online booking deposit is non-refundable.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v2/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'booking',
          treatmentId: selectedTreatmentId,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          clientName,
          clientEmail,
          clientPhone,
          notes,
          voucherCode: voucherCode.trim() ? voucherCode.trim().toUpperCase() : null,
          marketingOptIn,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start booking checkout.');
      }

      if (data.confirmedDirectly && data.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        throw new Error('Checkout redirect URL was not returned.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Something went wrong starting your booking.');
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#2C332B] font-sans py-10 px-4 sm:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#E5E7EB] pb-6 gap-4">
          <div>
            <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Calm Drift Sanctuary · v2 Preview (/v2/book)</span>
            </span>
            <h1 className="font-serif text-3xl md:text-4xl text-[#2C332B] mt-1">
              Book a Treatment
            </h1>
            <p className="text-xs text-[#6B7280] mt-1">
              Charlotte Dawson trading as Calm Drift Sanctuary · Talke, Stoke-on-Trent (Non-VAT registered)
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <Link
              href="/v2/vouchers"
              className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:bg-gray-50 transition"
            >
              Gift Vouchers
            </Link>
            <Link
              href="/"
              className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#2C332B] hover:bg-gray-50 transition"
            >
              &larr; Site
            </Link>
          </div>
        </header>

        {checkoutStatus === 'success' && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold">Booking confirmed — receipt emailed</p>
              <p className="mt-0.5">
                Thank you for booking with Calm Drift Sanctuary. Your confirmation and sole-trader payment receipt have been sent to your email address.
              </p>
            </div>
          </div>
        )}

        {checkoutStatus === 'cancelled' && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
            Booking deposit checkout was cancelled. No charge was taken and the slot has not been held.
          </div>
        )}

        {errorMessage && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
            {errorMessage}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-6"
        >
          {/* 1. Treatment & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                1. Choose Treatment
              </label>
              <select
                value={selectedTreatmentId}
                onChange={(e) => setSelectedTreatmentId(e.target.value)}
                className="w-full p-3 border border-[#E5E7EB] rounded-xl bg-white text-sm"
              >
                {treatments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.duration_minutes} mins) — £{Number(t.price_gbp).toFixed(2)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#693F00]" />
                <span>2. Choose Date</span>
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full p-3 border border-[#E5E7EB] rounded-xl bg-white text-sm"
              />
            </div>
          </div>

          {/* 2. Available Time Slots */}
          <div className="space-y-2 pt-2 border-t border-[#F3F4F6]">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#693F00]" />
              <span>3. Select an Available Time (48hr min notice)</span>
            </label>

            {loadingSlots ? (
              <p className="text-xs text-[#6B7280] py-3">Checking live availability windows...</p>
            ) : slots.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                {slots.map((slot) => {
                  const isSelected = selectedSlot?.startTime === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => setSelectedSlot(slot)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#693F00] text-white border-[#693F00]'
                          : 'bg-[#FAF9F6] text-[#2C332B] border-[#E5E7EB] hover:border-[#693F00]'
                      }`}
                    >
                      {slot.time}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] text-xs text-[#4B5563] flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-[#693F00] mt-0.5 flex-shrink-0" />
                <p>
                  {slotsMessage ||
                    'No online availability windows are open on this date. Please try another date or message us directly.'}
                </p>
              </div>
            )}
          </div>

          {/* 3. Client Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F3F4F6]">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Your full name"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="you@example.co.uk"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="07..."
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1 flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-[#693F00]" />
                <span>Gift Voucher Code (Optional)</span>
              </label>
              <input
                type="text"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                placeholder="e.g. CDS-VCH-XXXXXX"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
              Treatment Notes / Focus Areas (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any pressure preferences, focus areas, or notes..."
              className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
            />
          </div>

          {/* 4. Payment Summary */}
          {selectedTreatment && (
            <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] space-y-2 text-xs text-[#4B5563]">
              <div className="flex items-center space-x-1.5 font-semibold text-[#693F00]">
                <ShieldCheck className="w-4 h-4" />
                <span>Payment Breakdown (No VAT Charged)</span>
              </div>
              <div className="flex justify-between">
                <span>{selectedTreatment.title}</span>
                <span className="font-semibold text-[#2C332B]">£{treatmentPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Online Deposit Due Today (Non-Refundable)</span>
                <span className="font-semibold text-[#693F00]">£{standardDeposit.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E5E7EB] pt-1.5">
                <span>Remaining Balance Due at Appointment (Tap to Pay)</span>
                <span className="font-semibold text-[#2C332B]">£{standardBalance.toFixed(2)}</span>
              </div>
              {voucherCode.trim() && (
                <p className="text-[11px] text-[#693F00] pt-1">
                  Voucher <strong>{voucherCode.trim().toUpperCase()}</strong> will be validated and applied at checkout.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2.5 text-xs text-[#2C332B]">
            <label className="flex items-start space-x-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={depositAccepted}
                onChange={(e) => setDepositAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 text-[#693F00]"
              />
              <span>
                I understand the <strong>£10.00 online booking deposit is non-refundable</strong>, and the remaining balance is payable at the appointment.
              </span>
            </label>

            <label className="flex items-start space-x-2.5 cursor-pointer text-[#6B7280]">
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 text-[#693F00]"
              />
              <span>Send me occasional seasonal offers and sanctuary updates (optional).</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedSlot}
            className="w-full py-3.5 px-6 bg-[#693F00] hover:bg-[#523100] text-white rounded-xl text-xs font-semibold uppercase tracking-wider transition disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Processing...'
              : voucherCode.trim()
              ? 'Apply Voucher & Continue'
              : `Pay £${standardDeposit.toFixed(2)} Deposit & Confirm`}
          </button>
        </form>
      </div>
    </main>
  );
}
