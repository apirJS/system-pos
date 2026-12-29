import { errorMessage } from '../lib/errorMessage';
import React, { useState, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Pencil,
  Trash2, 
  X, 
  AlertCircle,
  Scissors,
  Wifi
} from 'lucide-react';
import { Treatment } from '../types';
import { BARBERSHOP_CATEGORIES } from '../lib/serviceCategories';
import { NAME_MAX_LENGTH } from '../lib/inputValidation';
import { validateShiftCashInput } from '../lib/posSales';

const DEFAULT_CATEGORY = BARBERSHOP_CATEGORIES[0];
const MAX_DURATION_MINUTES = 2_147_483_647;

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
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Treatment | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    nama_layanan: '',
    kategori: DEFAULT_CATEGORY as string,
    harga_jual: '',
    duration: '60',
    description: ''
  });

  const categories = ['Semua', ...new Set([
    ...BARBERSHOP_CATEGORIES,
    ...treatments.map(treatment => treatment.kategori),
  ])];

  // Handle inputs
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;

    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const serviceName = formData.nama_layanan.trim();
  const nameError = !serviceName || serviceName.length > NAME_MAX_LENGTH;
  const showNameError = formData.nama_layanan !== '' && nameError;
  const formCategories = [...new Set([...BARBERSHOP_CATEGORIES, ...(editing ? [editing.kategori] : [])])];
  const categoryError = !formCategories.includes(formData.kategori);
  const { amount: price, error: priceFormatError } = validateShiftCashInput(formData.harga_jual, 'Harga jual');
  const priceError = priceFormatError ?? (price === 0 ? 'Masukkan harga jual lebih dari Rp0.' : null);
  const duration = Number(formData.duration || 60);
  const durationError = !Number.isInteger(duration) || duration < 1 || duration > MAX_DURATION_MINUTES;
  const canSave = (!editing || isOnline) && !isSaving && !nameError && !categoryError && price !== null && !priceError && !durationError;

  // Search & Filter Memo
  const filteredTreatments = useMemo(() => {
    return treatments.filter(t => {
      const matchesSearch = t.nama_layanan.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            t.kategori.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = activeCategory === 'Semua' || t.kategori === activeCategory;

      return matchesSearch && matchesCategory;
    });
  }, [treatments, activeCategory, searchTerm]);

  // Form Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    const newTreatment: Treatment = {
      id: editing?.id ?? crypto.randomUUID(),
      nama_layanan: serviceName,
      kategori: formData.kategori,
      harga_jual: price,
      duration,
      description: formData.description.trim(),
      availableOffline: editing?.availableOffline ?? true,
    };

    try {
      setIsSaving(true);
      setSubmitError(null);
      if (editing) await onEditTreatment(newTreatment);
      else await onAddTreatment(newTreatment);
      setIsDrawerOpen(false);
      
      setFormData({
        nama_layanan: '',
        kategori: DEFAULT_CATEGORY,
        harga_jual: '',
        duration: '60',
        description: ''
      });
    } catch (err) {
      console.error("Gagal menyimpan layanan ke Supabase:", err);
      setSubmitError(errorMessage(err, 'Gagal menyimpan layanan ke server cloud.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenDrawer = (treatment: Treatment | null = null) => {
    setEditing(treatment);
    setSubmitError(null);
    setIsSaving(false);
    setFormData({
      nama_layanan: treatment?.nama_layanan ?? '',
      kategori: treatment?.kategori ?? DEFAULT_CATEGORY,
      harga_jual: treatment ? String(treatment.harga_jual) : '',
      duration: String(treatment?.duration ?? 60),
      description: treatment?.description ?? ''
    });
    setIsDrawerOpen(true);
  };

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
              className={`font-bold text-xs pb-2.5 px-2 wrap-anywhere transition-all border-b-2 cursor-pointer ${
                activeCategory === cat ? 'text-primary border-primary'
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

      {/* Grid of Treatment Cards */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3 sm:gap-6">
        {filteredTreatments.map((treatment) => (
          <div 
            key={treatment.id} 
            className="bg-surface border border-border-subtle rounded-2xl p-4 sm:p-6 min-w-0 wrap-anywhere shadow-premium-sm hover:shadow-premium-md transition-all duration-300 relative overflow-hidden group flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap gap-2 justify-between items-start mb-4">
                <span className={`px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border ${
                  treatment.kategori === BARBERSHOP_CATEGORIES[0]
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

      {/* Drawer Overlay Modal */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          {/* Form Panel */}
          <div className="relative w-full max-w-115 h-full bg-surface shadow-premium-lg flex flex-col border-l border-border-subtle rounded-l-3xl overflow-hidden anim-slide-in">
            {/* Header */}
            <div className="flex justify-between items-center px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle bg-surface-container/20">
              <h2 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Scissors className="w-5 h-5 text-primary-muted" />
                {editing ? 'Edit Layanan' : 'Tambah Layanan Baru'}
              </h2>
              <button 
                onClick={() => setIsDrawerOpen(false)}
                className="text-muted-light hover:text-on-surface transition-colors p-1.5 rounded-full hover:bg-surface-container cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="grow min-h-0 min-w-0 flex flex-col justify-between">
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6 space-y-5 text-xs">
                {submitError && (
                  <div className="bg-danger-container border border-danger-border p-3.5 rounded-xl text-on-danger-container font-bold flex flex-col gap-1 mt-1">
                    <span className="flex items-center gap-1.5 text-danger-strong text-[10px] uppercase tracking-widest font-bold">
                      <AlertCircle className="w-4 h-4 text-danger" />
                      Gagal Menyimpan!
                    </span>
                    <p className="text-[11px] font-bold leading-relaxed">{submitError}</p>
                  </div>
                )}

                {/* Field: Service Name */}
                <div className="space-y-1.5">
                  <label htmlFor="service-name" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Nama Layanan *</label>
                  <input 
                    type="text"
                    id="service-name"
                    required
                    maxLength={NAME_MAX_LENGTH}
                    aria-invalid={showNameError}
                    aria-describedby={showNameError ? 'service-name-error' : undefined}
                    name="nama_layanan"
                    value={formData.nama_layanan}
                    onChange={handleInputChange}
                    placeholder="Contoh: Classic Taper"
                    className="w-full bg-surface-input border border-border-subtle rounded-xl px-4 py-3 font-semibold text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                  />
                  {showNameError && <p id="service-name-error" className="text-xs font-semibold text-danger">Masukkan nama layanan, maksimal {NAME_MAX_LENGTH} karakter.</p>}
                </div>

                {/* Field: Category */}
                <div className="space-y-1.5">
                  <label htmlFor="service-category" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Kategori *</label>
                  <select 
                    id="service-category"
                    name="kategori"
                    required
                    aria-invalid={categoryError}
                    aria-describedby={categoryError ? 'service-category-error' : undefined}
                    value={formData.kategori}
                    onChange={handleInputChange}
                    className="w-full bg-surface-input border border-border-subtle rounded-xl px-4 py-3 font-semibold text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all cursor-pointer"
                  >
                    {formCategories.map(category => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                  {categoryError && <p id="service-category-error" className="text-xs font-semibold text-danger">Pilih kategori layanan.</p>}
                </div>

                {/* Field: Price */}
                <div className="space-y-1.5 relative">
                  <label htmlFor="service-price" className={`block text-[10px] font-bold uppercase tracking-wider ${priceError ? 'text-danger' : 'text-on-surface'}`}>
                    Harga Jual (IDR) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary font-bold text-xs">Rp</span>
                    <input 
                      type="text"
                      inputMode="decimal"
                      id="service-price"
                      name="harga_jual"
                      required
                      aria-invalid={!!priceError}
                      aria-describedby={priceError ? 'service-price-error' : undefined}
                      placeholder="0"
                      value={formData.harga_jual}
                      onChange={handleInputChange}
                      className={`w-full rounded-xl pl-10 pr-10 py-3 text-xs font-semibold focus:outline-none transition-all ${
                        priceError
                          ? 'bg-danger-container/50 border-2 border-danger text-on-danger-container focus:ring-2 focus:ring-danger-border'
                          : 'bg-surface-input focus:bg-surface border border-border-subtle text-on-surface focus:border-secondary'
                      }`}
                    />
                    {priceError && (
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-danger">
                        <AlertCircle className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                  {priceError && (
                    <p id="service-price-error" className="text-xs text-danger bg-danger-container/70 border border-danger-soft p-3 rounded-xl mt-1.5 font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
                      {priceError}
                    </p>
                  )}
                </div>

                {/* Field: Duration */}
                <div className="space-y-1.5">
                  <label htmlFor="service-duration" className="block text-[10px] font-bold uppercase tracking-wider text-on-surface">Durasi Pengerjaan (Menit)</label>
                  <input 
                    type="number"
                    id="service-duration"
                    name="duration"
                    min={1}
                    max={MAX_DURATION_MINUTES}
                    step={1}
                    aria-invalid={durationError}
                    aria-describedby={durationError ? 'service-duration-error' : undefined}
                    value={formData.duration}
                    onChange={handleInputChange}
                    placeholder="60"
                    className="w-full bg-surface-input border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                  />
                  {durationError && <p id="service-duration-error" className="text-xs font-semibold text-danger">Gunakan durasi bulat dari 1 sampai {MAX_DURATION_MINUTES.toLocaleString('id-ID')} menit.</p>}
                </div>

                {/* Field: Description */}
                <div className="space-y-1.5">
                  <label htmlFor="service-description" className="block text-[10px] font-bold uppercase tracking-wider text-on-surface">Deskripsi Layanan</label>
                  <textarea 
                    id="service-description"
                    name="description"
                    rows={3}
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Masukkan deskripsi teknik kerja..."
                    className="w-full bg-surface-input border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary resize-none transition-all shadow-premium-sm"
                  />
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle flex flex-wrap shrink-0 justify-end gap-2 sm:gap-3.5 bg-surface-container/20">
                <button 
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={!canSave}
                  className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer ${
                    !canSave
                      ? 'bg-neutral-border text-muted-light border border-border-subtle cursor-not-allowed opacity-50 shadow-none'
                      : 'bg-secondary hover:bg-primary shadow-premium-sm hover:shadow-premium-md'
                  }`}
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Layanan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
