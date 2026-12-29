import {
  ChevronLeft,
  ChevronRight,
  Filter,
  MoreVertical,
  Search,
  Trash2
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Customer } from '../../types';

interface CustomerTableProps {
  customers: Customer[];
  canEditCustomer: boolean;
  openEditCustomerDrawer: (customer: Customer) => void;
  onDeleteCustomer: (customerId: string) => void;
}

export default function CustomerTable({ customers, canEditCustomer, openEditCustomerDrawer, onDeleteCustomer }: CustomerTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTier, setSelectedTier] = useState('All Tiers');

  const [activeMenuCustomerId, setActiveMenuCustomerId] = useState<string | null>(null);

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
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-premium-sm ${customer.tier === 'Platinum' ? 'bg-inverse-surface text-on-solid border border-inverse-surface/10' :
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
  );
}
