import {
  CalendarDays
} from 'lucide-react';
import type { DashboardViewProps } from './dashboardTypes';

interface BookingSummaryProps {
  bookingStats: NonNullable<DashboardViewProps['bookingStats']>;
}

export default function BookingSummary({ bookingStats }: BookingSummaryProps) {
  return (
    <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
      <div>
        <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
          <CalendarDays className="w-4 h-4 text-primary-muted" />
          Reservasi Hari Ini
        </h3>
        <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-on-surface">
          <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between">
            <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Total Booking</span>
            <span className="text-lg font-bold font-mono mt-1">{bookingStats.total}</span>
          </div>
          <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between">
            <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Telah Selesai</span>
            <span className="text-lg font-bold font-mono mt-1 text-success-strong">{bookingStats.done}</span>
          </div>
          <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between col-span-2 flex-row items-center justify-between">
            <div className="flex flex-col">
              <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Sedang Layanan / Terjadwal</span>
              <span className="text-sm font-bold font-mono mt-0.5">
                {bookingStats.inProgress} Layanan · {bookingStats.scheduled} Terjadwal
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
