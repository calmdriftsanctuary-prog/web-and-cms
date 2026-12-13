import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const resend = new Resend(process.env.RESEND_API_KEY);

function formatUKDateTime(dateString: string): string {
  const date = new Date(dateString);
  const formattedDate = date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/London'
  });
  const formattedTime = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/London'
  });
  return `${formattedDate} at ${formattedTime}`;
}

function getUKTimestampLabel(date = new Date()): string {
  const formattedDate = date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/London',
  });
  const formattedTime = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/London',
  });
  return `${formattedDate} · ${formattedTime} UK`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const includeBookings = searchParams.get('bookings');
    const statusFilter = searchParams.get('status');
    const searchQuery = searchParams.get('search');
    const includeTreatmentsOnly = searchParams.get('treatments');

    const [
      treatmentRes,
      pageContentRes,
      templatesRes,
      galleryRes,
      socialRes,
      popupRes,
      customFieldsRes,
      fieldConfigsRes
    ] = await Promise.all([
      supabase.from('treatments').select('*').order('price_gbp', { ascending: true }),
      supabase.from('page_content').select('*'),
      supabase.from('email_templates').select('*'),
      supabase.from('gallery_images').select('*').order('created_at', { ascending: false }),
      supabase.from('social_links').select('*').order('display_order', { ascending: true }),
      supabase.from('site_popup').select('*').single(),
      supabase.from('custom_fields').select('*'),
      supabase.from('field_configs').select('*')
    ]);

    if (treatmentRes.error) throw treatmentRes.error;

    if (includeTreatmentsOnly === 'true') {
      return NextResponse.json({ treatments: treatmentRes.data || [] });
    }

    let bookings = [];
    if (includeBookings === 'true' || includeBookings === '1') {
      let query = supabase
        .from('bookings')
        .select('*, treatments(title, price_gbp, duration_minutes), consultations(*)')
        .order('start_time', { ascending: false });

      if (statusFilter && statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data: bookingData, error: bookingError } = await query;
      if (bookingError) throw bookingError;

      const { data: linkData } = await supabase
        .from('custom_booking_links')
        .select('*')
        .eq('is_used', false);

      const treatmentsMap = new Map((treatmentRes.data || []).map((t: any) => [t.id, t]));

      // Extract existing confirmed booking signatures (name + ISO start time prefix) to prevent duplicates
      const confirmedSignatures = new Set(
        (bookingData || []).map((b: any) => `${(b.client_name || '').trim().toLowerCase()}_${(b.start_time || '').substring(0, 16)}`)
      );

      const seenLinkSignatures = new Set();
      const customLinkBookings = [];

      for (const link of (linkData || [])) {
        const targetTimeStr = (link.available_times && link.available_times.length > 0) ? link.available_times[0] : '10:00';

        let hours = 10;
        let minutes = 0;
        try {
          if (targetTimeStr.toLowerCase().includes('pm') || targetTimeStr.toLowerCase().includes('am')) {
            const [timePart, modifier] = targetTimeStr.split(' ');
            let [h, m] = timePart.split(':').map(Number);
            if (modifier.toUpperCase() === 'PM' && h < 12) h += 12;
            if (modifier.toUpperCase() === 'AM' && h === 12) h = 0;
            hours = h;
            minutes = m || 0;
          } else if (targetTimeStr.includes(':')) {
            const [h, m] = targetTimeStr.split(':').map(Number);
            hours = h || 10;
            minutes = m || 0;
          }
        } catch {
          hours = 10;
          minutes = 0;
        }

        const dateBase = link.target_date || new Date().toISOString().split('T')[0];
        const startDate = new Date(`${dateBase}T00:00:00Z`);
        startDate.setUTCHours(hours, minutes, 0, 0);

        const signature = `${(link.client_name || '').trim().toLowerCase()}_${startDate.toISOString().substring(0, 16)}`;

        // Skip if a confirmed booking already exists for this client/time, or if we already added this link
        if (confirmedSignatures.has(signature) || seenLinkSignatures.has(signature)) {
          continue;
        }

        seenLinkSignatures.add(signature);

        const matchedTreatment = treatmentsMap.get(link.treatment_id);
        const durationMins = link.bespoke_duration || matchedTreatment?.duration_minutes || 60;
        const endDate = new Date(startDate.getTime() + durationMins * 60000);

        customLinkBookings.push({
          id: `link-${link.id || link.token}`,
          client_name: link.client_name || 'Pending Link Client',
          client_email: link.client_email || 'Awaiting completion',
          client_phone: link.client_phone || '',
          start_time: startDate.toISOString(),
          end_time: endDate.toISOString(),
          status: 'pending_link',
          is_pending_link: true,
          notes: `Generated Link (Token: ${link.token})`,
          treatment_id: link.treatment_id,
          price_override: link.final_price ?? link.bespoke_price,
          override_reason: link.override_reason || (link.discount_amount ? `Discount applied: £${link.discount_amount}` : 'Generated Custom Link'),
          treatments: matchedTreatment || {
            title: link.bespoke_title || 'Custom Bespoke Package',
            duration_minutes: durationMins,
            price_gbp: link.final_price || 0
          },
          consultations: []
        });
      }

      const combinedBookings = [...(bookingData || []), ...customLinkBookings];

      bookings = combinedBookings.map((booking: any) => {
        if (booking.consultations && Array.isArray(booking.consultations)) {
          booking.consultations = booking.consultations.map((c: any) => {
            const resp = c.responses || {};
            return {
              ...c,
              medical_conditions: c.medical_conditions || resp.medical_conditions || resp.medicalConditions || resp['Medical Conditions / Injuries'] || resp['Medical Conditions'] || 'None',
              allergies: c.allergies || resp.allergies || resp.Allergies || 'None',
              pressure_preference: c.pressure_preference || resp.pressure_preference || resp.pressurePreference || resp['Massage Pressure Preference'] || resp['Pressure Preference'] || 'Standard',
              emergency_contact: c.emergency_contact || resp.emergency_contact || resp.emergencyContact || resp['Emergency Contact Details'] || resp['Emergency Contact'] || 'None',
            };
          });
        }
        return booking;
      });

      if (searchQuery) {
        const queryLower = searchQuery.toLowerCase();
        bookings = bookings.filter((b: any) =>
          b.client_name?.toLowerCase().includes(queryLower) ||
          b.client_email?.toLowerCase().includes(queryLower) ||
          b.client_phone?.toLowerCase().includes(queryLower)
        );
      }
    }

    return NextResponse.json({
      success: true,
      treatments: treatmentRes.data || [],
      bookings: bookings || [],
      pageContent: pageContentRes.data || [],
      templates: templatesRes.data || [],
      gallery: galleryRes.data || [],
      socialLinks: socialRes.data || [],
      popup: popupRes.data || null,
      customFields: customFieldsRes.data || [],
      fieldConfigs: fieldConfigsRes.data || [],
      count: bookings.length
    });
  } catch (error: any) {
    console.error('Admin Bookings GET Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to fetch admin data' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { type, id, status, treatment_id, start_time, end_time, notes, trigger_email, price_override, override_reason, send_email, target_date, final_price } = body;

    if (type === 'add_post_treatment_note') {
      const bookingId = id || body.booking_id;
      const rawNote = String(body.note ?? notes ?? '').trim();

      if (!bookingId) {
        return NextResponse.json({ error: 'Booking ID is required for post-treatment notes' }, { status: 400 });
      }
      if (!rawNote) {
        return NextResponse.json({ error: 'Post-treatment note cannot be empty' }, { status: 400 });
      }

      const { data: targetBooking, error: fetchBookingErr } = await supabase
        .from('bookings')
        .select('*, treatments(title)')
        .eq('id', bookingId)
        .single();

      if (fetchBookingErr || !targetBooking) {
        return NextResponse.json({ error: 'Booking record not found' }, { status: 404 });
      }

      const now = new Date();
      const recordedAt = now.toISOString();
      const ukTimestamp = getUKTimestampLabel(now);
      const treatmentLabel = targetBooking.treatments?.title || 'Treatment';

      const noteEntry = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        booking_id: targetBooking.id,
        treatment_title: treatmentLabel,
        note: rawNote,
        recorded_at: recordedAt,
        uk_timestamp: ukTimestamp,
      };

      const existingBookingNotes = Array.isArray(targetBooking.post_treatment_notes)
        ? targetBooking.post_treatment_notes
        : [];
      const updatedBookingNotes = [noteEntry, ...existingBookingNotes];

      // 1. Update the specific treatment/booking record
      const formattedLine = `[Post-Treatment · ${ukTimestamp} · ${treatmentLabel}] ${rawNote}`;
      const nextBookingNotesText = targetBooking.notes
        ? `${targetBooking.notes}\n${formattedLine}`
        : formattedLine;

      const { error: bookingUpdateErr } = await supabase
        .from('bookings')
        .update({
          post_treatment_notes: updatedBookingNotes,
          latest_treatment_note: formattedLine,
          notes: nextBookingNotesText,
        })
        .eq('id', targetBooking.id);

      if (bookingUpdateErr) {
        // Fallback if post_treatment_notes / latest_treatment_note columns do not exist yet
        const { error: fallbackErr } = await supabase
          .from('bookings')
          .update({ notes: nextBookingNotesText })
          .eq('id', targetBooking.id);
        if (fallbackErr) throw fallbackErr;
      }

      // 2. Sync to CRM client history across other bookings for the same client email/name
      const clientEmail = (targetBooking.client_email || '').trim().toLowerCase();
      const clientName = (targetBooking.client_name || '').trim();

      let relatedBookings: any[] = [];
      if (clientEmail && clientEmail !== 'awaiting completion') {
        const { data: byEmail } = await supabase
          .from('bookings')
          .select('id, post_treatment_notes, notes')
          .ilike('client_email', clientEmail)
          .neq('id', targetBooking.id);
        relatedBookings = byEmail || [];
      } else if (clientName) {
        const { data: byName } = await supabase
          .from('bookings')
          .select('id, post_treatment_notes, notes')
          .ilike('client_name', clientName)
          .neq('id', targetBooking.id);
        relatedBookings = byName || [];
      }

      for (const rel of relatedBookings) {
        const relNotesList = Array.isArray(rel.post_treatment_notes) ? rel.post_treatment_notes : [];
        const alreadyHasNote = relNotesList.some((n: any) => n?.id === noteEntry.id);
        if (alreadyHasNote) continue;

        const nextRelList = [noteEntry, ...relNotesList];
        const relFormattedLine = `[CRM Treatment Note · ${ukTimestamp} · ${treatmentLabel}] ${rawNote}`;
        const nextRelNotesText = rel.notes ? `${rel.notes}\n${relFormattedLine}` : relFormattedLine;

        const { error: relErr } = await supabase
          .from('bookings')
          .update({
            post_treatment_notes: nextRelList,
            latest_treatment_note: relFormattedLine,
            notes: nextRelNotesText,
          })
          .eq('id', rel.id);

        if (relErr) {
          await supabase
            .from('bookings')
            .update({ notes: nextRelNotesText })
            .eq('id', rel.id);
        }
      }

      return NextResponse.json({
        success: true,
        note: noteEntry,
        syncedBookingsCount: relatedBookings.length + 1,
        message: 'Post-treatment note saved to treatment and CRM record with UK timestamp',
      });
    }

    if (type === 'generate_link_booking') {
      const { treatment_id, start_time, client_name, client_email, client_phone, price_override, override_reason } = body;
      const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

      const { data: treatment } = await supabase.from('treatments').select('*').eq('id', treatment_id).single();
      const finalPrice = price_override !== undefined && price_override !== null && price_override !== '' ? Number(price_override) : (treatment?.price_gbp || 0);

      const datePart = start_time.split('T')[0];
      const timePart = start_time.split('T')[1]?.substring(0, 5) || '10:00';

      const { data: newLink, error: linkErr } = await supabase.from('custom_booking_links').insert([{
        token,
        client_name: client_name || 'Client',
        client_email: client_email || '',
        client_phone: client_phone || '',
        target_date: datePart,
        available_times: [timePart],
        treatment_id: treatment_id || null,
        final_price: finalPrice,
        price_override: finalPrice,
        override_reason: override_reason || 'Admin Link Generator',
        is_used: false
      }]).select().single();

      if (linkErr) throw linkErr;
      return NextResponse.json({ success: true, bookingId: newLink.id, token });
    }

    if (type === 'update_pending_link') {
      if (!id) {
        return NextResponse.json({ error: 'Pending link ID is required' }, { status: 400 });
      }

      const rawId = String(id).replace(/^link-/, '');
      const datePart = target_date || (typeof start_time === 'string' ? start_time.split('T')[0] : undefined);
      const timePart = typeof start_time === 'string' && start_time.includes('T')
        ? start_time.split('T')[1].substring(0, 5)
        : undefined;

      const linkUpdate: Record<string, any> = {};
      if (treatment_id !== undefined) linkUpdate.treatment_id = treatment_id || null;
      if (datePart) linkUpdate.target_date = datePart;
      if (timePart) linkUpdate.available_times = [timePart];
      if (final_price !== undefined && final_price !== null && !Number.isNaN(Number(final_price))) {
        linkUpdate.final_price = Number(final_price);
      }
      if (price_override !== undefined) {
        linkUpdate.price_override = price_override;
      }
      if (override_reason !== undefined) {
        linkUpdate.override_reason = override_reason;
      }

      const { data: updatedById, error: byIdErr } = await supabase
        .from('custom_booking_links')
        .update(linkUpdate)
        .eq('id', rawId)
        .select();

      if (byIdErr) throw byIdErr;

      if (!updatedById || updatedById.length === 0) {
        const { data: updatedByToken, error: byTokenErr } = await supabase
          .from('custom_booking_links')
          .update(linkUpdate)
          .eq('token', rawId)
          .select();

        if (byTokenErr) throw byTokenErr;
        if (!updatedByToken || updatedByToken.length === 0) {
          return NextResponse.json({ error: 'Pending link record not found' }, { status: 404 });
        }
      }

      return NextResponse.json({ success: true, message: 'Pending link updated successfully' });
    }

    if (type === 'delete_pending_link') {
      if (!id) {
        return NextResponse.json({ error: 'Pending link ID is required' }, { status: 400 });
      }

      const rawId = String(id).replace(/^link-/, '');
      const { data: deletedById, error: byIdErr } = await supabase
        .from('custom_booking_links')
        .delete()
        .eq('id', rawId)
        .select();

      if (byIdErr) throw byIdErr;

      if (!deletedById || deletedById.length === 0) {
        const { error: byTokenErr } = await supabase
          .from('custom_booking_links')
          .delete()
          .eq('token', rawId);

        if (byTokenErr) throw byTokenErr;
      }

      return NextResponse.json({ success: true, message: 'Pending link deleted successfully' });
    }

    if (type === 'page_content') {
      const { key, value } = body;
      const { error } = await supabase
        .from('page_content')
        .upsert({ key, value }, { onConflict: 'key' });

      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'template') {
      const { key, subject, content, button_text, button_url } = body;
      const finalButtonUrl = button_url && button_url.trim() !== '' ? button_url : 'https://calmdriftsanctuary.co.uk';

      const { error } = await supabase
        .from('email_templates')
        .upsert({
          key,
          subject,
          content,
          button_text: button_text || 'Complete Digital Consultation',
          button_url: finalButtonUrl
        }, { onConflict: 'key' });

      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'treatment' || (body.title && body.price_gbp !== undefined && !type)) {
      const treatmentData = {
        title: body.title,
        description: body.description,
        duration_minutes: body.duration_minutes,
        price_gbp: body.price_gbp,
      };

      if (body.id) {
        const { error } = await supabase.from('treatments').update(treatmentData).eq('id', body.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('treatments').insert([treatmentData]);
        if (error) throw error;
      }
      return NextResponse.json({ success: true });
    }

    if (type === 'update_client_profile') {
      const { old_email, old_name, new_name, new_email, new_phone } = body;
      let query = supabase
        .from('bookings')
        .update({ client_name: new_name, client_email: new_email, client_phone: new_phone })
        .eq('client_email', old_email);

      if (old_name) {
        query = query.ilike('client_name', old_name);
      }

      const { error } = await query;
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'merge_client_profiles') {
      const { source_email, source_name, target_email } = body;
      if (!source_email || !target_email) {
        return NextResponse.json({ error: 'Source and target emails are required' }, { status: 400 });
      }

      let query = supabase
        .from('bookings')
        .update({ client_email: target_email.toLowerCase().trim() })
        .eq('client_email', source_email.toLowerCase().trim());

      if (source_name) {
        query = query.ilike('client_name', source_name.trim());
      }

      const { error } = await query;
      if (error) throw error;

      return NextResponse.json({ success: true, message: 'Client profiles successfully merged' });
    }

    if (type === 'delete_client') {
      const { email } = body;
      if (!email) {
        return NextResponse.json({ error: 'Client email is required for deletion' }, { status: 400 });
      }

      const { error } = await supabase
        .from('bookings')
        .delete()
        .eq('client_email', email.toLowerCase().trim());

      if (error) throw error;
      return NextResponse.json({ success: true, message: 'Client record and associated bookings deleted successfully' });
    }

    if (type === 'delete_booking') {
      if (id && String(id).startsWith('link-')) {
        const actualLinkId = String(id).replace('link-', '');
        const { error } = await supabase.from('custom_booking_links').delete().eq('id', actualLinkId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('bookings').delete().eq('id', id);
        if (error) throw error;
      }
      return NextResponse.json({ success: true });
    }

    if (type === 'send_consultation_email') {
      const { email, name, bookingId } = body;
      const consultationUrl = bookingId ? `https://calmdriftsanctuary.co.uk/consultation/${bookingId}` : 'https://calmdriftsanctuary.co.uk/consultation';

      await resend.emails.send({
        from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
        to: [email],
        subject: 'Please Complete Your Calm Drift Sanctuary Consultation Form',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #2C332B;">
            <h2 style="color: #693F00;">Consultation Form Request</h2>
            <p>Dear ${name},</p>
            <p>As part of your preparation for your upcoming visit, please complete your intake consultation form.</p>
            <p>You can fill it out securely online prior to your arrival by clicking below:</p>
            <div style="margin: 15px 0; padding: 15px; background: #FAF9F6; border-radius: 8px; border: 1px solid #E5E7EB;">
              <p style="margin: 0; font-size: 13px;"><strong>Location / what3words:</strong> ///converged.archives.downturn</p>
            </div>
            <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #E5E7EB; text-align: center;">
              <table border="0" cellspacing="0" cellpadding="0" style="margin: 0 auto;">
                <tr>
                  <td align="center" bgcolor="#693F00" style="border-radius: 9999px;">
                    <a href="${consultationUrl}" target="_blank" style="font-size: 15px; font-family: sans-serif; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 9999px; border: 1px solid #693F00; display: inline-block; font-weight: 600; background-color: #693F00;">Complete Digital Consultation</a>
                  </td>
                </tr>
              </table>
            </div>
            <br/>
            <p>Warm regards,<br/><strong>Calm Drift Sanctuary Team</strong></p>
          </div>
        `,
      });
      return NextResponse.json({ success: true });
    }

    if (type === 'site_popup') {
      const { is_active, title, description, button_text, link_url } = body;
      const { error } = await supabase
        .from('site_popup')
        .upsert({ id: 1, is_active, title, description, button_text, link_url });

      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'gallery_image') {
      const { title, image_url } = body;
      const { error } = await supabase.from('gallery_images').insert([{ title, image_url }]);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'delete_gallery_image') {
      const { error } = await supabase.from('gallery_images').delete().eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'social_link') {
      const { platform, url, icon_url, is_active } = body;
      if (id) {
        const { error } = await supabase.from('social_links').update({ platform, url, icon_url, is_active }).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('social_links').insert([{ platform, url, icon_url, is_active }]);
        if (error) throw error;
      }
      return NextResponse.json({ success: true });
    }

    if (type === 'delete_social_link') {
      const { error } = await supabase.from('social_links').delete().eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'custom_field') {
      const { form_type, field_label, field_type, options, is_required } = body;
      const { error } = await supabase.from('custom_fields').insert([{ form_type, field_label, field_type, options, is_required }]);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'delete_custom_field') {
      const { error } = await supabase.from('custom_fields').delete().eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (type === 'field_config') {
      const { id: fieldId, form_type, field_name, field_label, is_required, is_active, display_order } = body;

      const cleanFieldName = field_name || 'custom_field';
      const cleanFormType = form_type || 'booking';

      const { data: existingByName } = await supabase
        .from('field_configs')
        .select('id')
        .eq('form_type', cleanFormType)
        .eq('field_name', cleanFieldName)
        .single();

      if (existingByName) {
        const { error } = await supabase.from('field_configs').update({
          field_label,
          is_required: Boolean(is_required),
          is_active: Boolean(is_active),
          ...(display_order !== undefined ? { display_order } : {})
        }).eq('id', existingByName.id);

        if (error) throw error;
      } else if (typeof fieldId === 'string' && !fieldId.startsWith('def-')) {
        const { error } = await supabase.from('field_configs').update({
          field_label,
          is_required: Boolean(is_required),
          is_active: Boolean(is_active),
          ...(display_order !== undefined ? { display_order } : {})
        }).eq('id', fieldId);

        if (error) throw error;
      } else {
        const { error: insertErr } = await supabase.from('field_configs').insert([{
          form_type: cleanFormType,
          field_name: cleanFieldName,
          field_label,
          is_required: Boolean(is_required),
          is_active: Boolean(is_active),
          display_order: display_order || 0
        }]);
        if (insertErr) throw insertErr;
      }

      return NextResponse.json({ success: true });
    }

    if (type === 'update_booking_status') {
      const { data: booking, error: fetchErr } = await supabase
        .from('bookings')
        .select('*, treatments(title, price_gbp, duration_minutes)')
        .eq('id', id)
        .single();

      if (fetchErr || !booking) {
        return NextResponse.json({ error: 'Booking record not found' }, { status: 404 });
      }

      const { error: updateErr } = await supabase
        .from('bookings')
        .update({ status })
        .eq('id', id);

      if (updateErr) throw updateErr;

      if (booking.client_email && send_email === true) {
        const startTimeFormatted = formatUKDateTime(booking.start_time);

        if (status === 'cancelled' || trigger_email === 'cancellation') {
          await resend.emails.send({
            from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
            to: [booking.client_email],
            subject: 'Appointment Cancelled - Calm Drift Sanctuary',
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #2C332B;">
                <h2 style="color: #991B1B;">Appointment Cancelled</h2>
                <p>Dear ${booking.client_name},</p>
                <p>We are writing to confirm that your appointment for <strong>${booking.treatments?.title || 'Treatment'}</strong> scheduled for ${startTimeFormatted} has been cancelled.</p>
                <p>If you have any questions or would like to arrange an alternative time, please visit our booking page.</p>
                <br/>
                <p>Warm regards,<br/><strong>Calm Drift Sanctuary Team</strong></p>
              </div>
            `,
          });
        } else if (status === 'confirmed' || trigger_email === 'confirmation') {
          const absoluteConsultationUrl = `https://calmdriftsanctuary.co.uk/consultation/${booking.id}`;

          const { data: dbTemplate } = await supabase
            .from('email_templates')
            .select('*')
            .eq('key', 'confirmation_email')
            .single();

          const clientName = booking.client_name || 'Client';
          const treatmentTitle = booking.treatments?.title || 'Treatment';
          const treatmentDuration = booking.treatments?.duration_minutes ? `${booking.treatments.duration_minutes} minutes` : '';
          const treatmentPrice = booking.treatments?.price_gbp !== undefined ? `£${booking.price_override ?? booking.treatments.price_gbp}` : '';

          let emailSubject = dbTemplate?.subject || 'Your [Treatment Title] at Calm Drift Sanctuary Confirmed';
          emailSubject = emailSubject
            .replace(/\[Client Name\]/g, clientName)
            .replace(/\[Treatment Title\]/g, treatmentTitle)
            .replace(/\[Date & Time\]/g, startTimeFormatted);

          let rawContent = dbTemplate?.content || `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #2C332B;">
              <h2 style="color: #693F00;">Appointment Confirmed</h2>
              <p>Dear [Client Name],</p>
              <p>Your appointment for <strong>[Treatment Title]</strong> on [Date & Time] has been officially confirmed.</p>
            </div>
          `;

          let emailHtml = rawContent
            .replace(/\[Client Name\]/g, clientName)
            .replace(/\[Treatment Title\]/g, treatmentTitle)
            .replace(/\[Date & Time\]/g, startTimeFormatted)
            .replace(/\n/g, '<br/>');

          emailHtml += `
            <div style="margin: 20px 0; padding: 15px; background: #FAF9F6; border-radius: 8px; border: 1px solid #E5E7EB;">
              <p style="margin: 0 0 5px 0; font-size: 13px;"><strong>Duration:</strong> ${treatmentDuration}</p>
              <p style="margin: 0 0 5px 0; font-size: 13px;"><strong>Price:</strong> ${treatmentPrice}</p>
              <p style="margin: 0; font-size: 13px;"><strong>Location / what3words:</strong> ///converged.archives.downturn</p>
            </div>
          `;

          const buttonText = dbTemplate?.button_text && dbTemplate.button_text.trim() !== '' ? dbTemplate.button_text : 'Complete Digital Consultation';
          const rawDbUrl = dbTemplate?.button_url;
          let finalUrl = absoluteConsultationUrl;

          if (rawDbUrl && typeof rawDbUrl === 'string' && rawDbUrl.trim() !== '') {
            const trimmedUrl = rawDbUrl.trim();
            if (trimmedUrl.includes('calmdriftsanctuary.co.uk/consultation')) {
              finalUrl = `https://calmdriftsanctuary.co.uk/consultation/${booking.id}`;
            } else {
              finalUrl = trimmedUrl;
            }
          }

          if (buttonText) {
            emailHtml += `
              <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #E5E7EB; text-align: center;">
                <table border="0" cellspacing="0" cellpadding="0" style="margin: 0 auto;">
                  <tr>
                    <td align="center" bgcolor="#693F00" style="border-radius: 9999px;">
                      <a href="${finalUrl}" target="_blank" style="font-size: 15px; font-family: sans-serif; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 9999px; border: 1px solid #693F00; display: inline-block; font-weight: 600; background-color: #693F00;">${buttonText}</a>
                    </td>
                  </tr>
                </table>
              </div>
            `;
          }

          await resend.emails.send({
            from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
            to: [booking.client_email],
            subject: emailSubject,
            html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #2C332B;">${emailHtml}</div>`,
          });
        }
      }

      return NextResponse.json({ success: true, message: 'Booking status updated successfully' });
    }

    if (type === 'update_booking_full' || type === 'update_booking_details') {
      const updateData: any = {};
      if (treatment_id) updateData.treatment_id = treatment_id;
      if (start_time) updateData.start_time = start_time;
      if (end_time) updateData.end_time = end_time;
      if (notes !== undefined) updateData.notes = notes;
      if (price_override !== undefined) updateData.price_override = price_override;
      if (override_reason !== undefined) updateData.override_reason = override_reason;

      const { data: booking, error: fetchErr } = await supabase
        .from('bookings')
        .select('*, treatments(title, price_gbp, duration_minutes)')
        .eq('id', id)
        .single();

      if (fetchErr || !booking) {
        return NextResponse.json({ error: 'Booking record not found' }, { status: 404 });
      }

      const { error: updateErr } = await supabase
        .from('bookings')
        .update(updateData)
        .eq('id', id);

      if (updateErr) throw updateErr;

      if (booking.client_email && send_email === true) {
        let treatmentTitle = booking.treatments?.title;
        if (treatment_id && treatment_id !== booking.treatment_id) {
          const { data: newTr } = await supabase.from('treatments').select('title').eq('id', treatment_id).single();
          if (newTr) treatmentTitle = newTr.title;
        }

        const targetStartTime = start_time || booking.start_time;
        const newTimeFormatted = formatUKDateTime(targetStartTime);

        await resend.emails.send({
          from: 'Calm Drift Sanctuary <bookings@calmdriftsanctuary.co.uk>',
          to: [booking.client_email],
          subject: 'Appointment Rescheduled - Calm Drift Sanctuary',
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #2C332B;">
              <h2 style="color: #693F00;">Appointment Rescheduled</h2>
              <p>Dear ${booking.client_name},</p>
              <p>Your appointment has been successfully updated to a new time slot:</p>
              <p style="background: #FAF9F6; padding: 15px; border-radius: 8px; border-left: 4px solid #693F00;">
                <strong>New Date & Time:</strong> ${newTimeFormatted}<br/>
                <strong>Treatment:</strong> ${treatmentTitle || 'Treatment'}
              </p>
              <div style="margin: 15px 0; padding: 15px; background: #FAF9F6; border-radius: 8px; border: 1px solid #E5E7EB;">
                <p style="margin: 0; font-size: 13px;"><strong>Location / what3words:</strong> ///converged.archives.downturn</p>
              </div>
              <p>If you need to make any further adjustments, please feel free to contact us.</p>
              <br/>
              <p>Warm regards,<br/><strong>Calm Drift Sanctuary Team</strong></p>
            </div>
          `,
        });
      }

      return NextResponse.json({ success: true, message: 'Booking successfully updated without email notification' });
    }

    return NextResponse.json({ error: 'Invalid operation type specified in request payload' }, { status: 400 });
  } catch (error: any) {
    console.error('Admin Bookings POST Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to process admin modification' }, { status: 500 });
  }
}
