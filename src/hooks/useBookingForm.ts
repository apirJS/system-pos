import React, { useMemo, useState } from 'react';
import { BOOKING_HOURS, type RenderedAppointment } from '../components/appointments/appointmentTypes';
import { NAME_MAX_LENGTH } from '../lib/inputValidation';
import { formatJakartaDate, jakartaDate, jakartaTime } from '../lib/jakartaCalendar';
import { Appointment, Barber, Customer, Treatment } from '../types';

interface BookingFormOptions {
  customers: Customer[];
  treatments: Treatment[];
  activeBarbers: Barber[];
  dynamicAppointments: RenderedAppointment[];
  day: string;
  userRole?: string;
  isOnline: boolean;
  onAddAppointment?: (appointment: Appointment) => void;
  onRescheduleAppointment: (original: Appointment, updated: Appointment) => Promise<void>;
  onRescheduled: (day: string) => void;
}

export function useBookingForm({ customers, treatments, activeBarbers, dynamicAppointments, day, userRole, isOnline, onAddAppointment, onRescheduleAppointment, onRescheduled }: BookingFormOptions) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Form Booking States
  const [formData, setFormData] = useState({
    customerId: '',
    customerName: '',
    barberId: '',
    timeSlot: '11:00',
    treatmentId: '',
    notes: ''
  });

  const activeTreatments = treatments.filter(t => t.is_active !== false);
  const selectedTreatment = activeTreatments.find(t => t.id === formData.treatmentId);
  const selectedBarber = activeBarbers.find(t => t.id === formData.barberId);
  const selectedCustomer = customers.find(c => c.id === formData.customerId);
  const guestName = formData.customerName.trim();
  const isGuestNameValid = guestName.length > 0 && [...guestName].length <= NAME_MAX_LENGTH;
  const guestNameError = formData.customerName && !isGuestNameValid
    ? `Masukkan nama tamu antara 1 dan ${NAME_MAX_LENGTH} karakter.`
    : '';
  const duration = treatments.find(t => t.id === formData.treatmentId)?.duration || 60;

  const bookingDay = editingAppointment ? rescheduleDate : day;
  const bookingStart = new Date(`${bookingDay}T${formData.timeSlot}:00+07:00`);
  const bookingStartMs = bookingStart.getTime();
  const editingId = editingAppointment?.id;

  // Real-time conflict engine
  const conflictDetection = useMemo(() => {
    const selectedSlot = formData.timeSlot;
    const selectedBarber = formData.barberId;

    if (!selectedSlot || !selectedBarber || !Number.isFinite(bookingStartMs)) {
      return { isConflict: false, reason: '' };
    }

    const targetEnd = bookingStartMs + duration * 60_000;

    for (const app of dynamicAppointments) {
      if (app.id !== editingId && app.barberId === selectedBarber && app.status !== 'Cancelled') {
        const appStart = Date.parse(`${app.day}T${app.timeSlot}:00+07:00`);
        const appEnd = appStart + app.duration * 60_000;

        // check standard range overlap: targetStart < appEnd && targetEnd > appStart
        if (bookingStartMs < appEnd && targetEnd > appStart) {
          const tName = activeBarbers.find(t => t.id === selectedBarber)?.nama ?? selectedBarber;

          return {
            isConflict: true,
            reason: `Kapster ${tName} sudah memiliki agenda "${app.treatmentName}" pada ${formatJakartaDate(app.day)} pukul ${app.timeSlot}.`
          };
        }
      }
    }

    return { isConflict: false, reason: '' };
  }, [formData.timeSlot, formData.barberId, duration, bookingStartMs, dynamicAppointments, activeBarbers, editingId]);

  const canBook = userRole !== 'Terapis' && !!selectedBarber &&
    Number.isFinite(bookingStartMs) && !conflictDetection.isConflict && !isSaving &&
    (editingAppointment
      ? isOnline && (editingAppointment.barber_id !== selectedBarber.id ||
        Date.parse(editingAppointment.appointment_ts || '') !== bookingStartMs)
      : (formData.customerId ? !!selectedCustomer : isGuestNameValid) &&
      !!selectedTreatment && BOOKING_HOURS.includes(formData.timeSlot));

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBook || !selectedBarber) return;
    const end = new Date(bookingStartMs + duration * 60_000);

    if (editingAppointment) {
      setBookingError('');
      setIsSaving(true);
      try {
        await onRescheduleAppointment(editingAppointment, {
          ...editingAppointment,
          barber_id: selectedBarber.id,
          barberName: selectedBarber.nama,
          appointment_ts: bookingStart.toISOString(),
          startTime: formData.timeSlot,
          endTime: jakartaTime(end),
        });
        onRescheduled(bookingDay);
        setIsDrawerOpen(false);
      } catch (error) {
        setBookingError(error instanceof Error ? error.message : 'Jadwal gagal diubah. Coba lagi.');
      } finally {
        setIsSaving(false);
      }

      return;
    }

    if (!selectedTreatment) return;
    const customerId = formData.customerId || '00000000-0000-0000-0000-000000000000';

    const newApp: Appointment = {
      id: crypto.randomUUID(),
      customer_id: customerId,
      barber_id: selectedBarber.id,
      barberName: selectedBarber.nama,
      service_id: selectedTreatment.id,
      patientName: selectedCustomer?.name ?? guestName,
      appointment_ts: bookingStart.toISOString(),
      startTime: formData.timeSlot,
      endTime: jakartaTime(end),
      label: selectedTreatment.nama_layanan,
      status: 'Scheduled',
      notes: formData.notes.trim()
    };

    if (onAddAppointment) {
      onAddAppointment(newApp);
    }

    setIsDrawerOpen(false);
  };

  const openBooking = (appointment: Appointment | null) => {
    setEditingAppointment(appointment);
    setRescheduleDate(appointment?.appointment_ts ? jakartaDate(new Date(appointment.appointment_ts)) : day);
    setBookingError('');
    setFormData({
      customerId: '',
      customerName: '',
      barberId: appointment?.barber_id ?? '',
      timeSlot: appointment?.startTime ?? '11:00',
      treatmentId: appointment?.service_id ?? '',
      notes: ''
    });
    setIsDrawerOpen(true);
  };

  const openBookingAt = (timeSlot: string, barberId: string) => {
    setFormData(previous => ({ ...previous, timeSlot, barberId }));
    setIsDrawerOpen(true);
  };

  return {
    isDrawerOpen, isSaving, setIsDrawerOpen, editingAppointment, handleBookingSubmit, bookingError, conflictDetection,
    rescheduleDate, setRescheduleDate, formData, selectedCustomer, setFormData, guestNameError, selectedBarber, selectedTreatment,
    activeTreatments, canBook, openBooking, openBookingAt
  };
}
