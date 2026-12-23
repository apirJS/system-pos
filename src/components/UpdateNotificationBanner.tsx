import React from 'react';
import { usePWAUpdate } from '../hooks/usePWAUpdate';
import { RefreshCw, X } from 'lucide-react';

export default function UpdateNotificationBanner() {
  const { needRefresh, triggerUpdate, closeUpdate } = usePWAUpdate();

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-20 xl:bottom-4 left-1/2 transform -translate-x-1/2 bg-on-surface text-on-inverse-surface px-4 sm:px-6 py-4 rounded-xl shadow-overlay flex flex-wrap items-center gap-3 z-9999 w-[calc(100%-2rem)] max-w-xl animate-in slide-in-from-bottom-5">
      <div className="flex-1 min-w-[min(100%,14rem)] text-sm font-medium">
        <span className="font-semibold flex items-center gap-2 mb-1">
          <RefreshCw className="w-4 h-4 animate-spin-slow" />
          Versi aplikasi baru tersedia
        </span>
        Selesaikan transaksi Anda terlebih dahulu, lalu klik [Perbarui Aplikasi] untuk menerapkan.
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={triggerUpdate}
          className="bg-secondary hover:bg-secondary/90 text-on-solid px-4 py-2 rounded-lg text-sm font-semibold shadow-premium-md transition-colors whitespace-nowrap"
        >
          Perbarui Aplikasi
        </button>
        <button
          onClick={closeUpdate}
          className="p-2 hover:bg-inverse-surface/20 rounded-full transition-colors"
          aria-label="Tutup"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
