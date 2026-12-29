import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  X
} from 'lucide-react';
import React from 'react';
import { EMAIL_MAX_LENGTH, NAME_MAX_LENGTH } from '../../lib/inputValidation';
import type { StaffForm } from './staffTypes';

interface StaffRegistrationDrawerProps {
  isDrawerOpen: boolean;
  setIsDrawerOpen: (open: boolean) => void;
  handleFormSubmit: (event: React.FormEvent) => Promise<void>;
  formData: StaffForm;
  handleInputChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  errorMsg: string | null;
  actionLoading: string | null;
}

export default function StaffRegistrationDrawer({ isDrawerOpen, setIsDrawerOpen, handleFormSubmit, formData, handleInputChange, showPassword, setShowPassword, errorMsg, actionLoading }: StaffRegistrationDrawerProps) {
  return (
    <>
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
    </>
  );
}
