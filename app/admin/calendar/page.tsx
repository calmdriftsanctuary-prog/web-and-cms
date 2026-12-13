'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, ChevronLeft, ChevronRight, XCircle, Send, Plus, RefreshCw, Trash2, FileText } from 'lucide-react';
import { formatUKDateTime } from '@/lib/formatDate';

interface PostTreatmentNote {
  id: string;
  booking_id?: string;
  treatment_title?: string;
  note: string;
  recorded_at?: string;
  uk_timestamp: string;
}

interface Consultation {
  id: string;
  date_of_birth?: string;
  medical_conditions: string;
  allergies: string;
  pressure_preference: string;
  emergency_contact: string;
  medical_disclaimer_accepted?: boolean;
  created_at: string;
  responses?: any;
}

interface Booking {
  id: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  start_time: string;
  end_time: string;
  status: string;
  notes?: string;
  treatment_id?: string;
  marketing_opt_in?: boolean;
  marketing_opt_in_at?: string;
  price_override?: number;
  override_reason?: string;
  is_pending_link?: boolean;
  available_times?: string[];
  post_treatment_notes?: PostTreatmentNote[];
  treatments?: { id: string; title: string; duration_minutes: number; price_gbp: number };
  consultations?: Consultation[];
}

interface BlockedTime {
  id: string;
  start_time: string;
  end_time: string;
  reason: string;
}

interface Treatment {
  id: string;
  title: string;
  duration_minutes: number;
  price_gbp: number;
}

interface ClientRecord {
  name: string;
  email: string;
  phone: string;
  marketingOptIn: boolean;
  marketingOptInAt?: string;
  totalSpend: number;
  bookingsCount: number;
}

const BESPOKE_OPTION = '__bespoke__';

const isPendingLinkBooking = (b: Booking) =>
  Boolean(
    b.is_pending_link ||
      b.status === 'pending_link' ||
      (typeof b.notes === 'string' && b.notes.includes('Generated Link'))
  );

// Helper function to format UTC time strings correctly without browser hour shifting
const formatUTCTime = (isoString: string) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

function parseNotesFromBooking(booking: Booking): PostTreatmentNote[] {
  if (Array.isArray(booking.post_treatment_notes) && booking.post_treatment_notes.length > 0) {
    return booking.post_treatment_notes;
  }
  if (!booking.notes) return [];
  const lines = booking.notes.split('\n').filter((line) => line.includes('[Post-Treatment') || line.includes('[CRM Treatment Note'));
  return lines.map((line, index) => {
    const match = line.match(/^\[(?:Post-Treatment|CRM Treatment Note)\s*·\s*([^\]]+)\]\s*(.*)$/);
    return {
      id: `parsed-${booking.id}-${index}`,
      booking_id: booking.id,
      uk_timestamp: match?.[1]?.trim() || 'Recorded',
      note: match?.[2]?.trim() || line,
    };
  });
}

export default function AdminCalendarPage() {
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('day');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blockedTimes, setBlockedTimes] = useState<BlockedTime[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  // Post-treatment notes state on selected booking
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Edit appointment state (includes Bespoke Package dropdown option)
  const [isEditingBooking, setIsEditingBooking] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editTreatmentId, setEditTreatmentId] = useState('');
  const [editBespokeTitle, setEditBespokeTitle] = useState('');
  const [editBespokeDuration, setEditBespokeDuration] = useState<number>(60);
  const [editBespokePrice, setEditBespokePrice] = useState('');
  const [editBespokeDetails, setEditBespokeDetails] = useState('');
  const [editPriceOverride, setEditPriceOverride] = useState('');
  const [editOverrideReason, setEditOverrideReason] = useState('');
  const [sendEmailUpdate, setSendEmailUpdate] = useState(false);

  // Selected Blocked Time for Editing/Deleting
  const [selectedBlockTime, setSelectedBlockTime] = useState<BlockedTime | null>(null);
  const [editBlockDate, setEditBlockDate] = useState('');
  const [editBlockStart, setEditBlockStart] = useState('');
  const [editBlockEnd, setEditBlockEnd] = useState('');
  const [editBlockReason, setEditBlockReason] = useState('');

  // Manual Booking Modal state (also supports Bespoke Package dropdown option)
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedTreatmentId, setSelectedTreatmentId] = useState('');
  const [manualBespokeTitle, setManualBespokeTitle] = useState('');
  const [manualBespokeDuration, setManualBespokeDuration] = useState<number>(60);
  const [manualBespokePrice, setManualBespokePrice] = useState('');
  const [manualBespokeDetails, setManualBespokeDetails] = useState('');
  const [bookingDateStr, setBookingDateStr] = useState(new Date().toISOString().split('T')[0]);
  const [clientMode, setClientMode] = useState<'existing' | 'new'>('existing');
  const [selectedExistingClientEmail, setSelectedExistingClientEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newMarketingOptIn, setNewMarketingOptIn] = useState(false);

  // Unrestricted manual time input for admin
  const [manualTime, setManualTime] = useState('10:00');
  const [bookingNotes, setBookingNotes] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  const loadData = () => {
    setLoading(true);
    fetch('/api/admin/bookings?bookings=true')
      .then((res) => res.json())
      .then((data) => {
        const fetchedBookings = (data.bookings || []).map((b: any) => {
          const hasOptInExplicit = b.marketing_opt_in === true || b.marketing_opt_in === 1 || b.marketing_opt_in === 'true';
          const hasOptInNote = typeof b.notes === 'string' && b.notes.toLowerCase().includes('marketing opt-in: yes');
          return {
            ...b,
            marketing_opt_in: hasOptInExplicit || hasOptInNote,
          };
        });
        setBookings(fetchedBookings);
        if (data.treatments) {
          setTreatments(data.treatments);
          if (data.treatments.length > 0 && !selectedTreatmentId) {
            setSelectedTreatmentId(data.treatments[0].id);
          }
        }

        const clientMap = new Map<string, ClientRecord>();
        fetchedBookings.forEach((b: Booking) => {
          if (b.client_email) {
            const emailKey = b.client_email.toLowerCase();
            const existing = clientMap.get(emailKey);
            const spend = b.status !== 'cancelled' ? (b.price_override ?? b.treatments?.price_gbp ?? 0) : 0;

            if (existing) {
              existing.totalSpend += spend;
              existing.bookingsCount += 1;
              if (b.marketing_opt_in) {
                existing.marketingOptIn = true;
                existing.marketingOptInAt = b.marketing_opt_in_at || existing.marketingOptInAt;
              }
            } else {
              clientMap.set(emailKey, {
                name: b.client_name,
                email: b.client_email,
                phone: b.client_phone || '',
                marketingOptIn: !!b.marketing_opt_in,
                marketingOptInAt: b.marketing_opt_in_at,
                totalSpend: spend,
                bookingsCount: 1,
              });
            }
          }
        });
        setClients(Array.from(clientMap.values()));
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load calendar data:', err);
        setLoading(false);
      });

    fetch('/api/admin/blocked-times')
      .then((res) => res.json())
      .then((data) => {
        if (data.blockedTimes) setBlockedTimes(data.blockedTimes);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedBooking && selectedBooking.start_time) {
      setNoteInput('');
      const start = new Date(selectedBooking.start_time);
      if (!isNaN(start.getTime())) {
        const year = start.getUTCFullYear();
        const month = String(start.getUTCMonth() + 1).padStart(2, '0');
        const day = String(start.getUTCDate()).padStart(2, '0');
        const hours = String(start.getUTCHours()).padStart(2, '0');
        const minutes = String(start.getUTCMinutes()).padStart(2, '0');

        setEditDate(`${year}-${month}-${day}`);
        setEditTime(`${hours}:${minutes}`);
      }

      const hasBespoke = Boolean(selectedBooking.override_reason && selectedBooking.override_reason.toLowerCase().includes('bespoke'));
      setEditTreatmentId(hasBespoke ? BESPOKE_OPTION : (selectedBooking.treatment_id || selectedBooking.treatments?.id || ''));
      setEditBespokeTitle(hasBespoke ? (selectedBooking.override_reason || '') : '');
      setEditBespokeDuration(selectedBooking.treatments?.duration_minutes || 60);
      setEditBespokePrice(
        selectedBooking.price_override !== undefined && selectedBooking.price_override !== null
          ? String(selectedBooking.price_override)
          : String(selectedBooking.treatments?.price_gbp ?? '')
      );
      setEditBespokeDetails('');

      setEditPriceOverride(selectedBooking.price_override !== undefined && selectedBooking.price_override !== null ? String(selectedBooking.price_override) : '');
      setEditOverrideReason(selectedBooking.override_reason || '');
      setSendEmailUpdate(!isPendingLinkBooking(selectedBooking) && Boolean(selectedBooking.client_email));
    }
  }, [selectedBooking]);

  useEffect(() => {
    if (selectedBlockTime) {
      const start = new Date(selectedBlockTime.start_time);
      const end = new Date(selectedBlockTime.end_time);
      const year = start.getUTCFullYear();
      const month = String(start.getUTCMonth() + 1).padStart(2, '0');
      const day = String(start.getUTCDate()).padStart(2, '0');

      setEditBlockDate(`${year}-${month}-${day}`);
      setEditBlockStart(String(start.getUTCHours()).padStart(2, '0') + ':' + String(start.getUTCMinutes()).padStart(2, '0'));
      setEditBlockEnd(String(end.getUTCHours()).padStart(2, '0') + ':' + String(end.getUTCMinutes()).padStart(2, '0'));
      setEditBlockReason(selectedBlockTime.reason);
    }
  }, [selectedBlockTime]);

  const handlePrev = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'month') newDate.setMonth(newDate.getMonth() - 1);
    else if (viewMode === 'week') newDate.setDate(newDate.getDate() - 7);
    else newDate.setDate(newDate.getDate() - 1);
    setCurrentDate(newDate);
  };

  const handleNext = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'month') newDate.setMonth(newDate.getMonth() + 1);
    else if (viewMode === 'week') newDate.setDate(newDate.getDate() + 7);
    else newDate.setDate(newDate.getDate() + 1);
    setCurrentDate(newDate);
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const getWeekDays = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const week = [];
    for (let i = 0; i < 7; i++) {
      const nextDay = new Date(monday);
      nextDay.setDate(monday.getDate() + i);
      week.push(nextDay);
    }
    return week;
  };

  const getMonthDays = (y: number, m: number) => {
    const lastDay = new Date(y, m + 1, 0).getDate();
    const days = [];
    for (let i = 1; i <= lastDay; i++) {
      days.push(new Date(y, m, i));
    }
    return days;
  };

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const handleUpdateBlockedTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBlockTime) return;

    const startIso = new Date(`${editBlockDate}T${editBlockStart}:00Z`).toISOString();
    const endIso = new Date(`${editBlockDate}T${editBlockEnd}:00Z`).toISOString();

    const res = await fetch('/api/admin/blocked-times', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selectedBlockTime.id, startTime: startIso, endTime: endIso, reason: editBlockReason }),
    });

    if (res.ok) {
      alert('Blocked time updated successfully!');
      setSelectedBlockTime(null);
      loadData();
    } else {
      alert('Failed to update blocked time.');
    }
  };

  const handleRemoveBlock = async (id: string) => {
    if (!confirm('Remove this time block?')) return;
    const res = await fetch(`/api/admin/blocked-times?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSelectedBlockTime(null);
      loadData();
    }
  };

  const handleSendConsultationEmail = async (bookingId: string, clientEmail: string, clientName: string) => {
    if (!confirm(`Send consultation intake form request email to ${clientName} (${clientEmail})?`)) return;
    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'send_consultation_email',
        bookingId: bookingId,
        email: clientEmail,
        name: clientName,
      }),
    });

    if (res.ok) {
      alert('Consultation form email sent successfully!');
    } else {
      alert('Failed to send consultation email.');
    }
  };

  const handleAddPostTreatmentNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !noteInput.trim()) return;

    setSavingNote(true);
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'add_post_treatment_note',
          id: selectedBooking.id,
          note: noteInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save post-treatment note');

      const newNote: PostTreatmentNote = data.note || {
        id: `note-${Date.now()}`,
        booking_id: selectedBooking.id,
        treatment_title: selectedBooking.treatments?.title || selectedBooking.override_reason || 'Treatment',
        note: noteInput.trim(),
        uk_timestamp: formatUKDateTime(new Date().toISOString()),
      };

      const formattedLine = `[Post-Treatment · ${newNote.uk_timestamp} · ${newNote.treatment_title || 'Treatment'}] ${newNote.note}`;
      const updatedBooking: Booking = {
        ...selectedBooking,
        post_treatment_notes: [newNote, ...(selectedBooking.post_treatment_notes || [])],
        notes: selectedBooking.notes ? `${selectedBooking.notes}\n${formattedLine}` : formattedLine,
      };

      setSelectedBooking(updatedBooking);
      setBookings((prev) => prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b)));
      setNoteInput('');
      alert('Post-treatment note saved to booking and CRM.');
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSavingNote(false);
    }
  };

  const handleCancelBooking = async (id: string) => {
    if (!confirm('Are you sure you want to cancel this appointment?')) return;
    const isPending = selectedBooking ? isPendingLinkBooking(selectedBooking) : false;

    const statusRes = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: isPending ? 'delete_pending_link' : 'update_booking_status',
        id,
        status: 'cancelled',
        send_email: !isPending,
        trigger_email: isPending ? undefined : 'cancellation',
      }),
    });

    if (!isPending && selectedBooking?.client_email) {
      await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'send_cancellation_email',
          id,
          email: selectedBooking.client_email,
          name: selectedBooking.client_name,
          treatmentTitle: selectedBooking.treatments?.title || selectedBooking.override_reason || 'Treatment',
          appointmentTime: formatUKDateTime(selectedBooking.start_time),
          send_email: true,
        }),
      });
    }

    if (!statusRes.ok) {
      alert('Failed to cancel appointment.');
      return;
    }

    alert(isPending ? 'Pending link deleted.' : 'Appointment cancelled and cancellation email triggered.');
    setSelectedBooking(null);
    setIsEditingBooking(false);
    loadData();
  };

  const handleSaveEditedBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !editDate || !editTime) return;

    const isBespoke = editTreatmentId === BESPOKE_OPTION;
    const startDateTime = new Date(`${editDate}T${editTime}:00Z`);
    const treatment = treatments.find(t => t.id === editTreatmentId);
    const duration = isBespoke ? (Number(editBespokeDuration) || 60) : (treatment ? treatment.duration_minutes : 60);
    const endDateTime = new Date(startDateTime.getTime() + duration * 60000);
    const pendingLink = isPendingLinkBooking(selectedBooking);

    const bespokePriceNum = editBespokePrice !== '' ? parseFloat(editBespokePrice) : null;
    const parsedOverride = isBespoke
      ? (bespokePriceNum !== null && !isNaN(bespokePriceNum) ? bespokePriceNum : null)
      : (editPriceOverride !== '' ? parseFloat(editPriceOverride) : null);

    const computedReason = isBespoke
      ? (editBespokeDetails.trim()
          ? `Bespoke Package: ${editBespokeTitle.trim() || 'Custom Package'} (${duration} mins) — ${editBespokeDetails.trim()}`
          : `Bespoke Package: ${editBespokeTitle.trim() || 'Custom Package'} (${duration} mins)`)
      : (parsedOverride !== null && !isNaN(parsedOverride) ? editOverrideReason : null);

    const updatedNotes = isBespoke && editBespokeDetails.trim()
      ? (selectedBooking.notes ? `${selectedBooking.notes}\n[Bespoke Package] ${computedReason}` : `[Bespoke Package] ${computedReason}`)
      : selectedBooking.notes;

    const computedPrice = parsedOverride !== null && !isNaN(parsedOverride)
      ? parsedOverride
      : (treatment ? Number(treatment.price_gbp) : (selectedBooking.price_override ?? 0));

    const payload = pendingLink
      ? {
          type: 'update_pending_link',
          id: selectedBooking.id,
          treatment_id: isBespoke ? null : (editTreatmentId || null),
          target_date: editDate,
          start_time: startDateTime.toISOString(),
          end_time: endDateTime.toISOString(),
          final_price: computedPrice,
          price_override: parsedOverride !== null && !isNaN(parsedOverride) ? parsedOverride : null,
          override_reason: computedReason,
          notes: updatedNotes,
          send_email: false,
        }
      : {
          type: 'update_booking_full',
          id: selectedBooking.id,
          treatment_id: isBespoke ? null : (editTreatmentId || null),
          start_time: startDateTime.toISOString(),
          end_time: endDateTime.toISOString(),
          price_override: parsedOverride !== null && !isNaN(parsedOverride) ? parsedOverride : null,
          override_reason: computedReason,
          notes: updatedNotes,
          send_email: sendEmailUpdate && Boolean(selectedBooking.client_email),
        };

    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      alert('Appointment updated successfully!');
      setIsEditingBooking(false);
      setSelectedBooking(null);
      loadData();
    } else {
      let errMsg = 'Failed to update appointment.';
      try {
        const errData = await res.json();
        if (errData?.error) errMsg = `Failed to update appointment: ${errData.error}`;
      } catch {
        // Keep default message
      }
      alert(errMsg);
    }
  };

  const handleManualBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTime) {
      alert('Please select a valid time.');
      return;
    }

    let finalName = '';
    let finalEmail = '';
    let finalPhone = '';
    let finalOptIn = false;

    if (clientMode === 'existing') {
      const found = clients.find(c => c.email.toLowerCase() === selectedExistingClientEmail.toLowerCase());
      if (!found) {
        alert('Please select an existing client.');
        return;
      }
      finalName = found.name;
      finalEmail = found.email;
      finalPhone = found.phone;
      finalOptIn = found.marketingOptIn;
    } else {
      if (!newName || !newEmail) {
        alert('Name and Email are required for a new client.');
        return;
      }
      finalName = newName;
      finalEmail = newEmail;
      finalPhone = newPhone;
      finalOptIn = newMarketingOptIn;
    }

    const isBespoke = selectedTreatmentId === BESPOKE_OPTION;
    const treatment = treatments.find(t => t.id === selectedTreatmentId);
    const duration = isBespoke ? (Number(manualBespokeDuration) || 60) : (treatment ? treatment.duration_minutes : 60);
    const startDateTime = new Date(`${bookingDateStr}T${manualTime}:00Z`);
    const endDateTime = new Date(startDateTime.getTime() + duration * 60000);

    const bespokePriceNum = manualBespokePrice !== '' ? parseFloat(manualBespokePrice) : null;
    const bespokeSummary = isBespoke
      ? (manualBespokeDetails.trim()
          ? `Bespoke Package: ${manualBespokeTitle.trim() || 'Custom Package'} (${duration} mins) — ${manualBespokeDetails.trim()}`
          : `Bespoke Package: ${manualBespokeTitle.trim() || 'Custom Package'} (${duration} mins)`)
      : '';

    const combinedNotes = isBespoke
      ? (bookingNotes.trim() ? `${bespokeSummary}\n${bookingNotes.trim()}` : bespokeSummary)
      : bookingNotes;

    setIsSubmittingBooking(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          treatmentId: isBespoke ? null : (selectedTreatmentId || null),
          clientName: finalName,
          clientEmail: finalEmail,
          clientPhone: finalPhone,
          startTime: startDateTime.toISOString(),
          endTime: endDateTime.toISOString(),
          notes: combinedNotes,
          priceOverride: isBespoke && bespokePriceNum !== null && !isNaN(bespokePriceNum) ? bespokePriceNum : undefined,
          overrideReason: isBespoke ? bespokeSummary : undefined,
          marketingOptIn: finalOptIn,
          isAdminBypass: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create booking');

      alert('Manual booking successfully created!');
      setIsBookingModalOpen(false);
      setBookingNotes('');
      setManualBespokeTitle('');
      setManualBespokePrice('');
      setManualBespokeDetails('');
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewMarketingOptIn(false);
      loadData();
    } catch (err: any) {
      alert(`Booking error: ${err.message}`);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#2C332B] font-sans p-4 sm:p-8 md:p-12">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* Header with Back to Admin Button */}
        <header className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#E5E7EB] pb-6 gap-4">
          <div className="flex items-center space-x-4">
            <Link href="/admin" className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#2C332B] hover:bg-gray-50 transition shadow-sm">
              &larr; Back to Admin Portal
            </Link>
            <div>
              <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sanctuary Schedule</span>
              </span>
              <h1 className="font-serif text-3xl md:text-4xl text-[#2C332B] mt-1">Practitioner Calendar</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsBookingModalOpen(true)}
              className="px-4 py-2 bg-[#693F00] text-white rounded-full text-xs font-semibold uppercase tracking-wider hover:bg-[#523100] transition shadow-sm flex items-center space-x-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> <span>Manual Booking</span>
            </button>
            <div className="flex items-center bg-white p-1 rounded-full border border-[#E5E7EB] shadow-sm">
              <button onClick={() => setViewMode('month')} className={`px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${viewMode === 'month' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Month
              </button>
              <button onClick={() => setViewMode('week')} className={`px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${viewMode === 'week' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Week
              </button>
              <button onClick={() => setViewMode('day')} className={`px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${viewMode === 'day' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Day
              </button>
            </div>
          </div>
        </header>

        {/* Calendar Navigation Bar & Legend */}
        <div className="flex flex-col sm:flex-row items-center justify-between bg-white p-4 rounded-2xl border border-[#E5E7EB] shadow-sm gap-4">
          <div className="flex items-center space-x-3">
            <button onClick={handlePrev} className="p-2 border rounded-xl hover:bg-gray-50"><ChevronLeft className="w-4 h-4" /></button>
            <h2 className="font-serif text-xl text-[#2C332B]">
              {viewMode === 'month' && `${monthNames[month]} ${year}`}
              {viewMode === 'week' && `Week of ${getWeekDays(currentDate)[0].toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })} - ${getWeekDays(currentDate)[6].toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}`}
              {viewMode === 'day' && currentDate.toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </h2>
            <button onClick={handleNext} className="p-2 border rounded-xl hover:bg-gray-50"><ChevronRight className="w-4 h-4" /></button>
          </div>

          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-3 text-xs">
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span>
                <span className="text-gray-600 uppercase font-medium">Pending Link</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
                <span className="text-gray-600 uppercase font-medium">Confirmed</span>
              </div>
            </div>
            <button onClick={() => setCurrentDate(new Date())} className="px-4 py-2 bg-[#FAF9F6] border rounded-xl text-xs uppercase font-semibold">Today</button>
          </div>
        </div>

        {/* Main Calendar View Area */}
        <div className="bg-white p-6 rounded-2xl border border-[#E5E7EB] shadow-sm min-h-[550px]">
          {loading ? (
            <p className="text-xs text-gray-400 py-12 text-center">Loading schedule...</p>
          ) : viewMode === 'month' ? (
            /* MONTH VIEW - STACKED CARDS (CHRONOLOGICAL SORT) */
            <div className="space-y-4">
              {getMonthDays(year, month).map((dayObj) => {
                const dateStr = dayObj.toISOString().split('T')[0];
                const dayBookings = bookings
                  .filter(b => b.start_time && b.start_time.startsWith(dateStr) && b.status !== 'cancelled')
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
                const dayBlocks = blockedTimes
                  .filter(bt => bt.start_time && bt.start_time.startsWith(dateStr))
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
                const isToday = new Date().toISOString().startsWith(dateStr);

                if (dayBookings.length === 0 && dayBlocks.length === 0) return null;

                return (
                  <div key={dateStr} className={`p-4 rounded-2xl border space-y-3 ${isToday ? 'border-[#693F00] bg-[#FAF9F6]' : 'border-stone-200'}`}>
                    <div className="flex items-center justify-between border-b pb-2">
                      <h4 className="font-serif text-sm font-bold text-[#2C332B] flex items-center space-x-2">
                        <span>{dayObj.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                        {isToday && <span className="text-[10px] bg-[#693F00] text-white px-2 py-0.5 rounded-full uppercase font-bold">Today</span>}
                      </h4>
                      <span className="text-xs text-stone-500 font-medium">{dayBookings.length + dayBlocks.length} item(s)</span>
                    </div>

                    <div className="space-y-2">
                      {dayBookings.map(b => {
                        const isPendingLink = isPendingLinkBooking(b);
                        return (
                          <div
                            key={b.id}
                            onClick={() => { setSelectedBlockTime(null); setSelectedBooking(b); }}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs cursor-pointer transition ${
                              isPendingLink ? 'bg-red-50/40 border-red-200 hover:bg-red-50' : 'bg-[#FAF9F6] border-stone-200 hover:border-[#693F00]'
                            }`}
                          >
                            <div className="flex items-center space-x-2.5">
                              <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${isPendingLink ? 'bg-red-500' : 'bg-emerald-500'}`} />
                              <div>
                                <span className="font-semibold text-stone-900">{formatUTCTime(b.start_time)}</span>
                                <span className="mx-2 text-stone-300">|</span>
                                <span className="font-medium text-stone-800">{b.client_name}</span>
                                <span className="text-stone-500 ml-2">({b.override_reason || b.treatments?.title || 'Custom Appointment'})</span>
                              </div>
                            </div>
                            <span className={`text-[10px] px-2 py-0.5 uppercase rounded-full font-bold ${isPendingLink ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {isPendingLink ? 'Pending Link' : 'Confirmed'}
                            </span>
                          </div>
                        );
                      })}

                      {dayBlocks.map(bt => {
                        const startTime = formatUTCTime(bt.start_time);
                        const endTime = formatUTCTime(bt.end_time);
                        return (
                          <div
                            key={bt.id}
                            onClick={() => { setSelectedBooking(null); setSelectedBlockTime(bt); }}
                            className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 cursor-pointer hover:bg-amber-100 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-bold">{startTime} - {endTime}</span>
                              <span className="mx-2">|</span>
                              <span className="italic">{bt.reason}</span>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 uppercase rounded-full font-bold bg-amber-100 text-amber-800">Blocked Time</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {getMonthDays(year, month).every(d => {
                const dateStr = d.toISOString().split('T')[0];
                return bookings.filter(b => b.start_time && b.start_time.startsWith(dateStr)).length === 0 &&
                       blockedTimes.filter(bt => bt.start_time && bt.start_time.startsWith(dateStr)).length === 0;
              }) && (
                <p className="text-xs text-gray-400 py-12 text-center italic">No appointments or events scheduled for this month.</p>
              )}
            </div>
          ) : viewMode === 'week' ? (
            /* WEEK VIEW - STACKED CARDS (CHRONOLOGICAL SORT) */
            <div className="space-y-4">
              {getWeekDays(currentDate).map((dayObj, idx) => {
                const dateStr = dayObj.toISOString().split('T')[0];
                const dayBookings = bookings
                  .filter(b => b.start_time && b.start_time.startsWith(dateStr) && b.status !== 'cancelled')
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
                const dayBlocks = blockedTimes
                  .filter(bt => bt.start_time && bt.start_time.startsWith(dateStr))
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
                const isToday = dayObj.toDateString() === new Date().toDateString();

                return (
                  <div key={idx} className={`p-5 rounded-2xl border space-y-3 ${isToday ? 'border-[#693F00] bg-[#FAF9F6]' : 'border-stone-200 bg-white'}`}>
                    <div className="flex items-center justify-between border-b pb-2">
                      <h4 className="font-serif text-base text-[#2C332B] flex items-center space-x-2">
                        <span>{dayObj.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        {isToday && <span className="text-[10px] bg-[#693F00] text-white px-2 py-0.5 rounded-full uppercase font-bold">Today</span>}
                      </h4>
                      <span className="text-xs text-stone-500 font-medium">{dayBookings.length + dayBlocks.length} item(s)</span>
                    </div>

                    {dayBookings.length === 0 && dayBlocks.length === 0 ? (
                      <p className="text-xs text-stone-400 italic py-2">No appointments scheduled for this day.</p>
                    ) : (
                      <div className="space-y-2">
                        {dayBookings.map(b => {
                          const isPendingLink = isPendingLinkBooking(b);
                          return (
                            <div
                              key={b.id}
                              onClick={() => { setSelectedBlockTime(null); setSelectedBooking(b); }}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs cursor-pointer transition ${
                                isPendingLink ? 'bg-red-50/40 border-red-200 hover:bg-red-50' : 'bg-[#FAF9F6] border-stone-200 hover:border-[#693F00]'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5">
                                <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${isPendingLink ? 'bg-red-500' : 'bg-emerald-500'}`} />
                                <div>
                                  <span className="font-semibold text-stone-900">{formatUTCTime(b.start_time)}</span>
                                  <span className="mx-2 text-stone-300">|</span>
                                  <span className="font-medium text-stone-800">{b.client_name}</span>
                                  <span className="text-stone-500 ml-2">({b.override_reason || b.treatments?.title || 'Custom Appointment'})</span>
                                </div>
                              </div>
                              <span className={`text-[10px] px-2 py-0.5 uppercase rounded-full font-bold ${isPendingLink ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                {isPendingLink ? 'Pending Link' : 'Confirmed'}
                              </span>
                            </div>
                          );
                        })}

                        {dayBlocks.map(bt => {
                          const startTime = formatUTCTime(bt.start_time);
                          const endTime = formatUTCTime(bt.end_time);
                          return (
                            <div
                              key={bt.id}
                              onClick={() => { setSelectedBooking(null); setSelectedBlockTime(bt); }}
                              className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 cursor-pointer hover:bg-amber-100 flex items-center justify-between text-xs"
                            >
                              <div>
                                <span className="font-bold">{startTime} - {endTime}</span>
                                <span className="mx-2">|</span>
                                <span className="italic">{bt.reason}</span>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 uppercase rounded-full font-bold bg-amber-100 text-amber-800">Blocked Time</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* DAY VIEW (CHRONOLOGICAL SORT) */
            <div className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Schedule for {currentDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}</h3>

              {blockedTimes
                .filter(bt => bt.start_time && bt.start_time.startsWith(currentDate.toISOString().split('T')[0]))
                .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                .map(bt => {
                  const startTime = formatUTCTime(bt.start_time);
                  const endTime = formatUTCTime(bt.end_time);
                  return (
                    <div key={bt.id} onClick={() => { setSelectedBooking(null); setSelectedBlockTime(bt); }} className="p-4 rounded-xl border bg-amber-50 border-amber-200 cursor-pointer hover:bg-amber-100 flex justify-between items-center">
                      <div>
                        <p className="font-bold text-amber-900">Blocked Time: {startTime} - {endTime}</p>
                        <p className="text-xs text-amber-800 italic">{bt.reason}</p>
                      </div>
                      <span className="text-xs text-amber-900 font-semibold">Edit &rarr;</span>
                    </div>
                  );
                })}

              {bookings.filter(b => b.start_time && b.start_time.startsWith(currentDate.toISOString().split('T')[0]) && b.status !== 'cancelled').length === 0 && blockedTimes.filter(bt => bt.start_time && bt.start_time.startsWith(currentDate.toISOString().split('T')[0])).length === 0 ? (
                <p className="text-xs text-gray-400 py-8">No appointments or blocked times scheduled for this date.</p>
              ) : (
                bookings
                  .filter(b => b.start_time && b.start_time.startsWith(currentDate.toISOString().split('T')[0]) && b.status !== 'cancelled')
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                  .map(b => {
                    const isPendingLink = isPendingLinkBooking(b);
                    return (
                      <div
                        key={b.id}
                        onClick={() => { setSelectedBlockTime(null); setSelectedBooking(b); }}
                        className={`p-4 rounded-xl border cursor-pointer flex justify-between items-center transition ${
                          isPendingLink ? 'bg-red-50/40 border-red-200 hover:bg-red-50' : 'bg-white border-[#E5E7EB] hover:border-[#693F00]'
                        }`}
                      >
                        <div className="flex items-start space-x-3">
                          <span className={`w-3 h-3 rounded-full mt-1.5 flex-shrink-0 ${isPendingLink ? 'bg-red-500' : 'bg-emerald-500'}`} />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-serif text-lg text-[#2C332B]">{b.client_name}</p>
                              <span className={`text-[10px] px-2 py-0.5 uppercase rounded-full font-bold ${isPendingLink ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                {isPendingLink ? 'Pending Link' : 'Confirmed'}
                              </span>
                            </div>
                            <p className="text-xs text-[#693F00] font-medium">{b.override_reason || b.treatments?.title || 'Custom Appointment'} ({b.treatments?.duration_minutes || 60} mins)</p>
                            <p className="text-xs text-[#6B7280]">Time: {formatUTCTime(b.start_time)}</p>
                          </div>
                        </div>
                        <span className="text-xs text-[#693F00] font-semibold">View &rarr;</span>
                      </div>
                    );
                  })
              )}
            </div>
          )}
        </div>

        {/* Selected Booking Details Modal */}
        {selectedBooking && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white max-w-lg w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-start border-b pb-3">
                <div>
                  <h3 className="font-serif text-xl text-[#2C332B]">{selectedBooking.client_name}</h3>
                  <span className={`text-[10px] px-2 py-0.5 uppercase rounded-full font-bold ${isPendingLinkBooking(selectedBooking) ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-700'}`}>
                    {isPendingLinkBooking(selectedBooking) ? 'Pending Link' : (selectedBooking.status || 'Confirmed')}
                  </span>
                </div>
                <button onClick={() => { setSelectedBooking(null); setIsEditingBooking(false); }} className="text-xs text-gray-400 hover:text-black font-bold text-lg">&times;</button>
              </div>

              {isEditingBooking ? (
                <form onSubmit={handleSaveEditedBooking} className="space-y-3 text-xs pt-2">
                  <h4 className="font-semibold uppercase tracking-wider text-[#693F00]">Edit Appointment</h4>
                  <div>
                    <label className="block uppercase mb-1">Treatment or Package</label>
                    <select value={editTreatmentId} onChange={(e) => setEditTreatmentId(e.target.value)} className="w-full p-2.5 border rounded-xl bg-white">
                      <option value="">-- No Specific Treatment --</option>
                      {treatments.map(t => (
                        <option key={t.id} value={t.id}>{t.title} (£{t.price_gbp})</option>
                      ))}
                      <option value={BESPOKE_OPTION}>Bespoke Package (Custom)</option>
                    </select>
                  </div>

                  {editTreatmentId === BESPOKE_OPTION ? (
                    <div className="p-3.5 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-2.5">
                      <div>
                        <label className="block uppercase mb-1">Bespoke Package Name</label>
                        <input
                          type="text"
                          required
                          value={editBespokeTitle}
                          onChange={(e) => setEditBespokeTitle(e.target.value)}
                          placeholder="e.g. Full Body + Hot Stones Bespoke"
                          className="w-full p-2.5 bg-white border rounded-xl"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block uppercase mb-1">Duration (mins)</label>
                          <input
                            type="number"
                            min={15}
                            step={15}
                            required
                            value={editBespokeDuration}
                            onChange={(e) => setEditBespokeDuration(Number(e.target.value) || 60)}
                            className="w-full p-2.5 bg-white border rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block uppercase mb-1">Bespoke Price (£)</label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            required
                            value={editBespokePrice}
                            onChange={(e) => setEditBespokePrice(e.target.value)}
                            className="w-full p-2.5 bg-white border rounded-xl"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block uppercase mb-1">Bespoke Package Details</label>
                        <input
                          type="text"
                          value={editBespokeDetails}
                          onChange={(e) => setEditBespokeDetails(e.target.value)}
                          placeholder="Type what is included in the bespoke package..."
                          className="w-full p-2.5 bg-white border rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block uppercase mb-1">Price Override (£)</label>
                        <input type="number" step="0.01" value={editPriceOverride} onChange={(e) => setEditPriceOverride(e.target.value)} placeholder="Leave blank for standard price" className="w-full p-2.5 border rounded-xl" />
                      </div>
                      {editPriceOverride && (
                        <div>
                          <label className="block uppercase mb-1">Override Reason</label>
                          <input type="text" value={editOverrideReason} onChange={(e) => setEditOverrideReason(e.target.value)} placeholder="e.g. Family discount, VIP" className="w-full p-2.5 border rounded-xl" required />
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <label className="block uppercase mb-1">Date</label>
                    <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                  </div>
                  <div>
                    <label className="block uppercase mb-1">Time</label>
                    <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                  </div>

                  {!isPendingLinkBooking(selectedBooking) && selectedBooking.client_email && (
                    <div className="flex items-center space-x-2 py-2 bg-[#FAF9F6] p-3 rounded-xl border border-[#E5E7EB]">
                      <input
                        type="checkbox"
                        id="sendEmailCheckbox"
                        checked={sendEmailUpdate}
                        onChange={(e) => setSendEmailUpdate(e.target.checked)}
                        className="h-4 w-4 rounded border-stone-300 text-[#693F00] focus:ring-[#693F00] cursor-pointer"
                      />
                      <label htmlFor="sendEmailCheckbox" className="text-xs font-medium text-[#2C332B] select-none cursor-pointer">
                        Send update email notification to client
                      </label>
                    </div>
                  )}

                  <div className="flex space-x-2 pt-2">
                    <button type="button" onClick={() => setIsEditingBooking(false)} className="w-1/2 py-2.5 border rounded-xl uppercase font-semibold">Cancel</button>
                    <button type="submit" className="w-1/2 py-2.5 bg-[#693F00] text-white rounded-xl uppercase font-semibold">Save Changes</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="text-xs space-y-1.5 text-[#6B7280]">
                    <p><strong>Email:</strong> {selectedBooking.client_email || 'Pending client booking'}</p>
                    <p><strong>Phone:</strong> {selectedBooking.client_phone || 'Pending client booking'}</p>
                    <p><strong>Treatment:</strong> {selectedBooking.override_reason || selectedBooking.treatments?.title || 'Custom Appointment'} (£{selectedBooking.price_override ?? selectedBooking.treatments?.price_gbp ?? 0})</p>
                    {selectedBooking.price_override !== undefined && selectedBooking.price_override !== null && (
                      <p className="text-emerald-700 italic">Price overridden (Reason: {selectedBooking.override_reason})</p>
                    )}
                    <p><strong>Time:</strong> {selectedBooking.start_time ? new Date(selectedBooking.start_time).toLocaleDateString('en-GB') + ' ' + formatUTCTime(selectedBooking.start_time) : 'N/A'}</p>
                    <p className="font-semibold text-[#2C332B]">
                      Marketing Opt-In: <span className={selectedBooking.marketing_opt_in ? 'text-emerald-700 font-bold' : 'text-gray-500 font-normal'}>{selectedBooking.marketing_opt_in ? 'Yes (Opted In)' : 'No Consent'}</span>
                    </p>
                    {selectedBooking.notes && <p className="italic bg-[#FAF9F6] p-2.5 rounded-xl mt-2 whitespace-pre-line">Note: {selectedBooking.notes}</p>}
                  </div>

                  {/* Timestamped Post-Treatment Notes */}
                  <div className="pt-4 border-t space-y-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#693F00]">
                      <FileText className="w-3.5 h-3.5" />
                      Post-Treatment Notes (Saves to Treatment & CRM)
                    </span>
                    <form onSubmit={handleAddPostTreatmentNote} className="space-y-2">
                      <textarea
                        rows={2}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add post-treatment notes (stamped with UK date & time)..."
                        className="w-full p-2.5 bg-[#FAF9F6] border rounded-xl text-xs"
                      />
                      <button
                        type="submit"
                        disabled={savingNote || !noteInput.trim()}
                        className="px-4 py-2 bg-[#2C332B] text-white text-[10px] font-semibold uppercase tracking-wider rounded-xl hover:bg-black disabled:opacity-40 transition cursor-pointer"
                      >
                        {savingNote ? 'Saving Note...' : 'Save Post-Treatment Note'}
                      </button>
                    </form>

                    {parseNotesFromBooking(selectedBooking).length > 0 && (
                      <div className="space-y-2">
                        {parseNotesFromBooking(selectedBooking).map((entry) => (
                          <div key={entry.id} className="p-3 bg-[#FAF9F6] border rounded-xl space-y-1">
                            <span className="block text-[10px] font-semibold text-[#693F00]">{entry.uk_timestamp}</span>
                            <p className="text-[#2C332B] whitespace-pre-line">{entry.note}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Consultation Form Status</h4>
                    {selectedBooking?.consultations?.[0] ? (
                      <div className="p-4 bg-[#FAF9F6] border rounded-xl space-y-1.5 text-xs">
                        <p className="text-emerald-700 font-medium">✓ Form Completed</p>
                        <p><strong>Date of Birth:</strong> {selectedBooking.consultations[0].date_of_birth || selectedBooking.consultations[0].responses?.['Date of Birth'] || selectedBooking.consultations[0].responses?.date_of_birth || 'Not provided'}</p>
                        <p><strong>Medical:</strong> {selectedBooking.consultations[0].medical_conditions || 'None'}</p>
                        <p><strong>Allergies:</strong> {selectedBooking.consultations[0].allergies || 'None'}</p>
                        <p><strong>Pressure:</strong> {selectedBooking.consultations[0].pressure_preference || 'Standard'}</p>
                        <p><strong>Emergency:</strong> {selectedBooking.consultations[0].emergency_contact || 'None'}</p>
                        <p><strong>Medical Disclaimer:</strong> {selectedBooking.consultations[0].medical_disclaimer_accepted || selectedBooking.consultations[0].responses?.medical_disclaimer_accepted ? <span className="text-emerald-600 font-medium">✓ Accepted</span> : <span className="text-red-500 font-medium">Not Accepted</span>}</p>
                      </div>
                    ) : (
                      <div className="p-4 bg-[#FAF9F6] border rounded-xl space-y-2 text-xs">
                        <p className="text-amber-700 italic">No consultation form completed yet.</p>
                        {!isPendingLinkBooking(selectedBooking) && selectedBooking.client_email && (
                          <button
                            onClick={() => handleSendConsultationEmail(selectedBooking.id, selectedBooking.client_email, selectedBooking.client_name)}
                            className="mt-2 w-full py-2 bg-[#693F00] text-white text-[10px] uppercase rounded-lg flex items-center justify-center space-x-1"
                          >
                            <Send className="w-3 h-3" /> <span>Trigger Form Email</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <button onClick={() => setIsEditingBooking(true)} className="w-full py-2.5 bg-[#FAF9F6] border text-xs uppercase rounded-xl flex items-center justify-center space-x-1.5 hover:bg-gray-50">
                      <RefreshCw className="w-3.5 h-3.5" /> <span>Edit Appointment</span>
                    </button>
                    <button onClick={() => handleCancelBooking(selectedBooking.id)} className="w-full py-2.5 bg-red-50 text-red-600 border border-red-200 text-xs uppercase rounded-xl flex items-center justify-center space-x-1.5 hover:bg-red-100">
                      <XCircle className="w-3.5 h-3.5" /> <span>{isPendingLinkBooking(selectedBooking) ? 'Delete Pending Link' : 'Cancel Appointment'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Selected Blocked Time Modal */}
        {selectedBlockTime && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white max-w-md w-full rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex justify-between items-start border-b pb-3">
                <h3 className="font-serif text-xl text-amber-900">Edit Blocked Time</h3>
                <button onClick={() => setSelectedBlockTime(null)} className="text-xs text-gray-400 hover:text-black font-bold text-lg">&times;</button>
              </div>
              <form onSubmit={handleUpdateBlockedTime} className="space-y-3 text-xs">
                <div>
                  <label className="block uppercase mb-1 font-semibold">Date</label>
                  <input type="date" value={editBlockDate} onChange={(e) => setEditBlockDate(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                </div>
                <div>
                  <label className="block uppercase mb-1 font-semibold">Start Time</label>
                  <input type="time" value={editBlockStart} onChange={(e) => setEditBlockStart(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                </div>
                <div>
                  <label className="block uppercase mb-1 font-semibold">End Time</label>
                  <input type="time" value={editBlockEnd} onChange={(e) => setEditBlockEnd(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                </div>
                <div>
                  <label className="block uppercase mb-1 font-semibold">Reason</label>
                  <input type="text" value={editBlockReason} onChange={(e) => setEditBlockReason(e.target.value)} className="w-full p-2.5 border rounded-xl" required />
                </div>
                <div className="flex space-x-2 pt-2">
                  <button type="submit" className="w-1/2 py-2.5 bg-[#693F00] text-white uppercase rounded-xl font-semibold">Save</button>
                  <button type="button" onClick={() => handleRemoveBlock(selectedBlockTime.id)} className="w-1/2 py-2.5 bg-red-50 text-red-600 border border-red-200 uppercase rounded-xl flex items-center justify-center space-x-1 font-semibold">
                    <Trash2 className="w-3.5 h-3.5" /> <span>Remove</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Manual Booking Modal */}
        {isBookingModalOpen && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white max-w-lg w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-3">
                <h3 className="font-serif text-xl font-bold">Create Manual Booking</h3>
                <button onClick={() => setIsBookingModalOpen(false)} className="text-gray-400 hover:text-black font-bold text-lg">&times;</button>
              </div>

              <form onSubmit={handleManualBookingSubmit} className="space-y-4 text-sm">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Select Treatment or Package (Optional)</label>
                  <select
                    value={selectedTreatmentId}
                    onChange={(e) => setSelectedTreatmentId(e.target.value)}
                    className="w-full border p-2.5 rounded-xl bg-white"
                  >
                    <option value="">-- No Specific Treatment / Custom --</option>
                    {treatments.map((t) => (
                      <option key={t.id} value={t.id}>{t.title} ({t.duration_minutes} mins - £{t.price_gbp})</option>
                    ))}
                    <option value={BESPOKE_OPTION}>Bespoke Package (Custom)</option>
                  </select>
                </div>

                {selectedTreatmentId === BESPOKE_OPTION && (
                  <div className="p-3.5 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Bespoke Package Name</label>
                      <input
                        type="text"
                        required
                        value={manualBespokeTitle}
                        onChange={(e) => setManualBespokeTitle(e.target.value)}
                        placeholder="e.g. Back, Neck & Shoulders + Aromatherapy"
                        className="w-full border p-2.5 rounded-xl bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Duration (mins)</label>
                        <input
                          type="number"
                          min={15}
                          step={15}
                          required
                          value={manualBespokeDuration}
                          onChange={(e) => setManualBespokeDuration(Number(e.target.value) || 60)}
                          className="w-full border p-2.5 rounded-xl bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">Price (£)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          required
                          value={manualBespokePrice}
                          onChange={(e) => setManualBespokePrice(e.target.value)}
                          placeholder="e.g. 95"
                          className="w-full border p-2.5 rounded-xl bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Bespoke Package Details</label>
                      <input
                        type="text"
                        value={manualBespokeDetails}
                        onChange={(e) => setManualBespokeDetails(e.target.value)}
                        placeholder="Type what is included..."
                        className="w-full border p-2.5 rounded-xl bg-white"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-gray-700 mb-1">Booking Date</label>
                    <input
                      type="date"
                      value={bookingDateStr}
                      onChange={(e) => setBookingDateStr(e.target.value)}
                      className="w-full border p-2.5 rounded-xl text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-gray-700 mb-1">Time (Anytime)</label>
                    <input
                      type="time"
                      value={manualTime}
                      onChange={(e) => setManualTime(e.target.value)}
                      className="w-full border p-2.5 rounded-xl text-xs font-mono"
                      required
                    />
                  </div>
                </div>

                <div className="pt-2 border-t">
                  <label className="block font-medium text-gray-700 mb-1">Client Information</label>
                  <div className="flex space-x-2 mb-3">
                    <button
                      type="button"
                      onClick={() => setClientMode('existing')}
                      className={`flex-1 py-2 text-xs font-semibold uppercase rounded-lg border transition ${clientMode === 'existing' ? 'bg-[#693F00] text-white border-[#693F00]' : 'bg-gray-50 text-gray-700'}`}
                    >
                      Existing Client
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientMode('new')}
                      className={`flex-1 py-2 text-xs font-semibold uppercase rounded-lg border transition ${clientMode === 'new' ? 'bg-[#693F00] text-white border-[#693F00]' : 'bg-gray-50 text-gray-700'}`}
                    >
                      New Client
                    </button>
                  </div>

                  {clientMode === 'existing' ? (
                    <div>
                      {clients.length === 0 ? (
                        <p className="text-xs text-gray-500 italic">No existing CRM clients found.</p>
                      ) : (
                        <select
                          value={selectedExistingClientEmail}
                          onChange={(e) => setSelectedExistingClientEmail(e.target.value)}
                          className="w-full border p-2.5 rounded-xl bg-white text-xs"
                          required
                        >
                          <option value="">-- Choose client --</option>
                          {clients.map((c) => (
                            <option key={c.email} value={c.email}>{c.name} ({c.email})</option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <input type="text" placeholder="Full Name" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full border p-2.5 rounded-xl text-xs" required={clientMode === 'new'} />
                      <input type="email" placeholder="Email Address" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full border p-2.5 rounded-xl text-xs" required={clientMode === 'new'} />
                      <input type="tel" placeholder="Phone Number" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full border p-2.5 rounded-xl text-xs" />
                      <div className="flex items-center space-x-2 pt-1">
                        <input
                          type="checkbox"
                          id="manualOptIn"
                          checked={newMarketingOptIn}
                          onChange={(e) => setNewMarketingOptIn(e.target.checked)}
                          className="h-4 w-4 text-[#693F00]"
                        />
                        <label htmlFor="manualOptIn" className="text-xs font-medium text-gray-700 cursor-pointer">Opted in to marketing emails</label>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-gray-700 mb-1">Notes (Optional)</label>
                  <textarea rows={2} value={bookingNotes} onChange={(e) => setBookingNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2.5 rounded-xl text-xs" />
                </div>

                <div className="flex space-x-3 pt-4 border-t">
                  <button type="button" onClick={() => setIsBookingModalOpen(false)} className="w-1/2 py-2.5 border rounded-xl text-xs uppercase font-semibold">Cancel</button>
                  <button type="submit" disabled={isSubmittingBooking} className="w-1/2 py-2.5 bg-[#693F00] text-white rounded-xl text-xs uppercase font-semibold hover:bg-[#523100] transition disabled:opacity-50">
                    {isSubmittingBooking ? 'Booking...' : 'Confirm Booking'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}
