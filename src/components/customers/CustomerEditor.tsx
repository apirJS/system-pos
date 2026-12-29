import {
  AlertCircle,
  Phone,
  User,
  X
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { CUSTOMER_NAME_MAX_LENGTH, normalizeLocalPhone } from '../../lib/customerValidation';
import { EMAIL_MAX_LENGTH, isValidEmail } from '../../lib/inputValidation';
import { Customer } from '../../types';

const MEMBERSHIP_TIERS = ['Silver', 'Gold', 'Platinum'] as const;

interface CustomerEditorProps {
  editingCustomer: Customer | undefined;
  customers: Customer[];
  canEditCustomer: boolean;
  onAddCustomer: (customer: Customer) => void;
  onEditCustomer: (customer: Customer) => void;
  onClose: () => void;
}

export default function CustomerEditor({ editingCustomer, customers, canEditCustomer, onAddCustomer, onEditCustomer, onClose }: CustomerEditorProps) {
  const [formData, setFormData] = useState<{
    name: string;
    phone: string;
    email: string;
    notes: string;
    tier: 'Silver' | 'Gold' | 'Platinum';
  }>({
    name: editingCustomer?.name ?? '',
    phone: editingCustomer?.phone ?? '',
    email: editingCustomer?.email ?? '',
    notes: editingCustomer?.notes ?? '',
    tier: editingCustomer?.tier ?? 'Silver'
  });

  const [phoneTouched, setPhoneTouched] = useState(!!editingCustomer);

  const editCustomerId = editingCustomer?.id;
  const name = formData.name.trim();
  const email = formData.email.trim();
  const phoneInput = formData.phone.trim();
  const phoneRequired = !editingCustomer || !!editingCustomer.phone;
  // Preserve an existing phone number that uses a valid stored format outside local mobile numbering.
  const storedPhone = phoneInput === editingCustomer?.phone && /^\d{10,14}$/.test(phoneInput) ? phoneInput : null;
  const phone = normalizeLocalPhone(phoneInput) ?? storedPhone;
  const duplicateCustomer = phone && customers.find(customer => customer.id !== editCustomerId && customer.phone?.replace(/\D/g, '') === phone);

  // Check if name is already registered (case-insensitive)
  const duplicateNameCustomer = useMemo(() => {
    if (!formData.name.trim()) return null;

    return customers.find(c => {
      if (editCustomerId && c.id === editCustomerId) return false;

      return c.name.toLowerCase().trim() === formData.name.toLowerCase().trim();
    });
  }, [formData.name, customers, editCustomerId]);

  const nameError = !name || name.length > CUSTOMER_NAME_MAX_LENGTH;
  const showNameError = formData.name !== '' && nameError;
  const phoneError = (phoneRequired || phoneInput !== '') && !phone;
  const showPhoneError = (phoneTouched && phoneError) || !!duplicateCustomer;
  const emailError = !!email && !isValidEmail(email);
  const tierError = !MEMBERSHIP_TIERS.includes(formData.tier);
  const hasValidationError = nameError || phoneError || !!duplicateCustomer || emailError || tierError;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;

    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasValidationError || !canEditCustomer) return;

    const fields = {
      name,
      phone: phone ?? '',
      tier: formData.tier,
      email: email || undefined,
      notes: formData.notes.trim() || undefined,
    };

    if (editCustomerId) {
      if (!editingCustomer) return;
      onEditCustomer({ ...editingCustomer, ...fields });
    } else {
      const newCustomer: Customer = {
        ...fields,
        id: crypto.randomUUID(),
        totalVisits: 0,
        joinDate: new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }),
      };

      onAddCustomer(newCustomer);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="relative w-full md:max-w-115 h-full bg-surface shadow-premium-lg flex flex-col border-l border-border-subtle z-10 rounded-t-3xl md:rounded-t-none md:rounded-l-3xl overflow-hidden">
        {/* Drawer Header */}
        <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle flex justify-between items-center bg-surface-container/20">
          <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
            <User className="w-5 h-5 text-primary-muted" />
            {editCustomerId ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
          </h3>
          <button
            onClick={onClose}
            className="text-muted-light hover:text-on-surface p-1.5 rounded-full hover:bg-surface-container transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body / Form */}
        <form onSubmit={handleFormSubmit} className="grow min-h-0 min-w-0 flex flex-col justify-between">
          <div className="px-4 sm:px-8 py-4 sm:py-6 overflow-y-auto space-y-5 flex-1 min-h-0 text-xs">
            <p className="text-xs font-semibold text-muted">
              Isi informasi lengkap pelanggan di bawah ini untuk didaftarkan ke dalam database manajemen.
            </p>

            {/* Field: Nama Pelanggan */}
            <div className="space-y-1.5">
              <label htmlFor="customer-name" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Nama Pelanggan *</label>
              <input
                type="text"
                id="customer-name"
                name="name"
                placeholder="Contoh: Dika Pratama"
                required
                maxLength={CUSTOMER_NAME_MAX_LENGTH}
                aria-invalid={showNameError}
                aria-describedby={showNameError ? 'customer-name-error' : undefined}
                value={formData.name}
                onChange={handleInputChange}
                className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
              />
              {showNameError && <p id="customer-name-error" className="text-xs font-semibold text-danger">Masukkan nama pelanggan, maksimal {CUSTOMER_NAME_MAX_LENGTH} karakter.</p>}
              {duplicateNameCustomer && (
                <p className="text-xs text-on-warning-container bg-warning-container border border-warning-border border-l-2 border-l-warning-accent p-3.5 rounded-xl mt-1.5 font-semibold flex items-start gap-1 leading-snug">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-warning-accent" />
                  Peringatan: Nama "{formData.name}" sudah terdaftar sebagai Member ({duplicateNameCustomer.tier}). Input diperbolehkan, namun disarankan verifikasi ganda nomor HP.
                </p>
              )}
            </div>

            {/* Field: Nomor Telepon */}
            <div className="space-y-1.5">
              <label htmlFor="customer-phone" className={`block text-[10px] font-bold uppercase tracking-wider ${showPhoneError ? 'text-danger' : 'text-on-surface'}`}>
                {phoneRequired ? 'Nomor Telepon *' : 'Nomor Telepon (Opsional)'}
              </label>
              <div className="relative">
                <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${showPhoneError ? 'text-danger' : 'text-primary-muted'}`}>
                  <Phone className="w-3.5 h-3.5" />
                </span>
                <input
                  type="tel"
                  id="customer-phone"
                  name="phone"
                  placeholder="Contoh: 081234567890"
                  required={phoneRequired}
                  aria-invalid={showPhoneError}
                  aria-describedby={showPhoneError ? 'customer-phone-error' : undefined}
                  value={formData.phone}
                  onChange={handleInputChange}
                  onBlur={() => setPhoneTouched(true)}
                  className={`w-full pl-9 pr-9 py-3 text-xs font-semibold rounded-xl focus:outline-none transition-all ${showPhoneError
                      ? 'bg-danger-container/50 border-2 border-danger text-on-danger-container focus:ring-2 focus:ring-danger-border'
                      : 'bg-surface-input focus:bg-surface border border-border-subtle text-on-surface focus:border-secondary'
                    }`}
                />
                {showPhoneError && (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-danger">
                    <AlertCircle className="w-4 h-4" />
                  </span>
                )}
              </div>

              {showPhoneError && (
                <p id="customer-phone-error" className="text-xs text-danger bg-danger-container/70 border border-danger-soft p-3 rounded-xl mt-1.5 flex items-start gap-1 font-semibold leading-relaxed">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  {duplicateCustomer ? `Nomor sudah terdaftar atas nama ${duplicateCustomer.name}.` : 'Masukkan 10 sampai 14 digit dengan awalan 08.'}
                </p>
              )}
            </div>

            {/* Field: Email Optional */}
            <div className="space-y-1.5">
              <label htmlFor="customer-email" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Email (Opsional)</label>
              <input
                type="email"
                id="customer-email"
                name="email"
                placeholder="nama@example.com"
                maxLength={EMAIL_MAX_LENGTH}
                aria-invalid={emailError}
                aria-describedby={emailError ? 'customer-email-error' : undefined}
                value={formData.email}
                onChange={handleInputChange}
                className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
              />
              {emailError && <p id="customer-email-error" className="text-xs font-semibold text-danger">Masukkan alamat email yang valid.</p>}
            </div>

            {/* Field: Loyalty Tier Selection */}
            <div className="space-y-1.5">
              <label htmlFor="customer-tier" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Loyalty Tier</label>
              <select
                id="customer-tier"
                name="tier"
                required
                aria-invalid={tierError}
                aria-describedby={tierError ? 'customer-tier-error' : undefined}
                value={formData.tier}
                onChange={handleInputChange}
                className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
              >
                {MEMBERSHIP_TIERS.map(tier => <option key={tier} value={tier}>{tier}</option>)}
              </select>
              {tierError && <p id="customer-tier-error" className="text-xs font-semibold text-danger">Pilih tingkat keanggotaan.</p>}
            </div>

            {/* Field: Catatan Internal */}
            <div className="space-y-1.5">
              <label htmlFor="customer-notes" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Catatan Internal</label>
              <textarea
                id="customer-notes"
                name="notes"
                rows={3}
                value={formData.notes}
                onChange={handleInputChange}
                className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all resize-none placeholder:text-placeholder"
                placeholder="Masukkan catatan riwayat atau preferensi pelanggan..."
              />
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle bg-surface-container/20 flex flex-wrap shrink-0 justify-end gap-2 sm:gap-3.5">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={hasValidationError}
              className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer ${hasValidationError
                  ? 'bg-neutral-border text-muted-light border border-border-subtle cursor-not-allowed opacity-50 shadow-none'
                  : 'bg-secondary hover:bg-primary shadow-premium-sm hover:shadow-premium-md'
                }`}
            >
              {editCustomerId ? 'Simpan Perubahan' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
