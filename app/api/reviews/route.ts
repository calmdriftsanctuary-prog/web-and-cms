import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function GET() {
  try {
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ reviews });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const rawName = String(
      body.clientName ??
      body.client_name ??
      body.name ??
      body.full_name ??
      ''
    ).trim();

    const rawEmail = String(
      body.clientEmail ??
      body.client_email ??
      body.email ??
      ''
    ).trim().toLowerCase();

    const bookingId = body.bookingId ?? body.booking_id ?? null;
    const ratingNumber = Number(body.rating) || 5;
    const commentText = String(body.comment ?? '').trim();

    let resolvedName = rawName;
    let resolvedEmail = rawEmail;
    let matchedBookingSummary: string | null = null;

    if (bookingId) {
      const { data: bookingRow } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', bookingId)
        .single();

      if (bookingRow) {
        const bookingName = String(
          bookingRow.client_name ?? bookingRow.full_name ?? bookingRow.name ?? ''
        ).trim();
        const bookingEmail = String(
          bookingRow.client_email ?? bookingRow.email ?? ''
        ).trim().toLowerCase();

        if (!resolvedName && bookingName) resolvedName = bookingName;
        if (!resolvedEmail && bookingEmail) resolvedEmail = bookingEmail;

        const treatment = bookingRow.treatment_name || bookingRow.service_name || 'Treatment';
        const apptDate = bookingRow.appointment_date || bookingRow.booking_date || bookingRow.start_time || '';
        matchedBookingSummary = `${treatment}${apptDate ? ` (${apptDate})` : ''} [Booking #${bookingId}]`;
      }
    }

    if (!resolvedName && resolvedEmail) {
      const { data: priorConsult } = await supabase
        .from('consultations')
        .select('client_name, client_email')
        .ilike('client_email', resolvedEmail)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (priorConsult?.client_name) {
        resolvedName = String(priorConsult.client_name).trim();
      }
    }

    const displayClientName = resolvedName || 'Anonymous';

    const insertPayload: Record<string, any> = {
      client_name: displayClientName,
      rating: ratingNumber,
      comment: commentText,
      is_visible: false, // Default to hidden until approved in admin CMS
    };

    if (resolvedEmail) {
      insertPayload.reviewer_email = resolvedEmail;
    }
    if (bookingId) {
      insertPayload.booking_id = bookingId;
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert([insertPayload])
      .select()
      .single();

    if (error) {
      // Fallback if reviewer_email or booking_id columns do not exist yet
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('reviews')
        .insert([
          {
            client_name: displayClientName,
            rating: ratingNumber,
            comment: commentText,
            is_visible: false,
          },
        ])
        .select()
        .single();

      if (fallbackError) throw fallbackError;
      return NextResponse.json({ success: true, review: fallbackData });
    }

    // Send email notification to calmdriftsanctuary@gmail.com via Resend
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      try {
        const resendClient = new Resend(apiKey);
        await resendClient.emails.send({
          from: process.env.RESEND_FROM_EMAIL || 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
          to: ['calmdriftsanctuary@gmail.com'],
          replyTo: resolvedEmail || undefined,
          subject: `New Client Review Submitted (${ratingNumber} Stars) — ${displayClientName}`,
          html: `
            <div style="font-family:sans-serif; color:#2C332B; padding:30px; background:#FAF9F6; border-radius:16px; max-width:600px; margin:0 auto; line-height: 1.6;">
              <h2 style="color:#693F00; margin-top:0; text-transform:lowercase;">new client review received</h2>
              <p style="text-transform:lowercase;"><strong>rating:</strong> ${escapeHtml(ratingNumber)} / 5 stars</p>
              <p style="text-transform:lowercase;"><strong>client name:</strong> ${escapeHtml(displayClientName)}</p>
              <p style="text-transform:lowercase;"><strong>client email:</strong> ${escapeHtml(resolvedEmail || 'Not provided')}</p>
              ${matchedBookingSummary ? `<p style="text-transform:lowercase;"><strong>matched booking:</strong> ${escapeHtml(matchedBookingSummary)}</p>` : ''}
              <p style="text-transform:lowercase;"><strong>comment:</strong> "${escapeHtml(commentText)}"</p>
              <p style="font-size:12px; color:#6b7280; margin-top:30px; border-top:1px solid #E5E7EB; padding-top:15px; text-transform:lowercase;">log in to your admin portal to approve and display this review on your website.</p>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error('Failed to send review notification email:', emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      review: {
        ...data,
        reviewer_email: resolvedEmail || data.reviewer_email || null,
        booking_id: bookingId || data.booking_id || null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { id, is_visible } = await request.json();

    const { error } = await supabase
      .from('reviews')
      .update({ is_visible })
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
