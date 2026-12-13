import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseServiceKey);

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const CONSULTATION_ALERT_EMAIL = 'calmdriftsanctuary@gmail.com';
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://calmdriftsanctuary.co.uk';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTimeUk(value: unknown): string {
  if (!value) return 'Not specified';
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function sendConsultationNotification(params: {
  submissionId: string;
  bookingId: string | null;
  clientName: string | null;
  clientEmail: string | null;
  dateOfBirth: string | null;
  medicalConditions: string | null;
  allergies: string | null;
  pressurePreference: string | null;
  emergencyContact: string | null;
  medicalDisclaimerAccepted: boolean;
  responses: Record<string, unknown>;
  booking?: Record<string, any> | null;
}) {
  if (!resend || !process.env.RESEND_API_KEY) {
    console.warn('RESEND_API_KEY not configured; skipping consultation email notification.');
    return;
  }

  const resolvedName =
    params.clientName ||
    (params.booking?.client_name as string | undefined) ||
    (params.booking?.full_name as string | undefined) ||
    (params.booking?.name as string | undefined) ||
    'Client';

  const resolvedEmail =
    params.clientEmail ||
    (params.booking?.client_email as string | undefined) ||
    (params.booking?.email as string | undefined) ||
    'Not provided';

  const treatmentName =
    (params.booking?.treatment_name as string | undefined) ||
    (params.booking?.service_name as string | undefined) ||
    (params.booking?.treatment as string | undefined) ||
    (params.responses?.treatment as string | undefined) ||
    'Not linked';

  const appointmentDateRaw =
    params.booking?.appointment_date ||
    params.booking?.booking_date ||
    params.booking?.start_time ||
    params.booking?.date ||
    null;

  const appointmentTimeRaw =
    params.booking?.appointment_time ||
    params.booking?.booking_time ||
    params.booking?.time_slot ||
    null;

  const formattedAppointment = appointmentTimeRaw
    ? `${formatDateTimeUk(appointmentDateRaw).split(',')[0] ? formatDateTimeUk(appointmentDateRaw) : String(appointmentDateRaw)} (${String(appointmentTimeRaw)})`
    : formatDateTimeUk(appointmentDateRaw);

  const normalizedKeys = new Set([
    'Date of Birth',
    'date_of_birth',
    'Medical',
    'Medical Conditions',
    'medical_conditions',
    'medical',
    'Allergies',
    'Allergies',
    'allergies',
    'Pressure',
    'Pressure Preference',
    'pressure_preference',
    'pressure',
    'Emergency',
    'Emergency Contact',
    'emergency_contact',
    'emergency',
    'medical_disclaimer_accepted',
    'medicalDisclaimerAccepted',
    'Medical Disclaimer',
  ]);

  const extraEntries = Object.entries(params.responses || {}).filter(
    ([key, val]) => !normalizedKeys.has(key) && val !== null && val !== undefined && String(val).trim() !== ''
  );

  const extraRowsHtml = extraEntries
    .map(
      ([key, val]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;vertical-align:top;">${escapeHtml(key)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;vertical-align:top;">${escapeHtml(typeof val === 'object' ? JSON.stringify(val) : String(val))}</td>
        </tr>`
    )
    .join('');

  const adminUrl = `${SITE_URL.replace(/\/$/, '')}/admin`;

  const subject = `Consultation Completed: ${resolvedName}`;

  const textBody = [
    'A client has completed a consultation form for Calm Drift Sanctuary.',
    '',
    `Client Name: ${resolvedName}`,
    `Client Email: ${resolvedEmail}`,
    `Date of Birth: ${params.dateOfBirth || 'Not provided'}`,
    `Treatment: ${treatmentName}`,
    `Appointment: ${formattedAppointment}`,
    `Booking ID: ${params.bookingId || 'None'}`,
    `Consultation ID: ${params.submissionId}`,
    '',
    `Medical Conditions: ${params.medicalConditions || 'None reported'}`,
    `Allergies: ${params.allergies || 'None reported'}`,
    `Pressure Preference: ${params.pressurePreference || 'Not specified'}`,
    `Emergency Contact: ${params.emergencyContact || 'Not provided'}`,
    `Medical Disclaimer Accepted: ${params.medicalDisclaimerAccepted ? 'Yes' : 'No'}`,
    ...(extraEntries.length > 0
      ? [
          '',
          'Additional Responses:',
          ...extraEntries.map(([key, val]) => `- ${key}: ${typeof val === 'object' ? JSON.stringify(val) : String(val)}`),
        ]
      : []),
    '',
    `View in Admin: ${adminUrl}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;background:#faf8f5;color:#2c2925;padding:24px;border-radius:12px;border:1px solid #e6e0d6;">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#7a7165;">Calm Drift Sanctuary</p>
      <h1 style="margin:0 0 16px;font-size:22px;font-weight:600;color:#1f1c18;">Consultation Form Completed</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#4a453e;">
        <strong>${escapeHtml(resolvedName)}</strong> has submitted their pre-treatment consultation form. Please review any medical or allergy notes below before their session.
      </p>

      <table style="width:100%;border-collapse:collapse;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #ece8e1;font-size:14px;">
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;width:36%;">Client Name</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(resolvedName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Client Email</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(resolvedEmail)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Date of Birth</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(params.dateOfBirth || 'Not provided')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Treatment</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(treatmentName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Appointment</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(formattedAppointment)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Medical Conditions</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(params.medicalConditions || 'None reported')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Allergies</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(params.allergies || 'None reported')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Pressure Preference</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(params.pressurePreference || 'Not specified')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Emergency Contact</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${escapeHtml(params.emergencyContact || 'Not provided')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;font-weight:600;color:#2c2925;">Disclaimer Accepted</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ece8e1;color:#4a453e;">${params.medicalDisclaimerAccepted ? 'Yes' : 'No'}</td>
        </tr>
        ${extraRowsHtml}
      </table>

      <div style="margin-top:20px;">
        <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:10px 18px;background:#2c2925;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:500;">
          Open Admin Portal
        </a>
      </div>

      <p style="margin:18px 0 0;font-size:12px;color:#7a7165;">
        Submission ID: ${escapeHtml(params.submissionId)}${params.bookingId ? ` · Booking ID: ${escapeHtml(params.bookingId)}` : ''}
      </p>
    </div>
  `;

  const { error: sendError } = await resend.emails.send({
    from: FROM_EMAIL,
    to: CONSULTATION_ALERT_EMAIL,
    replyTo: params.clientEmail && params.clientEmail !== 'Not provided' ? params.clientEmail : undefined,
    subject,
    text: textBody,
    html: htmlBody,
  });

  if (sendError) {
    console.error('Failed to send consultation notification email:', sendError);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      bookingId,
      clientName,
      clientEmail,
      dateOfBirth,
      medicalConditions,
      allergies,
      pressurePreference,
      emergencyContact,
      medicalDisclaimerAccepted,
      responses,
    } = body;

    // Extract values flexibly from direct body properties or responses dictionary
    const finalDob = dateOfBirth || responses?.['Date of Birth'] || responses?.date_of_birth || null;
    const finalMedical =
      medicalConditions ||
      responses?.Medical ||
      responses?.['Medical Conditions'] ||
      responses?.medical_conditions ||
      responses?.medical ||
      null;
    const finalAllergies = allergies || responses?.Allergies || responses?.['Allergies'] || responses?.allergies || null;
    const finalPressure =
      pressurePreference ||
      responses?.Pressure ||
      responses?.['Pressure Preference'] ||
      responses?.pressure_preference ||
      responses?.pressure ||
      null;
    const finalEmergency =
      emergencyContact ||
      responses?.Emergency ||
      responses?.['Emergency Contact'] ||
      responses?.emergency_contact ||
      responses?.emergency ||
      null;

    const finalDisclaimer =
      medicalDisclaimerAccepted !== undefined
        ? Boolean(medicalDisclaimerAccepted)
        : Boolean(responses?.medicalDisclaimerAccepted || responses?.['Medical Disclaimer'] || false);

    const formattedResponses = {
      ...(responses || {}),
      'Date of Birth': finalDob,
      date_of_birth: finalDob,
      Medical: finalMedical,
      'Medical Conditions': finalMedical,
      medical_conditions: finalMedical,
      Allergies: finalAllergies,
      allergies: finalAllergies,
      Pressure: finalPressure,
      'Pressure Preference': finalPressure,
      pressure_preference: finalPressure,
      Emergency: finalEmergency,
      'Emergency Contact': finalEmergency,
      emergency_contact: finalEmergency,
      medical_disclaimer_accepted: finalDisclaimer,
    };

    let linkedBooking: Record<string, any> | null = null;

    if (bookingId) {
      const { data: bookingRow } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', bookingId)
        .single();

      if (bookingRow) {
        linkedBooking = bookingRow;
      }

      const { error: updateError } = await supabase
        .from('bookings')
        .update({
          date_of_birth: finalDob,
        })
        .eq('id', bookingId);

      if (updateError) {
        console.error('Failed to update booking date of birth:', updateError);
      }
    }

    // Insert into the consultations table with the disclaimer column populated
    const { data, error } = await supabase
      .from('consultations')
      .insert([
        {
          booking_id: bookingId || null,
          client_name: clientName || linkedBooking?.client_name || linkedBooking?.full_name || linkedBooking?.name || null,
          client_email: clientEmail || linkedBooking?.client_email || linkedBooking?.email || null,
          date_of_birth: finalDob,
          medical_conditions: finalMedical,
          allergies: finalAllergies,
          pressure_preference: finalPressure,
          emergency_contact: finalEmergency,
          medical_disclaimer_accepted: finalDisclaimer,
          responses: formattedResponses,
        },
      ])
      .select()
      .single();

    if (error) {
      console.error('Supabase error inserting consultation:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await sendConsultationNotification({
      submissionId: String(data.id),
      bookingId: bookingId || null,
      clientName: data.client_name,
      clientEmail: data.client_email,
      dateOfBirth: finalDob,
      medicalConditions: finalMedical,
      allergies: finalAllergies,
      pressurePreference: finalPressure,
      emergencyContact: finalEmergency,
      medicalDisclaimerAccepted: finalDisclaimer,
      responses: formattedResponses,
      booking: linkedBooking,
    });

    return NextResponse.json({ success: true, submission: data });
  } catch (err: any) {
    console.error('Server error processing consultation submission:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    const { data: bookingData, error: bookingError } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', id)
      .single();

    if (!bookingError && bookingData) {
      const { data: qData } = await supabase
        .from('consultation_questions')
        .select('*');

      return NextResponse.json({
        consultation: {
          id: id,
          title: 'Client Consultation Form',
          description: 'Please complete your pre-treatment consultation details below.',
          consultation_questions: qData || [],
        },
        booking: bookingData,
      });
    }

    const { data, error } = await supabase
      .from('consultations')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: 'Consultation form not found' }, { status: 404 });
    }

    return NextResponse.json({ consultation: data });
  } catch (err: any) {
    console.error('Server error fetching consultation form:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
