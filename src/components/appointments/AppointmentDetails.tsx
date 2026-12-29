import {
  Calendar,
  CheckCircle,
  X
} from 'lucide-react';
import { Appointment } from '../../types';
import { type RenderedAppointment } from './appointmentTypes';

interface AppointmentDetailsProps {
  app: RenderedAppointment;
  rawApp?: Appointment;
  onClose: () => void;
  userRole?: string;
  isOnline: boolean;
  openBooking: (appointment: Appointment | null) => void;
  onSettleAppointment?: (appointment: Appointment) => void;
  onCancelAppointment?: (id: string) => void;
}

export default function AppointmentDetails({ app, rawApp, onClose, userRole, isOnline, openBooking, onSettleAppointment, onCancelAppointment }: AppointmentDetailsProps) {
  const currentStatus = rawApp?.status || 'Scheduled';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-inverse-surface/35 backdrop-blur-xs transition-opacity"
        onClick={() => onClose()}
      />

      <div className="relative bg-surface text-on-surface max-w-sm w-full max-h-full overflow-y-auto wrap-anywhere rounded-2xl p-6 shadow-premium-lg border border-border-subtle z-10 text-xs space-y-4">
        <div className="flex justify-between items-center border-b border-border-subtle pb-3.5">
          <h3 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-primary-muted" />
            Detail Jadwal Reservasi
          </h3>
          <button
            onClick={() => onClose()}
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
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase border ${currentStatus === 'Done' ? 'bg-success-container text-on-success-container border-success-border' :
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
                onClose();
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

                onClose();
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

                onClose();
              }}
              className="w-full bg-surface hover:bg-danger-container text-danger border border-danger-border transition-colors font-bold py-2 rounded-xl text-center cursor-pointer text-xs"
            >
              Batalkan Reservasi
            </button>
          )}

          <button
            type="button"
            onClick={() => onClose()}
            className="w-full bg-surface hover:bg-background text-muted border border-border-subtle transition-colors font-bold py-2 rounded-xl text-center cursor-pointer text-xs"
          >
            Kembali
          </button>
        </div>
      </div>
    </div>
  );
}
