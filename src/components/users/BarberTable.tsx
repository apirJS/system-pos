import {
  Edit2,
  Loader2,
  Search,
  UserCheck,
  UserX
} from 'lucide-react';
import { usePagination } from '../../hooks/usePagination';
import type { Barber } from '../../types';
import Pagination from '../layout/Pagination';

interface BarberTableProps {
  barberSearchTerm: string;
  setBarberSearchTerm: (value: string) => void;
  filteredBarbers: Barber[];
  onEditBarber: (barber: Barber) => void;
  handleToggleBarberActive: (barber: Barber) => Promise<void>;
  actionLoading: string | null;
}

export default function BarberTable({ barberSearchTerm, setBarberSearchTerm, filteredBarbers, onEditBarber, handleToggleBarberActive, actionLoading }: BarberTableProps) {
  const { rows, pagination } = usePagination(filteredBarbers, { scope: barberSearchTerm });

  return (
    <>
      {/* Barber Search Toolbar */}
      <div className="p-4 border-b border-border-subtle bg-surface-container/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-muted">
            <Search className="w-3.5 h-3.5" />
          </span>
          <input
            type="text"
            placeholder="Cari barber berdasarkan nama..."
            value={barberSearchTerm}
            onChange={(e) => setBarberSearchTerm(e.target.value)}
            className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-xs font-semibold text-on-surface focus:outline-none focus:border-secondary placeholder:text-placeholder"
          />
        </div>
        <span className="text-[10px] font-bold text-on-surface font-mono bg-surface-dim px-3 py-1.5 rounded-xl border border-border-subtle/50 shrink-0">
          Total: {filteredBarbers.length} Barber Terdaftar
        </span>
      </div>

      {/* Barber Table list */}
      <div className="responsive-table-container">
        <table className="responsive-table w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container/10 border-b border-border-subtle text-muted-light">
              <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nama Barber</th>
              <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Status Agenda</th>
              <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle/30">
            {filteredBarbers.length > 0 ? (
              rows.map((barber) => (
                <tr key={barber.id} className="hover:bg-surface-container/10 transition-colors">
                  <td data-label="Nama barber" className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-surface-container text-primary border border-border-subtle flex items-center justify-center text-xs font-bold shadow-premium-sm">
                        {barber.nama.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-on-surface">{barber.nama} · {Number(barber.commission_rate ?? 0)}% komisi</p>
                      </div>
                    </div>
                  </td>
                  <td data-label="Status agenda" className="py-4 px-6">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold border ${barber.is_active ? 'bg-success-container text-on-success-container border-success-border' : 'bg-danger-container text-danger-strong border-danger-border'
                      }`}>
                      {barber.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td data-label="Aksi" className="py-4 px-6 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        onClick={() => onEditBarber(barber)}
                        className="text-muted hover:text-on-surface flex items-center gap-1 text-xs font-bold bg-transparent border-none cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit Nama
                      </button>
                      <button
                        onClick={() => handleToggleBarberActive(barber)}
                        disabled={actionLoading !== null}
                        className={`px-2.5 py-1 text-xs font-bold hover:underline cursor-pointer flex items-center gap-1 bg-transparent border-none ${barber.is_active
                            ? 'text-danger hover:text-danger'
                            : 'text-success hover:text-success-strong'
                          }`}
                      >
                        {actionLoading === barber.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : barber.is_active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            Activate
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="py-8 text-center text-xs text-muted-light font-semibold">
                  Tidak ditemukan hasil barber yang cocok dengan pencarian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pagination.pageCount > 1 && <div className="px-4 pb-3"><Pagination label="kapster" {...pagination} /></div>}
    </>
  );
}
