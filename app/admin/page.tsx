'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, Trash2, Plus, ArrowUp, ArrowDown, Calendar as CalendarIcon, Clock, X, Package, FileText, CreditCard, CheckCircle2 } from 'lucide-react';
import { formatUKDateTime } from '@/lib/formatDate';
import LinkGenerator from '@/app/admin/components/LinkGenerator';

interface PostTreatmentNote {
  id: string;
  booking_id?: string;
  treatment_title?: string;
  note: string;
  recorded_at?: string;
  uk_timestamp: string;
}

interface Booking {
  id: string;
  created_at?: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  start_time: string;
  end_time: string;
  notes: string;
  status: string;
  treatment_id?: string;
  marketing_opt_in?: boolean;
  marketing_opt_in_at?: string;
  price_override?: number | null;
  override_reason?: string | null;
  deposit_paid?: number | null;
  balance_due?: number | null;
  balance_paid_at?: string | null;
  voucher_code?: string | null;
  voucher_amount_applied?: number | null;
  receipt_ref?: string | null;
  stripe_session_id?: string | null;
  post_treatment_notes?: PostTreatmentNote[];
  latest_treatment_note?: string;
  treatments?: {
    id: string;
    title: string;
    duration_minutes: number;
    price_gbp: number;
  };
  consultations?: {
    id: string;
    date_of_birth?: string;
    medical_conditions: string;
    allergies: string;
    pressure_preference: string;
    emergency_contact: string;
    medical_disclaimer_accepted?: boolean;
    created_at: string;
    responses?: any;
  }[];
}

interface Treatment {
  id: string;
  title: string;
  description: string;
  duration_minutes: number;
  price_gbp: number;
}

interface Review {
  id: string;
  client_name: string;
  client_email?: string;
  reviewer_email?: string;
  booking_id?: string | null;
  rating: number;
  comment: string;
  is_visible: boolean;
  created_at: string;
}

interface PopupConfig {
  id?: string;
  is_active: boolean;
  title: string;
  description: string;
  button_text: string;
  link_url: string;
}

interface GalleryItem {
  id: string;
  title: string;
  image_url: string;
  display_order: number;
}

interface SocialLinkItem {
  id: string;
  platform: string;
  url: string;
  icon_url: string;
  is_active: boolean;
  display_order: number;
}

interface CustomField {
  id: string;
  form_type: string;
  field_label: string;
  field_type: string;
  options: string;
  is_required: boolean;
  display_order?: number;
}

interface FieldConfig {
  id: string;
  form_type: string;
  field_name: string;
  field_label: string;
  is_required: boolean;
  is_active: boolean;
  display_order?: number;
}

interface SiteTemplate {
  key: string;
  title?: string;
  subject?: string;
  content: string;
  button_text?: string;
  button_url?: string;
}

const DEFAULT_TEMPLATES: Record<string, { subject: string; content: string; button_text: string }> = {
  confirmation_email: {
    subject: 'Your Calm Drift Sanctuary Appointment Confirmed',
    content: 'Dear [Client Name],\n\nYour appointment for [Treatment Title] on [Date & Time] has been officially confirmed. We look forward to welcoming you.',
    button_text: 'Complete Digital Consultation'
  },
  reminder: {
    subject: 'Reminder: Your Calm Drift Sanctuary Appointment Tomorrow',
    content: 'Hi {{client_name}},\n\nJust a gentle reminder of your {{treatment_title}} appointment tomorrow at {{appointment_time}}.\n\nWe look forward to welcoming you.',
    button_text: 'Complete Digital Consultation'
  },
  reschedule_email: {
    subject: 'Appointment Rescheduled - Calm Drift Sanctuary',
    content: 'Dear [Client Name],\n\nYour appointment has been successfully rescheduled to a new time slot.',
    button_text: 'View Booking Details'
  },
  cancellation_email: {
    subject: 'Appointment Cancelled - Calm Drift Sanctuary',
    content: 'Dear [Client Name],\n\nWe are writing to confirm that your appointment for [Treatment Title] on [Date & Time] has been cancelled.',
    button_text: 'Book New Session'
  },
  consultation_email: {
    subject: 'Please Complete Your Calm Drift Sanctuary Consultation Form',
    content: 'Dear [Client Name],\n\nAs part of your preparation for your upcoming visit, please complete your intake consultation form securely online prior to arrival.',
    button_text: 'Complete Consultation Form'
  },
  review_email: {
    subject: 'Thank you for visiting Calm Drift Sanctuary',
    content: 'Dear [Client Name],\n\nWe hope you enjoyed your restorative experience with us. We would love to hear your feedback.',
    button_text: 'Leave a Review'
  },
  booking_thankyou: {
    subject: 'Thank you for your reservation',
    content: 'Thank you for booking with Calm Drift Sanctuary.',
    button_text: 'Return to Home'
  },
  consultation_thankyou: {
    subject: 'Consultation Submitted Successfully',
    content: 'Thank you for submitting your consultation form. Our practitioners have received your details.',
    button_text: 'Close Window'
  }
};

function getUKDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function formatUKTime(dateInput: string): string {
  return new Date(dateInput).toLocaleTimeString('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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

function getEffectivePrice(booking: Booking): number {
  if (booking.price_override !== null && booking.price_override !== undefined) {
    return Number(booking.price_override) || 0;
  }
  return Number(booking.treatments?.price_gbp || 0);
}

function computeRecalculatedBalance(
  newTotalPrice: number,
  depositPaid: number,
  voucherApplied: number,
  alreadyPaidBalance: boolean
): { balanceDue: number; extraOwedIfAlreadySettled: number } {
  const remainingAfterCredits = Math.max(
    0,
    Number((newTotalPrice - depositPaid - voucherApplied).toFixed(2))
  );
  if (alreadyPaidBalance) {
    return {
      balanceDue: 0,
      extraOwedIfAlreadySettled: remainingAfterCredits,
    };
  }
  return {
    balanceDue: remainingAfterCredits,
    extraOwedIfAlreadySettled: 0,
  };
}

async function triggerCancellationEmail(booking: Booking) {
  const res = await fetch('/api/admin/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'send_cancellation_email',
      id: booking.id,
      email: booking.client_email,
      name: booking.client_name,
      treatmentTitle: booking.treatments?.title || booking.override_reason || 'Treatment',
      appointmentTime: formatUKDateTime(booking.start_time),
      send_email: true,
    }),
  });
  return res;
}

export default function V2AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'overview' | 'crm' | 'cms' | 'links' | 'popup' | 'gallery' | 'social' | 'content' | 'templates' | 'forms' | 'reviews' | 'reports'>('overview');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const [postTreatmentNoteInput, setPostTreatmentNoteInput] = useState('');
  const [savingPostNote, setSavingPostNote] = useState(false);

  const [selectedPackageOption, setSelectedPackageOption] = useState<string>('');
  const [bespokeTitle, setBespokeTitle] = useState('');
  const [bespokeDuration, setBespokeDuration] = useState<number>(60);
  const [bespokePrice, setBespokePrice] = useState<string>('');
  const [bespokeNotes, setBespokeNotes] = useState('');
  const [savingBespoke, setSavingBespoke] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [markingBalancePaid, setMarkingBalancePaid] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [fieldConfigs, setFieldConfigs] = useState<FieldConfig[]>([]);
  const [templates, setTemplates] = useState<SiteTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [selectedClientKey, setSelectedClientKey] = useState<string | null>(null);
  const [editingClient, setEditingClient] = useState<{ name: string; email: string; phone: string } | null>(null);
  const [mergingTargetKey, setMergingTargetKey] = useState<string>('');

  const [popupConfig, setPopupConfig] = useState<PopupConfig>({
    is_active: false,
    title: 'Exclusive Offer',
    description: 'Enjoy 15% off your first sanctuary experience.',
    button_text: 'Claim Offer',
    link_url: '#',
  });

  const [heroHeading, setHeroHeading] = useState('rest, restore, and reconnect.');
  const [heroSubtext, setHeroSubtext] = useState('Tailored massages and holistic rituals designed to ease tension.');
  const [bookingTitle, setBookingTitle] = useState('reserve your session');
  const [bookingSubtext, setBookingSubtext] = useState('Select a holistic treatment below to begin your reservation.');
  const [inquiryHeading, setInquiryHeading] = useState('Or Submit an Inquiry Directly');
  const [galleryHeading, setGalleryHeading] = useState('Calm Drift Sanctuary Gallery');
  const [gallerySubtext, setGallerySubtext] = useState('A glimpse into our restorative space');
  const [reviewsHeading, setReviewsHeading] = useState('Client Experiences');
  const [reviewsSubtext, setReviewsSubtext] = useState('Words from those who have visited Calm Drift sanctuary');
  const [loadingText, setLoadingText] = useState('loading relaxation...');
  const [savingContent, setSavingContent] = useState(false);

  const [editingTreatment, setEditingTreatment] = useState<Partial<Treatment> | null>(null);

  const [newImageTitle, setNewImageTitle] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [savingGallery, setSavingGallery] = useState(false);

  const [newPlatform, setNewPlatform] = useState('');
  const [newSocialUrl, setNewSocialUrl] = useState('');
  const [newIconUrl, setNewIconUrl] = useState('');
  const [savingSocial, setSavingSocial] = useState(false);
  const [editingSocial, setEditingSocial] = useState<SocialLinkItem | null>(null);

  const [formTypeTab, setFormTypeTab] = useState<'booking' | 'contact' | 'consultation'>('booking');
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [isRequired, setIsRequired] = useState(false);
  const [editingDefaultField, setEditingDefaultField] = useState<FieldConfig | null>(null);

  const [editingTemplateKey, setEditingTemplateKey] = useState('confirmation_email');
  const [templateSubject, setTemplateSubject] = useState(DEFAULT_TEMPLATES.confirmation_email.subject);
  const [templateContent, setTemplateContent] = useState(DEFAULT_TEMPLATES.confirmation_email.content);
  const [templateButtonText, setTemplateButtonText] = useState(DEFAULT_TEMPLATES.confirmation_email.button_text);
  const [templateButtonUrl, setTemplateButtonUrl] = useState('');

  const openBookingModal = (booking: Booking) => {
    setSelectedBooking(booking);
    setPostTreatmentNoteInput('');

    const hasExistingBespoke = Boolean(booking.override_reason && booking.override_reason.toLowerCase().includes('bespoke'));
    const initialOption = hasExistingBespoke
      ? '__bespoke__'
      : (booking.treatment_id || booking.treatments?.id || '');

    setSelectedPackageOption(initialOption);

    const currentPrice = getEffectivePrice(booking);
    const currentDuration = booking.treatments?.duration_minutes || 60;

    setBespokeTitle(hasExistingBespoke ? (booking.override_reason || 'Bespoke Package') : '');
    setBespokeDuration(currentDuration);
    setBespokePrice(String(currentPrice));
    setBespokeNotes('');
  };

  const handlePackageDropdownChange = (value: string) => {
    setSelectedPackageOption(value);
    if (value === '__bespoke__') {
      if (!bespokeTitle.trim()) {
        setBespokeTitle(selectedBooking?.treatments?.title ? `${selectedBooking.treatments.title} Bespoke` : 'Bespoke Package');
      }
      if (!bespokePrice.trim() && selectedBooking) {
        setBespokePrice(String(getEffectivePrice(selectedBooking)));
      }
    }
  };

  const handleMarkBalancePaidInModal = async () => {
    if (!selectedBooking) return;
    setMarkingBalancePaid(true);
    try {
      const res = await fetch('/api/v2/bookings/mark-balance-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          paymentMethod: 'stripe_tap_to_pay',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not mark balance paid.');

      const paidAt = data.balance_paid_at || new Date().toISOString();
      setSelectedBooking({
        ...selectedBooking,
        balance_due: 0,
        balance_paid_at: paidAt,
      });
      loadData();
      alert('Remaining balance marked as paid (Stripe Tap to Pay).');
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setMarkingBalancePaid(false);
    }
  };

  const handleUpdateBookingStatus = async (newStatus: string) => {
    if (!selectedBooking) return;
    setUpdatingStatus(true);
    try {
      const shouldSendEmail = newStatus === 'cancelled';
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'update_booking_status',
          id: selectedBooking.id,
          status: newStatus,
          send_email: shouldSendEmail,
          email: selectedBooking.client_email,
          name: selectedBooking.client_name,
          treatmentTitle: selectedBooking.treatments?.title || selectedBooking.override_reason || 'Treatment',
          appointmentTime: formatUKDateTime(selectedBooking.start_time),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update booking status');

      if (shouldSendEmail) {
        await triggerCancellationEmail({ ...selectedBooking, status: newStatus });
      }

      setSelectedBooking({ ...selectedBooking, status: newStatus });
      loadData();
      alert(shouldSendEmail ? 'Booking cancelled and cancellation email sent.' : `Booking status updated to ${newStatus}.`);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddPostTreatmentNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !postTreatmentNoteInput.trim()) return;

    setSavingPostNote(true);
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'add_post_treatment_note',
          id: selectedBooking.id,
          note: postTreatmentNoteInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save post-treatment note');

      const newNote: PostTreatmentNote = data.note || {
        id: `note-${Date.now()}`,
        booking_id: selectedBooking.id,
        treatment_title: selectedBooking.treatments?.title || 'Treatment',
        note: postTreatmentNoteInput.trim(),
        uk_timestamp: formatUKDateTime(new Date().toISOString()),
      };

      const formattedLine = `[Post-Treatment · ${newNote.uk_timestamp} · ${newNote.treatment_title || 'Treatment'}] ${newNote.note}`;
      const updatedNotesText = selectedBooking.notes ? `${selectedBooking.notes}\n${formattedLine}` : formattedLine;
      const updatedList = [newNote, ...(selectedBooking.post_treatment_notes || [])];

      setSelectedBooking({
        ...selectedBooking,
        post_treatment_notes: updatedList,
        latest_treatment_note: formattedLine,
        notes: updatedNotesText,
      });
      setPostTreatmentNoteInput('');
      loadData();
      alert('Post-treatment note saved to treatment and CRM record.');
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSavingPostNote(false);
    }
  };

  const handleSaveTreatmentOrBespoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;

    const depositPaid = Number(selectedBooking.deposit_paid || 0);
    const voucherApplied = Number(selectedBooking.voucher_amount_applied || 0);
    const alreadyPaidBalance = Boolean(selectedBooking.balance_paid_at);

    setSavingBespoke(true);
    try {
      if (selectedPackageOption === '__bespoke__') {
        const numericPrice = Number(bespokePrice);
        if (!bespokeTitle.trim() || Number.isNaN(numericPrice)) {
          alert('Please enter a bespoke package name and valid price.');
          setSavingBespoke(false);
          return;
        }

        const startMs = new Date(selectedBooking.start_time).getTime();
        const computedEndTime = Number.isNaN(startMs)
          ? selectedBooking.end_time
          : new Date(startMs + (Number(bespokeDuration) || 60) * 60000).toISOString();

        const reasonLabel = bespokeNotes.trim()
          ? `Bespoke Package: ${bespokeTitle.trim()} (${bespokeDuration} mins) — ${bespokeNotes.trim()}`
          : `Bespoke Package: ${bespokeTitle.trim()} (${bespokeDuration} mins)`;

        const updatedNotes = bespokeNotes.trim()
          ? (selectedBooking.notes ? `${selectedBooking.notes}\n[Bespoke Package] ${reasonLabel}` : `[Bespoke Package] ${reasonLabel}`)
          : selectedBooking.notes;

        const { balanceDue, extraOwedIfAlreadySettled } = computeRecalculatedBalance(
          numericPrice,
          depositPaid,
          voucherApplied,
          alreadyPaidBalance
        );

        const res = await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'update_booking_full',
            id: selectedBooking.id,
            end_time: computedEndTime,
            price_override: numericPrice,
            override_reason: reasonLabel,
            balance_due: balanceDue,
            notes: updatedNotes,
            send_email: false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save bespoke package');

        setSelectedBooking({
          ...selectedBooking,
          end_time: computedEndTime,
          price_override: numericPrice,
          override_reason: reasonLabel,
          balance_due: balanceDue,
          notes: updatedNotes,
        });
        loadData();
        alert(
          extraOwedIfAlreadySettled > 0
            ? `Bespoke package saved. Previous balance was already marked paid — additional £${extraOwedIfAlreadySettled.toFixed(2)} owed for the price increase.`
            : `Bespoke package saved. Updated remaining balance due: £${balanceDue.toFixed(2)}.`
        );
      } else {
        const chosenTreatment = treatments.find((t) => t.id === selectedPackageOption);
        if (!chosenTreatment) {
          setSavingBespoke(false);
          return;
        }

        const startMs = new Date(selectedBooking.start_time).getTime();
        const computedEndTime = Number.isNaN(startMs)
          ? selectedBooking.end_time
          : new Date(startMs + (chosenTreatment.duration_minutes || 60) * 60000).toISOString();

        const newPrice = Number(chosenTreatment.price_gbp || 0);
        const { balanceDue, extraOwedIfAlreadySettled } = computeRecalculatedBalance(
          newPrice,
          depositPaid,
          voucherApplied,
          alreadyPaidBalance
        );

        const res = await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'update_booking_full',
            id: selectedBooking.id,
            treatment_id: chosenTreatment.id,
            end_time: computedEndTime,
            price_override: null,
            override_reason: null,
            balance_due: balanceDue,
            send_email: false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update treatment');

        setSelectedBooking({
          ...selectedBooking,
          treatment_id: chosenTreatment.id,
          treatments: chosenTreatment,
          end_time: computedEndTime,
          price_override: undefined,
          override_reason: undefined,
          balance_due: balanceDue,
        });
        loadData();
        alert(
          extraOwedIfAlreadySettled > 0
            ? `Treatment updated. Previous balance was already marked paid — additional £${extraOwedIfAlreadySettled.toFixed(2)} owed for the price increase.`
            : `Treatment updated. Updated remaining balance due: £${balanceDue.toFixed(2)}.`
        );
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSavingBespoke(false);
    }
  };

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
        setTreatments(data.treatments || []);
        if (data.popup) setPopupConfig(data.popup);
        setGallery(data.gallery || []);
        setSocialLinks(data.socialLinks || []);
        setCustomFields(data.customFields || []);

        const defaultsList = [
          { id: 'def-1', form_type: 'booking', field_name: 'client_name', field_label: 'Full Name', is_required: true, is_active: true, display_order: 1 },
          { id: 'def-2', form_type: 'booking', field_name: 'client_email', field_label: 'Email Address', is_required: true, is_active: true, display_order: 2 },
          { id: 'def-3', form_type: 'booking', field_name: 'client_phone', field_label: 'Phone Number', is_required: true, is_active: true, display_order: 3 },
          { id: 'def-4', form_type: 'booking', field_name: 'notes', field_label: 'Special Requests / Notes', is_required: false, is_active: true, display_order: 4 },

          { id: 'def-5', form_type: 'contact', field_name: 'client_name', field_label: 'Full Name', is_required: true, is_active: true, display_order: 1 },
          { id: 'def-6', form_type: 'contact', field_name: 'client_email', field_label: 'Email Address', is_required: true, is_active: true, display_order: 2 },
          { id: 'def-7', form_type: 'contact', field_name: 'client_phone', field_label: 'Phone Number', is_required: true, is_active: true, display_order: 3 },
          { id: 'def-8', form_type: 'contact', field_name: 'notes', field_label: 'Special Requests / Notes', is_required: false, is_active: true, display_order: 4 },

          { id: 'def-9', form_type: 'consultation', field_name: 'medical_conditions', field_label: 'Medical Conditions / Injuries', is_required: false, is_active: true, display_order: 1 },
          { id: 'def-10', form_type: 'consultation', field_name: 'allergies', field_label: 'Allergies', is_required: false, is_active: true, display_order: 2 },
          { id: 'def-11', form_type: 'consultation', field_name: 'pressure_preference', field_label: 'Massage Pressure Preference', is_required: false, is_active: true, display_order: 3 },
          { id: 'def-12', form_type: 'consultation', field_name: 'emergency_contact', field_label: 'Emergency Contact Details', is_required: true, is_active: true, display_order: 4 },
        ];

        const dbConfigs = data.fieldConfigs || [];
        const mergedFields = defaultsList.map(def => {
          const found = dbConfigs.find((c: any) => c.form_type === def.form_type && c.field_name === def.field_name);
          if (found) {
            return {
              ...def,
              id: found.id,
              field_label: found.field_label ?? def.field_label,
              is_required: found.is_required ?? def.is_required,
              is_active: found.is_active ?? def.is_active,
              display_order: found.display_order ?? def.display_order
            };
          }
          return def;
        });

        dbConfigs.forEach((dbC: any) => {
          if (!mergedFields.some(m => m.form_type === dbC.form_type && m.field_name === dbC.field_name)) {
            mergedFields.push(dbC);
          }
        });

        setFieldConfigs(mergedFields);

        const loadedTemplates = data.templates || [];
        setTemplates(loadedTemplates);

        const contentMap = (data.pageContent || []).reduce((acc: any, item: any) => {
          acc[item.key] = item.value;
          return acc;
        }, {});
        if (contentMap.hero_heading !== undefined) setHeroHeading(contentMap.hero_heading);
        if (contentMap.hero_subtext !== undefined) setHeroSubtext(contentMap.hero_subtext);
        if (contentMap.booking_title !== undefined) setBookingTitle(contentMap.booking_title);
        if (contentMap.booking_subtext !== undefined) setBookingSubtext(contentMap.booking_subtext);
        if (contentMap.inquiry_heading !== undefined) setInquiryHeading(contentMap.inquiry_heading);
        if (contentMap.gallery_heading !== undefined) setGalleryHeading(contentMap.gallery_heading);
        if (contentMap.gallery_subtext !== undefined) setGallerySubtext(contentMap.gallery_subtext);
        if (contentMap.reviews_heading !== undefined) setReviewsHeading(contentMap.reviews_heading);
        if (contentMap.reviews_subtext !== undefined) setReviewsSubtext(contentMap.reviews_subtext);
        if (contentMap.loading_text !== undefined) setLoadingText(contentMap.loading_text);

        const activeTmpl = loadedTemplates.find((t: any) => t.key === editingTemplateKey);
        const defaults = DEFAULT_TEMPLATES[editingTemplateKey] || { subject: '', content: '', button_text: '' };

        setTemplateSubject(activeTmpl?.subject || activeTmpl?.title || defaults.subject);
        setTemplateContent(activeTmpl?.content || defaults.content);
        setTemplateButtonText(activeTmpl?.button_text ?? defaults.button_text);
        setTemplateButtonUrl(activeTmpl?.button_url || '');

        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load admin data:', err);
        setLoading(false);
      });

    fetch('/api/reviews')
      .then((res) => res.json())
      .then((data) => {
        if (data.reviews) setReviews(data.reviews);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const nextSevenDays = Array.from({ length: 7 }, (_, idx) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + idx);
    const dateKey = getUKDateKey(date);

    const dayBookings = bookings
      .filter((b) => b.status !== 'cancelled' && b.start_time && getUKDateKey(b.start_time) === dateKey)
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

    const label = idx === 0
      ? `Today · ${date.toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' })}`
      : idx === 1
      ? `Tomorrow · ${date.toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' })}`
      : date.toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'short' });

    return {
      dateKey,
      label,
      bookings: dayBookings,
    };
  });

  const handleTemplateChange = (key: string) => {
    setEditingTemplateKey(key);
    const found = templates.find((t) => t.key === key);
    const defaults = DEFAULT_TEMPLATES[key] || { subject: '', content: '', button_text: '' };

    setTemplateSubject(found?.subject || found?.title || defaults.subject);
    setTemplateContent(found?.content || defaults.content);
    setTemplateButtonText(found?.button_text ?? defaults.button_text);
    setTemplateButtonUrl(found?.button_url || '');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      type: 'template',
      key: editingTemplateKey,
      title: templateSubject,
      subject: templateSubject,
      content: templateContent,
      button_text: templateButtonText,
      button_url: templateButtonUrl,
    };

    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setTemplates(prev => {
        const index = prev.findIndex(t => t.key === editingTemplateKey);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = { ...updated[index], ...payload };
          return updated;
        } else {
          return [...prev, payload];
        }
      });
      alert('Email template updated successfully!');
    } else {
      alert('Failed to update email template.');
    }
  };

  const clientsMap = bookings.reduce((acc, booking) => {
    const cleanName = (booking.client_name || '').trim().toLowerCase();
    const cleanEmail = (booking.client_email || '').trim().toLowerCase();
    const uniqueKey = `${cleanName}_${cleanEmail}`;

    if (!acc[uniqueKey]) {
      acc[uniqueKey] = {
        key: uniqueKey,
        name: booking.client_name,
        email: booking.client_email,
        phone: booking.client_phone,
        marketingOptIn: !!booking.marketing_opt_in,
        marketingOptInAt: booking.marketing_opt_in_at,
        bookings: [],
        consultations: [],
        treatmentNotes: [] as PostTreatmentNote[],
        totalSpend: 0,
      };
    }
    acc[uniqueKey].bookings.push(booking);
    const bookingNotes = parseNotesFromBooking(booking);
    for (const n of bookingNotes) {
      if (!acc[uniqueKey].treatmentNotes.some((existing) => existing.id === n.id || (existing.note === n.note && existing.uk_timestamp === n.uk_timestamp))) {
        acc[uniqueKey].treatmentNotes.push(n);
      }
    }
    if (booking.status !== 'cancelled') {
      acc[uniqueKey].totalSpend += getEffectivePrice(booking);
    }
    if (booking.marketing_opt_in) {
      acc[uniqueKey].marketingOptIn = true;
      acc[uniqueKey].marketingOptInAt = booking.marketing_opt_in_at || acc[uniqueKey].marketingOptInAt;
    }
    if (booking.consultations && booking.consultations.length > 0) {
      acc[uniqueKey].consultations.push(...booking.consultations);
    }
    return acc;
  }, {} as Record<string, { key: string; name: string; email: string; phone: string; marketingOptIn: boolean; marketingOptInAt?: string; bookings: Booking[]; consultations: any[]; treatmentNotes: PostTreatmentNote[]; totalSpend: number }>);

  const clientsList = Object.values(clientsMap);
  const selectedClient = selectedClientKey ? clientsMap[selectedClientKey] : null;

  const handleSaveClientDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient || !selectedClient) return;

    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'update_client_profile',
        old_email: selectedClient.email,
        old_name: selectedClient.name,
        new_name: editingClient.name,
        new_email: editingClient.email,
        new_phone: editingClient.phone,
      }),
    });

    const newKey = `${editingClient.name.trim().toLowerCase()}_${editingClient.email.trim().toLowerCase()}`;
    setSelectedClientKey(newKey);
    setEditingClient(null);
    loadData();
    alert('Client profile updated successfully!');
  };

  const handleMergeProfiles = async (targetKey: string) => {
    if (!selectedClient || !targetKey) return;
    const targetClient = clientsMap[targetKey];
    if (!targetClient) return;

    if (selectedClient.key === targetKey) {
      alert('Cannot merge a profile into itself.');
      return;
    }
    if (!confirm(`Are you sure you want to merge bookings from "${selectedClient.name}" (${selectedClient.email}) into "${targetClient.name}" (${targetClient.email})?`)) return;

    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'merge_client_profiles',
        source_email: selectedClient.email,
        source_name: selectedClient.name,
        target_email: targetClient.email,
      }),
    });

    if (res.ok) {
      setSelectedClientKey(targetKey);
      setMergingTargetKey('');
      loadData();
      alert('Profiles successfully merged!');
    } else {
      alert('Failed to merge profiles.');
    }
  };

  const handleDeleteClient = async (clientEmail: string, clientName: string) => {
    if (!confirm(`Are you sure you want to delete client record "${clientName}" (${clientEmail}) and all associated bookings?`)) return;
    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_client', email: clientEmail }),
    });

    if (res.ok) {
      setSelectedClientKey(null);
      loadData();
      alert('Client record successfully deleted.');
    } else {
      alert('Failed to delete client record.');
    }
  };

  const handleSendConsultationEmail = async (clientEmail: string, clientName: string, bookingId?: string) => {
    if (!confirm(`Send consultation intake form request email to ${clientName} (${clientEmail})?`)) return;
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'send_consultation_email', email: clientEmail, name: clientName, bookingId }),
    });
    alert('Consultation form email sent successfully!');
  };

  const handleSendReviewEmail = async (clientEmail: string, clientName: string, bookingId?: string) => {
    if (!confirm(`Send review request email to ${clientName} (${clientEmail})?`)) return;
    try {
      const matchedBooking = bookings.find(b => b.id === bookingId);
      const treatmentTitle = matchedBooking?.treatments?.title || '';
      const bookingDate = matchedBooking?.start_time ? formatUKDateTime(matchedBooking.start_time) : '';

      const res = await fetch('/api/admin/crm/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientEmail,
          clientName,
          treatmentTitle,
          bookingDate
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send review email');
      alert(`Review request successfully sent to ${clientEmail}!`);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleSaveTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTreatment) return;

    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingTreatment),
    });

    if (res.ok) {
      setEditingTreatment(null);
      loadData();
    } else {
      alert('Failed to save treatment.');
    }
  };

  const handleDeleteTreatment = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete "${title}"?`)) return;
    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_treatment', id }),
    });

    if (res.ok) {
      loadData();
    } else {
      alert('Failed to delete treatment.');
    }
  };

  const handleSavePopup = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'site_popup', ...popupConfig }),
    });
    alert('Promotional Popup settings updated!');
    loadData();
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContent(true);
    try {
      const keys = [
        { key: 'hero_heading', value: heroHeading },
        { key: 'hero_subtext', value: heroSubtext },
        { key: 'booking_title', value: bookingTitle },
        { key: 'booking_subtext', value: bookingSubtext },
        { key: 'inquiry_heading', value: inquiryHeading },
        { key: 'gallery_heading', value: galleryHeading },
        { key: 'gallery_subtext', value: gallerySubtext },
        { key: 'reviews_heading', value: reviewsHeading },
        { key: 'reviews_subtext', value: reviewsSubtext },
        { key: 'loading_text', value: loadingText },
      ];

      for (const item of keys) {
        await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'page_content', key: item.key, value: item.value }),
        });
      }

      alert('Website copy updated successfully!');
      loadData();
    } finally {
      setSavingContent(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSavingGallery(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (data.success && data.url) {
        setNewImageUrl(data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Failed to upload image');
    } finally {
      setSavingGallery(false);
    }
  };

  const handleAddGalleryImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newImageUrl) return;

    setSavingGallery(true);
    try {
      await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'gallery_image', title: newImageTitle || 'Calm Drift Sanctuary Space', image_url: newImageUrl }),
      });
      setNewImageTitle('');
      setNewImageUrl('');
      loadData();
    } finally {
      setSavingGallery(false);
    }
  };

  const handleDeleteGalleryImage = async (id: string) => {
    if (!confirm('Remove this image?')) return;
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_gallery_image', id }),
    });
    loadData();
  };

  const handleAddSocialLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlatform || !newSocialUrl) return;

    setSavingSocial(true);
    try {
      await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'social_link', platform: newPlatform, url: newSocialUrl, icon_url: newIconUrl, is_active: true }),
      });
      setNewPlatform('');
      setNewSocialUrl('');
      setNewIconUrl('');
      loadData();
    } finally {
      setSavingSocial(false);
    }
  };

  const handleSaveEditedSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSocial) return;

    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'social_link', ...editingSocial }),
    });
    setEditingSocial(null);
    loadData();
    alert('Social link updated successfully!');
  };

  const handleToggleSocial = async (link: SocialLinkItem) => {
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'social_link', ...link, is_active: !link.is_active }),
    });
    loadData();
  };

  const handleDeleteSocialLink = async (id: string) => {
    if (!confirm('Remove this social link?')) return;
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_social_link', id }),
    });
    loadData();
  };

  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldLabel) return;
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'custom_field',
        form_type: formTypeTab,
        field_label: fieldLabel,
        field_type: fieldType,
        options: fieldOptions,
        is_required: isRequired,
        display_order: customFields.length + 10
      }),
    });
    setFieldLabel('');
    setFieldOptions('');
    setIsRequired(false);
    loadData();
  };

  const handleDeleteCustomField = async (id: string) => {
    if (!confirm('Delete this custom field?')) return;
    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_custom_field', id }),
    });
    loadData();
  };

  const handleSaveDefaultFieldConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDefaultField) return;

    await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'field_config',
        id: editingDefaultField.id,
        form_type: editingDefaultField.form_type,
        field_name: editingDefaultField.field_name,
        field_label: editingDefaultField.field_label,
        is_required: Boolean(editingDefaultField.is_required),
        is_active: Boolean(editingDefaultField.is_active),
        display_order: editingDefaultField.display_order || 0
      }),
    });
    setEditingDefaultField(null);
    loadData();
    alert('Field configuration updated successfully!');
  };

  const handleMoveField = async (id: string, type: 'default' | 'custom', direction: 'up' | 'down') => {
    const list = type === 'default' ? [...filteredDefaultFields] : [...filteredCustomFields];
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return;

    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === list.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const updated = list.map((item, idx) => ({ ...item, display_order: idx }));

    if (type === 'default') {
      setFieldConfigs(prev => prev.map(fc => {
        const found = updated.find(u => u.id === fc.id);
        return found ? { ...fc, display_order: found.display_order } : fc;
      }));
      for (const item of updated) {
        await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'field_config', ...item }),
        });
      }
    } else {
      setCustomFields(prev => prev.map(cf => {
        const found = updated.find(u => u.id === cf.id);
        return found ? { ...cf, display_order: found.display_order } : cf;
      }));
      for (const item of updated) {
        await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'update_custom_field_order', id: item.id, display_order: item.display_order }),
        });
      }
    }
    loadData();
  };

  const filteredDefaultFields = fieldConfigs.filter((fc) => fc.form_type === formTypeTab).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
  const filteredCustomFields = customFields.filter((cf) => cf.form_type === formTypeTab).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

  const totalRevenue = bookings
    .filter(b => b.status !== 'cancelled')
    .reduce((acc, b) => acc + getEffectivePrice(b), 0);

  const completedBookingsCount = bookings.filter(b => b.status !== 'cancelled').length;
  const averageBookingValue = completedBookingsCount > 0 ? Math.round(totalRevenue / completedBookingsCount) : 0;

  const modalDepositPaid = selectedBooking ? Number(selectedBooking.deposit_paid || 0) : 0;
  const modalVoucherApplied = selectedBooking ? Number(selectedBooking.voucher_amount_applied || 0) : 0;
  const modalAlreadyPaidBalance = Boolean(selectedBooking?.balance_paid_at);
  const modalDraftPrice = selectedBooking
    ? selectedPackageOption === '__bespoke__'
      ? Number(bespokePrice || 0)
      : Number(treatments.find((t) => t.id === selectedPackageOption)?.price_gbp ?? getEffectivePrice(selectedBooking))
    : 0;
  const modalBalanceCalc = computeRecalculatedBalance(
    modalDraftPrice,
    modalDepositPaid,
    modalVoucherApplied,
    modalAlreadyPaidBalance
  );

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#2C332B] font-sans p-4 sm:p-8 md:p-12">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#E5E7EB] pb-6 gap-4">
          <div>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00] hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Calm Drift Sanctuary · v2 Operating Hub (/v2/admin)</span>
            </button>
            <h1 className="font-serif text-3xl md:text-4xl text-[#2C332B] mt-1">Practitioner Admin Portal</h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Prominent Availability Windows CTA */}
            <Link
              href="/v2/admin/calendar"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#693F00] hover:bg-[#523100] text-white text-xs font-semibold uppercase tracking-wider shadow-sm transition whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Availability Windows</span>
            </Link>

            {/* Mobile Dropdown Menu Selector */}
            <div className="block md:hidden w-full">
              <select
                value={activeTab}
                onChange={(e) => setActiveTab(e.target.value as any)}
                className="w-full p-3 bg-white border border-[#E5E7EB] rounded-2xl text-xs font-semibold uppercase tracking-wider text-[#2C332B] shadow-sm focus:outline-none focus:border-[#693F00]"
              >
                <option value="overview">Next 7 Days</option>
                <option value="crm">CRM Client Records</option>
                <option value="cms">Treatments & Pricing</option>
                <option value="links">Link Generator</option>
                <option value="reports">Financial Reports</option>
                <option value="reviews">Reviews Moderation</option>
                <option value="popup">Promotional Popup</option>
                <option value="gallery">Gallery CMS</option>
                <option value="social">Social Links CMS</option>
                <option value="forms">Form Builder</option>
                <option value="templates">Email Templates</option>
                <option value="content">Website Copy CMS</option>
              </select>
            </div>

            {/* Desktop Pill Navigation */}
            <div className="hidden md:flex flex-wrap bg-white p-1 rounded-full border border-[#E5E7EB] shadow-sm items-center gap-1">
              <Link href="/v2/admin/calendar" className="px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:text-[#2C332B] transition">
                Availability Windows ↗️
              </Link>
              <Link href="/v2/book" className="px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-[#6B7280] hover:text-[#2C332B] transition">
                v2 Book ↗️
              </Link>
              <Link href="/v2/vouchers" className="px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:text-[#2C332B] transition">
                v2 Vouchers ↗️
              </Link>
              <Link href="/admin/loyalty" className="px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-[#6B7280] hover:text-[#2C332B] transition">
                Loyalty ↗️
              </Link>
              <Link href="/admin/receipts" className="px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:text-[#2C332B] transition">
                Receipts ↗️
              </Link>
              <button onClick={() => setActiveTab('crm')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'crm' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                CRM
              </button>
              <button onClick={() => setActiveTab('cms')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'cms' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Treatments
              </button>
              <button onClick={() => setActiveTab('links')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'links' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Link Generator
              </button>
              <button onClick={() => setActiveTab('reports')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'reports' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Reports
              </button>
              <button onClick={() => setActiveTab('reviews')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'reviews' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Reviews
              </button>
              <button onClick={() => setActiveTab('popup')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'popup' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Popup
              </button>
              <button onClick={() => setActiveTab('gallery')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'gallery' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Gallery
              </button>
              <button onClick={() => setActiveTab('social')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'social' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Socials
              </button>
              <button onClick={() => setActiveTab('forms')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'forms' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Form Builder
              </button>
              <button onClick={() => setActiveTab('templates')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'templates' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Emails & Thanks
              </button>
              <button onClick={() => setActiveTab('content')} className={`px-3 py-2 rounded-full text-xs font-semibold uppercase tracking-wider transition ${activeTab === 'content' ? 'bg-[#693F00] text-white' : 'text-[#6B7280]'}`}>
                Copy CMS
              </button>
            </div>

            {/* Quick Links for Mobile Sub-pages */}
            <div className="flex md:hidden items-center justify-between gap-2 px-1 overflow-x-auto py-1">
              <Link href="/v2/admin/calendar" className="text-xs font-semibold uppercase tracking-wider text-[#693F00] underline whitespace-nowrap">Availability Windows ↗️</Link>
              <Link href="/v2/book" className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] underline whitespace-nowrap">v2 Book ↗️</Link>
              <Link href="/v2/vouchers" className="text-xs font-semibold uppercase tracking-wider text-[#693F00] underline whitespace-nowrap">v2 Vouchers ↗️</Link>
              <Link href="/admin/receipts" className="text-xs font-semibold uppercase tracking-wider text-[#693F00] underline whitespace-nowrap">Receipts ↗️</Link>
            </div>
          </div>
        </header>

        {activeTab === 'overview' && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#693F00]" />
                <div>
                  <h2 className="font-serif text-2xl text-[#2C332B]">Next 7 Days</h2>
                  <p className="text-xs text-[#6B7280]">Click any appointment to inspect booking timestamp, deposit/balance, edit treatment or price, or log notes</p>
                </div>
              </div>
              <Link
                href="/v2/admin/calendar"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF9F6] border border-[#693F00] text-xs font-semibold uppercase tracking-wider text-[#693F00] hover:bg-[#693F00] hover:text-white transition whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Set Availability Windows &rarr;</span>
              </Link>
            </div>

            {loading ? (
              <p className="text-xs text-[#6B7280] py-4">Loading upcoming schedule...</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {nextSevenDays.map((day) => (
                  <div key={day.dateKey} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#693F00]">{day.label}</span>
                      <span className="text-[11px] font-medium text-[#6B7280]">
                        {day.bookings.length} {day.bookings.length === 1 ? 'appointment' : 'appointments'}
                      </span>
                    </div>

                    {day.bookings.length === 0 ? (
                      <div className="px-4 py-2.5 rounded-xl bg-[#FAF9F6] border border-dashed border-[#E5E7EB] text-xs text-[#9CA3AF]">
                        No appointments booked
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {day.bookings.map((b) => {
                          const effectivePrice = getEffectivePrice(b);
                          const balanceDue = Number(b.balance_due ?? 0);

                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => openBookingModal(b)}
                              className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] hover:border-[#693F00] cursor-pointer transition text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="font-mono font-semibold text-[#693F00] bg-white px-2.5 py-1 rounded-lg border border-[#E5E7EB]">
                                  {formatUKTime(b.start_time)}{b.end_time ? ` – ${formatUKTime(b.end_time)}` : ''}
                                </span>
                                <span className="font-semibold text-sm text-[#2C332B]">{b.client_name}</span>
                                <span className="text-[#4B5563]">
                                  {b.treatments?.title || 'Treatment'}
                                  {b.treatments?.duration_minutes ? ` (${b.treatments.duration_minutes} mins)` : ''}
                                </span>
                                {b.receipt_ref && (
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E5E7EB] text-[#6B7280]">
                                    {b.receipt_ref}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 self-end sm:self-center">
                                {balanceDue > 0 && !b.balance_paid_at && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#693F00] font-semibold text-[11px]">
                                    Bal £{balanceDue.toFixed(2)} due
                                  </span>
                                )}
                                <span className="capitalize px-2 py-0.5 rounded-full bg-white border border-[#E5E7EB] text-[11px] text-[#4B5563]">
                                  {b.status}
                                </span>
                                <span className="font-semibold text-[#2C332B]">£{effectivePrice.toFixed(2)}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'crm' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className={`${selectedClient ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-4`}>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Client Records ({clientsList.length})</h2>
              <div className="grid gap-3">
                {clientsList.map((client) => (
                  <div key={client.key} onClick={() => setSelectedClientKey(client.key)} className={`p-6 bg-white rounded-2xl border cursor-pointer flex justify-between items-center transition ${selectedClientKey === client.key ? 'border-[#693F00] shadow-sm' : 'border-[#E5E7EB]'}`}>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="font-serif text-xl text-[#2C332B]">{client.name}</h3>
                        <span className={`text-[10px] px-2 py-0.5 uppercase rounded-full font-bold ${client.marketingOptIn ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                          {client.marketingOptIn ? 'Opted In' : 'No Consent'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280]">{client.email} • {client.phone} • £{client.totalSpend} total spend ({client.bookings.length} bookings)</p>
                    </div>
                    <span className="text-xs text-[#693F00]">View Profile &rarr;</span>
                  </div>
                ))}
              </div>
            </div>

            {selectedClient && (
              <div className="bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-[#693F00]">Client Profile</span>
                    <h3 className="font-serif text-2xl text-[#2C332B] mt-0.5">{selectedClient.name}</h3>
                  </div>
                  <button onClick={() => setSelectedClientKey(null)} className="text-xs text-[#6B7280] hover:text-black">Close</button>
                </div>

                <div className="space-y-3 pt-2 border-t text-xs">
                  <div className="flex justify-between items-center"><span className="text-[#6B7280]">Email:</span><span className="font-medium">{selectedClient.email}</span></div>
                  <div className="flex justify-between items-center"><span className="text-[#6B7280]">Phone:</span><span className="font-medium">{selectedClient.phone}</span></div>
                  <div className="flex justify-between items-center"><span className="text-[#6B7280]">Total Spend:</span><span className="font-medium text-[#693F00]">£{selectedClient.totalSpend}</span></div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#6B7280]">Marketing Opt-In:</span>
                    <span className={`font-medium ${selectedClient.marketingOptIn ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {selectedClient.marketingOptIn ? `Yes (${selectedClient.marketingOptInAt ? formatUKDateTime(selectedClient.marketingOptInAt) : 'Recorded'})` : 'No'}
                    </span>
                  </div>
                </div>

                <div className="flex space-x-2 pt-2">
                  <button onClick={() => setEditingClient({ name: selectedClient.name, email: selectedClient.email, phone: selectedClient.phone })} className="w-1/2 py-2 bg-[#FAF9F6] border text-xs uppercase rounded-xl">Edit Details</button>
                  <button onClick={() => handleDeleteClient(selectedClient.email, selectedClient.name)} className="w-1/2 py-2 bg-red-50 text-red-600 border border-red-200 text-xs uppercase rounded-xl hover:bg-red-100 transition">Delete Client</button>
                </div>

                <div className="pt-4 border-t space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Merge into Another Profile</h4>
                  <div className="flex space-x-2">
                    <select
                      value={mergingTargetKey}
                      onChange={(e) => setMergingTargetKey(e.target.value)}
                      className="w-full p-2 border rounded-xl text-xs bg-white"
                    >
                      <option value="">Select target client profile...</option>
                      {clientsList.filter(c => c.key !== selectedClient.key).map(c => (
                        <option key={c.key} value={c.key}>{c.name} ({c.email})</option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleMergeProfiles(mergingTargetKey)}
                      className="px-3 py-2 bg-[#693F00] text-white text-[10px] uppercase rounded-xl font-semibold whitespace-nowrap"
                    >
                      Merge
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t space-y-3">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Associated Bookings ({selectedClient.bookings.length})</h4>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {selectedClient.bookings.map((b) => {
                      const effectivePrice = getEffectivePrice(b);
                      return (
                        <div key={b.id} className="p-3 bg-[#FAF9F6] border rounded-xl text-xs space-y-1">
                          <div className="flex justify-between items-center">
                            <strong>{b.treatments?.title || 'Treatment'}</strong> (£{effectivePrice} {b.price_override !== null && b.price_override !== undefined ? '(Overridden)' : ''})
                            <div className="flex items-center space-x-3">
                              <button
                                onClick={() => handleSendConsultationEmail(selectedClient.email, selectedClient.name, b.id)}
                                className="text-[10px] text-[#693F00] underline hover:text-black"
                              >
                                Send Intake Form
                              </button>
                              <button
                                onClick={() => handleSendReviewEmail(selectedClient.email, selectedClient.name, b.id)}
                                className="text-[10px] text-amber-700 underline hover:text-black"
                              >
                                Send Review Request
                              </button>
                            </div>
                          </div>
                          <p className="text-gray-500">{formatUKDateTime(b.start_time)} • <span className="capitalize">{b.status}</span></p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Post-Treatment Notes History ({selectedClient.treatmentNotes.length})</h4>
                  {selectedClient.treatmentNotes.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedClient.treatmentNotes.map((item) => (
                        <div key={item.id} className="p-3 bg-[#FAF9F6] border rounded-xl text-xs space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-semibold text-[#693F00]">
                            <span>{item.uk_timestamp}</span>
                            {item.treatment_title && <span>{item.treatment_title}</span>}
                          </div>
                          <p className="text-[#2C332B] whitespace-pre-line">{item.note}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280] italic">No timestamped post-treatment notes logged yet.</p>
                  )}
                </div>

                <div className="pt-4 border-t space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Consultation Forms</h4>
                  {selectedClient.consultations.length > 0 ? (
                    <div className="p-4 bg-[#FAF9F6] border rounded-xl space-y-2 text-xs">
                      <p><strong>Date of Birth:</strong> {selectedClient.consultations[0].date_of_birth || selectedClient.consultations[0].responses?.['Date of Birth'] || selectedClient.consultations[0].responses?.date_of_birth || 'Not provided'}</p>
                      <p><strong>Medical:</strong> {selectedClient.consultations[0].medical_conditions || 'None'}</p>
                      <p><strong>Allergies:</strong> {selectedClient.consultations[0].allergies || 'None'}</p>
                      <p><strong>Pressure:</strong> {selectedClient.consultations[0].pressure_preference || 'Standard'}</p>
                      <p><strong>Emergency:</strong> {selectedClient.consultations[0].emergency_contact || 'None'}</p>
                      <p><strong>Medical Disclaimer:</strong> {selectedClient.consultations[0].medical_disclaimer_accepted || selectedClient.consultations[0].responses?.medical_disclaimer_accepted ? <span className="text-emerald-600 font-medium">✓ Accepted</span> : <span className="text-red-500 font-medium">Not Accepted</span>}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280] italic">No consultation form completed yet.</p>
                  )}
                </div>
              </div>
            )}

            {editingClient && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                <div className="bg-white max-w-md w-full rounded-2xl p-6 space-y-4">
                  <h3 className="font-serif text-xl">Edit Client Details</h3>
                  <form onSubmit={handleSaveClientDetails} className="space-y-3">
                    <div>
                      <label className="block text-xs uppercase mb-1">Name</label>
                      <input type="text" required value={editingClient.name} onChange={(e) => setEditingClient({ ...editingClient, name: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs uppercase mb-1">Email</label>
                      <input type="email" required value={editingClient.email} onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs uppercase mb-1">Phone</label>
                      <input type="text" required value={editingClient.phone} onChange={(e) => setEditingClient({ ...editingClient, phone: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div className="flex space-x-3 pt-2">
                      <button type="button" onClick={() => setEditingClient(null)} className="w-1/2 py-2.5 border rounded-full text-xs uppercase">Cancel</button>
                      <button type="submit" className="w-1/2 py-2.5 bg-[#693F00] text-white rounded-full text-xs uppercase">Save Profile</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'cms' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Treatments & Discounts</h2>
              <button onClick={() => setEditingTreatment({ title: '', description: '', duration_minutes: 60, price_gbp: 85 })} className="px-4 py-2 bg-[#693F00] text-white text-xs font-semibold uppercase tracking-wider rounded-full">
                <Plus className="w-3.5 h-3.5 inline mr-1" /> Add Treatment
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {treatments.map((t) => (
                <div key={t.id} className="bg-white p-6 rounded-2xl border space-y-3 flex flex-col justify-between">
                  <div>
                    <h3 className="font-serif text-xl">{t.title}</h3>
                    <p className="text-xs text-[#6B7280] mt-1">{t.description}</p>
                    <p className="text-xs font-semibold text-[#693F00] mt-2">£{t.price_gbp} ({t.duration_minutes} mins)</p>
                  </div>
                  <div className="flex space-x-2 pt-2">
                    <button onClick={() => setEditingTreatment(t)} className="w-1/2 py-2 bg-[#FAF9F6] border text-xs uppercase rounded-xl">Edit</button>
                    <button onClick={() => handleDeleteTreatment(t.id, t.title)} className="w-1/2 py-2 bg-red-50 text-red-600 border border-red-200 text-xs uppercase rounded-xl hover:bg-red-100 transition">Delete</button>
                  </div>
                </div>
              ))}
            </div>

            {editingTreatment && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                <div className="bg-white max-w-lg w-full rounded-2xl p-6 space-y-4">
                  <h3 className="font-serif text-2xl">Edit Treatment</h3>
                  <form onSubmit={handleSaveTreatment} className="space-y-4">
                    <input type="text" required value={editingTreatment.title || ''} onChange={(e) => setEditingTreatment({ ...editingTreatment, title: e.target.value })} className="w-full p-3 border rounded-xl text-sm" placeholder="Title" />
                    <textarea rows={2} value={editingTreatment.description || ''} onChange={(e) => setEditingTreatment({ ...editingTreatment, description: e.target.value })} className="w-full p-3 border rounded-xl text-sm" placeholder="Description" />
                    <div className="grid grid-cols-2 gap-4">
                      <input type="number" value={editingTreatment.duration_minutes || 60} onChange={(e) => setEditingTreatment({ ...editingTreatment, duration_minutes: parseInt(e.target.value) })} className="w-full p-3 border rounded-xl text-sm" placeholder="Duration" />
                      <input type="number" value={editingTreatment.price_gbp || 85} onChange={(e) => setEditingTreatment({ ...editingTreatment, price_gbp: parseFloat(e.target.value) })} className="w-full p-3 border rounded-xl text-sm" placeholder="Price" />
                    </div>
                    <div className="flex space-x-3 pt-2">
                      <button type="button" onClick={() => setEditingTreatment(null)} className="w-1/2 py-3 border rounded-full text-xs uppercase">Cancel</button>
                      <button type="submit" className="w-1/2 py-3 bg-[#693F00] text-white rounded-full text-xs uppercase">Save</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'links' && <LinkGenerator />}

        {activeTab === 'reports' && (
          <div className="max-w-4xl bg-white p-6 sm:p-8 rounded-2xl border space-y-8">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Financial & Performance Reports</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">Overview of revenue, booking volumes, and performance metrics.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="p-6 bg-[#FAF9F6] border rounded-2xl space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Total Revenue</span>
                <p className="font-serif text-3xl text-[#693F00]">£{totalRevenue}</p>
                <p className="text-[11px] text-gray-500">From all confirmed appointments</p>
              </div>

              <div className="p-6 bg-[#FAF9F6] border rounded-2xl space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Confirmed Bookings</span>
                <p className="font-serif text-3xl text-[#2C332B]">{completedBookingsCount}</p>
                <p className="text-[11px] text-gray-500">Active reservations logged</p>
              </div>

              <div className="p-6 bg-[#FAF9F6] border rounded-2xl space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Avg. Booking Value</span>
                <p className="font-serif text-3xl text-[#693F00]">£{averageBookingValue}</p>
                <p className="text-[11px] text-gray-500">Per treatment session</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="max-w-4xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Client Reviews Moderation</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">Back-end reviewer details are visible here for your records; toggle reviews to control public homepage display.</p>
            </div>

            <div className="space-y-3">
              {reviews.length === 0 ? (
                <p className="text-xs text-gray-400 italic py-6">No client reviews submitted yet.</p>
              ) : (
                reviews.map((review) => {
                  const identifiedEmail = review.reviewer_email || review.client_email || '';
                  return (
                    <div key={review.id} className="p-4 bg-[#FAF9F6] border rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm text-[#2C332B]">{review.client_name}</span>
                          <span className="text-xs text-amber-600 font-semibold">★ {review.rating}/5</span>
                          {identifiedEmail && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#E5E7EB] text-[#4B5563]">
                              {identifiedEmail}
                            </span>
                          )}
                          {review.booking_id && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#693F00] font-mono">
                              Booking #{String(review.booking_id).slice(0, 8)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600 italic">"{review.comment}"</p>
                      </div>

                      <button
                        onClick={async () => {
                          const newStatus = !review.is_visible;
                          const res = await fetch('/api/admin/reviews', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: review.id, is_visible: newStatus }),
                          });
                          if (res.ok) {
                            setReviews(reviews.map(r => r.id === review.id ? { ...r, is_visible: newStatus } : r));
                          } else {
                            alert('Failed to update review visibility');
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${
                          review.is_visible
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                        }`}
                      >
                        {review.is_visible ? 'Visible on Site' : 'Hidden'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === 'popup' && (
          <div className="max-w-2xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <h2 className="font-serif text-2xl">Promotional Overlay Modal</h2>
            <form onSubmit={handleSavePopup} className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-[#FAF9F6] border rounded-xl">
                <span>Popup Active</span>
                <input type="checkbox" checked={popupConfig.is_active} onChange={(e) => setPopupConfig({ ...popupConfig, is_active: e.target.checked })} className="h-5 w-5 text-[#693F00]" />
              </div>
              <input type="text" value={popupConfig.title} onChange={(e) => setPopupConfig({ ...popupConfig, title: e.target.value })} className="w-full p-3 border rounded-xl text-sm" placeholder="Title" />
              <textarea rows={3} value={popupConfig.description} onChange={(e) => setPopupConfig({ ...popupConfig, description: e.target.value })} className="w-full p-3 border rounded-xl text-sm" placeholder="Description" />
              <button type="submit" className="w-full py-4 bg-[#693F00] text-white text-xs uppercase tracking-widest rounded-full">Save Settings</button>
            </form>
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="max-w-3xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Photo Gallery CMS</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">Add or remove images displayed in the website photo gallery.</p>
            </div>

            <form onSubmit={handleAddGalleryImage} className="space-y-4 p-4 bg-[#FAF9F6] border rounded-2xl">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2C332B]">Add New Gallery Image</h3>
              <input type="text" placeholder="Image Title" value={newImageTitle} onChange={(e) => setNewImageTitle(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />

              <div className="space-y-1">
                <label className="block text-xs text-[#6B7280]">Upload Image File from Computer</label>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="w-full text-xs text-[#6B7280] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#693F00] file:text-white hover:file:bg-[#523100]" />
              </div>

              <input type="url" required placeholder="Or Image URL" value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />

              <button type="submit" disabled={savingGallery} className="w-full py-3 bg-[#693F00] text-white text-xs uppercase tracking-widest rounded-full">
                {savingGallery ? 'Processing...' : 'Add Image to Gallery'}
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Current Gallery Images ({gallery.length})</h3>
              <div className="grid gap-3">
                {gallery.map((img) => (
                  <div key={img.id} className="flex items-center justify-between p-3 border rounded-xl bg-white">
                    <div className="flex items-center space-x-3">
                      <img src={img.image_url} alt={img.title} className="w-12 h-12 object-cover rounded-lg" />
                      <span className="text-sm font-medium text-[#2C332B]">{img.title}</span>
                    </div>
                    <button onClick={() => handleDeleteGalleryImage(img.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'social' && (
          <div className="max-w-3xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Footer Social Icons & Links CMS</h2>
            </div>

            <form onSubmit={handleAddSocialLink} className="space-y-4 p-4 bg-[#FAF9F6] border rounded-2xl">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2C332B]">Add Social Platform</h3>
              <input type="text" required placeholder="Platform Name (e.g. Instagram)" value={newPlatform} onChange={(e) => setNewPlatform(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />
              <input type="url" required placeholder="Profile URL" value={newSocialUrl} onChange={(e) => setNewSocialUrl(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />
              <input type="url" placeholder="Custom Icon Image URL (Optional)" value={newIconUrl} onChange={(e) => setNewIconUrl(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />
              <button type="submit" disabled={savingSocial} className="w-full py-3 bg-[#693F00] text-white text-xs uppercase tracking-widest rounded-full">
                {savingSocial ? 'Adding...' : 'Add Social Link'}
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Configured Social Links ({socialLinks.length})</h3>
              <div className="grid gap-3">
                {socialLinks.map((link) => (
                  <div key={link.id} className="flex items-center justify-between p-4 border rounded-xl bg-white">
                    <div className="flex items-center space-x-4">
                      <input type="checkbox" checked={link.is_active} onChange={() => handleToggleSocial(link)} className="h-4 w-4 text-[#693F00] rounded" />
                      <div className="flex items-center space-x-3">
                        {link.icon_url && <img src={link.icon_url} alt={link.platform} className="w-5 h-5 object-contain rounded-full" />}
                        <div>
                          <p className="text-sm font-medium text-[#2C332B]">{link.platform}</p>
                          <p className="text-xs text-[#6B7280] truncate max-w-xs">{link.url}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button onClick={() => setEditingSocial(link)} className="px-3 py-1.5 border bg-gray-50 text-xs uppercase rounded-lg hover:bg-gray-100 transition">Edit</button>
                      <button onClick={() => handleDeleteSocialLink(link.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {editingSocial && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                <div className="bg-white max-w-md w-full rounded-2xl p-6 space-y-4">
                  <h3 className="font-serif text-xl">Edit Social Link</h3>
                  <form onSubmit={handleSaveEditedSocial} className="space-y-3">
                    <div>
                      <label className="block text-xs uppercase mb-1">Platform Name</label>
                      <input type="text" required value={editingSocial.platform} onChange={(e) => setEditingSocial({ ...editingSocial, platform: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs uppercase mb-1">Profile URL</label>
                      <input type="url" required value={editingSocial.url} onChange={(e) => setEditingSocial({ ...editingSocial, url: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs uppercase mb-1">Custom Icon Image URL (Optional)</label>
                      <input type="url" value={editingSocial.icon_url} onChange={(e) => setEditingSocial({ ...editingSocial, icon_url: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div className="flex space-x-3 pt-2">
                      <button type="button" onClick={() => setEditingSocial(null)} className="w-1/2 py-2.5 border rounded-full text-xs uppercase">Cancel</button>
                      <button type="submit" className="w-1/2 py-2.5 bg-[#693F00] text-white rounded-full text-xs uppercase">Save Changes</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'forms' && (
          <div className="max-w-3xl bg-white p-6 sm:p-8 rounded-2xl border space-y-8">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Dynamic Form Builder & Field Manager</h2>
              <p className="text-xs text-[#6B7280]">Edit existing default fields for booking, contact, and consultation forms, rearrange order, toggle required priorities, or add custom fields.</p>
            </div>

            <div className="flex flex-wrap gap-2 border-b pb-4">
              <button onClick={() => setFormTypeTab('booking')} className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${formTypeTab === 'booking' ? 'bg-[#693F00] text-white' : 'bg-[#FAF9F6] text-[#2C332B] border'}`}>Booking Form Fields</button>
              <button onClick={() => setFormTypeTab('contact')} className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${formTypeTab === 'contact' ? 'bg-[#693F00] text-white' : 'bg-[#FAF9F6] text-[#2C332B] border'}`}>Contact Form Fields</button>
              <button onClick={() => setFormTypeTab('consultation')} className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${formTypeTab === 'consultation' ? 'bg-[#693F00] text-white' : 'bg-[#FAF9F6] text-[#2C332B] border'}`}>Consultation Form Fields</button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Standard Fields ({formTypeTab})</h3>
              <div className="grid gap-3">
                {filteredDefaultFields.map((fc, idx) => (
                  <div key={fc.id} className="flex items-center justify-between p-4 border rounded-xl bg-[#FAF9F6]">
                    <div>
                      <p className="text-sm font-medium text-[#2C332B]">{fc.field_label} <span className="text-xs text-[#693F00]">({fc.field_name})</span></p>
                      <p className="text-xs text-[#6B7280]">{fc.is_required ? 'Required (Priority)' : 'Optional'} • {fc.is_active ? 'Active' : 'Hidden'}</p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <div className="flex flex-col">
                        <button onClick={() => handleMoveField(fc.id, 'default', 'up')} disabled={idx === 0} className="p-1 text-gray-500 hover:text-black disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleMoveField(fc.id, 'default', 'down')} disabled={idx === filteredDefaultFields.length - 1} className="p-1 text-gray-500 hover:text-black disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                      </div>
                      <button onClick={() => setEditingDefaultField(fc)} className="px-3 py-1.5 bg-white border text-xs uppercase rounded-lg hover:bg-gray-50 transition">Edit</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {editingDefaultField && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                <div className="bg-white max-w-md w-full rounded-2xl p-6 space-y-4">
                  <h3 className="font-serif text-xl">Edit Field: {editingDefaultField.field_name}</h3>
                  <form onSubmit={handleSaveDefaultFieldConfig} className="space-y-3">
                    <div>
                      <label className="block text-xs uppercase mb-1">Field Label</label>
                      <input type="text" required value={editingDefaultField.field_label} onChange={(e) => setEditingDefaultField({ ...editingDefaultField, field_label: e.target.value })} className="w-full p-3 border rounded-xl text-sm" />
                    </div>
                    <div className="flex items-center space-x-2 pt-2">
                      <input type="checkbox" id="editIsReq" checked={editingDefaultField.is_required} onChange={(e) => setEditingDefaultField({ ...editingDefaultField, is_required: e.target.checked })} className="h-4 w-4 text-[#693F00]" />
                      <label htmlFor="editIsReq" className="text-xs text-gray-700 cursor-pointer">Required / High Priority Field</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" id="editIsActive" checked={editingDefaultField.is_active} onChange={(e) => setEditingDefaultField({ ...editingDefaultField, is_active: e.target.checked })} className="h-4 w-4 text-[#693F00]" />
                      <label htmlFor="editIsActive" className="text-xs text-gray-700 cursor-pointer">Active (Visible on Form)</label>
                    </div>
                    <div className="flex space-x-3 pt-4">
                      <button type="button" onClick={() => setEditingDefaultField(null)} className="w-1/2 py-2.5 border rounded-full text-xs uppercase">Cancel</button>
                      <button type="submit" className="w-1/2 py-2.5 bg-[#693F00] text-white rounded-full text-xs uppercase">Save Changes</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            <form onSubmit={handleAddCustomField} className="p-4 bg-[#FAF9F6] border rounded-2xl space-y-4 mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2C332B]">Add New Custom Field ({formTypeTab})</h3>
              <input type="text" required placeholder="Field Label (e.g. Preferred music style, Dietary notes)" value={fieldLabel} onChange={(e) => setFieldLabel(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />
              <select value={fieldType} onChange={(e) => setFieldType(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm">
                <option value="text">Text Input (Short)</option>
                <option value="textarea">Textarea (Long)</option>
                <option value="select">Dropdown Selection</option>
                <option value="checkbox">Checkbox (True/False)</option>
              </select>
              {fieldType === 'select' && (
                <input type="text" required placeholder="Comma separated options (e.g. Ambient, Classical, Nature Sounds)" value={fieldOptions} onChange={(e) => setFieldOptions(e.target.value)} className="w-full p-3 bg-white border rounded-xl text-sm" />
              )}
              <div className="flex items-center space-x-2 pt-1">
                <input type="checkbox" id="isReq" checked={isRequired} onChange={(e) => setIsRequired(e.target.checked)} className="h-4 w-4 text-[#693F00]" />
                <label htmlFor="isReq" className="text-sm">Make this custom field required / priority</label>
              </div>
              <button type="submit" className="w-full py-3 bg-[#693F00] text-white text-xs uppercase tracking-widest rounded-full">Add Custom Field</button>
            </form>

            <div className="space-y-3 pt-6 border-t">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Custom Fields ({formTypeTab})</h3>
              <div className="grid gap-3">
                {filteredCustomFields.map((cf, idx) => (
                  <div key={cf.id} className="flex items-center justify-between p-4 border rounded-xl bg-white">
                    <div>
                      <p className="text-sm font-medium text-[#2C332B]">{cf.field_label} <span className="text-xs text-[#6B7280]">({cf.field_type})</span></p>
                      <p className="text-xs text-[#6B7280]">{cf.is_required ? 'Required (Priority)' : 'Optional'}</p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <div className="flex flex-col">
                        <button onClick={() => handleMoveField(cf.id, 'custom', 'up')} disabled={idx === 0} className="p-1 text-gray-500 hover:text-black disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleMoveField(cf.id, 'custom', 'down')} disabled={idx === filteredCustomFields.length - 1} className="p-1 text-gray-500 hover:text-black disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                      </div>
                      <button onClick={() => handleDeleteCustomField(cf.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="max-w-2xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Confirmation & Notification Emails</h2>
              <p className="text-xs text-[#6B7280]">Edit subject lines, email copy, and button configurations for client notifications.</p>
            </div>

            <div className="p-4 bg-[#FAF9F6] border rounded-xl space-y-2 text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#693F00]">Available Dynamic Keys:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-600">
                <div><code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">[Client Name]</code> / <code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">{'{{client_name}}'}</code></div>
                <div><code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">[Treatment Title]</code> / <code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">{'{{treatment_title}}'}</code></div>
                <div><code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">[Date & Time]</code> / <code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">{'{{appointment_time}}'}</code></div>
                <div><code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">[Duration]</code> — Session length</div>
                <div><code className="bg-white px-1.5 py-0.5 rounded border text-[#693F00] font-mono">[Price]</code> — Total price</div>
              </div>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Select Email Template</label>
                <select value={editingTemplateKey} onChange={(e) => handleTemplateChange(e.target.value)} className="w-full p-3 border rounded-xl text-sm bg-white">
                  <option value="confirmation_email">Booking Confirmation Email</option>
                  <option value="reminder">24-Hour Appointment Reminder Email</option>
                  <option value="reschedule_email">Appointment Reschedule Notification Email</option>
                  <option value="cancellation_email">Appointment Cancellation Notification Email</option>
                  <option value="consultation_email">Consultation Form Intake Request Email</option>
                  <option value="review_email">Review Submission / Thank-You Email</option>
                  <option value="booking_thankyou">Booking Complete Thank-You Message</option>
                  <option value="consultation_thankyou">Consultation Form Thank-You Message</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Email Subject Line</label>
                <input type="text" value={templateSubject} onChange={(e) => setTemplateSubject(e.target.value)} className="w-full p-3 border rounded-xl text-sm" placeholder="e.g. Your Calm Drift Sanctuary Appointment Confirmed" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Email / Message Body Content</label>
                <textarea rows={5} value={templateContent} onChange={(e) => setTemplateContent(e.target.value)} className="w-full p-3.5 border rounded-xl text-sm" placeholder="Type your email body copy here..." />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Button Text (Optional)</label>
                  <input type="text" value={templateButtonText} onChange={(e) => setTemplateButtonText(e.target.value)} className="w-full p-3 border rounded-xl text-sm" placeholder="e.g. Complete Digital Consultation" />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Button Custom Link URL (Optional)</label>
                  <input type="text" value={templateButtonUrl} onChange={(e) => setTemplateButtonUrl(e.target.value)} className="w-full p-3 border rounded-xl text-sm" placeholder="Leave blank for automatic booking/form link" />
                </div>
              </div>
              <button type="submit" className="w-full py-4 bg-[#693F00] text-white text-xs uppercase tracking-widest rounded-full">Save Email Template</button>
            </form>
          </div>
        )}

        {activeTab === 'content' && (
          <div className="max-w-2xl bg-white p-6 sm:p-8 rounded-2xl border space-y-6">
            <div>
              <h2 className="font-serif text-2xl text-[#2C332B]">Website Copy CMS</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">Modify hero headings, section titles, and reviews copy live.</p>
            </div>
            <form onSubmit={handleSaveContent} className="space-y-4">
              <div className="bg-[#FAF9F6] p-4 rounded-xl border mb-4 space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#693F00]">Global System Text</h3>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Loading Screen Text</label>
                  <input type="text" value={loadingText} onChange={(e) => setLoadingText(e.target.value)} placeholder="loading relaxation..." className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Main Hero Heading</label>
                <input type="text" value={heroHeading} onChange={(e) => setHeroHeading(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Main Hero Subtext</label>
                <textarea rows={2} value={heroSubtext} onChange={(e) => setHeroSubtext(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>

              <div className="border-t pt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Booking Section Title</label>
                <input type="text" value={bookingTitle} onChange={(e) => setBookingTitle(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Booking Section Subtext</label>
                <textarea rows={2} value={bookingSubtext} onChange={(e) => setBookingSubtext(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Inquiry Form Heading</label>
                <input type="text" value={inquiryHeading} onChange={(e) => setInquiryHeading(e.target.value)} placeholder="Or Submit an Inquiry Directly" className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>

              <div className="border-t pt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Gallery Section Heading</label>
                <input type="text" value={galleryHeading} onChange={(e) => setGalleryHeading(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Gallery Section Subtext</label>
                <input type="text" value={gallerySubtext} onChange={(e) => setGallerySubtext(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>

              <div className="border-t pt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Reviews Section Heading</label>
                <input type="text" value={reviewsHeading} onChange={(e) => setReviewsHeading(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#2C332B] mb-1">Reviews Section Subtext</label>
                <textarea rows={2} value={reviewsSubtext} onChange={(e) => setReviewsSubtext(e.target.value)} className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm" />
              </div>
              <button type="submit" disabled={savingContent} className="w-full py-4 bg-[#693F00] text-white text-xs font-semibold uppercase tracking-wider rounded-full hover:bg-[#523100] transition shadow-sm">
                {savingContent ? 'Updating...' : 'Save Website Copy'}
              </button>
            </form>
          </div>
        )}

        {/* Appointment Details Modal */}
        {selectedBooking && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white max-w-lg w-full rounded-2xl p-6 sm:p-8 border border-[#E5E7EB] shadow-lg space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b border-[#F3F4F6] pb-4">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#693F00]">Appointment &amp; Payment Details</span>
                  <h3 className="font-serif text-2xl text-[#2C332B] mt-0.5">{selectedBooking.client_name}</h3>
                  <p className="text-xs text-[#6B7280] mt-1">{formatUKDateTime(selectedBooking.start_time)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#2C332B] hover:bg-[#FAF9F6] transition"
                  aria-label="Close appointment details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Booking & Payment Audit Box */}
              <div className="p-4 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-2 text-xs">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#693F00]">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Booking &amp; Payment Audit</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-[#6B7280]">Booked On:</span>
                  <span className="font-medium text-[#2C332B]">
                    {selectedBooking.created_at ? formatUKDateTime(selectedBooking.created_at) : 'Not recorded'}
                  </span>
                </div>
                {selectedBooking.receipt_ref && (
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#6B7280]">Receipt Ref:</span>
                    <span className="font-mono font-semibold text-[#2C332B]">{selectedBooking.receipt_ref}</span>
                  </div>
                )}
                <div className="flex justify-between py-0.5">
                  <span className="text-[#6B7280]">Deposit Paid Online:</span>
                  <span className="font-semibold text-[#2C332B]">£{modalDepositPaid.toFixed(2)}</span>
                </div>
                {modalVoucherApplied > 0 && (
                  <div className="flex justify-between py-0.5">
                    <span className="text-[#6B7280]">Voucher ({selectedBooking.voucher_code || 'Applied'}):</span>
                    <span className="font-semibold text-emerald-800">-£{modalVoucherApplied.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1.5 border-t border-[#E5E7EB]">
                  <span className="text-[#6B7280]">Remaining Balance Due:</span>
                  <span className="font-bold text-sm text-[#693F00]">
                    £{Number(selectedBooking.balance_due ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="pt-1 flex items-center justify-between gap-2">
                  {modalAlreadyPaidBalance || Number(selectedBooking.balance_due ?? 0) <= 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        Balance settled
                        {selectedBooking.balance_paid_at ? ` (${formatUKDateTime(selectedBooking.balance_paid_at)})` : ''}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={markingBalancePaid}
                      onClick={handleMarkBalancePaidInModal}
                      className="px-3 py-1.5 bg-[#2C332B] hover:bg-black text-white rounded-lg text-[11px] font-semibold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                    >
                      {markingBalancePaid
                        ? 'Updating...'
                        : `Mark £${Number(selectedBooking.balance_due ?? 0).toFixed(2)} Balance Paid`}
                    </button>
                  )}
                  {selectedBooking.stripe_session_id && (
                    <span className="font-mono text-[10px] text-[#6B7280] truncate max-w-[160px]" title={selectedBooking.stripe_session_id}>
                      {selectedBooking.stripe_session_id}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-[#F9FAFB]">
                  <span className="text-[#6B7280]">Treatment:</span>
                  <span className="font-semibold text-[#2C332B]">
                    {selectedBooking.treatments?.title || 'Treatment'}
                    {selectedBooking.treatments?.duration_minutes ? ` (${selectedBooking.treatments.duration_minutes} mins)` : ''}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-[#F9FAFB]">
                  <span className="text-[#6B7280]">Status:</span>
                  <div className="flex items-center gap-2">
                    <select
                      disabled={updatingStatus}
                      value={selectedBooking.status}
                      onChange={(e) => handleUpdateBookingStatus(e.target.value)}
                      className="px-2.5 py-1 bg-[#FAF9F6] border border-[#E5E7EB] rounded-lg text-xs font-semibold capitalize text-[#2C332B]"
                    >
                      <option value="confirmed">confirmed</option>
                      <option value="pending">pending</option>
                      <option value="completed">completed</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-between py-1 border-b border-[#F9FAFB]">
                  <span className="text-[#6B7280]">Current Total Price:</span>
                  <span className="font-semibold text-[#693F00]">
                    £{getEffectivePrice(selectedBooking).toFixed(2)}
                    {selectedBooking.price_override !== null && selectedBooking.price_override !== undefined ? ' (Overridden)' : ''}
                  </span>
                </div>
                {selectedBooking.override_reason && (
                  <div className="flex justify-between py-1 border-b border-[#F9FAFB]">
                    <span className="text-[#6B7280]">Package / Override:</span>
                    <span className="font-medium text-[#2C332B] text-right max-w-[65%]">{selectedBooking.override_reason}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-[#F9FAFB]">
                  <span className="text-[#6B7280]">Email:</span>
                  <span className="font-medium text-[#2C332B]">{selectedBooking.client_email}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#F9FAFB]">
                  <span className="text-[#6B7280]">Phone:</span>
                  <span className="font-medium text-[#2C332B]">{selectedBooking.client_phone}</span>
                </div>
                <div className="py-1">
                  <span className="text-[#6B7280] block mb-1">Booking Notes:</span>
                  <div className="p-3 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl text-[#2C332B] whitespace-pre-line">
                    {selectedBooking.notes || 'None'}
                  </div>
                </div>
              </div>

              {/* Treatment / Bespoke Package Dropdown + Live Balance Preview */}
              <div className="pt-2 border-t border-[#F3F4F6] space-y-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#693F00]">
                  <Package className="w-3.5 h-3.5" />
                  Treatment or Bespoke Package (Auto-Recalculates Balance)
                </span>

                <form onSubmit={handleSaveTreatmentOrBespoke} className="p-4 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-3">
                  <div>
                    <label className="block text-[11px] uppercase font-semibold mb-1">Select Option</label>
                    <select
                      value={selectedPackageOption}
                      onChange={(e) => handlePackageDropdownChange(e.target.value)}
                      className="w-full p-2.5 bg-white border border-[#E5E7EB] rounded-xl text-xs font-medium text-[#2C332B]"
                    >
                      {treatments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} — £{t.price_gbp} ({t.duration_minutes} mins)
                        </option>
                      ))}
                      <option value="__bespoke__">Bespoke Package (Custom)</option>
                    </select>
                  </div>

                  {selectedPackageOption === '__bespoke__' && (
                    <div className="space-y-3 pt-2 border-t border-[#E5E7EB]">
                      <div>
                        <label className="block text-[11px] uppercase font-semibold mb-1">Bespoke Package Name</label>
                        <input
                          type="text"
                          required
                          value={bespokeTitle}
                          onChange={(e) => setBespokeTitle(e.target.value)}
                          placeholder="e.g. Full Body + Hot Stones Bespoke"
                          className="w-full p-2.5 bg-white border rounded-xl text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] uppercase font-semibold mb-1">Duration (mins)</label>
                          <input
                            type="number"
                            min={15}
                            step={15}
                            required
                            value={bespokeDuration}
                            onChange={(e) => setBespokeDuration(Number(e.target.value) || 60)}
                            className="w-full p-2.5 bg-white border rounded-xl text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase font-semibold mb-1">Bespoke Price (£)</label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            required
                            value={bespokePrice}
                            onChange={(e) => setBespokePrice(e.target.value)}
                            className="w-full p-2.5 bg-white border rounded-xl text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase font-semibold mb-1">Bespoke Package Details</label>
                        <input
                          type="text"
                          value={bespokeNotes}
                          onChange={(e) => setBespokeNotes(e.target.value)}
                          placeholder="Type what is included in the bespoke package..."
                          className="w-full p-2.5 bg-white border rounded-xl text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="p-3 bg-white border border-[#E5E7EB] rounded-xl space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">New Total Price:</span>
                      <span className="font-semibold">£{modalDraftPrice.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">Less Deposit &amp; Voucher:</span>
                      <span>-£{(modalDepositPaid + modalVoucherApplied).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-[#693F00] pt-1 border-t border-[#F3F4F6]">
                      <span>Recalculated Balance Due:</span>
                      <span>£{modalBalanceCalc.balanceDue.toFixed(2)}</span>
                    </div>
                    {modalBalanceCalc.extraOwedIfAlreadySettled > 0 && (
                      <p className="text-amber-800 pt-1">
                        Balance was previously marked paid — <strong>£{modalBalanceCalc.extraOwedIfAlreadySettled.toFixed(2)}</strong> extra owed if price increased.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingBespoke}
                    className="w-full py-2.5 bg-[#693F00] text-white text-xs font-semibold uppercase tracking-wider rounded-full hover:bg-[#523100] transition cursor-pointer"
                  >
                    {savingBespoke ? 'Saving...' : 'Save Selection & Update Balance'}
                  </button>
                </form>
              </div>

              {/* Timestamped Post-Treatment Notes (saves to booking & CRM) */}
              <div className="pt-2 border-t border-[#F3F4F6] space-y-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <FileText className="w-3.5 h-3.5 text-[#693F00]" />
                  Post-Treatment Notes (Saves to Treatment & CRM)
                </span>

                <form onSubmit={handleAddPostTreatmentNote} className="space-y-2">
                  <textarea
                    rows={2}
                    value={postTreatmentNoteInput}
                    onChange={(e) => setPostTreatmentNoteInput(e.target.value)}
                    placeholder="Add post-treatment notes (automatically stamped with UK date & time)..."
                    className="w-full p-3 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl text-xs focus:outline-none focus:border-[#693F00]"
                  />
                  <button
                    type="submit"
                    disabled={savingPostNote || !postTreatmentNoteInput.trim()}
                    className="px-4 py-2 bg-[#2C332B] text-white text-[11px] font-semibold uppercase tracking-wider rounded-xl hover:bg-black disabled:opacity-40 transition cursor-pointer"
                  >
                    {savingPostNote ? 'Saving Note...' : 'Save Post-Treatment Note'}
                  </button>
                </form>

                {parseNotesFromBooking(selectedBooking).length > 0 && (
                  <div className="space-y-2 pt-1">
                    {parseNotesFromBooking(selectedBooking).map((entry) => (
                      <div key={entry.id} className="p-3 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-1">
                        <span className="block text-[10px] font-semibold text-[#693F00]">{entry.uk_timestamp}</span>
                        <p className="text-[#2C332B] whitespace-pre-line">{entry.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#F3F4F6] space-y-2 text-xs">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] block">Consultation Form</span>
                {selectedBooking.consultations && selectedBooking.consultations.length > 0 ? (
                  <div className="p-3.5 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl space-y-1.5">
                    <p><strong>Date of Birth:</strong> {selectedBooking.consultations[0].date_of_birth || selectedBooking.consultations[0].responses?.['Date of Birth'] || selectedBooking.consultations[0].responses?.date_of_birth || 'Not provided'}</p>
                    <p><strong>Medical:</strong> {selectedBooking.consultations[0].medical_conditions || 'None'}</p>
                    <p><strong>Allergies:</strong> {selectedBooking.consultations[0].allergies || 'None'}</p>
                    <p><strong>Pressure:</strong> {selectedBooking.consultations[0].pressure_preference || 'Standard'}</p>
                    <p><strong>Emergency:</strong> {selectedBooking.consultations[0].emergency_contact || 'None'}</p>
                    <p><strong>Medical Disclaimer:</strong> {selectedBooking.consultations[0].medical_disclaimer_accepted || selectedBooking.consultations[0].responses?.medical_disclaimer_accepted ? <span className="text-emerald-600 font-medium">✓ Accepted</span> : <span className="text-red-500 font-medium">Not Accepted</span>}</p>
                  </div>
                ) : (
                  <p className="text-[#6B7280] italic">No consultation form completed yet.</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F3F4F6]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSendConsultationEmail(selectedBooking.client_email, selectedBooking.client_name, selectedBooking.id)}
                    className="text-xs font-semibold text-[#693F00] underline hover:text-black cursor-pointer"
                  >
                    Send Intake Form
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendReviewEmail(selectedBooking.client_email, selectedBooking.client_name, selectedBooking.id)}
                    className="text-xs font-semibold text-amber-700 underline hover:text-black cursor-pointer"
                  >
                    Send Review Request
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="px-5 py-2 bg-[#693F00] text-white text-xs font-semibold uppercase tracking-wider rounded-full hover:bg-[#523100] transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
