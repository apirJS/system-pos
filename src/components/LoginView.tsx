import React, { useState } from 'react';
import { 
  Lock, 
  Mail, 
  ArrowRight, 
  AlertCircle,
  Eye,
  EyeOff,
  WifiOff,
  Loader2,
  Scissors
} from 'lucide-react';
import { SHOP_NAME } from '../brand';
import { EMAIL_MAX_LENGTH, isValidEmail } from '../lib/inputValidation';
import loginIllustration from '../assets/login_barbershop.webp';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  onCancel?: () => void;
}

export default function LoginView({ onLogin, onCancel }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const emailValid = isValidEmail(email);
  const showEmailError = email !== '' && !emailValid;

  // Detect offline connection status for offline banner
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || !emailValid || !password) return;

    setErrorMessage(null);
    setIsLoading(true);

    try {
      const result = await onLogin(email.trim(), password);

      if (!result.success) {
        setErrorMessage(result.error || 'Login gagal. Coba lagi.');
      }
    } catch (err) {
      setErrorMessage('Terjadi kesalahan tidak terduga. Silakan coba lagi.');
      console.error('[LoginView] Unhandled error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="min-h-dvh flex items-center justify-center p-4 antialiased font-sans relative overflow-hidden"
      id="login-view"
      style={{ background: 'linear-gradient(135deg, var(--color-surface-dim) 0%, var(--color-background) 50%, var(--color-surface-hover) 100%)' }}
    >
      {/* Background decorative elements */}
      <div className="absolute top-[-100px] right-[-100px] w-[350px] h-[350px] rounded-full opacity-20 pointer-events-none"
           style={{ background: 'radial-gradient(circle, var(--color-secondary), transparent 70%)' }} />
      <div className="absolute bottom-[-80px] left-[-80px] w-[300px] h-[300px] rounded-full opacity-15 pointer-events-none"
           style={{ background: 'radial-gradient(circle, var(--color-accent), transparent 70%)' }} />

      {/* Split Card Container */}
      <div className="w-full max-w-[840px] bg-surface rounded-[32px] shadow-premium-lg border border-border flex flex-col md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] relative overflow-hidden z-10 anim-zoom-in">
        
        {/* Left Side: Login Form */}
        <div className="p-5 sm:p-8 md:p-12 min-w-0 flex flex-col justify-center">
          
          <div className="flex flex-col items-start mb-8 text-left">
            <div className="w-10 h-10 rounded-xl bg-secondary text-on-solid flex items-center justify-center mb-4">
              <Scissors aria-hidden="true" className="w-5 h-5" />
            </div>
            
            <h1 className="text-3xl font-extrabold text-neutral-foreground tracking-tight leading-none">AuraDesk</h1>
            <p className="text-[10px] font-bold text-muted-light uppercase tracking-widest mt-2">
              {SHOP_NAME}
            </p>
          </div>

          {/* Offline Banner */}
          {isOffline && (
            <div className="mb-6 bg-warning-container border border-warning-border rounded-xl p-3 flex items-start gap-2.5">
              <WifiOff className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-xs font-semibold text-warning-strong">Mode Offline Terdeteksi</p>
                <p className="text-[10px] text-warning-strong leading-relaxed mt-0.5">
                  Login diverifikasi secara lokal menggunakan data yang tersimpan di perangkat ini.
                </p>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            
            {/* Email Input */}
            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-bold text-muted uppercase tracking-wider" htmlFor="login-email">
                Email Address
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light">
                  <Mail className="w-4 h-4" />
                </span>
                <input 
                  id="login-email"
                  type="email"
                  placeholder="Masukkan email akun"
                  required
                  maxLength={EMAIL_MAX_LENGTH}
                  autoComplete="email"
                  aria-invalid={showEmailError}
                  aria-describedby={showEmailError ? 'login-email-error' : undefined}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setErrorMessage(null); }}
                  disabled={isLoading}
                  className="w-full bg-surface-input border border-neutral-border rounded-xl py-3 pl-10 pr-4 text-xs font-semibold text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/8 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
              {showEmailError && <p id="login-email-error" className="text-xs text-danger">Masukkan alamat email yang valid.</p>}
            </div>

            {/* Password Input */}
            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-bold text-muted uppercase tracking-wider" htmlFor="login-password">
                Password
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light">
                  <Lock className="w-4 h-4" />
                </span>
                <input 
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan kata sandi"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrorMessage(null); }}
                  disabled={isLoading}
                  className="w-full bg-surface-input border border-neutral-border rounded-xl py-3 pl-10 pr-10 text-xs font-semibold text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/8 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-light hover:text-secondary transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="bg-danger-container border border-danger-soft rounded-xl p-3.5 flex items-start gap-2.5 text-left">
                <AlertCircle className="text-danger w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-danger-strong text-xs font-semibold leading-relaxed">{errorMessage}</p>
              </div>
            )}

            {/* Submit Button */}
            <button 
              id="login-submit-btn"
              type="submit"
              disabled={isLoading || !emailValid || !password}
              className="w-full bg-secondary text-on-solid font-bold text-xs h-12 rounded-xl hover:bg-primary transition-all shadow-premium-brand hover:shadow-premium-brand flex justify-center items-center gap-2 mt-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none hover:-translate-y-0.5 active:translate-y-0 uppercase tracking-widest"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isOffline ? 'Memverifikasi Offline...' : 'Memverifikasi...'}
                </>
              ) : (
                <>
                  Masuk
                  <ArrowRight className="w-4.5 h-4.5" />
                </>
              )}
            </button>
            {onCancel && <button type="button" className="btn-secondary min-h-12 justify-center" onClick={onCancel}>Lanjutkan secara lokal</button>}
          </form>

          {/* Security note */}
          <div className="flex items-center justify-center gap-1 mt-8 select-none text-muted-light text-[9px] font-medium font-sans">
            <span>🔒 Dilindungi Supabase Auth + AES-GCM Offline Encryption</span>
          </div>
        </div>

        {/* Right Side: Shop Photography */}
        <div className="hidden md:block relative bg-inverse-surface">
          <img 
            src={loginIllustration} 
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
        </div>

      </div>
    </div>
  );
}
