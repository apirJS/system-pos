import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar, 
  AlertTriangle, 
  Users, 
  Plus,
  Info,
  X,
  CheckCircle
} from 'lucide-react';
import { Appointment, Customer, Treatment, Barber } from '../types';
import { addCalendarDays, formatJakartaDate, jakartaDate, jakartaTime } from '../lib/jakartaCalendar';
import { BARBERSHOP_CATEGORIES } from '../lib/serviceCategories';
import { NAME_MAX_LENGTH } from '../lib/inputValidation';

interface AppointmentsViewProps {
  appointments: Appointment[];
  onAddAppointment?: (app: Appointment) => void;
  onRescheduleAppointment: (original: Appointment, updated: Appointment) => Promise<void>;
  onSettleAppointment?: (app: Appointment) => void;
  onCancelAppointment?: (appId: string) => void;
  customers?: Customer[];
  treatments?: Treatment[];
  /** Barber list sourced from `barbers` DB table — NOT users table */
  barberList?: Barber[];
  userRole?: string;
  isOnline: boolean;
}

interface RenderedAppointment {
  id: string;
  customerName: string;
  barberId: string;
  barberName: string;
  treatmentName: string;
  day: string;
  timeSlot: string;
  duration: number;
  status: Appointment['status'];
  isConflict: boolean;
  isDashed?: boolean;
  category: string;
}

// Default seed barbers for offline/demo mode (replaced by DB data in production)
const DEFAULT_BARBERS: Barber[] = [];
const BOOKING_HOURS = [
  '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'
];

const getCategoryStyle = (category: string) => {
  if (category === BARBERSHOP_CATEGORIES[0]) {
    return {
      bg: 'bg-surface-dim',
      border: 'border-outline-variant/60',
      borderLeft: 'border-l-outline-variant',
      text: 'text-on-surface',
      badge: 'bg-primary-container text-on-surface border-outline-variant/40'
    };
  } else if (category === BARBERSHOP_CATEGORIES[1]) {
    return {
      bg: 'bg-steel-container',
      border: 'border-steel-border/60',
      borderLeft: 'border-l-steel-border',
      text: 'text-steel-foreground',
      badge: 'bg-steel-highlight text-steel-foreground border-steel-border/40'
    };
  } else if (category === BARBERSHOP_CATEGORIES[2]) {
    return {
      bg: 'bg-gold-container',
      border: 'border-gold-highlight/60',
      borderLeft: 'border-l-gold-highlight',
      text: 'text-gold-foreground',
      badge: 'bg-gold-highlight/40 text-gold-foreground border-gold-highlight/40'
    };
  } else {
    // Fallback default color
    return {
      bg: 'bg-surface-container',
      border: 'border-border-subtle',
      borderLeft: 'border-l-primary-muted',
      text: 'text-on-surface',
      badge: 'bg-outline-variant/20 text-on-surface border-outline-variant/30'
    };
  }
};

export default function AppointmentsView({ 
  appointments, 
  onAddAppointment, 
  onRescheduleAppointment,
  onSettleAppointment,
  onCancelAppointment,
  customers = [], 
  treatments = [],
  barberList,
  userRole,
  isOnline
}: AppointmentsViewProps) {
  const [viewMode, setViewMode] = useState<'Hari' | 'Minggu'>('Hari');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [activeConflictId, setActiveConflictId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedAppIdForAction, setSelectedAppIdForAction] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? !window.matchMedia("(min-width: 80rem)").matches : false);
  const [selectedBarberId, setSelectedBarberId] = useState<string>('ALL');

  React.useEffect(() => {
    const handleResize = () => setIsMobile(!window.matchMedia("(min-width: 80rem)").matches);

    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Resolve active barber list: prefer prop from DB, fall back to defaults
  const activeBarbers = useMemo(() => {
    const list = barberList && barberList.length > 0 ? barberList : DEFAULT_BARBERS;

    return list.filter(t => t.is_active);
  }, [barberList]);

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
  const today = jakartaDate();
  const day = selectedDay ?? today;
  const bookingDay = editingAppointment ? rescheduleDate : day;
  const bookingStart = new Date(`${bookingDay}T${formData.timeSlot}:00+07:00`);
  const bookingStartMs = bookingStart.getTime();
  const editingId = editingAppointment?.id;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const weekStart = addCalendarDays(day, -((weekday + 6) % 7));
  const weekEnd = addCalendarDays(weekStart, 6);
  const dateLabel = viewMode === 'Minggu'
    ? `${formatJakartaDate(weekStart)} – ${formatJakartaDate(weekEnd)}`
    : `${day === today ? 'Hari ini, ' : ''}${formatJakartaDate(day)}`;

  // Map app-wide state to local list
  const dynamicAppointments = useMemo<RenderedAppointment[]>(() => {
    // Map additional custom ones dynamically
    const customList = appointments.map((app, index) => {
      // Calculate duration in minutes if possible
      let durationInMins = 60;

      if (app.startTime && app.endTime) {
        const [sh, sm] = app.startTime.split(':').map(Number);
        const [eh, em] = app.endTime.split(':').map(Number);

        durationInMins = ((eh * 60 + em) - (sh * 60 + sm) + 1440) % 1440 || 60;
      }

      // Find treatment category
      const treatment = treatments.find(t => t.id === app.service_id);
      const category = treatment?.kategori || '';

      return {
        id: app.id || `custom-${index}`,
        customerName: app.patientName,
        barberId: app.barber_id,          // FK → barbers.id
        barberName: app.barberName,        // from barbers.nama
        treatmentName: app.label,
        day: app.appointment_ts ? jakartaDate(new Date(app.appointment_ts)) : today,
        timeSlot: app.startTime,
        duration: durationInMins,
        status: app.status,
        isConflict: app.isConflict || false,
        isDashed: app.dashed || false,
        category: category
      };
    });

    return customList;
  }, [appointments, treatments, today]);

  const dailyAppointments = useMemo(
    () => dynamicAppointments.filter(app => app.day === day),
    [dynamicAppointments, day]
  );

  const appointmentsByHour = useMemo(() => {
    const rows = new Map<string, RenderedAppointment[]>(BOOKING_HOURS.map((hour): [string, RenderedAppointment[]] => [hour, []]));

    for (const app of dailyAppointments) {
      const hour = `${app.timeSlot.slice(0, 2)}:00`;
      const row = rows.get(hour);

      if (row) row.push(app);
      else rows.set(hour, [app]);
    }

    for (const row of rows.values()) row.sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

    return [...rows.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [dailyAppointments]);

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
        setSelectedDay(bookingDay);
        setSelectedBarberId('ALL');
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

  return (
    <div className="space-y-6 font-sans" id="appointments-view">
      {/* Controls Bar & Header */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border-subtle">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">Jadwal Barber</h2>
          <p className="text-[11px] text-muted font-medium mt-0.5">Coordinate client treatments, manage work schedules and mitigate conflict overlaps.</p>
        </div>

        <div className="flex flex-wrap gap-2.5 items-center justify-between md:justify-end">
          <div className="flex min-w-0 max-w-full items-center gap-1 bg-surface-input px-3 py-1.5 rounded-xl border border-border-subtle">
            <button
              type="button"
              aria-label={viewMode === 'Hari' ? 'Hari sebelumnya' : 'Minggu sebelumnya'}
              onClick={() => setSelectedDay(addCalendarDays(day, viewMode === 'Hari' ? -1 : -7))}
              className="shrink-0 p-1 hover:bg-surface rounded-lg transition-colors cursor-pointer text-primary-muted"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span aria-live="polite" className="min-w-0 wrap-anywhere text-center font-bold text-xs text-on-surface px-2 font-mono">{dateLabel}</span>
            <button
              type="button"
              aria-label={viewMode === 'Hari' ? 'Hari berikutnya' : 'Minggu berikutnya'}
              onClick={() => setSelectedDay(addCalendarDays(day, viewMode === 'Hari' ? 1 : 7))}
              className="shrink-0 p-1 hover:bg-surface rounded-lg transition-colors cursor-pointer text-primary-muted"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex gap-1 bg-surface-input p-1 rounded-xl border border-border-subtle">
            <button 
              onClick={() => setViewMode('Hari')}
              className={`px-3.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                viewMode === 'Hari' 
                  ? 'bg-surface shadow-premium-sm text-primary border border-border-subtle/50 font-bold'
                  : 'text-on-surface hover:text-primary opacity-80'
              }`}
            >
              Lanes Hari
            </button>
            <button 
              onClick={() => setViewMode('Minggu')}
              className={`px-3.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                viewMode === 'Minggu' 
                  ? 'bg-surface shadow-premium-sm text-primary border border-border-subtle/50 font-bold'
                  : 'text-on-surface hover:text-primary opacity-80'
              }`}
            >
              Agenda Minggu
            </button>
          </div>

          <button 
            onClick={() => openBooking(null)}
            className="bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 text-xs shadow-premium-sm cursor-pointer ml-auto md:ml-0"
          >
            <Plus className="w-4 h-4" />
            New Booking
          </button>
        </div>
      </div>

      {/* Bento Matrix Calendar Scheduling Card */}
      {activeBarbers.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface border border-border-subtle rounded-2xl shadow-premium-sm space-y-4 min-h-[450px]">
          <div className="w-16 h-16 rounded-full bg-surface-hover border border-border-subtle flex items-center justify-center animate-pulse">
            <Users className="w-6 h-6 text-primary-muted" />
          </div>
          <div className="text-center max-w-sm space-y-1.5">
            <h3 className="text-sm font-bold text-on-surface">Barber Tidak Ditemukan</h3>
            <p className="text-xs text-muted leading-relaxed font-medium">
              Tidak ada barber aktif yang terdaftar di database. Pastikan perangkat Anda terhubung ke internet untuk sinkronisasi pertama kali.
            </p>
          </div>
        </div>
      ) : viewMode === 'Minggu' ? (
        <div className="space-y-3">
          {Array.from({ length: 7 }, (_, offset) => {
            const agendaDay = addCalendarDays(weekStart, offset);
            const bookings = dynamicAppointments.filter(app => app.day === agendaDay)
              .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

            return (
              <section key={agendaDay} className="space-y-2 rounded-2xl border border-border-subtle bg-surface p-4">
                <h3 className="text-sm font-bold text-on-surface">{formatJakartaDate(agendaDay)}</h3>
                {bookings.length === 0 && <p className="text-xs text-muted">Tidak ada janji temu.</p>}
                {bookings.map(app => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedAppIdForAction(app.id)}
                    className="block w-full wrap-anywhere rounded-xl border border-border-subtle bg-surface-container p-3 text-left text-xs text-on-surface hover:bg-surface-hover"
                  >
                    <span className="block font-bold">{app.timeSlot} · {app.treatmentName}</span>
                    <span className="text-muted">{app.customerName} · {app.barberName}</span>
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      ) : (isMobile || activeBarbers.length > 4) ? (
        <div className="space-y-4">
          {/* 1. Swiper Barber Horizontal */}
          <div className="flex flex-wrap gap-2 p-3 bg-surface border border-border-subtle rounded-2xl shadow-premium-sm no-scrollbar scroll-smooth">
            <button 
              type="button"
              onClick={() => setSelectedBarberId('ALL')}
              className={`px-3 py-2.5 text-xs font-bold rounded-xl transition-all max-w-full wrap-anywhere cursor-pointer ${
                selectedBarberId === 'ALL'
                  ? 'bg-secondary text-on-solid shadow-premium-sm'
                  : 'bg-surface-container text-on-surface border border-border-subtle/50'
              }`}
            >
              Semua Barber
            </button>
            {activeBarbers.map(t => (
              <button 
                type="button"
                key={t.id}
                onClick={() => setSelectedBarberId(t.id)}
                className={`px-3 py-2.5 text-xs font-bold rounded-xl transition-all max-w-full wrap-anywhere cursor-pointer ${
                  selectedBarberId === t.id
                    ? 'bg-secondary text-on-solid shadow-premium-sm'
                    : 'bg-surface-container text-on-surface border border-border-subtle/50'
                }`}
              >
                {t.nama}
              </button>
            ))}
          </div>

          {/* 2. Timeline Jam Kerja Vertikal */}
          <div className="bg-surface border border-border-subtle rounded-2xl shadow-premium-md p-4 space-y-3 max-h-[600px] overflow-y-auto">
            {appointmentsByHour.map(([hour, row]) => {
              const matchedApps = selectedBarberId === 'ALL' ? row : row.filter(app => app.barberId === selectedBarberId);

              return (
                <div key={hour} className="flex gap-2 sm:gap-4 items-start py-2.5 border-b border-neutral-surface last:border-0">
                  <span className="w-12 shrink-0 text-xs font-mono font-bold text-on-surface pt-1">{hour}</span>
                  <div className="flex-1 min-w-0 wrap-anywhere space-y-2">
                    {matchedApps.length > 0 ? (
                      matchedApps.map(app => {
                        const catStyle = getCategoryStyle(app.category);

                        return (
                          <button
                            type="button"
                            key={app.id}
                            onClick={() => setSelectedAppIdForAction(app.id)}
                            className={`block w-full p-3.5 text-left rounded-xl border-l-[3px] border ${catStyle.border} ${catStyle.borderLeft} ${catStyle.bg} cursor-pointer hover:shadow-premium-sm`}
                          >
                            {app.timeSlot !== hour && <time className="block text-[10px] font-bold text-muted">{app.timeSlot}</time>}
                            <span className="flex flex-wrap gap-1 justify-between items-center">
                              <span className="text-xs font-bold text-on-surface">{app.treatmentName}</span>
                              <span className="text-[9px] font-bold text-muted-light font-mono uppercase">{app.barberName}</span>
                            </span>
                            <span className="text-[11px] font-bold text-muted mt-1 flex items-baseline gap-1">
                              <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-secondary" />
                              <span className="min-w-0">{app.customerName}</span>
                            </span>
                          </button>
                        );
                      })
                    ) : BOOKING_HOURS.includes(hour) && (
                      <button 
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({
                            ...prev,
                            timeSlot: hour,
                            barberId: selectedBarberId !== 'ALL' ? selectedBarberId : (activeBarbers[0]?.id || '')
                          }));
                          setIsDrawerOpen(true);
                        }}
                        className="w-full py-2.5 border border-dashed border-neutral-border hover:border-primary-muted rounded-xl flex items-center justify-center text-[10px] font-semibold text-muted-light hover:text-primary transition-all cursor-pointer"
                      >
                        + Tambah Slot {hour}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid bg-surface border border-border-subtle rounded-2xl shadow-premium-md overflow-hidden"
          style={{ gridTemplateColumns: `5rem repeat(${activeBarbers.length}, minmax(0, 1fr))` }}>
          <div className="p-4 text-right text-[10px] font-bold text-muted-light bg-surface-container/20 flex items-end justify-end font-mono">
            WIB +07
          </div>
          {activeBarbers.map(barber => (
            <div key={barber.id} className="min-w-0 wrap-anywhere p-4 text-center border-l border-border-subtle/40 bg-surface-container/20">
              <span className="text-xs font-bold text-on-surface block leading-tight">{barber.nama}</span>
              <span className="inline-block text-[9px] font-bold text-primary mt-1.5 uppercase tracking-wider bg-surface-container px-2 py-0.5 rounded-md border border-border-subtle/40">
                Barber Aktif
              </span>
            </div>
          ))}

          {appointmentsByHour.map(([hour, row]) => (
            <React.Fragment key={hour}>
              <div className="min-h-20 border-t border-border-subtle/40 bg-surface-container/5 px-3 py-4 text-right text-on-surface/75 font-bold text-xs font-mono">
                {hour}
              </div>
              {activeBarbers.map(barber => (
                <div key={barber.id} className="min-w-0 border-t border-l border-border-subtle/40 p-2 space-y-2">
                  {row
                    .filter(app => app.barberId === barber.id)
                    .map(app => {
                      const catStyle = getCategoryStyle(app.category);
                      const showConflict = app.isConflict && activeConflictId === app.id;

                      return (
                        <button
                          type="button"
                          key={app.id}
                          aria-expanded={app.isConflict ? showConflict : undefined}
                          onClick={() => app.isConflict
                            ? setActiveConflictId(showConflict ? null : app.id)
                            : setSelectedAppIdForAction(app.id)}
                          className={`grid w-full min-w-0 gap-1 wrap-anywhere p-2.5 text-left rounded-xl shadow-premium-sm cursor-pointer transition-shadow hover:shadow-premium-md ${
                            app.isConflict
                              ? 'bg-danger-container border-2 border-danger ring-4 ring-danger-soft'
                              : app.isDashed
                              ? 'bg-surface-container-low/80 border border-dashed border-primary-muted opacity-75'
                              : `${catStyle.bg} border ${catStyle.border} border-l-[3px] ${catStyle.borderLeft}`
                          }`}
                        >
                          <time dateTime={app.timeSlot} className={`text-[10px] leading-4 font-bold uppercase tracking-wider ${
                            app.isConflict ? 'text-danger-strong' : catStyle.text
                          }`}>
                            {app.timeSlot} {app.isConflict && '[BENTROK]'}
                          </time>
                          <span className="text-xs leading-4 font-bold text-on-surface">{app.treatmentName}</span>
                          <span className="flex items-start gap-1 text-[11px] leading-4 font-bold text-on-surface">
                            <Users className={`w-3.5 h-3.5 shrink-0 ${app.isConflict ? 'text-danger' : 'text-primary-muted'}`} />
                            <span className="min-w-0">{app.customerName}</span>
                          </span>
                          {showConflict && (
                            <span className="flex items-start gap-1 text-[10px] leading-4 font-bold text-danger-strong">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Barber {barber.nama} sudah memiliki jadwal pada jam ini.</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Synchronize Diagnostics Banner */}
      <div className="bg-surface-container/40 p-4 rounded-2xl border border-border-subtle flex items-center gap-3 text-xs text-muted font-semibold">
        <Info className="w-4.5 h-4.5 text-primary-muted shrink-0" />
        <span className="leading-relaxed">
          <strong>Agenda Sinkronisasi Supabase</strong>: Semua jadwal yang diluncurkan otomatis divalidasi bentrok tabrakan di memori. Klik pada blok jadwal berwarna merah (BENTROK) untuk mensimulasikan kegagalan validasi trigger Cloud RLS.
        </span>
      </div>

      {/* Side Drawer Booking Registration */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
            onClick={() => !isSaving && setIsDrawerOpen(false)}
          />

          <div className="relative w-full md:max-w-115 h-full bg-surface shadow-premium-lg flex flex-col border-l border-border-subtle z-10 rounded-t-3xl md:rounded-t-none md:rounded-l-3xl overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle flex justify-between items-center bg-surface-container/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary-muted" />
                {editingAppointment ? 'Ubah Jadwal' : `Buat Janji Temu · ${formatJakartaDate(day)}`}
              </h3>
              <button 
                onClick={() => setIsDrawerOpen(false)}
                disabled={isSaving}
                aria-label="Tutup formulir janji temu"
                className="text-muted-light hover:text-on-surface p-1.5 rounded-full hover:bg-surface-container transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={e => void handleBookingSubmit(e)} className="grow min-h-0 min-w-0 flex flex-col justify-between">
              <div className="px-4 sm:px-8 py-4 sm:py-6 overflow-y-auto space-y-5 flex-1 min-h-0 text-xs">
                {bookingError && <p role="alert" className="font-semibold text-danger">{bookingError}</p>}
                {editingAppointment && !isOnline && <p role="status" className="text-muted">Sambungkan internet untuk mengubah jadwal.</p>}
                {/* Check user role */}
                {userRole === 'Terapis' && (
                  <div className="bg-warning-container border border-warning-border p-3.5 rounded-xl text-on-warning-container font-bold mb-2 leading-relaxed">
                    Akun barber hanya dapat melihat jadwal.
                  </div>
                )}

                {/* Conflict banner warning */}
                {conflictDetection.isConflict && (
                  <div className="bg-danger-container border border-danger-border p-4 rounded-xl text-on-danger-container font-bold flex flex-col gap-1.5">
                    <span className="flex items-center gap-1.5 text-danger-strong text-[10px] uppercase tracking-widest font-bold">
                      <AlertTriangle className="w-4 h-4 text-danger" />
                      Tabrakan Overlap Terdeteksi!
                    </span>
                    <p className="text-xs font-semibold leading-relaxed">{conflictDetection.reason}</p>
                  </div>
                )}

                {/* Customer Picker */}
                {editingAppointment ? (
                  <div className="space-y-3">
                    <p className="font-bold text-on-surface">{editingAppointment.patientName} · {editingAppointment.label}</p>
                    <label className="block font-bold text-on-surface">
                      Tanggal baru (WIB)
                      <input
                        type="date"
                        required
                        value={rescheduleDate}
                        onChange={e => setRescheduleDate(e.target.value)}
                        className="block w-full min-w-0 min-h-12 rounded-xl border border-border-subtle bg-surface-input px-3"
                      />
                    </label>
                  </div>
                ) : <div className="space-y-1.5">
                  {customers.length > 0 && (
                    <>
                      <label htmlFor="booking-customer" className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Pelanggan Terdaftar</label>
                      <select
                        id="booking-customer"
                        value={formData.customerId}
                        aria-invalid={!!formData.customerId && !selectedCustomer}
                        onChange={(e) => setFormData(prev => ({ ...prev, customerId: e.target.value, customerName: '' }))}
                        className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                      >
                        <option value="">-- Pilih dari Database Pelanggan --</option>
                        {customers.map(c => (
                          <option key={c.id} value={c.id}>{c.name} ({c.phone} - {c.tier})</option>
                        ))}
                      </select>
                    </>
                  )}
                  {formData.customerId && !selectedCustomer && <p className="text-xs text-danger">Pilih ulang pelanggan atau masukkan nama tamu.</p>}
                  {!selectedCustomer && (
                    <div className="space-y-1.5">
                      <label htmlFor="booking-guest-name" className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Nama Tamu *</label>
                      <input
                        id="booking-guest-name"
                        type="text"
                        required
                        aria-invalid={!!guestNameError}
                        aria-describedby={guestNameError ? 'booking-guest-name-error' : undefined}
                        placeholder="Masukkan nama tamu"
                        value={formData.customerName}
                        onChange={(e) => setFormData(prev => ({ ...prev, customerName: e.target.value, customerId: '' }))}
                        className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                      />
                      {guestNameError && <p id="booking-guest-name-error" className="text-xs text-danger">{guestNameError}</p>}
                    </div>
                  )}
                </div>}

                {/* Barber Picker */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Pilih Barber *</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {activeBarbers.map(t => (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setFormData(p => ({ ...p, barberId: t.id }))}
                        aria-pressed={formData.barberId === t.id}
                        className={`p-2 sm:p-3.5 min-w-0 wrap-anywhere border rounded-xl text-center cursor-pointer transition-all flex flex-col items-center justify-center ${
                          formData.barberId === t.id
                            ? 'border-primary-muted bg-surface-dim text-primary font-bold ring-1 ring-primary-muted/40 shadow-premium-sm'
                            : 'border-border-subtle text-on-surface hover:bg-surface-container/20 font-semibold'
                        }`}
                      >
                        <span className="block text-xs leading-none">{t.nama}</span>
                        <span className="text-[9px] opacity-75 font-semibold leading-none block mt-1">Barber</span>
                      </button>
                    ))}
                  </div>
                  {formData.barberId && !selectedBarber && <p className="text-xs text-danger">Kapster sudah tidak aktif. Pilih kapster lain.</p>}
                </div>

                {/* Treatment / Service Picker */}
                {!editingAppointment && <div className="space-y-1.5">
                  <label htmlFor="booking-service" className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Pilih Jenis Layanan Barbershop *</label>
                  <select
                    id="booking-service"
                    value={formData.treatmentId}
                    required
                    aria-invalid={!!formData.treatmentId && !selectedTreatment}
                    onChange={(e) => setFormData(p => ({ ...p, treatmentId: e.target.value }))}
                    className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                  >
                    <option value="">-- Pilih Layanan Barbershop --</option>
                    {activeTreatments.map(t => (
                      <option key={t.id} value={t.id}>{t.nama_layanan} (Rp {t.harga_jual.toLocaleString('id-ID')} - {t.duration} menit)</option>
                    ))}
                  </select>
                  {formData.treatmentId && !selectedTreatment && <p className="text-xs text-danger">Layanan sudah tidak aktif. Pilih layanan lain.</p>}
                </div>}

                {/* Time Slot Picker */}
                {editingAppointment ? (
                  <label className="block font-bold text-on-surface">
                    Jam baru (WIB)
                    <input
                      type="time"
                      required
                      value={formData.timeSlot}
                      onChange={e => setFormData(p => ({ ...p, timeSlot: e.target.value }))}
                      className="block w-full min-w-0 min-h-12 rounded-xl border border-border-subtle bg-surface-input px-3"
                    />
                  </label>
                ) : <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Jam Layanan (Mulai) *</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[140px] overflow-y-auto pr-1">
                    {BOOKING_HOURS.map(h => (
                      <button
                        type="button"
                        key={h}
                        onClick={() => setFormData(p => ({ ...p, timeSlot: h }))}
                        aria-pressed={formData.timeSlot === h}
                        className={`py-2.5 text-xs font-bold border rounded-xl cursor-pointer transition-all flex items-center justify-center ${
                          formData.timeSlot === h 
                            ? 'bg-secondary border-primary-muted text-on-solid shadow-premium-sm'
                            : 'bg-surface border-border-subtle text-on-surface hover:bg-surface-container/20 font-semibold'
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>}

                {/* Custom Notes */}
                {!editingAppointment && <div className="space-y-1.5">
                  <label htmlFor="booking-notes" className="block text-[10px] font-bold uppercase text-on-surface tracking-wider">Catatan Alergi / Preferensi Khusus</label>
                  <textarea 
                    id="booking-notes"
                    name="notes"
                    rows={2.5}
                    value={formData.notes}
                    onChange={(e) => setFormData(p => ({ ...p, notes: e.target.value }))}
                    className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs text-on-surface placeholder-muted-light focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary resize-none transition-all shadow-premium-sm"
                    placeholder="Contoh: Sensitif dengan shampoo mint, blow lurus saja..."
                  />
                </div>}
              </div>

              {/* Drawer Footer */}
              <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle bg-surface-container/20 flex flex-wrap shrink-0 justify-end gap-2 sm:gap-3.5">
                <button 
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={!canBook}
                  className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer ${
                    !canBook
                      ? 'bg-neutral-border text-muted-light border border-border-subtle cursor-not-allowed opacity-50 shadow-none'
                      : 'bg-secondary hover:bg-primary shadow-premium-sm hover:shadow-premium-md'
                  }`}
                >
                  {isSaving ? 'Menyimpan…' : editingAppointment ? 'Simpan Perubahan' : 'Simpan Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Action Modal for Appointments */}
      {selectedAppIdForAction && (() => {
        const app = dynamicAppointments.find(a => a.id === selectedAppIdForAction);
        const rawApp = appointments.find(a => a.id === selectedAppIdForAction);

        if (!app) return null;

        const currentStatus = rawApp?.status || 'Scheduled';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div 
              className="absolute inset-0 bg-inverse-surface/35 backdrop-blur-xs transition-opacity"
              onClick={() => setSelectedAppIdForAction(null)}
            />

            <div className="relative bg-surface text-on-surface max-w-sm w-full max-h-full overflow-y-auto wrap-anywhere rounded-2xl p-6 shadow-premium-lg border border-border-subtle z-10 text-xs space-y-4">
              <div className="flex justify-between items-center border-b border-border-subtle pb-3.5">
                <h3 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-primary-muted" />
                  Detail Jadwal Reservasi
                </h3>
                <button 
                  onClick={() => setSelectedAppIdForAction(null)}
                  className="text-muted-light hover:text-on-surface p-1 rounded-full hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3.5 pt-1.5">
                <div className="flex justify-between items-start gap-3 border-b border-surface-container/50 pb-2.5">
                  <span className="font-bold text-muted-light text-[9px] uppercase tracking-wider">Pelanggan</span>
                  <span className="min-w-0 text-right font-bold text-on-surface text-xs">{app.customerName}</span>
                </div>
                <div className="flex justify-between items-start gap-3 border-b border-surface-container/50 pb-2.5">
                  <span className="font-bold text-muted-light text-[9px] uppercase tracking-wider">Layanan Barbershop</span>
                  <span className="min-w-0 text-right font-bold text-on-surface text-xs">{app.treatmentName}</span>
                </div>
                <div className="flex justify-between items-start gap-3 border-b border-surface-container/50 pb-2.5">
                  <span className="font-bold text-muted-light text-[9px] uppercase tracking-wider">Barber</span>
                  <span className="min-w-0 text-right font-bold text-on-surface text-xs">{app.barberName}</span>
                </div>
                <div className="flex justify-between items-center border-b border-surface-container/50 pb-2.5">
                  <span className="font-bold text-muted-light text-[9px] uppercase tracking-wider">Jam Booking</span>
                  <span className="font-bold text-on-surface text-xs font-mono">{app.timeSlot} - {app.duration}m</span>
                </div>
                <div className="flex justify-between items-center border-b border-surface-container/50 pb-2.5">
                  <span className="font-bold text-muted-light text-[9px] uppercase tracking-wider">Status Sekarang</span>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase border ${
                    currentStatus === 'Done' ? 'bg-success-container text-on-success-container border-success-border' :
                    currentStatus === 'Cancelled' ? 'bg-danger-container text-danger-strong border-danger-border' :
                    currentStatus === 'In Progress' ? 'bg-warning-container text-warning-strong border-warning-border' :
                    'bg-surface-dim text-primary-muted border-outline-variant/50'
                  }`}>
                    {currentStatus}
                  </span>
                </div>
                {rawApp?.notes && (
                  <div className="bg-surface-container/30 border border-border-subtle/50 rounded-xl p-3 space-y-1">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-muted-light">Catatan Khusus:</span>
                    <p className="font-semibold text-muted text-xs leading-relaxed italic">"{rawApp.notes}"</p>
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-border-subtle/60 flex flex-col gap-2">
                {rawApp?.status === 'Scheduled' && userRole !== 'Terapis' && (
                  <button
                    type="button"
                    disabled={!isOnline}
                    className="btn-secondary min-h-12 justify-center"
                    onClick={() => {
                      setSelectedAppIdForAction(null);
                      openBooking(rawApp);
                    }}
                  >
                    Ubah Jadwal
                  </button>
                )}
                {rawApp?.status === 'Scheduled' && userRole !== 'Terapis' && !isOnline && (
                  <p className="text-xs text-muted">Sambungkan internet untuk mengubah jadwal.</p>
                )}
                {currentStatus !== 'Done' && currentStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onSettleAppointment && rawApp) {
                        onSettleAppointment(rawApp);
                      }

                      setSelectedAppIdForAction(null);
                    }}
                    className="w-full bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-sm transition-all font-bold py-2.5 rounded-xl text-center cursor-pointer text-xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Selesaikan &amp; Bayar di POS
                  </button>
                )}

                {currentStatus !== 'Cancelled' && currentStatus !== 'Done' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onCancelAppointment && rawApp) {
                        onCancelAppointment(rawApp.id);
                      }

                      setSelectedAppIdForAction(null);
                    }}
                    className="w-full bg-surface hover:bg-danger-container text-danger border border-danger-border transition-colors font-bold py-2 rounded-xl text-center cursor-pointer text-xs"
                  >
                    Batalkan Reservasi
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedAppIdForAction(null)}
                  className="w-full bg-surface hover:bg-background text-muted border border-border-subtle transition-colors font-bold py-2 rounded-xl text-center cursor-pointer text-xs"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
