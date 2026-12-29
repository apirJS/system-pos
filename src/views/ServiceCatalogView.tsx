import {
  Plus,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import ServiceCards from '../components/catalog/ServiceCards';
import ServiceEditor from '../components/catalog/ServiceEditor';
import Pagination from '../components/layout/Pagination';
import { usePagination } from '../hooks/usePagination';
import { BARBERSHOP_CATEGORIES } from '../lib/serviceCategories';
import { Treatment } from '../types';

interface ServiceCatalogViewProps {
  treatments: Treatment[];
  onAddTreatment: (treatment: Treatment) => Promise<void> | void;
  onEditTreatment: (treatment: Treatment) => Promise<void>;
  isOnline: boolean;
  onDeleteTreatment: (id: string) => void;
  userRole?: string;
}

export default function ServiceCatalogView({ treatments, onAddTreatment, onEditTreatment, isOnline, onDeleteTreatment, userRole }: ServiceCatalogViewProps) {
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [editor, setEditor] = useState<{ treatment: Treatment | null } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const categories = ['Semua', ...new Set([
    ...BARBERSHOP_CATEGORIES,
    ...treatments.map(treatment => treatment.kategori),
  ])];

  // Search & Filter Memo
  const filteredTreatments = useMemo(() => {
    return treatments.filter(t => {
      const matchesSearch = t.nama_layanan.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.kategori.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = activeCategory === 'Semua' || t.kategori === activeCategory;

      return matchesSearch && matchesCategory;
    });
  }, [treatments, activeCategory, searchTerm]);
  const { rows, pagination } = usePagination(filteredTreatments, { pageSize: 9, scope: `${activeCategory}:${searchTerm}` });

  const handleOpenDrawer = (treatment: Treatment | null = null) => setEditor({ treatment });

  return (
    <div className="space-y-6 font-sans" id="service-catalog-view">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border-subtle">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">Service Catalog</h2>
          <p className="text-[11px] text-muted font-medium mt-0.5">Kelola layanan barbershop, durasi, dan harga.</p>
        </div>

        {userRole === 'Owner/Manager' ? (
          <button
            onClick={() => handleOpenDrawer()}
            className="flex items-center gap-1.5 px-4 py-2 bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold rounded-xl shadow-premium-sm text-xs cursor-pointer h-9"
          >
            <Plus className="w-4 h-4" />
            Add New Service
          </button>
        ) : (
          <div className="text-[10px] bg-neutral-surface text-muted-light border border-neutral-border px-3 py-2 rounded-xl font-bold opacity-60 self-end">
            Read-only catalog
          </div>
        )}
      </div>

      {/* Nav Tabs & Search bar */}
      <div className="flex flex-col lg:flex-row flex-wrap justify-between items-stretch lg:items-center gap-3 border-b border-border-subtle">
        <div className="flex flex-wrap gap-x-3 gap-y-1 -mb-px min-w-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`font-bold text-xs pb-2.5 px-2 wrap-anywhere transition-all border-b-2 cursor-pointer ${activeCategory === cat ? 'text-primary border-primary'
                  : 'text-muted-light border-transparent hover:text-primary'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64 max-w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-muted w-3.5 h-3.5" />
          <input
            type="text"
            placeholder="Cari layanan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-xs font-semibold focus:outline-none focus:border-secondary text-on-surface placeholder:text-placeholder"
          />
        </div>
      </div>

      <ServiceCards filteredTreatments={rows} userRole={userRole} handleOpenDrawer={handleOpenDrawer}
        isOnline={isOnline} onDeleteTreatment={onDeleteTreatment} activeCategory={activeCategory} />
      <Pagination label="katalog layanan" {...pagination} />

      {editor && <ServiceEditor key={editor.treatment?.id ?? 'new'} editing={editor.treatment} isOnline={isOnline}
        onAddTreatment={onAddTreatment} onEditTreatment={onEditTreatment} onClose={() => setEditor(null)} />}
    </div>
  );
}
