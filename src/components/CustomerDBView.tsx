import React, { useState, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  X, 
  Phone, 
  User,
  MoreVertical,
  AlertCircle,
  TrendingUp,
  Award,
  Coins,
  Trash2
} from 'lucide-react';
import { Customer } from '../types';
import { CUSTOMER_NAME_MAX_LENGTH, normalizeLocalPhone } from '../lib/customerValidation';
import { EMAIL_MAX_LENGTH, isValidEmail } from '../lib/inputValidation';

const MEMBERSHIP_TIERS = ['Silver', 'Gold', 'Platinum'] as const;

interface CustomerDBViewProps {
  customers: Customer[];
  onAddCustomer: (customer: Customer) => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer?: (customerId: string) => void;
  userRole?: string;
}

export default function CustomerDBView({ customers, onAddCustomer, onEditCustomer, onDeleteCustomer, userRole }: CustomerDBViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTier, setSelectedTier] = useState('All Tiers');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editCustomerId, setEditCustomerId] = useState<string | null>(null);
  const [activeMenuCustomerId, setActiveMenuCustomerId] = useState<string | null>(null);

  // RBAC logic to determine edit/registration privileges based on allowlist
  const canEditCustomer = userRole === 'Owner/Manager' || userRole === 'Kasir/Front Desk';

  // Form states
  const [formData, setFormData] = useState<{
    name: string;
    phone: string;
    email: string;
    notes: string;
    tier: 'Silver' | 'Gold' | 'Platinum';
  }>({
    name: '',
    phone: '',
    email: '',
    notes: '',
    tier: 'Silver'
  });

  const [phoneTouched, setPhoneTouched] = useState(false);

  // Stats calculation
  const stats = useMemo(() => {
    const total = customers.length;
    const platinum = customers.filter(c => c.tier === 'Platinum').length;
    const gold = customers.filter(c => c.tier === 'Gold').length;
    const silver = customers.filter(c => c.tier === 'Silver').length;
    const totalVisits = customers.reduce((sum, c) => sum + (c.totalVisits || 0), 0);
    const avgVisits = total > 0 ? (totalVisits / total).toFixed(1) : '0';
    const totalOmset = customers.reduce((sum, c) => sum + (c.totalOmset || 0), 0);
    
    return { total, platinum, gold, silver, avgVisits, totalOmset };
  }, [customers]);

  // Search & Filter Memo
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const matchesSearch = 
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone?.includes(searchTerm) ||
        (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesTier = selectedTier === 'All Tiers' || c.tier === selectedTier;
      
      return matchesSearch && matchesTier;
    });
  }, [customers, searchTerm, selectedTier]);

  const editingCustomer = editCustomerId ? customers.find(customer => customer.id === editCustomerId) : undefined;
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

    setIsDrawerOpen(false);
    setEditCustomerId(null);
    setPhoneTouched(false);
    
    setFormData({
      name: '',
      phone: '',
      email: '',
      notes: '',
      tier: 'Silver'
    });
  };

  const openNewCustomerDrawer = () => {
    setEditCustomerId(null);
    setPhoneTouched(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      notes: '',
      tier: 'Silver'
    });
    setIsDrawerOpen(true);
  };

  const openEditCustomerDrawer = (customer: Customer) => {
    setEditCustomerId(customer.id);
    setPhoneTouched(true);
    setFormData({
      name: customer.name,
      phone: customer.phone ?? '',
      email: customer.email || '',
      notes: customer.notes || '',
      tier: customer.tier
    });
    setIsDrawerOpen(true);
  };

  // Get dynamic loyalty tier badge classes
  const getTierGradient = (tier: string) => {
    switch (tier) {
      case 'Platinum':
        return 'from-platinum-strong to-inverse-surface text-on-inverse-surface border border-neutral-foreground shadow-premium-sm';
      case 'Gold':
        return 'from-gold-container via-gold-highlight/30 to-gold-highlight text-gold-foreground border border-gold-highlight/60 shadow-premium-sm';
      case 'Silver':
      default:
        return 'from-neutral-surface to-neutral-border text-neutral-strong border border-neutral-border shadow-premium-sm';
    }
  };

  return (
    <div className="space-y-6 font-sans" id="customer-db-view">
      {/* Utility Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border-subtle">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">Customer Database &amp; Loyalty</h2>
          <p className="text-[11px] text-muted font-medium mt-0.5">Manage client relationships, track visits, and monitor membership rewards.</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto justify-end">
          {canEditCustomer ? (
            <button 
              onClick={openNewCustomerDrawer}
              className="bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-premium-sm text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Register New Client
            </button>
          ) : (
            <div className="bg-neutral-surface text-muted-light border border-neutral-border px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 select-none opacity-60">
              <Plus className="w-4 h-4 line-through" />
              Pendaftaran pelanggan dibatasi untuk akun barber
            </div>
          )}
        </div>
      </div>

      {/* Analytics widgets row */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 sm:gap-4">
        {/* Total Customers */}
        <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-surface-dim flex items-center justify-center text-primary-muted">
            <User className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Total Clients</span>
            <span className="text-lg font-bold text-on-surface block font-mono">{stats.total}</span>
          </div>
        </div>

        {/* VIP Tier Members */}
        <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-steel-container flex items-center justify-center text-steel-foreground">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">VIP Members</span>
            <span className="text-sm font-bold text-on-surface block">
              {stats.platinum} Platinum • {stats.gold} Gold
            </span>
          </div>
        </div>

        {/* Average visits */}
        <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-success-container flex items-center justify-center text-success-strong">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Avg Visits</span>
            <span className="text-lg font-bold text-on-surface block font-mono">{stats.avgVisits}</span>
          </div>
        </div>

        {/* Total Revenue Tracked */}
        <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-gold-container flex items-center justify-center text-gold-accent">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Cumulative Spend</span>
            <span className="text-xs font-bold text-on-surface block font-mono truncate max-w-32.5">
              Rp {stats.totalOmset.toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-surface border border-border-subtle rounded-2xl shadow-premium-md overflow-hidden">
        {/* Table Head — Search & Tier Filter */}
        <div className="p-4 border-b border-border-subtle bg-surface-container/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Tier filter */}
            <div className="relative shrink-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light">
                <Filter className="w-3.5 h-3.5" />
              </span>
              <select 
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="pl-8 pr-8 py-2 bg-surface border border-border-subtle rounded-xl text-xs focus:outline-none focus:border-secondary appearance-none cursor-pointer text-on-surface font-bold min-w-32.5"
              >
                <option>All Tiers</option>
                <option>Platinum</option>
                <option>Gold</option>
                <option>Silver</option>
              </select>
            </div>
            {/* Search */}
            <div className="relative flex-1 max-w-sm min-w-[min(100%,12rem)]">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-muted">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input 
                type="text"
                placeholder="Cari pelanggan berdasarkan nama, telepon..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-xs font-semibold text-on-surface focus:outline-none focus:border-secondary placeholder:text-placeholder"
              />
            </div>
          </div>
          <span className="text-[10px] font-bold text-on-surface font-mono bg-surface-dim px-3 py-1.5 rounded-xl border border-border-subtle/50 shrink-0">
            Total: {filteredCustomers.length} Record Terdaftar
          </span>
        </div>

        {/* Data Table */}
        <div className="responsive-table-container">
          <table className="responsive-table w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/10 border-b border-border-subtle text-muted-light">
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nama Pelanggan</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nomor Telepon</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Total Kunjungan</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Loyalty Tier</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/30">
              {filteredCustomers.length > 0 ? (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-surface-container/10 transition-colors group">
                    <td data-label="Nama pelanggan" className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-premium-sm ${
                          customer.tier === 'Platinum' ? 'bg-inverse-surface text-on-solid border border-inverse-surface/10' :
                          customer.tier === 'Gold' ? 'bg-gold-container text-gold-foreground border border-gold-highlight/50' :
                          'bg-neutral-surface text-neutral-strong border border-neutral-border/50'
                        }`}>
                          {customer.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-on-surface">{customer.name}</p>
                          <p className="text-[10px] text-muted-light font-semibold mt-0.5">Bergabung {customer.joinDate}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Nomor telepon" className="py-4 px-6 text-xs font-semibold text-muted font-mono">
                      {customer.phone}
                    </td>
                    <td data-label="Total kunjungan" className="py-4 px-6 text-xs font-bold text-on-surface font-mono">
                      {customer.totalVisits} Kunjungan
                    </td>
                    <td data-label="Loyalty tier" className="py-4 px-6">
                      <span className={`inline-flex items-center text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-linear-to-r ${getTierGradient(customer.tier)}`}>
                        {customer.tier === 'Platinum' && '💎 '}
                        {customer.tier === 'Gold' && '⭐ '}
                        {customer.tier}
                      </span>
                    </td>
                    <td data-label="Aksi" className="py-4 px-6 text-right relative">
                      {canEditCustomer ? (
                        <>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuCustomerId(activeMenuCustomerId === customer.id ? null : customer.id);
                            }}
                            className="text-primary-muted hover:text-on-surface transition-colors p-1.5 rounded-full hover:bg-surface-container cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          
                          {activeMenuCustomerId === customer.id && (
                            <>
                              <div 
                                className="fixed inset-0 z-10 cursor-default" 
                                onClick={() => setActiveMenuCustomerId(null)}
                              />
                              <div className="absolute right-4 bottom-full mb-1 w-36 max-w-[calc(100%-1rem)] bg-surface border border-border-subtle rounded-xl shadow-premium-lg py-1 z-20 text-left overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditCustomerDrawer(customer);
                                    setActiveMenuCustomerId(null);
                                  }}
                                  className="w-full px-4 py-2 text-xs font-bold text-on-surface hover:bg-surface-container/30 hover:text-primary transition-colors flex items-center gap-2 cursor-pointer border-none text-left"
                                >
                                  Edit Pelanggan
                                </button>
                                {onDeleteCustomer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuCustomerId(null);
                                      if (window.confirm(`Apakah Anda yakin ingin menghapus pelanggan "${customer.name}"?`)) {
                                        onDeleteCustomer(customer.id);
                                      }
                                    }}
                                    className="w-full px-4 py-2 text-xs font-bold text-danger hover:bg-danger-container hover:text-danger-strong transition-colors flex items-center gap-2 cursor-pointer border-none text-left border-t border-border-subtle/50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Hapus Pelanggan
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted-light font-medium select-none italic">Restricted</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-muted-light font-semibold">
                    Tidak ditemukan hasil yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        <div className="px-6 py-3.5 bg-surface-container/10 border-t border-border-subtle flex flex-wrap gap-2 justify-between items-center text-xs text-muted font-semibold">
          <p>Menampilkan 1-{filteredCustomers.length} dari {customers.length} pelanggan</p>
          <div className="flex gap-2">
            <button className="p-1 rounded-lg text-placeholder hover:bg-surface-container disabled:opacity-30 cursor-pointer" disabled>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button className="p-1 rounded-lg text-muted hover:bg-surface-container cursor-pointer">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Side-Drawer Form Overlay */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
            onClick={() => {
              setIsDrawerOpen(false);
              setEditCustomerId(null);
            }}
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
                onClick={() => {
                  setIsDrawerOpen(false);
                  setEditCustomerId(null);
                }}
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
                      className={`w-full pl-9 pr-9 py-3 text-xs font-semibold rounded-xl focus:outline-none transition-all ${
                        showPhoneError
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
                  onClick={() => {
                    setIsDrawerOpen(false);
                    setEditCustomerId(null);
                  }}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={hasValidationError}
                  className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer ${
                    hasValidationError 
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
      )}
    </div>
  );
}
