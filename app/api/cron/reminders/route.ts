import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const resend = new Resend(process.env.RESEND_API_KEY);

function getUKTomorrowRange(): { startISO: string; endISO: string } {
  const now = new Date();
  const ukDateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(ukDateParts.find((p) => p.type === 'year')?.value);
  const month = Number(ukDateParts.find((p) => p.type === 'month')?.value);
  const day = Number(ukDateParts.find((p) => p.type === 'day')?.value);

  // Build tomorrow's calendar date in UK local terms, accounting for GMT/BST offset
  const baseUtc = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));
  const tzOffsetStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(baseUtc)
    .find((p) => p.type === 'timeZoneName')?.value; // e.g. "GMT" or "GMT+1"

  const offsetHours = tzOffsetStr === 'GMT+1' ? 1 : 0;

  const start = new Date(Date.UTC(year, month - 1, day + 1, 0 - offsetHours, 0, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, day + 1, 23 - offsetHours, 59, 59, 999));

  return { startISO: start.toISOString(), endISO: end.toISOString() };
}

function formatUKTime(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('en-GB', {
    timeZone: 'Europe/London',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatUKDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: template } = await supabase
      .from('site_templates')
      .select('*')
      .eq('key', 'reminder')
      .maybeSingle();

    const { startISO, endISO } = getUKTomorrowRange();

    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('*, treatments(title, duration_minutes, price_gbp)')
      .eq('reminder_sent', false)
      .eq('status', 'confirmed')
      .gte('start_time', startISO)
      .lte('start_time', endISO);

    if (error) throw error;

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://calmdriftsanctuary.co.uk';
    let remindersSent = 0;
    const errors: string[] = [];

    for (const b of bookings || []) {
      const cleanEmail = (b.client_email || '').trim();
      if (!cleanEmail || cleanEmail.toLowerCase() === 'awaiting completion') continue;

      const appointmentTime = formatUKTime(b.start_time);
      const fullDateTime = formatUKDateTime(b.start_time);
      const treatmentTitle = b.treatments?.title || 'Treatment';
      const duration = b.treatments?.duration_minutes ? `${b.treatments.duration_minutes} mins` : '';
      const effectivePrice =
        b.price_override !== null && b.price_override !== undefined
          ? Number(b.price_override)
          : b.treatments?.price_gbp || 0;

      const applyPlaceholders = (text: string) =>
        text
          .replace(/\{\{client_name\}\}|[Client Name]/g, b.client_name || 'Guest')
          .replace(/\{\{treatment_title\}\}|[Treatment Title]/g, treatmentTitle)
          .replace(/\{\{appointment_time\}\}/g, appointmentTime)
          .replace(/[Date & Time]/g, fullDateTime)
          .replace(/[Duration]/g, duration)
          .replace(/[Price]/g, `£${effectivePrice}`);

      const rawSubject =
        template?.subject ||
        template?.title ||
        'Reminder: Your Calm Drift Sanctuary Appointment Tomorrow';
      const rawContent =
        template?.content ||
        '<p>Hi {{client_name}},</p><p>This is a gentle reminder of your {{treatment_title}} appointment tomorrow at {{appointment_time}}.</p><p>We look forward to welcoming you.</p>';

      const subject = applyPlaceholders(rawSubject);
      const htmlContent = applyPlaceholders(rawContent).replace(/\n/g, '<br />');
      const buttonText = (template?.button_text || '').trim();
      const buttonUrl = (template?.button_url || '').trim() || `${baseUrl}/consultation?bookingId=${b.id}`;

      try {
        await resend.emails.send({
          from: 'Calm Drift Sanctuary <admin@calmdriftsanctuary.co.uk>',
          to: [cleanEmail],
          subject,
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #2C332B; background-color: #FAF9F6;">
              <div style="background-color: #ffffff; border: 1px solid #E5E7EB; border-radius: 16px; padding: 28px;">
                <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #693F00; margin: 0 0 12px;">Calm Drift Sanctuary</p>
                <div style="font-size: 14px; line-height: 1.6;">${htmlContent}</div>
                ${
                  buttonText
                    ? `<div style="margin-top: 24px;">
                        <a href="${buttonUrl}" style="display: inline-block; background-color: #693F00; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px; padding: 12px 24px; border-radius: 999px;">
                          ${buttonText}
                        </a>
                      </div>`
                    : ''
                }
              </div>
            </div>
          `,
        });

        await supabase.from('bookings').update({ reminder_sent: true }).eq('id', b.id);
        remindersSent++;
      } catch (sendErr: any) {
        errors.push(`${b.id}: ${sendErr.message}`);
      }
    }

    return NextResponse.json({
      success: true,
      remindersSent,
      checked: bookings?.length || 0,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
