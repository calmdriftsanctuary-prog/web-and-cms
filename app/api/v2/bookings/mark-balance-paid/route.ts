import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const bookingId = String(body.bookingId || '').trim();
    const paymentMethod =
      typeof body.paymentMethod === 'string' && body.paymentMethod.trim()
        ? body.paymentMethod.trim()
        : 'stripe_tap_to_pay';

    if (!bookingId) {
      return NextResponse.json(
        { error: 'bookingId is required.' },
        { status: 400 }
      );
    }

    // 1. Verify the booking exists
    const { data: existing, error: fetchErr } = await supabase
      .from('bookings')
      .select('id, client_name, balance_due, balance_paid_at, status')
      .eq('id', bookingId)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: 'Booking not found.' },
        { status: 404 }
      );
    }

    if (existing.balance_paid_at) {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        balance_due: 0,
        balance_paid_at: existing.balance_paid_at,
        balance_payment_method: paymentMethod,
      });
    }

    // 2. Mark remaining balance settled
    const paidAtIso = new Date().toISOString();

    const { data: updated, error: updateErr } = await supabase
      .from('bookings')
      .update({
        balance_due: 0,
        balance_paid_at: paidAtIso,
        balance_payment_method: paymentMethod,
      })
      .eq('id', bookingId)
      .select('id, balance_due, balance_paid_at, balance_payment_method')
      .single();

    if (updateErr) {
      throw updateErr;
    }

    return NextResponse.json({
      success: true,
      booking: updated,
      balance_due: 0,
      balance_paid_at: paidAtIso,
      balance_payment_method: paymentMethod,
    });
  } catch (err: any) {
    console.error('v2 mark-balance-paid POST error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to mark balance as paid.' },
      { status: 500 }
    );
  }
}
