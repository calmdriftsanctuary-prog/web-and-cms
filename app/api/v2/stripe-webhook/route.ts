import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import Stripe from 'stripe';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

const stripe = stripeSecretKey
  ? new Stripe(stripeSecretKey, { apiVersion: '2024-06-20' as Stripe.LatestApiVersion })
  : null;

function formatUkDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatUkTime(isoString: string): string {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

async function getNextReceiptRef(): Promise<string> {
  const { data, error } = await supabase.rpc('next_cds_2027_receipt_ref');
  if (!error && typeof data === 'string' && data.startsWith('CDS-2027-')) {
    return data;
  }
  const fallbackNum = Math.floor(1000 + Math.random() * 9000);
  return `CDS-2027-${fallbackNum}`;
}

export async function POST(request: NextRequest) {
  try {
    if (!stripe || !webhookSecret) {
      return NextResponse.json(
        { error: 'Stripe webhook is not configured (missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET).' },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing Stripe signature.' }, { status: 400 });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err: any) {
      console.error('Stripe webhook signature verification failed:', err.message);
      return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
    }

    if (event.type !== 'checkout.session.completed') {
      return NextResponse.json({ received: true, ignored: true });
    }

    const session = event.data.object as Stripe.Checkout.Session;
    const metadata = session.metadata || {};

    // Ignore non-v2 sessions so live December 2026 webhooks remain unaffected
    if (metadata.v2_flow !== 'booking_deposit' && metadata.v2_flow !== 'gift_voucher') {
      return NextResponse.json({ received: true, ignored: true });
    }

    const paymentDateIso = new Date().toISOString();
    const formattedPaymentDate = formatUkDate(paymentDateIso);
    const receiptRef = await getNextReceiptRef();

    // ----------------------------------------------------------------------
    // 1. V2 BOOKING DEPOSIT COMPLETED
    // ----------------------------------------------------------------------
    if (metadata.v2_flow === 'booking_deposit') {
      const existingBooking = await supabase
        .from('bookings')
        .select('id, receipt_ref')
        .eq('stripe_session_id', session.id)
        .maybeSingle();

      if (existingBooking.data) {
        return NextResponse.json({ received: true, duplicate: true });
      }

      const treatmentId = metadata.treatment_id || null;
      const treatmentTitle = metadata.treatment_title || 'Treatment Session';
      const treatmentPrice = Number(metadata.treatment_price_gbp || 0);
      const depositPaid = Number(metadata.deposit_paid_gbp || 0);
      const voucherCode = metadata.voucher_code ? String(metadata.voucher_code).trim().toUpperCase() : null;
      const voucherId = metadata.voucher_id || null;
      const voucherApplied = Number(metadata.voucher_amount_applied_gbp || 0);
      const balanceDue = Number(metadata.balance_due_gbp || 0);
      const clientName = metadata.client_name || session.customer_details?.name || 'Client';
      const clientEmail = (metadata.client_email || session.customer_email || '').trim().toLowerCase();
      const clientPhone = metadata.client_phone || '';
      const startTime = metadata.start_time;
      const endTime = metadata.end_time;
      const notes = metadata.notes || null;
      const marketingOptIn = metadata.marketing_opt_in === 'true';

      if (voucherId && voucherApplied > 0) {
        const { data: voucherRow } = await supabase
          .from('gift_vouchers')
          .select('id, remaining_balance')
          .eq('id', voucherId)
          .single();

        if (voucherRow) {
          const updatedBalance = Math.max(
            0,
            Number(((Number(voucherRow.remaining_balance) || 0) - voucherApplied).toFixed(2))
          );
          await supabase
            .from('gift_vouchers')
            .update({
              remaining_balance: updatedBalance,
              status: updatedBalance <= 0 ? 'redeemed' : 'partially_redeemed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', voucherId);
        }
      }

      const { data: insertedBooking, error: insertErr } = await supabase
        .from('bookings')
        .insert([
          {
            treatment_id: treatmentId,
            client_name: clientName,
            client_email: clientEmail,
            client_phone: clientPhone,
            start_time: startTime,
            end_time: endTime,
            notes,
            status: 'confirmed',
            deposit_paid: depositPaid,
            balance_due: balanceDue,
            stripe_session_id: session.id,
            stripe_payment_intent_id:
              typeof session.payment_intent === 'string' ? session.payment_intent : null,
            voucher_code: voucherCode,
            voucher_amount_applied: voucherApplied,
            receipt_ref: receiptRef,
            marketing_opt_in: marketingOptIn,
            marketing_opt_in_at: marketingOptIn ? new Date().toISOString() : null,
          },
        ])
        .select('id')
        .single();

      if (insertErr) throw insertErr;

      const formattedTreatmentDate = startTime
        ? `${formatUkDate(startTime)} at ${formatUkTime(startTime)}`
        : 'To be confirmed';

      await supabase.from('sent_receipts').insert([
        {
          booking_id: insertedBooking.id,
          receipt_ref: receiptRef,
          trader_name: 'Charlotte Dawson trading as Calm Drift Sanctuary',
          client_name: clientName,
          client_email: clientEmail,
          treatment_title: treatmentTitle,
          treatment_date: formattedTreatmentDate,
          treatment_price: treatmentPrice,
          deposit_paid: depositPaid,
          voucher_deduction: voucherApplied,
          balance_due: balanceDue,
          amount_paid: depositPaid,
          payment_method: 'Stripe Checkout (Online Deposit)',
          payment_date: paymentDateIso,
          treatment_details: `Sole trader receipt (non-VAT registered). Treatment: £${treatmentPrice.toFixed(
            2
          )}, Deposit paid: £${depositPaid.toFixed(2)}, Voucher deduction: £${voucherApplied.toFixed(
            2
          )}, Remaining balance due: £${balanceDue.toFixed(2)}.`,
        },
      ]);

      if (resend && clientEmail) {
        await resend.emails.send({
          from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
          to: [clientEmail],
          subject: `Booking Confirmation & Receipt (${receiptRef}) — Calm Drift Sanctuary`,
          html: `
            <div style="font-family:sans-serif; color:#2C332B; padding:30px; background:#FAF9F6; border-radius:16px; max-width:650px; margin:0 auto; line-height:1.6;">
              <div style="text-align:center; border-bottom:1px solid #E5E7EB; padding-bottom:18px; margin-bottom:20px;">
                <h1 style="font-family:serif; color:#693F00; margin:0 0 6px 0; font-size:24px;">calm drift sanctuary</h1>
                <p style="font-size:12px; color:#4B5563; margin:0;">
                  <strong>Charlotte Dawson trading as Calm Drift Sanctuary</strong><br>
                  Talke, Stoke-on-Trent, Staffordshire · Non-VAT registered sole trader<br>
                  Email: calmdriftsanctuary@gmail.com · Web: calmdriftsanctuary.co.uk
                </p>
              </div>

              <h2 style="color:#693F00; font-size:18px; margin-top:0;">Booking Confirmation &amp; Payment Receipt</h2>
              <p>Dear ${clientName},</p>
              <p>Thank you for booking with Calm Drift Sanctuary. Your appointment is confirmed and your payment receipt details are set out below.</p>

              <div style="background:#FFFFFF; border:1px solid #E5E7EB; padding:20px; border-radius:12px; margin:20px 0; font-size:13px;">
                <p style="margin:6px 0;"><strong>Receipt Reference:</strong> ${receiptRef}</p>
                <p style="margin:6px 0;"><strong>Payment Date:</strong> ${formattedPaymentDate}</p>
                <p style="margin:6px 0;"><strong>Treatment Date:</strong> ${formattedTreatmentDate}</p>
                <p style="margin:6px 0;"><strong>Treatment:</strong> ${treatmentTitle}</p>
                <p style="margin:6px 0;"><strong>Itemised Treatment Price:</strong> £${treatmentPrice.toFixed(2)}</p>
                <p style="margin:6px 0;"><strong>Deposit Paid Online:</strong> £${depositPaid.toFixed(2)}</p>
                ${
                  voucherCode
                    ? `<p style="margin:6px 0;"><strong>Gift Voucher Deduction (${voucherCode}):</strong> -£${voucherApplied.toFixed(2)}</p>`
                    : ''
                }
                <p style="margin:8px 0 0 0; padding-top:8px; border-top:1px solid #F3F4F6; font-size:14px;">
                  <strong>Remaining Balance Due at Appointment:</strong> £${balanceDue.toFixed(2)}
                </p>
              </div>

              <p style="font-size:12px; color:#4B5563; background:#FFFFFF; border:1px solid #E5E7EB; padding:14px; border-radius:12px;">
                <strong>Non-Refundable Deposit &amp; Sole Trader Notice:</strong> Online booking deposits are non-refundable. Any remaining balance is payable at your appointment (including via contactless / Tap to Pay). Charlotte Dawson trades as Calm Drift Sanctuary as a UK sole trader and is not VAT registered; no VAT is charged or included.
              </p>

              <p style="font-size:12px; color:#6B7280; margin-top:24px; border-top:1px solid #E5E7EB; padding-top:14px;">
                Warm regards,<br>
                Charlotte Dawson trading as Calm Drift Sanctuary · Talke, Stoke-on-Trent
              </p>
            </div>
          `,
        });
      }

      return NextResponse.json({ received: true, bookingId: insertedBooking.id, receiptRef });
    }

    // ----------------------------------------------------------------------
    // 2. V2 GIFT VOUCHER PURCHASE COMPLETED
    // ----------------------------------------------------------------------
    if (metadata.v2_flow === 'gift_voucher') {
      const voucherId = metadata.gift_voucher_id;
      const voucherCode = metadata.voucher_code;

      const { data: voucher, error: vErr } = await supabase
        .from('gift_vouchers')
        .select('*')
        .eq('id', voucherId)
        .single();

      if (vErr || !voucher) {
        return NextResponse.json({ received: true, missingVoucher: true });
      }

      if (voucher.status !== 'pending') {
        return NextResponse.json({ received: true, alreadyActive: true });
      }

      await supabase
        .from('gift_vouchers')
        .update({
          status: 'active',
          stripe_session_id: session.id,
          stripe_payment_intent_id:
            typeof session.payment_intent === 'string' ? session.payment_intent : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', voucher.id);

      const voucherAmount = Number(voucher.initial_value);
      const formattedExpiryDate = formatUkDate(voucher.expires_at);
      const formattedCoolingOffDate = formatUkDate(voucher.cooling_off_expires_at);

      await supabase.from('sent_receipts').insert([
        {
          receipt_ref: receiptRef,
          trader_name: 'Charlotte Dawson trading as Calm Drift Sanctuary',
          client_name: voucher.purchaser_name,
          client_email: voucher.purchaser_email,
          treatment_title: `Gift Voucher (${voucher.code}) for ${voucher.recipient_name}`,
          treatment_date: `Valid until ${formattedExpiryDate}`,
          treatment_price: voucherAmount,
          deposit_paid: voucherAmount,
          voucher_deduction: 0,
          balance_due: 0,
          amount_paid: voucherAmount,
          payment_method: 'Stripe Checkout (Gift Voucher)',
          payment_date: paymentDateIso,
          treatment_details: `Sole trader receipt (non-VAT registered). Gift Voucher Code: ${voucher.code}. Expires: ${formattedExpiryDate}.`,
        },
      ]);

      if (resend && voucher.purchaser_email) {
        await resend.emails.send({
          from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
          to: [voucher.purchaser_email],
          subject: `Your Gift Voucher (${voucher.code}) & Receipt (${receiptRef}) — Calm Drift Sanctuary`,
          html: `
            <div style="font-family:sans-serif; color:#2C332B; padding:30px; background:#FAF9F6; border-radius:16px; max-width:650px; margin:0 auto; line-height:1.6;">
              <div style="text-align:center; border-bottom:1px solid #E5E7EB; padding-bottom:18px; margin-bottom:20px;">
                <h1 style="font-family:serif; color:#693F00; margin:0 0 6px 0; font-size:24px;">calm drift sanctuary</h1>
                <p style="font-size:12px; color:#4B5563; margin:0;">
                  <strong>Charlotte Dawson trading as Calm Drift Sanctuary</strong><br>
                  Talke, Stoke-on-Trent, Staffordshire · Non-VAT registered sole trader<br>
                  Email: calmdriftsanctuary@gmail.com · Web: calmdriftsanctuary.co.uk
                </p>
              </div>

              <h2 style="color:#693F00; font-size:18px; margin-top:0;">Gift Voucher &amp; Payment Receipt</h2>
              <p>Dear ${voucher.purchaser_name},</p>
              <p>Thank you for purchasing a Calm Drift Sanctuary gift voucher for <strong>${voucher.recipient_name}</strong>.</p>

              <div style="background:#FFFFFF; border:1px solid #E5E7EB; padding:20px; border-radius:12px; margin:20px 0; font-size:13px;">
                <p style="margin:6px 0;"><strong>Voucher Code:</strong> <span style="color:#693F00; font-weight:bold;">${voucher.code}</span></p>
                <p style="margin:6px 0;"><strong>Receipt Reference:</strong> ${receiptRef}</p>
                <p style="margin:6px 0;"><strong>Payment Date:</strong> ${formattedPaymentDate}</p>
                <p style="margin:6px 0;"><strong>Recipient:</strong> ${voucher.recipient_name}</p>
                <p style="margin:6px 0;"><strong>Initial Voucher Value:</strong> £${voucherAmount.toFixed(2)}</p>
                <p style="margin:6px 0;"><strong>Expiry Date (12 Months):</strong> ${formattedExpiryDate}</p>
                ${
                  voucher.personal_message
                    ? `<p style="margin:8px 0 0 0; font-style:italic;">“${voucher.personal_message}”</p>`
                    : ''
                }
              </div>

              <div style="background:#FFFFFF; border:1px solid #E5E7EB; padding:16px; border-radius:12px; font-size:12px; color:#4B5563;">
                <p style="margin:0 0 8px 0;"><strong>Expiry &amp; Redemption Terms:</strong> This voucher is valid for 12 months from purchase and expires on <strong>${formattedExpiryDate}</strong>. Vouchers are non-refundable, have no cash alternative, and cannot be exchanged for cash.</p>
                <p style="margin:0;"><strong>14-Day Unused Cooling-Off Notice:</strong> Under UK consumer regulations, unused online gift vouchers carry a 14-day cooling-off period ending on <strong>${formattedCoolingOffDate}</strong>, provided the voucher has not been redeemed or partially used.</p>
              </div>

              <p style="font-size:12px; color:#6B7280; margin-top:24px; border-top:1px solid #E5E7EB; padding-top:14px;">
                Warm regards,<br>
                Charlotte Dawson trading as Calm Drift Sanctuary · Talke, Stoke-on-Trent
              </p>
            </div>
          `,
        });
      }

      return NextResponse.json({ received: true, voucherCode, receiptRef });
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error('v2 Stripe webhook error:', err);
    return NextResponse.json(
      { error: err.message || 'Webhook processing error.' },
      { status: 500 }
    );
  }
}
