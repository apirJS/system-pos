import {
  AlertTriangle,
  Users
} from 'lucide-react';
import React, { useState } from 'react';
import { usePagination } from '../../hooks/usePagination';
import { addCalendarDays, formatJakartaDate } from '../../lib/jakartaCalendar';
import { BARBERSHOP_CATEGORIES } from '../../lib/serviceCategories';
import { Barber } from '../../types';
import Pagination from '../layout/Pagination';
import { BOOKING_HOURS, type RenderedAppointment } from './appointmentTypes';

interface AppointmentCalendarProps {
  activeBarbers: Barber[];
  viewMode: 'Hari' | 'Minggu';
  day: string;
  weekStart: string;
  dynamicAppointments: RenderedAppointment[];
  setSelectedAppIdForAction: (id: string) => void;
  selectedBarberId: string;
  setSelectedBarberId: (id: string) => void;
  appointmentsByHour: [string, RenderedAppointment[]][];
  onBookSlot: (hour: string, barberId: string) => void;
}

export default function AppointmentCalendar({ activeBarbers, viewMode, day, weekStart, dynamicAppointments, setSelectedAppIdForAction, selectedBarberId, setSelectedBarberId, appointmentsByHour, onBookSlot }: AppointmentCalendarProps) {
  const [activeConflictId, setActiveConflictId] = useState<string | null>(null);
  const hoursPage = usePagination(appointmentsByHour, { pageSize: 6, scope: `${viewMode}:${day}:${selectedBarberId}` });
  const firstHour = hoursPage.rows[0]?.[0];
  const lastHour = hoursPage.rows.at(-1)?.[0];
  const hourRange = firstHour === lastHour ? firstHour : `${firstHour}–${lastHour}`;

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? !window.matchMedia("(min-width: 80rem)").matches : false);

  React.useEffect(() => {
    const handleResize = () => setIsMobile(!window.matchMedia("(min-width: 80rem)").matches);

    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, []);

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

  return (
    <>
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
              <AgendaDay key={agendaDay} day={agendaDay} bookings={bookings} onSelect={setSelectedAppIdForAction} />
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
              className={`px-3 py-2.5 text-xs font-bold rounded-xl transition-all max-w-full wrap-anywhere cursor-pointer ${selectedBarberId === 'ALL'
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
                className={`px-3 py-2.5 text-xs font-bold rounded-xl transition-all max-w-full wrap-anywhere cursor-pointer ${selectedBarberId === t.id
                    ? 'bg-secondary text-on-solid shadow-premium-sm'
                    : 'bg-surface-container text-on-surface border border-border-subtle/50'
                  }`}
              >
                {t.nama}
              </button>
            ))}
          </div>

          {/* 2. Timeline Jam Kerja Vertikal */}
          <div className="bg-surface border border-border-subtle rounded-2xl shadow-premium-md p-4 space-y-3">
            {hoursPage.rows.map(([hour, row]) => {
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
                        onClick={() => onBookSlot(hour, selectedBarberId !== 'ALL' ? selectedBarberId : (activeBarbers[0]?.id || ''))}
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

          {hoursPage.rows.map(([hour, row]) => (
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
                          className={`grid w-full min-w-0 gap-1 wrap-anywhere p-2.5 text-left rounded-xl shadow-premium-sm cursor-pointer transition-shadow hover:shadow-premium-md ${app.isConflict
                              ? 'bg-danger-container border-2 border-danger ring-4 ring-danger-soft'
                              : app.isDashed
                                ? 'bg-surface-container-low/80 border border-dashed border-primary-muted opacity-75'
                                : `${catStyle.bg} border ${catStyle.border} border-l-[3px] ${catStyle.borderLeft}`
                            }`}
                        >
                          <time dateTime={app.timeSlot} className={`text-[10px] leading-4 font-bold uppercase tracking-wider ${app.isConflict ? 'text-danger-strong' : catStyle.text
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
      {viewMode === 'Hari' && activeBarbers.length > 0 && hourRange && (
        <Pagination label="jam jadwal harian" rangeLabel={`${hourRange} WIB`} {...hoursPage.pagination} />
      )}
    </>
  );
}

function AgendaDay({ day, bookings, onSelect }: { day: string; bookings: RenderedAppointment[]; onSelect: (id: string) => void }) {
  const { rows, pagination } = usePagination(bookings, { pageSize: 6 });
  const date = formatJakartaDate(day);

  return (
    <section className="space-y-2 rounded-2xl border border-border-subtle bg-surface p-4">
      <h3 className="text-sm font-bold text-on-surface">{date}</h3>
      {!bookings.length && <p className="text-xs text-muted">Tidak ada janji temu.</p>}
      {rows.map(app => (
        <button
          key={app.id}
          type="button"
          onClick={() => onSelect(app.id)}
          className="block w-full wrap-anywhere rounded-xl border border-border-subtle bg-surface-container p-3 text-left text-xs text-on-surface hover:bg-surface-hover"
        >
          <span className="block font-bold">{app.timeSlot} · {app.treatmentName}</span>
          <span className="text-muted">{app.customerName} · {app.barberName}</span>
        </button>
      ))}
      <Pagination label={`janji temu ${date}`} {...pagination} />
    </section>
  );
}
