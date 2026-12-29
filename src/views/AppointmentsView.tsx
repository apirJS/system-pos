import {
  ChevronLeft,
  ChevronRight,
  Info,
  Plus
} from 'lucide-react';
import { useMemo, useState } from 'react';
import AppointmentCalendar from '../components/appointments/AppointmentCalendar';
import AppointmentDetails from '../components/appointments/AppointmentDetails';
import { BOOKING_HOURS, type RenderedAppointment } from '../components/appointments/appointmentTypes';
import BookingDrawer from '../components/appointments/BookingDrawer';
import { useBookingForm } from '../hooks/useBookingForm';
import { addCalendarDays, formatJakartaDate, jakartaDate } from '../lib/jakartaCalendar';
import { Appointment, Barber, Customer, Treatment } from '../types';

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

// Default seed barbers for offline/demo mode (replaced by DB data in production)
const DEFAULT_BARBERS: Barber[] = [];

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
  const [selectedAppIdForAction, setSelectedAppIdForAction] = useState<string | null>(null);
  const [selectedBarberId, setSelectedBarberId] = useState<string>('ALL');

  // Resolve active barber list: prefer prop from DB, fall back to defaults
  const activeBarbers = useMemo(() => {
    const list = barberList && barberList.length > 0 ? barberList : DEFAULT_BARBERS;

    return list.filter(t => t.is_active);
  }, [barberList]);

  const today = jakartaDate();
  const day = selectedDay ?? today;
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

  const booking = useBookingForm({
    customers, treatments, activeBarbers, dynamicAppointments, day, userRole, isOnline, onAddAppointment, onRescheduleAppointment,
    onRescheduled: (date) => {
      setSelectedDay(date);
      setSelectedBarberId('ALL');
    },
  });

  const selectedAppointment = dynamicAppointments.find(app => app.id === selectedAppIdForAction);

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
              className={`px-3.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${viewMode === 'Hari'
                  ? 'bg-surface shadow-premium-sm text-primary border border-border-subtle/50 font-bold'
                  : 'text-on-surface hover:text-primary opacity-80'
                }`}
            >
              Lanes Hari
            </button>
            <button
              onClick={() => setViewMode('Minggu')}
              className={`px-3.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${viewMode === 'Minggu'
                  ? 'bg-surface shadow-premium-sm text-primary border border-border-subtle/50 font-bold'
                  : 'text-on-surface hover:text-primary opacity-80'
                }`}
            >
              Agenda Minggu
            </button>
          </div>

          <button
            onClick={() => booking.openBooking(null)}
            className="bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 text-xs shadow-premium-sm cursor-pointer ml-auto md:ml-0"
          >
            <Plus className="w-4 h-4" />
            New Booking
          </button>
        </div>
      </div>

      <AppointmentCalendar activeBarbers={activeBarbers} viewMode={viewMode} day={day} weekStart={weekStart} dynamicAppointments={dynamicAppointments}
        setSelectedAppIdForAction={setSelectedAppIdForAction} selectedBarberId={selectedBarberId} setSelectedBarberId={setSelectedBarberId}
        appointmentsByHour={appointmentsByHour} onBookSlot={booking.openBookingAt} />

      {/* Synchronize Diagnostics Banner */}
      <div className="bg-surface-container/40 p-4 rounded-2xl border border-border-subtle flex items-center gap-3 text-xs text-muted font-semibold">
        <Info className="w-4.5 h-4.5 text-primary-muted shrink-0" />
        <span className="leading-relaxed">
          <strong>Agenda Sinkronisasi Supabase</strong>: Semua jadwal yang diluncurkan otomatis divalidasi bentrok tabrakan di memori. Klik pada blok jadwal berwarna merah (BENTROK) untuk mensimulasikan kegagalan validasi trigger Cloud RLS.
        </span>
      </div>

      <BookingDrawer booking={booking} day={day} userRole={userRole} isOnline={isOnline}
        customers={customers} activeBarbers={activeBarbers} />

      {selectedAppointment && (
        <AppointmentDetails app={selectedAppointment} rawApp={appointments.find(app => app.id === selectedAppointment.id)}
          onClose={() => setSelectedAppIdForAction(null)} userRole={userRole} isOnline={isOnline}
          openBooking={booking.openBooking} onSettleAppointment={onSettleAppointment} onCancelAppointment={onCancelAppointment} />
      )}
    </div>
  );
}
