import {
  Loader2,
  User,
  X
} from 'lucide-react';
import React from 'react';
import { NAME_MAX_LENGTH } from '../../lib/inputValidation';
import type { Barber } from '../../types';

interface BarberEditorDrawerProps {
  isBarberDrawerOpen: boolean;
  setIsBarberDrawerOpen: (open: boolean) => void;
  editingBarber: Barber | null;
  handleBarberSubmit: (event: React.FormEvent) => Promise<void>;
  barberNameInput: string;
  setBarberNameInput: (name: string) => void;
  commissionInput: string;
  setCommissionInput: (input: string) => void;
  errorMsg: string | null;
  actionLoading: string | null;
}

export default function BarberEditorDrawer({ isBarberDrawerOpen, setIsBarberDrawerOpen, editingBarber, handleBarberSubmit, barberNameInput, setBarberNameInput, commissionInput, setCommissionInput, errorMsg, actionLoading }: BarberEditorDrawerProps) {
  return (
    <>
      {isBarberDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
            onClick={() => setIsBarberDrawerOpen(false)}
          />

          <div className="relative w-full max-w-115 h-full bg-surface shadow-premium-lg flex flex-col border-l border-border-subtle rounded-l-3xl overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle flex justify-between items-center bg-surface-container/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <User className="w-5 h-5 text-primary-muted" />
                {editingBarber ? 'Ubah Nama Barber' : 'Daftarkan Barber'}
              </h3>
              <button
                onClick={() => setIsBarberDrawerOpen(false)}
                className="text-muted-light hover:text-on-surface p-1.5 rounded-full hover:bg-surface-container transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleBarberSubmit} className="grow min-h-0 min-w-0 flex flex-col justify-between">
              <div className="px-4 sm:px-8 py-4 sm:py-6 overflow-y-auto space-y-5 flex-1 min-h-0 text-xs">
                <p className="text-xs font-semibold text-muted">
                  {editingBarber
                    ? 'Ubah nama barber yang tampil di jadwal dan struk.'
                    : 'Tambahkan barber ke jadwal layanan.'}
                </p>

                {/* Nama Lengkap */}
                <div className="space-y-1.5">
                  <label htmlFor="barber-name" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Nama Barber *</label>
                  <input
                    id="barber-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={NAME_MAX_LENGTH}
                    value={barberNameInput}
                    onChange={(e) => setBarberNameInput(e.target.value)}
                    placeholder="Contoh: Aiko"
                    className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                  />
                  <label className="block mt-3 text-sm text-on-surface">Komisi kapster (%)
                    <input required type="number" min="0" max="100" step="0.01" placeholder="Contoh: 25" value={commissionInput} onChange={e => setCommissionInput(e.target.value)} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" />
                  </label>

                </div>
                {errorMsg && <p role="alert" className="text-xs font-semibold text-danger">{errorMsg}</p>}
              </div>

              {/* Footer */}
              <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle bg-surface-container/20 flex flex-wrap shrink-0 justify-end gap-2 sm:gap-3.5">
                <button
                  type="button"
                  onClick={() => setIsBarberDrawerOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'barber-submit'}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer bg-secondary hover:bg-primary shadow-premium-sm hover:shadow-premium-md"
                >
                  {actionLoading === 'barber-submit' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                      Menyimpan...
                    </>
                  ) : (
                    'Simpan Barber'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
