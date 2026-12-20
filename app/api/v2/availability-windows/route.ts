import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function isValidTimeHHMM(val: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(val);
}

function normaliseTimeToHHMMSS(val: string): string {
  const parts = val.trim().split(':');
  if (parts.length === 2) return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:00`;
  return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:${parts[2].padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    const dateParam = request.nextUrl.searchParams.get('date');
    const fromParam = request.nextUrl.searchParams.get('from');
    const toParam = request.nextUrl.searchParams.get('to');

    let query = supabase
      .from('availability_windows')
      .select('*')
      .order('window_date', { ascending: true })
      .order('start_time', { ascending: true });

    if (dateParam) {
      query = query.eq('window_date', dateParam);
    } else {
      if (fromParam) query = query.gte('window_date', fromParam);
      if (toParam) query = query.lte('window_date', toParam);
    }

    const { data, error } = await query;
    if (error) {
      throw error;
    }

    return NextResponse.json({ windows: data || [] });
  } catch (err: any) {
    console.error('v2 availability-windows GET error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to load availability windows.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const windowDate = String(body.window_date || '').trim();
    const rawStart = String(body.start_time || '').trim();
    const rawEnd = String(body.end_time || '').trim();
    const allTreatments = body.all_treatments !== false;
    const treatmentIds: string[] = Array.isArray(body.treatment_ids)
      ? body.treatment_ids.filter((id: unknown) => typeof id === 'string' && id.trim().length > 0)
      : [];
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(windowDate)) {
      return NextResponse.json(
        { error: 'Please provide a valid window_date in YYYY-MM-DD format.' },
        { status: 400 }
      );
    }

    if (!isValidTimeHHMM(rawStart) || !isValidTimeHHMM(rawEnd)) {
      return NextResponse.json(
        { error: 'Please provide valid start_time and end_time values (HH:MM).' },
        { status: 400 }
      );
    }

    const startTime = normaliseTimeToHHMMSS(rawStart);
    const endTime = normaliseTimeToHHMMSS(rawEnd);

    if (endTime <= startTime) {
      return NextResponse.json(
        { error: 'End time must be later than start time.' },
        { status: 400 }
      );
    }

    if (!allTreatments && treatmentIds.length === 0) {
      return NextResponse.json(
        { error: 'Select at least one treatment or set all_treatments to true.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('availability_windows')
      .insert([
        {
          window_date: windowDate,
          start_time: startTime,
          end_time: endTime,
          all_treatments: Boolean(allTreatments),
          treatment_ids: allTreatments ? [] : treatmentIds,
          notes,
        },
      ])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json({ window: data }, { status: 201 });
  } catch (err: any) {
    console.error('v2 availability-windows POST error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to create availability window.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Window id is required.' }, { status: 400 });
    }

    const { error } = await supabase.from('availability_windows').delete().eq('id', id);
    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('v2 availability-windows DELETE error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to delete availability window.' },
      { status: 500 }
    );
  }
}
