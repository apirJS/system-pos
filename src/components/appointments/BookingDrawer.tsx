import {
  AlertTriangle,
  Calendar,
  X
} from 'lucide-react';
import type { useBookingForm } from '../../hooks/useBookingForm';
import { formatJakartaDate } from '../../lib/jakartaCalendar';
import { Barber, Customer } from '../../types';
import { BOOKING_HOURS } from './appointmentTypes';

interface BookingDrawerProps {
  booking: ReturnType<typeof useBookingForm>;
  day: string;
  userRole: string | undefined;
  isOnline: boolean;
  customers: Customer[];
  activeBarbers: Barber[];
}

export default function BookingDrawer({ booking, day, userRole, isOnline, customers, activeBarbers }: BookingDrawerProps) {
  const { isDrawerOpen, isSaving, setIsDrawerOpen, editingAppointment, handleBookingSubmit, bookingError, conflictDetection,
    rescheduleDate, setRescheduleDate, formData, selectedCustomer, setFormData, guestNameError, selectedBarber, selectedTreatment,
    activeTreatments, canBook } = booking;

  return (
    <>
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
                        className={`p-2 sm:p-3.5 min-w-0 wrap-anywhere border rounded-xl text-center cursor-pointer transition-all flex flex-col items-center justify-center ${formData.barberId === t.id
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
                        className={`py-2.5 text-xs font-bold border rounded-xl cursor-pointer transition-all flex items-center justify-center ${formData.timeSlot === h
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
                  className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer ${!canBook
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
    </>
  );
}
