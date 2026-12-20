'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Gift, Sparkles, CheckCircle2, ShieldCheck } from 'lucide-react';

interface Treatment {
  id: string;
  title: string;
  duration_minutes: number;
  price_gbp: number;
}

export default function V2VouchersPage() {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [voucherType, setVoucherType] = useState<'monetary' | 'treatment'>('monetary');
  const [selectedTreatmentId, setSelectedTreatmentId] = useState('');
  const [amountGbp, setAmountGbp] = useState('50');
  const [purchaserName, setPurchaserName] = useState('');
  const [purchaserEmail, setPurchaserEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [personalMessage, setPersonalMessage] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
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

  const selectedTreatment = treatments.find((t) => t.id === selectedTreatmentId);
  const effectiveValueGbp =
    voucherType === 'treatment'
      ? Number(selectedTreatment?.price_gbp || 0)
      : Number(amountGbp || 0);

  const previewExpiryDate = (() => {
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);
    return expiry.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  })();

  const previewCoolingOffDate = (() => {
    const coolingOff = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    return coolingOff.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!termsAccepted) {
      setErrorMessage(
        'Please confirm that you accept the 12-month expiry, non-refundable / no-cash-alternative terms, and 14-day unused cooling-off notice.'
      );
      return;
    }

    if (effectiveValueGbp < 10) {
      setErrorMessage('Please enter a gift voucher value of at least £10.00.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v2/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voucher',
          voucherType,
          treatmentId: voucherType === 'treatment' ? selectedTreatmentId : null,
          amountGbp: effectiveValueGbp,
          purchaserName,
          purchaserEmail,
          recipientName,
          recipientEmail,
          personalMessage,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start Stripe Checkout for gift voucher.');
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        throw new Error('Stripe Checkout URL was not returned.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Something went wrong starting checkout.');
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
              <span>Calm Drift Sanctuary · v2 Preview (/v2/vouchers)</span>
            </span>
            <h1 className="font-serif text-3xl md:text-4xl text-[#2C332B] mt-1">
              Gift Vouchers
            </h1>
            <p className="text-xs text-[#6B7280] mt-1">
              Charlotte Dawson trading as Calm Drift Sanctuary · Talke, Stoke-on-Trent (Non-VAT registered)
            </p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#2C332B] hover:bg-gray-50 transition self-start"
          >
            &larr; Back to Site
          </Link>
        </header>

        {checkoutStatus === 'success' && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold">Payment received — gift voucher confirmation sent</p>
              <p className="mt-0.5">
                Your voucher code, 12-month expiry date, and sole-trader receipt have been emailed to the purchaser address.
              </p>
            </div>
          </div>
        )}

        {checkoutStatus === 'cancelled' && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
            Gift voucher checkout was cancelled. No charge was taken.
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
          {/* Voucher Type Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              1. Choose Voucher Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVoucherType('monetary')}
                className={`p-3.5 rounded-xl border text-xs font-semibold uppercase tracking-wider transition cursor-pointer ${
                  voucherType === 'monetary'
                    ? 'bg-[#693F00] text-white border-[#693F00]'
                    : 'bg-[#FAF9F6] text-[#2C332B] border-[#E5E7EB]'
                }`}
              >
                Monetary Amount
              </button>
              <button
                type="button"
                onClick={() => setVoucherType('treatment')}
                className={`p-3.5 rounded-xl border text-xs font-semibold uppercase tracking-wider transition cursor-pointer ${
                  voucherType === 'treatment'
                    ? 'bg-[#693F00] text-white border-[#693F00]'
                    : 'bg-[#FAF9F6] text-[#2C332B] border-[#E5E7EB]'
                }`}
              >
                Specific Treatment
              </button>
            </div>
          </div>

          {/* Treatment or Custom Amount */}
          {voucherType === 'treatment' ? (
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Select Treatment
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
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Select or Enter Voucher Value (£ GBP, min £10)
              </label>
              <div className="flex flex-wrap gap-2">
                {['25', '50', '75', '100', '150'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountGbp(preset)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      amountGbp === preset
                        ? 'bg-[#2C332B] text-white border-[#2C332B]'
                        : 'bg-[#FAF9F6] text-[#2C332B] border-[#E5E7EB]'
                    }`}
                  >
                    £{preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={10}
                step="1"
                required
                value={amountGbp}
                onChange={(e) => setAmountGbp(e.target.value)}
                placeholder="Enter custom amount in £"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
          )}

          {/* Recipient & Purchaser Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F3F4F6]">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Recipient Name *
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Who is the voucher for?"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Recipient Email (Optional)
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="recipient@example.co.uk"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Your Name (Purchaser) *
              </label>
              <input
                type="text"
                required
                value={purchaserName}
                onChange={(e) => setPurchaserName(e.target.value)}
                placeholder="Your full name"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                Your Email (Receipt &amp; Voucher) *
              </label>
              <input
                type="email"
                required
                value={purchaserEmail}
                onChange={(e) => setPurchaserEmail(e.target.value)}
                placeholder="you@example.co.uk"
                className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
              Personal Gift Message (Optional)
            </label>
            <textarea
              rows={3}
              value={personalMessage}
              onChange={(e) => setPersonalMessage(e.target.value)}
              placeholder="Write a personal note to include with your gift voucher..."
              className="w-full p-3 border border-[#E5E7EB] rounded-xl text-sm"
            />
          </div>

          {/* UK Consumer Rights & 12-Month Expiry Box */}
          <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] space-y-2 text-xs text-[#4B5563]">
            <div className="flex items-center space-x-1.5 font-semibold text-[#693F00]">
              <ShieldCheck className="w-4 h-4" />
              <span>Gift Voucher Terms &amp; UK Consumer Rights Notice</span>
            </div>
            <p>
              <strong>12-Month Validity:</strong> Valid for 12 months from the date of purchase and expires on <strong>{previewExpiryDate}</strong>.
            </p>
            <p>
              <strong>Non-Refundable &amp; No Cash Alternative:</strong> Gift vouchers are non-refundable and cannot be exchanged for cash. Remaining balances can be redeemed toward treatments or online booking deposits before expiry.
            </p>
            <p>
              <strong>14-Day Unused Online Cooling-Off Notice:</strong> Unused online gift vouchers carry a 14-day cooling-off window (until <strong>{previewCoolingOffDate}</strong>), provided the voucher has not been redeemed or partially used.
            </p>
          </div>

          <label className="flex items-start space-x-2.5 text-xs text-[#2C332B] cursor-pointer">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 text-[#693F00]"
            />
            <span>
              I accept the <strong>12-month expiry date</strong>, <strong>non-refundable / no-cash-alternative</strong> terms, and understand the <strong>14-day unused online cooling-off notice</strong>.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting || effectiveValueGbp < 10}
            className="w-full py-3.5 px-6 bg-[#693F00] hover:bg-[#523100] text-white rounded-xl text-xs font-semibold uppercase tracking-wider transition disabled:opacity-50 flex items-center justify-center space-x-2 cursor-pointer"
          >
            <Gift className="w-4 h-4" />
            <span>
              {submitting
                ? 'Redirecting to Stripe Checkout...'
                : `Continue to Stripe Checkout — £${effectiveValueGbp.toFixed(2)}`}
            </span>
          </button>
        </form>
      </div>
    </main>
  );
}
