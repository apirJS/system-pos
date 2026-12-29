import {
  Loader2,
  Search,
  Shield,
  UserCheck,
  UserX
} from 'lucide-react';
import { usePagination } from '../../hooks/usePagination';
import type { SystemUser } from '../../types';
import Pagination from '../layout/Pagination';

interface StaffTableProps {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  filteredUsers: SystemUser[];
  isLoading: boolean;
  handleToggleActive: (id: string, isActive: boolean) => Promise<void>;
  actionLoading: string | null;
}

export default function StaffTable({ searchTerm, setSearchTerm, filteredUsers, isLoading, handleToggleActive, actionLoading }: StaffTableProps) {
  const { rows, pagination } = usePagination(filteredUsers, { scope: searchTerm });

  return (
    <>
      {/* Search Toolbar */}
      <div className="p-4 border-b border-border-subtle bg-surface-container/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-muted">
            <Search className="w-3.5 h-3.5" />
          </span>
          <input
            type="text"
            placeholder="Cari staff berdasarkan nama, username, email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-xs font-semibold text-on-surface focus:outline-none focus:border-secondary placeholder:text-placeholder"
          />
        </div>
        <span className="text-[10px] font-bold text-on-surface font-mono bg-surface-dim px-3 py-1.5 rounded-xl border border-border-subtle/50 shrink-0">
          Total: {filteredUsers.length} Staff Terdaftar
        </span>
      </div>

      {/* Table list */}
      <div className="responsive-table-container">
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center text-muted-light gap-3">
            <Loader2 className="w-6 h-6 text-primary-muted animate-spin" />
            <span className="text-xs font-bold">Memuat data staff...</span>
          </div>
        ) : (
          <table className="responsive-table w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/10 border-b border-border-subtle text-muted-light">
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nama Lengkap</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Username</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Email Address</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Role RBAC</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Status</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/30">
              {filteredUsers.length > 0 ? (
                rows.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-container/10 transition-colors">
                    <td data-label="Nama lengkap" className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-premium-sm ${user.role === 'Owner/Manager' ? 'bg-inverse-surface text-on-solid border border-inverse-surface/10' : 'bg-surface-dim text-primary-muted border border-outline-variant/50'
                          }`}>
                          {user.nama_lengkap.charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-on-surface">{user.nama_lengkap}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Username" className="py-4 px-6 text-xs font-semibold text-muted font-mono">
                      @{user.username || 'n/a'}
                    </td>
                    <td data-label="Email" className="py-4 px-6 text-xs font-semibold text-muted">
                      {user.email}
                    </td>
                    <td data-label="Role" className="py-4 px-6">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border ${user.role === 'Owner/Manager'
                          ? 'bg-inverse-surface text-on-solid border-transparent shadow-premium-sm'
                          : 'bg-background text-muted border-neutral-border'
                        }`}>
                        <Shield className="w-3 h-3" />
                        {user.role}
                      </span>
                    </td>
                    <td data-label="Status" className="py-4 px-6">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold border ${user.is_active ? 'bg-success-container text-on-success-container border-success-border' : 'bg-danger-container text-danger-strong border-danger-border'
                        }`}>
                        {user.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td data-label="Aksi" className="py-4 px-6 text-right">
                      {user.id === 'e0000000-0000-0000-0000-000000000001' ? (
                        <span className="text-[10px] text-muted-light font-bold italic">Akun Utama Locked</span>
                      ) : (
                        <button
                          onClick={() => handleToggleActive(user.id, user.is_active)}
                          disabled={actionLoading !== null}
                          className={`px-2.5 py-1 text-xs font-bold hover:underline cursor-pointer flex items-center gap-1 ml-auto bg-transparent border-none ${user.is_active
                              ? 'text-danger hover:text-danger'
                              : 'text-success hover:text-success-strong'
                            }`}
                        >
                          {actionLoading === user.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : user.is_active ? (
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
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-muted-light font-semibold">
                    Tidak ditemukan hasil yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {!isLoading && pagination.pageCount > 1 && <div className="px-4 pb-3"><Pagination label="staf" {...pagination} /></div>}
    </>
  );
}
