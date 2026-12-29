import {
  Pencil,
  Trash2,
  Wifi
} from 'lucide-react';
import { BARBERSHOP_CATEGORIES } from '../../lib/serviceCategories';
import { Treatment } from '../../types';

interface ServiceCardsProps {
  filteredTreatments: Treatment[];
  userRole: string | undefined;
  handleOpenDrawer: (treatment?: Treatment | null) => void;
  isOnline: boolean;
  onDeleteTreatment: (id: string) => void;
  activeCategory: string;
}

export default function ServiceCards({ filteredTreatments, userRole, handleOpenDrawer, isOnline, onDeleteTreatment, activeCategory }: ServiceCardsProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3 sm:gap-6">
      {filteredTreatments.map((treatment) => (
        <div
          key={treatment.id}
          className="bg-surface border border-border-subtle rounded-2xl p-4 sm:p-6 min-w-0 wrap-anywhere shadow-premium-sm hover:shadow-premium-md transition-all duration-300 relative overflow-hidden group flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap gap-2 justify-between items-start mb-4">
              <span className={`px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border ${treatment.kategori === BARBERSHOP_CATEGORIES[0]
                  ? 'bg-surface-dim text-on-surface border-outline-variant/50'
                  : treatment.kategori === BARBERSHOP_CATEGORIES[1]
                    ? 'bg-steel-container text-steel-foreground border-steel-border'
                    : treatment.kategori === BARBERSHOP_CATEGORIES[2]
                      ? 'bg-gold-container text-gold-foreground border-gold-highlight'
                      : 'bg-neutral-surface text-muted border-neutral-border'
                }`}>
                {treatment.kategori}
              </span>

              {userRole === 'Owner/Manager' && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenDrawer(treatment)}
                    disabled={!isOnline || treatment.isPending}
                    className="p-1.5 text-primary hover:bg-surface-dim rounded-lg disabled:opacity-50"
                    aria-label={`Edit ${treatment.nama_layanan}`}
                    title={isOnline ? 'Edit layanan' : 'Sambungkan internet untuk mengedit layanan'}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteTreatment(treatment.id)}
                    className="p-1.5 text-danger hover:text-on-solid rounded-lg hover:bg-danger cursor-pointer transition-colors"
                    title="Hapus layanan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <h3 className="text-sm font-bold text-on-surface mb-2">{treatment.nama_layanan}</h3>
            <p className="text-xs text-muted mb-4 leading-relaxed font-semibold">{treatment.description}</p>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between border-t border-border-subtle/60 pt-4.5 mt-4">
            <span className="text-xs font-bold text-primary font-mono bg-surface-dim px-2.5 py-1 rounded-md border border-outline-variant/30">
              Rp {treatment.harga_jual.toLocaleString('id-ID')}
            </span>
            <div className={`flex items-center gap-1.5 font-bold ${treatment.availableOffline ? 'text-success' : 'text-muted'}`}>
              <Wifi className="w-3.5 h-3.5" />
              <span className="text-[9px] uppercase tracking-wider">
                {treatment.availableOffline ? 'Bisa offline' : 'Perlu koneksi'}
              </span>
            </div>
          </div>
        </div>
      ))}

      {filteredTreatments.length === 0 && (
        <div className="col-span-full py-16 text-center text-xs text-muted-light font-semibold">
          Tidak ada katalog layanan yang ditemukan untuk kategori "{activeCategory}".
        </div>
      )}
    </div>
  );
}
