import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeSecretKey
  ? new Stripe(stripeSecretKey, { apiVersion: '2024-06-20' as Stripe.LatestApiVersion })
  : null;

const FIXED_DEPOSIT_GBP = 10;

function generateVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomPart = '';
  for (let i = 0; i < 6; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CDS-VCH-${randomPart}`;
}

export async function POST(request: NextRequest) {
  try {
    if (!stripe) {
      return NextResponse.json(
        { error: 'Stripe is not configured yet (missing STRIPE_SECRET_KEY).' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const mode = body.mode === 'voucher' ? 'voucher' : 'booking';
    const origin =
      request.headers.get('origin') ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://calmdriftsanctuary.co.uk';

    // ------------------------------------------------------------------------
    // MODE A: GIFT VOUCHER PURCHASE (/vouchers)
    // ------------------------------------------------------------------------
    if (mode === 'voucher') {
      const voucherType = body.voucherType === 'treatment' ? 'treatment' : 'monetary';
      const treatmentId = typeof body.treatmentId === 'string' && body.treatmentId.trim()
        ? body.treatmentId.trim()
        : null;
      const purchaserName = String(body.purchaserName || '').trim();
      const purchaserEmail = String(body.purchaserEmail || '').trim().toLowerCase();
      const recipientName = String(body.recipientName || '').trim();
      const recipientEmail =
        typeof body.recipientEmail === 'string' && body.recipientEmail.trim()
          ? body.recipientEmail.trim().toLowerCase()
          : null;
      const personalMessage =
        typeof body.personalMessage === 'string' && body.personalMessage.trim()
          ? body.personalMessage.trim()
          : null;

      if (!purchaserName || !purchaserEmail || !recipientName) {
        return NextResponse.json(
          { error: 'Purchaser name, purchaser email, and recipient name are required.' },
          { status: 400 }
        );
      }

      let voucherValueGbp = Number(body.amountGbp);
      let voucherLabel = `Calm Drift Sanctuary Gift Voucher (£${voucherValueGbp.toFixed(2)})`;

      if (voucherType === 'treatment') {
        if (!treatmentId) {
          return NextResponse.json(
            { error: 'Please select a treatment for a treatment voucher.' },
            { status: 400 }
          );
        }
        const { data: treatment, error: tErr } = await supabase
          .from('treatments')
          .select('id, title, price_gbp')
          .eq('id', treatmentId)
          .single();

        if (tErr || !treatment) {
          return NextResponse.json({ error: 'Selected treatment not found.' }, { status: 404 });
        }

        voucherValueGbp = Number(treatment.price_gbp);
        voucherLabel = `Gift Voucher — ${treatment.title} (£${voucherValueGbp.toFixed(2)})`;
      }

      if (!Number.isFinite(voucherValueGbp) || voucherValueGbp < 10) {
        return NextResponse.json(
          { error: 'Voucher value must be at least £10.00.' },
          { status: 400 }
        );
      }

      const now = new Date();
      const expiresAt = new Date(now);
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      const coolingOffExpiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

      let voucherCode = generateVoucherCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data: existing } = await supabase
          .from('gift_vouchers')
          .select('id')
          .eq('code', voucherCode)
          .maybeSingle();
        if (!existing) break;
        voucherCode = generateVoucherCode();
      }

      const { data: createdVoucher, error: insertVoucherErr } = await supabase
        .from('gift_vouchers')
        .insert([
          {
            code: voucherCode,
            voucher_type: voucherType,
            treatment_id: voucherType === 'treatment' ? treatmentId : null,
            initial_value: voucherValueGbp,
            remaining_balance: voucherValueGbp,
            purchaser_name: purchaserName,
            purchaser_email: purchaserEmail,
            recipient_name: recipientName,
            recipient_email: recipientEmail,
            personal_message: personalMessage,
            purchased_at: now.toISOString(),
            cooling_off_expires_at: coolingOffExpiresAt.toISOString(),
            expires_at: expiresAt.toISOString(),
            status: 'pending',
          },
        ])
        .select('id, code, initial_value, expires_at')
        .single();

      if (insertVoucherErr) throw insertVoucherErr;

      const amountInPence = Math.round(voucherValueGbp * 100);

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: purchaserEmail,
        success_url: `${origin}/v2/vouchers?status=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/v2/vouchers?status=cancelled`,
        metadata: {
          v2_flow: 'gift_voucher',
          gift_voucher_id: createdVoucher.id,
          voucher_code: createdVoucher.code,
          purchaser_name: purchaserName,
          purchaser_email: purchaserEmail,
          recipient_name: recipientName,
          recipient_email: recipientEmail || '',
          personal_message: personalMessage || '',
          expires_at: expiresAt.toISOString(),
        },
        line_items: [
          {
            price_data: {
              currency: 'gbp',
              unit_amount: amountInPence,
              product_data: {
                name: voucherLabel,
                description: `Valid for 12 months until ${expiresAt.toLocaleDateString('en-GB')}. Non-refundable, no cash alternative; 14-day unused cooling-off notice applies.`,
              },
            },
            quantity: 1,
          },
        ],
      });

      await supabase
        .from('gift_vouchers')
        .update({ stripe_session_id: session.id })
        .eq('id', createdVoucher.id);

      return NextResponse.json({
        checkoutUrl: session.url,
        voucherCode: createdVoucher.code,
      });
    }

    // ------------------------------------------------------------------------
    // MODE B: V2 TREATMENT BOOKING (£10 DEPOSIT + VOUCHER REDEMPTION)
    // ------------------------------------------------------------------------
    const treatmentId = String(body.treatmentId || '').trim();
    const startTime = String(body.startTime || '').trim();
    const endTime = String(body.endTime || '').trim();
    const clientName = String(body.clientName || '').trim();
    const clientEmail = String(body.clientEmail || '').trim().toLowerCase();
    const clientPhone = String(body.clientPhone || '').trim();
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;
    const marketingOptIn = Boolean(body.marketingOptIn);
    const rawVoucherCode =
      typeof body.voucherCode === 'string' && body.voucherCode.trim()
        ? body.voucherCode.trim().toUpperCase()
        : null;

    if (!treatmentId || !startTime || !endTime || !clientName || !clientEmail || !clientPhone) {
      return NextResponse.json(
        { error: 'Please complete all required booking and contact details.' },
        { status: 400 }
      );
    }

    const { data: treatment, error: treatmentErr } = await supabase
      .from('treatments')
      .select('id, title, duration_minutes, price_gbp')
      .eq('id', treatmentId)
      .single();

    if (treatmentErr || !treatment) {
      return NextResponse.json({ error: 'Treatment not found.' }, { status: 404 });
    }

    const totalTreatmentPrice = Number(treatment.price_gbp);
    let depositRequired = Math.min(FIXED_DEPOSIT_GBP, totalTreatmentPrice);
    let voucherAppliedAmount = 0;
    let appliedVoucherId: string | null = null;

    if (rawVoucherCode) {
      const { data: voucher, error: vErr } = await supabase
        .from('gift_vouchers')
        .select('*')
        .eq('code', rawVoucherCode)
        .maybeSingle();

      if (vErr) throw vErr;

      if (!voucher) {
        return NextResponse.json({ error: 'Voucher code not found.' }, { status: 400 });
      }

      if (voucher.status === 'cancelled' || voucher.status === 'redeemed' || voucher.status === 'expired') {
        return NextResponse.json(
          { error: `This voucher is currently ${voucher.status} and cannot be redeemed.` },
          { status: 400 }
        );
      }

      if (new Date(voucher.expires_at).getTime() < Date.now()) {
        return NextResponse.json(
          { error: 'This gift voucher has expired (12-month validity period ended).' },
          { status: 400 }
        );
      }

      const availableBalance = Number(voucher.remaining_balance || 0);
      if (availableBalance <= 0) {
        return NextResponse.json(
          { error: 'This gift voucher has £0.00 remaining balance.' },
          { status: 400 }
        );
      }

      // Voucher can cover the £10 online deposit and/or reduce total balance due
      voucherAppliedAmount = Math.min(availableBalance, totalTreatmentPrice);
      depositRequired = Math.max(0, Number((FIXED_DEPOSIT_GBP - voucherAppliedAmount).toFixed(2)));
      appliedVoucherId = voucher.id;
    }

    const remainingBalanceDue = Math.max(
      0,
      Number((totalTreatmentPrice - depositRequired - voucherAppliedAmount).toFixed(2))
    );

    // If voucher covers the full £10 deposit, confirm booking directly without Stripe card charge
    if (depositRequired <= 0 && appliedVoucherId) {
      const { data: voucherRow } = await supabase
        .from('gift_vouchers')
        .select('id, remaining_balance')
        .eq('id', appliedVoucherId)
        .single();

      const newBalance = Math.max(
        0,
        Number(((Number(voucherRow?.remaining_balance) || 0) - voucherAppliedAmount).toFixed(2))
      );

      await supabase
        .from('gift_vouchers')
        .update({
          remaining_balance: newBalance,
          status: newBalance <= 0 ? 'redeemed' : 'partially_redeemed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', appliedVoucherId);

      const { data: bookingRow, error: bookingErr } = await supabase
        .from('bookings')
        .insert([
          {
            treatment_id: treatment.id,
            client_name: clientName,
            client_email: clientEmail,
            client_phone: clientPhone,
            start_time: startTime,
            end_time: endTime,
            notes,
            status: 'confirmed',
            deposit_paid: 0,
            balance_due: remainingBalanceDue,
            voucher_code: rawVoucherCode,
            voucher_amount_applied: voucherAppliedAmount,
            marketing_opt_in: marketingOptIn,
            marketing_opt_in_at: marketingOptIn ? new Date().toISOString() : null,
          },
        ])
        .select('id')
        .single();

      if (bookingErr) throw bookingErr;

      return NextResponse.json({
        confirmedDirectly: true,
        bookingId: bookingRow.id,
        voucherCode: rawVoucherCode,
        voucherAmountApplied: voucherAppliedAmount,
        balanceDue: remainingBalanceDue,
        redirectUrl: `${origin}/v2/book?status=success&booking_id=${bookingRow.id}`,
      });
    }

    const depositPence = Math.round(depositRequired * 100);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: clientEmail,
      success_url: `${origin}/v2/book?status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/v2/book?status=cancelled`,
      metadata: {
        v2_flow: 'booking_deposit',
        treatment_id: treatment.id,
        treatment_title: treatment.title,
        treatment_price_gbp: String(totalTreatmentPrice),
        deposit_paid_gbp: String(depositRequired),
        voucher_code: rawVoucherCode || '',
        voucher_id: appliedVoucherId || '',
        voucher_amount_applied_gbp: String(voucherAppliedAmount),
        balance_due_gbp: String(remainingBalanceDue),
        client_name: clientName,
        client_email: clientEmail,
        client_phone: clientPhone,
        start_time: startTime,
        end_time: endTime,
        notes: notes || '',
        marketing_opt_in: marketingOptIn ? 'true' : 'false',
      },
      line_items: [
        {
          price_data: {
            currency: 'gbp',
            unit_amount: depositPence,
            product_data: {
              name: `£${depositRequired.toFixed(2)} Non-Refundable Booking Deposit — ${treatment.title}`,
              description: `Remaining balance of £${remainingBalanceDue.toFixed(2)} payable at appointment (Tap to Pay). Non-refundable deposit.`,
            },
          },
          quantity: 1,
        },
      ],
    });

    return NextResponse.json({
      checkoutUrl: session.url,
      sessionId: session.id,
    });
  } catch (err: any) {
    console.error('v2 checkout POST error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to create checkout session.' },
      { status: 500 }
    );
  }
}
