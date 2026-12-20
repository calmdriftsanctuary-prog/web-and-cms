import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SLOT_INTERVAL_MINS = 15;
const TURNAROUND_BUFFER_MINS = 45;
const MINIMUM_NOTICE_HOURS = 48;

function timeStringToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map((n) => parseInt(n, 10));
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

function minutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    const dateParam = request.nextUrl.searchParams.get('date');
    const treatmentId = request.nextUrl.searchParams.get('treatmentId');

    if (!dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return NextResponse.json(
        { error: 'Please provide a valid date parameter (YYYY-MM-DD).' },
        { status: 400 }
      );
    }

    if (!treatmentId) {
      return NextResponse.json(
        { error: 'Please provide a treatmentId parameter.' },
        { status: 400 }
      );
    }

    // 1. Fetch treatment duration
    const { data: treatment, error: treatmentErr } = await supabase
      .from('treatments')
      .select('id, title, duration_minutes, price_gbp')
      .eq('id', treatmentId)
      .single();

    if (treatmentErr || !treatment) {
      return NextResponse.json({ error: 'Treatment not found.' }, { status: 404 });
    }

    const durationMins = Number(treatment.duration_minutes) || 60;

    // 2. Check 48-hour cutoff against the requested date
    const now = new Date();
    const cutoffMs = now.getTime() + MINIMUM_NOTICE_HOURS * 60 * 60 * 1000;

    const endOfRequestedDayMs = new Date(`${dateParam}T23:59:59Z`).getTime();
    if (endOfRequestedDayMs < cutoffMs) {
      return NextResponse.json({
        date: dateParam,
        treatmentId,
        durationMinutes: durationMins,
        available: false,
        reason: 'within_48_hours',
        message:
          'Online bookings require at least 48 hours’ notice. Please message us directly to check last-minute availability.',
        slots: [],
      });
    }

    // 3. Load explicit availability windows for this date (closed by default)
    const { data: windows, error: windowsErr } = await supabase
      .from('availability_windows')
      .select('*')
      .eq('window_date', dateParam)
      .order('start_time', { ascending: true });

    if (windowsErr) throw windowsErr;

    const matchingWindows = (windows || []).filter((w) => {
      if (w.all_treatments) return true;
      return Array.isArray(w.treatment_ids) && w.treatment_ids.includes(treatmentId);
    });

    if (matchingWindows.length === 0) {
      return NextResponse.json({
        date: dateParam,
        treatmentId,
        durationMinutes: durationMins,
        available: false,
        reason: 'no_open_windows',
        message:
          'There is no online availability on this date. Please message us directly to enquire about last-minute slots.',
        slots: [],
      });
    }

    // 4. Load confirmed bookings & blocked times that overlap this day (with buffer margin)
    const dayStartQuery = new Date(
      new Date(`${dateParam}T00:00:00Z`).getTime() - 2 * 60 * 60 * 1000
    ).toISOString();
    const dayEndQuery = new Date(
      new Date(`${dateParam}T23:59:59Z`).getTime() + 2 * 60 * 60 * 1000
    ).toISOString();

    const [{ data: existingBookings, error: bookingsErr }, { data: blockedTimes, error: blocksErr }] =
      await Promise.all([
        supabase
          .from('bookings')
          .select('id, start_time, end_time, status')
          .neq('status', 'cancelled')
          .lt('start_time', dayEndQuery)
          .gt('end_time', dayStartQuery),
        supabase
          .from('blocked_times')
          .select('id, start_time, end_time')
          .lt('start_time', dayEndQuery)
          .gt('end_time', dayStartQuery),
      ]);

    if (bookingsErr) throw bookingsErr;
    if (blocksErr) throw blocksErr;

    // 5. Build blocked intervals:
    //    Confirmed bookings block [start - 45 mins, end + 45 mins]
    //    Manual blocked_times block [start, end]
    const blockedIntervals: Array<{ startMs: number; endMs: number }> = [];

    (existingBookings || []).forEach((b) => {
      if (!b.start_time || !b.end_time) return;
      const bStart = new Date(b.start_time).getTime();
      const bEnd = new Date(b.end_time).getTime();
      if (isNaN(bStart) || isNaN(bEnd)) return;
      blockedIntervals.push({
        startMs: bStart - TURNAROUND_BUFFER_MINS * 60 * 1000,
        endMs: bEnd + TURNAROUND_BUFFER_MINS * 60 * 1000,
      });
    });

    (blockedTimes || []).forEach((bt) => {
      if (!bt.start_time || !bt.end_time) return;
      const btStart = new Date(bt.start_time).getTime();
      const btEnd = new Date(bt.end_time).getTime();
      if (isNaN(btStart) || isNaN(btEnd)) return;
      blockedIntervals.push({ startMs: btStart, endMs: btEnd });
    });

    // 6. Generate 15-minute candidate start times within matching windows
    const seenTimes = new Set<string>();
    const availableSlots: Array<{ time: string; startTime: string; endTime: string }> = [];

    matchingWindows.forEach((win) => {
      const winStartMins = timeStringToMinutes(win.start_time);
      const winEndMins = timeStringToMinutes(win.end_time);

      for (
        let mins = winStartMins;
        mins + durationMins <= winEndMins;
        mins += SLOT_INTERVAL_MINS
      ) {
        const hhmm = minutesToHHMM(mins);
        if (seenTimes.has(hhmm)) continue;

        const slotStartMs = new Date(`${dateParam}T${hhmm}:00Z`).getTime();
        const slotEndMs = slotStartMs + durationMins * 60 * 1000;

        // Enforce 48-hour cutoff
        if (slotStartMs < cutoffMs) continue;

        // Check overlap against buffered bookings and blocked times
        const hasConflict = blockedIntervals.some(
          (interval) => slotStartMs < interval.endMs && slotEndMs > interval.startMs
        );

        if (!hasConflict) {
          seenTimes.add(hhmm);
          availableSlots.push({
            time: hhmm,
            startTime: new Date(slotStartMs).toISOString(),
            endTime: new Date(slotEndMs).toISOString(),
          });
        }
      }
    });

    availableSlots.sort((a, b) => a.startTime.localeCompare(b.startTime));

    return NextResponse.json({
      date: dateParam,
      treatmentId,
      treatmentTitle: treatment.title,
      durationMinutes: durationMins,
      priceGbp: Number(treatment.price_gbp),
      available: availableSlots.length > 0,
      reason: availableSlots.length > 0 ? null : 'fully_booked',
      message:
        availableSlots.length > 0
          ? null
          : 'All online slots on this date are now taken. Please message us directly to check last-minute availability.',
      slots: availableSlots,
    });
  } catch (err: any) {
    console.error('v2 slots GET error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to generate available slots.' },
      { status: 500 }
    );
  }
}
