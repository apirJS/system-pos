import {
  AlertCircle,
  CheckCircle,
  Plus
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import BarberEditorDrawer from '../components/users/BarberEditorDrawer';
import BarberTable from '../components/users/BarberTable';
import StaffRegistrationDrawer from '../components/users/StaffRegistrationDrawer';
import StaffTable from '../components/users/StaffTable';
import type { StaffForm } from '../components/users/staffTypes';
import { errorMessage } from '../lib/errorMessage';
import { isValidEmail, NAME_MAX_LENGTH } from '../lib/inputValidation';
import { supabase } from '../lib/supabaseClient';
import { Barber, SystemUser } from '../types';
import { generateSalt, hashPassword } from '../utils/crypto';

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
  const [formData, setFormData] = useState<StaffForm>({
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
  const openBarberEditor = (barber: Barber) => {
    setEditingBarber(barber);
    setBarberNameInput(barber.nama);
    setCommissionInput(String(barber.commission_rate ?? 0));
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBarberDrawerOpen(true);
  };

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
          className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${activeTab === 'staff'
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
          className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${activeTab === 'barbers'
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
          <StaffTable searchTerm={searchTerm} setSearchTerm={setSearchTerm} filteredUsers={filteredUsers}
            isLoading={isLoading} handleToggleActive={handleToggleActive} actionLoading={actionLoading} />
        ) : (
          <BarberTable barberSearchTerm={barberSearchTerm} setBarberSearchTerm={setBarberSearchTerm} filteredBarbers={filteredBarbers}
            onEditBarber={openBarberEditor} handleToggleBarberActive={handleToggleBarberActive} actionLoading={actionLoading} />
        )}
      </div>

      {/* Staff Register Side-Drawer Overlay */}
      <StaffRegistrationDrawer isDrawerOpen={isDrawerOpen} setIsDrawerOpen={setIsDrawerOpen} handleFormSubmit={handleFormSubmit} formData={formData}
        handleInputChange={handleInputChange} showPassword={showPassword} setShowPassword={setShowPassword} errorMsg={errorMsg} actionLoading={actionLoading} />

      {/* Barber Side-Drawer Overlay */}
      <BarberEditorDrawer isBarberDrawerOpen={isBarberDrawerOpen} setIsBarberDrawerOpen={setIsBarberDrawerOpen} editingBarber={editingBarber} handleBarberSubmit={handleBarberSubmit} barberNameInput={barberNameInput}
        setBarberNameInput={setBarberNameInput} commissionInput={commissionInput} setCommissionInput={setCommissionInput} errorMsg={errorMsg} actionLoading={actionLoading} />
    </div>
  );
}
