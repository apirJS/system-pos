import { errorMessage } from '../lib/errorMessage';
import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  User, 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  Shield, 
  UserCheck, 
  UserX, 
  Loader2, 
  AlertCircle, 
  CheckCircle,
  X,
  Edit2
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EMAIL_MAX_LENGTH, isValidEmail, NAME_MAX_LENGTH } from '../lib/inputValidation';
import { generateSalt, hashPassword } from '../utils/crypto';
import { SystemUser, Barber } from '../types';

interface UserManagementViewProps {
  barbers?: Barber[];
  onAddBarber: (barber: Barber) => Promise<void>;
  onUpdateBarber: (id: string, updates: Partial<Barber>) => Promise<void>;
  isOnline: boolean;
}

export default function UserManagementView({
  barbers = [],
  onAddBarber,
  onUpdateBarber,
}: UserManagementViewProps) {
  const [activeTab, setActiveTab] = useState<'staff' | 'barbers'>('staff');
  
  // Staff account states
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Staff Form states
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    nama_lengkap: '',
    role: 'Kasir/Front Desk' as SystemUser['role'],
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);

  // Barber states
  const [barberSearchTerm, setBarberSearchTerm] = useState('');
  const [isBarberDrawerOpen, setIsBarberDrawerOpen] = useState(false);
  const [editingBarber, setEditingBarber] = useState<Barber | null>(null);
  const [barberNameInput, setBarberNameInput] = useState('');
  const [commissionInput, setCommissionInput] = useState('0');

  const fetchUsers = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, email, username, nama_lengkap, role, is_active, created_at, updated_at')
        .order('role', { ascending: true })
        .order('nama_lengkap', { ascending: true });

      if (error) throw error;
      setUsers(data || []);
    } catch (err) {
      console.error('[UserManagement] Failed to fetch users:', err);
      setErrorMsg('Gagal memuat daftar pengguna dari server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;

    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleToggleActive = async (userId: string, currentStatus: boolean) => {
    if (actionLoading) return;
    setActionLoading(userId);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const { error } = await supabase
        .from('users')
        .update({ is_active: !currentStatus })
        .eq('id', userId);

      if (error) throw error;
      
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_active: !currentStatus } : u));
      setSuccessMsg(`Status pengguna berhasil ${!currentStatus ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      console.error('[UserManagement] Failed to update status:', err);
      setErrorMsg('Gagal memperbarui status aktif pengguna.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionLoading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanUsername = formData.username.trim().toLowerCase();
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanName = formData.nama_lengkap.trim();

    if (!cleanName || cleanName.length > NAME_MAX_LENGTH) {
      setErrorMsg(`Masukkan nama lengkap dengan maksimal ${NAME_MAX_LENGTH} karakter.`);

      return;
    }

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setErrorMsg('Username harus berisi 3–20 huruf, angka, atau garis bawah.');

      return;
    }

    if (!isValidEmail(cleanEmail)) {
      setErrorMsg('Masukkan alamat email yang valid.');

      return;
    }

    if (formData.role !== 'Kasir/Front Desk' && formData.role !== 'Owner/Manager') {
      setErrorMsg('Pilih peran staf yang tersedia.');

      return;
    }

    if (formData.password.length < 6 || !formData.password.trim()) {
      setErrorMsg('Password minimal 6 karakter dan harus berisi selain spasi.');

      return;
    }

    setActionLoading('submit');

    try {
      const salt = generateSalt();
      const hash = await hashPassword(formData.password, salt);

      const newUser = {
        id: crypto.randomUUID(),
        username: cleanUsername,
        email: cleanEmail,
        nama_lengkap: cleanName,
        role: formData.role,
        password_salt: salt,
        password_hash: hash,
        is_active: true
      };

      const { error } = await supabase
        .from('users')
        .insert(newUser);

      if (error) {
        if (error.message.includes('unique') || error.code === '23505') {
          throw new Error('Username atau Email sudah terdaftar di sistem.');
        }

        throw error;
      }

      setSuccessMsg(`Akun staff baru "${cleanName}" berhasil terdaftar.`);
      setIsDrawerOpen(false);
      
      setFormData({
        username: '',
        email: '',
        nama_lengkap: '',
        role: 'Kasir/Front Desk',
        password: ''
      });
      setShowPassword(false);
      
      fetchUsers();
    } catch (err) {
      console.error('[UserManagement] Registration failed:', err);
      setErrorMsg(errorMessage(err, 'Gagal mendaftarkan staff baru. Periksa koneksi internet Anda.'));
    } finally {
      setActionLoading(null);
    }
  };

  // Barber event handlers
  const handleBarberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionLoading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const name = barberNameInput.trim();

    if (name.length < 2 || name.length > NAME_MAX_LENGTH) {
      setErrorMsg(`Nama barber harus berisi 2–${NAME_MAX_LENGTH} karakter.`);

      return;
    }

    const commissionRate = Number(commissionInput);

    if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(commissionInput) || commissionRate > 100) {
      setErrorMsg('Komisi kapster harus 0–100% dengan maksimal 2 angka desimal.');

      return;
    }

    setActionLoading('barber-submit');
    try {
      if (editingBarber) {
        await onUpdateBarber(editingBarber.id, { nama: name, commission_rate: commissionRate });
        setSuccessMsg(`Nama barber berhasil diperbarui menjadi "${name}".`);
      } else {
        const newBarber: Barber = {
          id: crypto.randomUUID(),
          nama: name,
          commission_rate: commissionRate,
          is_active: true
        };

        await onAddBarber(newBarber);
        setSuccessMsg(`Barber baru "${name}" berhasil didaftarkan.`);
      }

      setIsBarberDrawerOpen(false);
      setBarberNameInput('');
              setCommissionInput('0');
      setEditingBarber(null);
    } catch (err) {
      console.error('[UserManagement] Barber submit failed:', err);
      setErrorMsg(errorMessage(err, 'Gagal menyimpan data barber.'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleBarberActive = async (barber: Barber) => {
    if (actionLoading) return;
    setActionLoading(barber.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const nextStatus = !barber.is_active;

      await onUpdateBarber(barber.id, { is_active: nextStatus });
      setSuccessMsg(`Status barber "${barber.nama}" berhasil ${nextStatus ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      console.error('[UserManagement] Failed to update barber status:', err);
      setErrorMsg('Gagal memperbarui status aktif barber.');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter(u => {
    const searchLower = searchTerm.toLowerCase();

    return (
      u.nama_lengkap.toLowerCase().includes(searchLower) ||
      (u.username && u.username.toLowerCase().includes(searchLower)) ||
      u.email.toLowerCase().includes(searchLower)
    );
  });

  const filteredBarbers = barbers.filter(t =>
    t.nama.toLowerCase().includes(barberSearchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 font-sans" id="user-management-view">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border-subtle">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">User Management &amp; Roles</h2>
          <p className="text-[11px] text-muted font-medium mt-0.5">Create staff accounts, allocate RBAC permissions, and manage terminal operators.</p>
        </div>
        <button 
          onClick={() => {
            setErrorMsg(null);
            setSuccessMsg(null);
            if (activeTab === 'staff') {
              setIsDrawerOpen(true);
            } else {
              setEditingBarber(null);
              setBarberNameInput('');
              setCommissionInput('0');
              setIsBarberDrawerOpen(true);
            }
          }}
          className="bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-premium-sm text-xs cursor-pointer h-9"
        >
          <Plus className="w-4 h-4" />
          {activeTab === 'staff' ? 'Add Staff Account' : 'Tambah Barber'}
        </button>
      </div>

      {/* Tabs selection */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-px">
        <button
          onClick={() => {
            setErrorMsg(null);
            setSuccessMsg(null);
            setActiveTab('staff');
          }}
          className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'staff'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-on-surface'
          }`}
        >
          Akun Staff System
        </button>
        <button
          onClick={() => {
            setErrorMsg(null);
            setSuccessMsg(null);
            setActiveTab('barbers');
          }}
          className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'barbers'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-on-surface'
          }`}
        >
          Daftar Barber
        </button>
      </div>

      {/* Success/Error Alerts */}
      {successMsg && (
        <div className="bg-success-container border border-success-border rounded-xl p-4 flex items-start gap-3 text-xs font-bold text-on-success-container animate-fade-in">
          <CheckCircle className="w-4.5 h-4.5 text-success shrink-0 mt-0.5" />
          <p>{successMsg}</p>
        </div>
      )}

      {errorMsg && !isDrawerOpen && !isBarberDrawerOpen && (
        <div className="bg-danger-container border border-danger-border rounded-xl p-4 flex items-start gap-3 text-xs font-bold text-on-danger-container animate-fade-in">
          <AlertCircle className="w-4.5 h-4.5 text-danger shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-surface border border-border-subtle rounded-2xl shadow-premium-md overflow-hidden">
        {activeTab === 'staff' ? (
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
                      filteredUsers.map((user) => (
                        <tr key={user.id} className="hover:bg-surface-container/10 transition-colors">
                          <td data-label="Nama lengkap" className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-premium-sm ${
                                user.role === 'Owner/Manager' ? 'bg-inverse-surface text-on-solid border border-inverse-surface/10' : 'bg-surface-dim text-primary-muted border border-outline-variant/50'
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
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border ${
                              user.role === 'Owner/Manager' 
                                ? 'bg-inverse-surface text-on-solid border-transparent shadow-premium-sm'
                                : 'bg-background text-muted border-neutral-border'
                            }`}>
                              <Shield className="w-3 h-3" />
                              {user.role}
                            </span>
                          </td>
                          <td data-label="Status" className="py-4 px-6">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                              user.is_active ? 'bg-success-container text-on-success-container border-success-border' : 'bg-danger-container text-danger-strong border-danger-border'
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
                                className={`px-2.5 py-1 text-xs font-bold hover:underline cursor-pointer flex items-center gap-1 ml-auto bg-transparent border-none ${
                                  user.is_active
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
          </>
        ) : (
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
                    filteredBarbers.map((barber) => (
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
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                            barber.is_active ? 'bg-success-container text-on-success-container border-success-border' : 'bg-danger-container text-danger-strong border-danger-border'
                          }`}>
                            {barber.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td data-label="Aksi" className="py-4 px-6 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              onClick={() => {
                                setEditingBarber(barber);
                                setBarberNameInput(barber.nama);
                                setCommissionInput(String(barber.commission_rate ?? 0));
                                setErrorMsg(null);
                                setSuccessMsg(null);
                                setIsBarberDrawerOpen(true);
                              }}
                              className="text-muted hover:text-on-surface flex items-center gap-1 text-xs font-bold bg-transparent border-none cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              Edit Nama
                            </button>
                            <button
                              onClick={() => handleToggleBarberActive(barber)}
                              disabled={actionLoading !== null}
                              className={`px-2.5 py-1 text-xs font-bold hover:underline cursor-pointer flex items-center gap-1 bg-transparent border-none ${
                                barber.is_active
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
          </>
        )}
      </div>

      {/* Staff Register Side-Drawer Overlay */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="relative w-full max-w-115 h-full bg-surface shadow-premium-lg flex flex-col border-l border-border-subtle rounded-l-3xl overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle flex justify-between items-center bg-surface-container/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <User className="w-5 h-5 text-primary-muted" />
                Register Staff Account
              </h3>
              <button 
                onClick={() => setIsDrawerOpen(false)}
                className="text-muted-light hover:text-on-surface p-1.5 rounded-full hover:bg-surface-container transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="grow min-h-0 min-w-0 flex flex-col justify-between">
              <div className="px-4 sm:px-8 py-4 sm:py-6 overflow-y-auto space-y-5 flex-1 min-h-0 text-xs">
                <p className="text-xs font-semibold text-muted">
                  Daftarkan staff baru ke database local POS. Akun akan terbuat dengan unique salt dan hashed password via PBKDF2 secara instan.
                </p>

                {/* Nama Lengkap */}
                <div className="space-y-1.5">
                  <label htmlFor="staff-name" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Nama Lengkap Staff *</label>
                  <input 
                    id="staff-name"
                    type="text" 
                    name="nama_lengkap"
                    required
                    maxLength={NAME_MAX_LENGTH}
                    value={formData.nama_lengkap}
                    onChange={handleInputChange}
                    placeholder="Contoh: Aiko Tanaka"
                    className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                  />
                </div>

                {/* Username */}
                <div className="space-y-1.5">
                  <label htmlFor="staff-username" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Username Login *</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-light text-xs font-bold">@</span>
                    <input 
                      id="staff-username"
                      type="text" 
                      name="username"
                      required
                      minLength={3}
                      maxLength={20}
                      aria-describedby="staff-username-hint"
                      value={formData.username}
                      onChange={handleInputChange}
                      placeholder="aikotanaka"
                      className="w-full pl-8 pr-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                    />
                  </div>
                  <span id="staff-username-hint" className="text-[10px] text-muted-light font-bold block mt-1">Gunakan 3–20 huruf, angka, atau garis bawah.</span>
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label htmlFor="staff-email" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Email Address *</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-muted">
                      <Mail className="w-3.5 h-3.5" />
                    </span>
                    <input 
                      id="staff-email"
                      type="email" 
                      name="email"
                      placeholder="nama.staf@example.com"
                      required
                      maxLength={EMAIL_MAX_LENGTH}
                      value={formData.email}
                      onChange={handleInputChange}
                      className="w-full pl-10 pr-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                    />
                  </div>
                </div>

                {/* RBAC Role Selection */}
                <div className="space-y-1.5">
                  <label htmlFor="staff-role" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Role Otorisasi (RBAC) *</label>
                  <select 
                    id="staff-role"
                    name="role"
                    required
                    value={formData.role}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all cursor-pointer"
                  >
                    <option value="Kasir/Front Desk">Kasir/Front Desk (Operasional POS)</option>
                    <option value="Owner/Manager">Owner/Manager (Full Analytics & Admin)</option>
                  </select>
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <label htmlFor="staff-password" className="block text-[10px] font-bold text-on-surface uppercase tracking-wider">Password Kredensial *</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light">
                      <Lock className="w-3.5 h-3.5 text-primary-muted" />
                    </span>
                    <input 
                      id="staff-password"
                      type={showPassword ? 'text' : 'password'} 
                      name="password"
                      placeholder="Buat kata sandi"
                      required
                      minLength={6}
                      value={formData.password}
                      onChange={handleInputChange}
                      aria-describedby="staff-password-hint"
                      className="w-full pl-10 pr-10 py-3 bg-surface-input border border-border-subtle rounded-xl text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary shadow-premium-sm transition-all"
                    />
                    <button 
                      type="button" 
                      onClick={() => setShowPassword(!showPassword)}
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-light hover:text-on-surface cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p id="staff-password-hint" className="text-[10px] text-muted-light">Minimal 6 karakter.</p>
                </div>
                {errorMsg && <p role="alert" className="text-xs font-semibold text-danger">{errorMsg}</p>}
              </div>

              {/* Footer */}
              <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle bg-surface-container/20 flex flex-wrap shrink-0 justify-end gap-2 sm:gap-3.5">
                <button 
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-muted border border-border-subtle hover:bg-neutral-surface transition-colors"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={actionLoading === 'submit'}
                  className={`px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[10px] text-on-solid transition-all cursor-pointer bg-secondary hover:bg-primary shadow-premium-sm hover:shadow-premium-md`}
                >
                  {actionLoading === 'submit' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Mendaftarkan...
                    </>
                  ) : (
                    'Daftarkan Staff'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barber Side-Drawer Overlay */}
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
    </div>
  );
}
