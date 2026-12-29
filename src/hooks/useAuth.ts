import type { PostgrestError } from '@supabase/supabase-js';
import type { SystemUser } from '../types';
import { useState, useEffect, useRef } from 'react';
import { isOwnerPin } from '../lib/inputValidation';
import { rememberTerminalAccount, terminalAccounts, terminalPinRequest, type TerminalAccount, type TerminalAuthResult } from '../lib/terminalPin';

type AuthQuery<T> = { data: T | null; error: PostgrestError | null };

type UserSalt = { salt: string; is_active: boolean };

type AuthUser = SystemUser & {
  user_metadata?: { role: SystemUser['role']; nama_lengkap: string; full_name: string; username?: string };
};

type SecureAuthSession = {
  access_token: string;
  expires_at: number;
  local_expires_at?: number;
  user: AuthUser;
};

function withUserMetadata(user: SystemUser): AuthUser {
  return { ...user, user_metadata: {
    role: user.role, nama_lengkap: user.nama_lengkap, full_name: user.nama_lengkap, username: user.username,
  } };
}

function readTerminalSession(result: unknown): { access_token: string; expires_at: number } | null {
  if (!result || typeof result !== 'object' || !('access_token' in result) || !('expires_at' in result) ||
    typeof result.access_token !== 'string' || typeof result.expires_at !== 'number' ||
    !result.access_token || !Number.isFinite(result.expires_at) || result.expires_at * 1000 <= Date.now()) {
    return null;
  }

  return { access_token: result.access_token, expires_at: result.expires_at };
}

function isStaffProfile(value: unknown): value is SystemUser {
  return !!value && typeof value === 'object' && 'id' in value && typeof value.id === 'string' &&
    'email' in value && typeof value.email === 'string' && 'nama_lengkap' in value && typeof value.nama_lengkap === 'string' &&
    'role' in value && (value.role === 'Owner/Manager' || value.role === 'Kasir/Front Desk') &&
    'is_active' in value && typeof value.is_active === 'boolean' &&
    (!('username' in value) || value.username == null || typeof value.username === 'string');
}

const LOCAL_SESSION_SECONDS = 8 * 60 * 60;

async function saveSecureAuthSession(sessionData: SecureAuthSession) {
  if (typeof localStorage === 'undefined') return;
  try {
    const { getDeviceAuthSessionKey } = await import('../utils/storageEngine');
    const key = await getDeviceAuthSessionKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encodedData = new TextEncoder().encode(JSON.stringify(sessionData));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encodedData);
    const payload = {
      version: 2,
      iv: btoa(String.fromCharCode(...iv)),
      data: btoa(String.fromCharCode(...new Uint8Array(ciphertext)))
    };

    localStorage.setItem('fsrms_secure_auth', JSON.stringify(payload));
  } catch (err) {
    console.error('Isolated Auth: Failed to encrypt session', err);
  }
}

async function getSecureAuthSession(): Promise<SecureAuthSession | null> {
  if (typeof localStorage === 'undefined') return null;
  const stored = localStorage.getItem('fsrms_secure_auth');

  if (!stored) return null;
  try {
    const encryptedObj = JSON.parse(stored);

    if (encryptedObj.version !== 2) return null;
    const { getDeviceAuthSessionKey } = await import('../utils/storageEngine');
    const key = await getDeviceAuthSessionKey();
    const iv = new Uint8Array(atob(encryptedObj.iv).split('').map(c => c.charCodeAt(0)));
    const ciphertext = new Uint8Array(atob(encryptedObj.data).split('').map(c => c.charCodeAt(0)));
    const decryptedBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);

    return JSON.parse(new TextDecoder().decode(decryptedBuffer));
  } catch (err) {
    console.error('Isolated Auth: Failed to decrypt session', err);

    return null;
  }
}

async function clearSecureAuthSession() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem('fsrms_secure_auth');
}

export function useAuth(checkActualConnectivity: () => boolean | Promise<boolean>) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [serverExpiresAt, setServerExpiresAt] = useState(0);

  useEffect(() => {
    if (!serverExpiresAt) return;
    const expire = () => {
      if (Date.now() >= serverExpiresAt * 1000) setServerExpiresAt(0);
    };

    const timer = window.setTimeout(expire, Math.max(0, serverExpiresAt * 1000 - Date.now()));

    window.addEventListener('focus', expire);
    window.addEventListener('online', expire);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', expire);
      window.removeEventListener('online', expire);
    };
  }, [serverExpiresAt]);

  // FIX (Infinite Loop): Simpan referensi fungsi di ref agar tidak masuk
  // dependency array. Tanpa ini, setiap render App.tsx membuat instance baru
  // checkActualConnectivity → [checkActualConnectivity] berubah → useEffect
  // re-run → validateSession dipanggil lagi → infinite loop.
  const connectivityCheckRef = useRef(checkActualConnectivity);

  useEffect(() => {
    connectivityCheckRef.current = checkActualConnectivity;
  });

  useEffect(() => {
    const validateSession = async () => {
      try {
        const decrypted = await getSecureAuthSession();

        if (!decrypted && localStorage.getItem('fsrms_secure_auth')) {
          const { clearSessionCredentials } = await import('../utils/storageEngine');

          await clearSecureAuthSession();
          await clearSessionCredentials();
        }

        if (decrypted && decrypted.user) {
          const currentTimestamp = Math.floor(Date.now() / 1000);

          if ((decrypted.local_expires_at ?? decrypted.expires_at) > currentTimestamp) {
            let activeUser = decrypted.user;
            const isOnline = await connectivityCheckRef.current();
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
            const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
            const { saveSessionCredentials, clearSessionCredentials, getAuthenticatedSessionToken } = await import('../utils/storageEngine');
            let token = getAuthenticatedSessionToken({ token: decrypted.access_token, supabaseAnonKey: supabaseAnon, expiresAt: decrypted.expires_at });

            await saveSessionCredentials(token || '', supabaseUrl, supabaseAnon, token ? decrypted.expires_at : undefined);

            if (isOnline && token) {
              try {
                const { supabase } = await import('../lib/supabaseClient');
                const { data: userProfile, error: profileError, status } = await supabase
                  .from('users')
                  .select('id, email, username, nama_lengkap, role, is_active, created_at')
                  .eq('id', decrypted.user.id)
                  .single().overrideTypes<SystemUser, { merge: false }>();
                  
                if (status === 401) {
                  await saveSessionCredentials('', supabaseUrl, supabaseAnon);
                  token = null;
                  await saveSecureAuthSession({ ...decrypted, access_token: '', local_expires_at: decrypted.local_expires_at ?? decrypted.expires_at, expires_at: 0 });
                } else if (!profileError && userProfile) {
                  if (!userProfile.is_active) {
                    // Account deactivated, clear session
                    await clearSecureAuthSession();
                    await clearSessionCredentials();
                    setIsLoggedIn(false);
                    setCurrentUser(null);

                    return;
                  }
                  
                  // Update current user profile with latest data from DB
                  activeUser = withUserMetadata(userProfile);
                  decrypted.user = activeUser;
                  await saveSecureAuthSession(decrypted);
                }
              } catch (err) {
                console.error("Error checking active status on startup", err);
              }
            }
            
            setServerExpiresAt(token ? decrypted.expires_at : 0);
            setIsLoggedIn(true);
            setCurrentUser(activeUser);
          }
        }
      } catch (err) {
        console.error("Error validating auth session", err);
      } finally {
        setIsCheckingAuth(false);
      }
    };

    validateSession();
  }, []);

  const suspendServerSession = async () => {
    setServerExpiresAt(0);
    const session = await getSecureAuthSession();

    if (!session?.access_token) return;
    const { getSessionCredentials, saveSessionCredentials } = await import('../utils/storageEngine');
    const credentials = await getSessionCredentials();

    if (credentials?.token !== session.access_token) return;
    await saveSessionCredentials('', credentials.supabaseUrl, credentials.supabaseAnonKey);
    await saveSecureAuthSession({
      ...session, access_token: '', expires_at: 0,
      local_expires_at: session.local_expires_at ?? session.expires_at,
    });
  };

  // =========================================================================
  // handleLogin — Titik masuk autentikasi produksi (online + offline fallback)
  //
  // Path ONLINE:
  //   Verifikasi database-driven via public.users & PBKDF2 hash.
  //   Login Supabase di bawah kap menggunakan generic terminal account.
  //   Cache ke SECURE_USER_STORE + localStorage.
  //
  // Path OFFLINE:
  //   verifyOfflineCredential() → bandingkan PBKDF2 hash password dari IDB cache.
  // =========================================================================
  const handleLogin = async (
    emailOrUsername: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const isOnline = await connectivityCheckRef.current();

    if (isOnline) {
      try {
        const { supabase } = await import('../lib/supabaseClient');

        // 1. Fetch user's salt via secure RPC — never exposes hash to client
        // get_user_salt() is a SECURITY DEFINER RPC accessible by anon, returns salt only
        const { data: saltRows, error: saltError }: AuthQuery<UserSalt[]> = await supabase
          .rpc('get_user_salt', { p_identifier: emailOrUsername });

        if (saltError || !saltRows?.length) {
          console.error('[Auth] Fetch salt failed:', saltError?.message);

          return { success: false, error: 'Email atau username tidak ditemukan.' };
        }

        const userSaltData = saltRows[0];

        if (!userSaltData.is_active) {
          return { success: false, error: 'Akun Anda dinonaktifkan. Hubungi Owner.' };
        }

        // 2. Compute hash locally using returned salt
        const { hashPassword } = await import('../utils/crypto');
        const computedHash = await hashPassword(password, userSaltData.salt);

        // 3. Verify credentials via secure RPC — returns profile WITHOUT hash/salt
        // verify_user_credentials() checks username/email AND hash match server-side
        const { data: profileRows, error: profileError }: AuthQuery<SystemUser[]> = await supabase
          .rpc('verify_user_credentials', {
            p_identifier: emailOrUsername,
            p_computed_hash: computedHash
          });

        if (profileError || !profileRows?.length) {
          console.error('[Auth] Profile verification failed:', profileError?.message);

          return { success: false, error: 'Password salah. Periksa kembali kredensial Anda.' };
        }

        const userProfile = profileRows[0];

        if (currentUser?.id && currentUser.id !== userProfile.id) {
          return { success: false, error: 'Masuk kembali menggunakan akun kasir yang sedang aktif.' };
        }

        // 4. Authenticate under the hood via Edge Function — terminal password NEVER in client bundle
        // The 'authenticate' Edge Function performs the Supabase Auth terminal login server-side
        // using TERMINAL_PASSWORD stored as a Supabase secret (not accessible from client).
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
        const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
        const sessionError = 'Gagal membuka sesi Supabase. Coba masuk kembali.';
        let terminalSession: unknown;

        try {
          const edgeResponse = await fetch(`${supabaseUrl}/functions/v1/authenticate`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: supabaseAnon,
              Authorization: `Bearer ${supabaseAnon}`
            },
            body: JSON.stringify({ identifier: emailOrUsername, computedHash })
          });

          if (!edgeResponse.ok) {
            console.warn('[Auth] Edge Function terminal login failed:', edgeResponse.status);

            return { success: false, error: sessionError };
          }

          terminalSession = await edgeResponse.json();
        } catch (e) {
          console.warn('[Auth] Edge Function terminal login failed:', e);

          return { success: false, error: sessionError };
        }

        const session = readTerminalSession(terminalSession);

        if (!session || session.access_token === supabaseAnon) return { success: false, error: sessionError };
        const { access_token: sessionToken, expires_at: expiresAt } = session;
        const mappedUser = withUserMetadata(userProfile);

        const sessionData = {
          access_token: sessionToken,
          expires_at: expiresAt,
          local_expires_at: Math.floor(Date.now() / 1000) + LOCAL_SESSION_SECONDS,
          user: mappedUser
        };

        // Simpan sesi terenkripsi ke localStorage
        await saveSecureAuthSession(sessionData);

        // Simpan token ke IndexedDB agar Service Worker dapat sync
        const { saveSessionCredentials, saveOfflineUserCredential } = await import('../utils/storageEngine');

        await saveSessionCredentials(sessionToken, supabaseUrl, supabaseAnon, expiresAt);

        // Cache credential offline (SHA-256 hash password) ke SECURE_USER_STORE
        // agar kasir bisa login tanpa internet selama 30 hari ke depan.
        // Note: verify_user_credentials RPC returns profile WITHOUT hash/salt (security design).
        // We pass them explicitly from the already-computed values in steps 1-2 above.
        await saveOfflineUserCredential(
          emailOrUsername,
          password,
          { ...userProfile, password_hash: computedHash, password_salt: userSaltData.salt },
          expiresAt
        );

        setServerExpiresAt(expiresAt);
        setIsLoggedIn(true);
        setCurrentUser(mappedUser);

        // Register individual operator identity for audit trail on non-transactional tables.
        // The fn_log_table_activity trigger reads 'app.current_operator_id' session variable.
        // Without this, audit logs for customers/services/appointments/barbers show
        // the shared terminal UUID instead of the real individual operator UUID.
        try {
          await supabase.rpc('set_current_operator', { p_operator_id: userProfile.id });
        } catch (e) {
          // Non-blocking: audit trail degrades gracefully to terminal UUID if this fails
          console.warn('[Auth] Could not register operator identity for audit trail:', e);
        }

        return { success: true };
      } catch (err) {
        console.error('[Auth] Exception saat login online:', err);

        return { success: false, error: 'Terjadi kesalahan jaringan. Coba lagi.' };
      }
    } else {
      // ---- PATH OFFLINE: Verifikasi lokal dari SECURE_USER_STORE ----
      console.log('[Auth] Jaringan tidak tersedia. Mencoba verifikasi offline...');
      try {
        const { verifyOfflineCredential, saveSessionCredentials } = await import('../utils/storageEngine');
        const result = await verifyOfflineCredential(emailOrUsername, password);

        if (result.success && result.profile) {
          // Structure user object with user_metadata compatibility
          const mappedUser = withUserMetadata(result.profile);

          // Bangun kembali sesi minimal dari cached profile
          const cachedSession = {
            access_token: '',
            expires_at: 0,
            local_expires_at: Math.floor(Date.now() / 1000) + LOCAL_SESSION_SECONDS,
            user: mappedUser
          };

          await saveSecureAuthSession(cachedSession);
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
          const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

          await saveSessionCredentials('', supabaseUrl, supabaseAnon);

          setServerExpiresAt(0);
          setIsLoggedIn(true);
          setCurrentUser(mappedUser);

          return { success: true };
        }

        return { success: false, error: result.error || 'Verifikasi offline gagal.' };
      } catch (err) {
        console.error('[Auth] Exception saat verifikasi offline:', err);

        return { success: false, error: 'Sistem offline: gagal memuat data kredensial lokal.' };
      }
    }
  };

  const configureTerminalPin = async (password: string, pin: string): Promise<TerminalAuthResult> => {
    if (!currentUser?.id || !password || !isOwnerPin(pin)) return { success: false, error: 'Isi kata sandi dan PIN 6 angka.' };
    if (!await connectivityCheckRef.current()) return { success: false, error: 'Sambungkan internet untuk mengatur PIN.' };
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { hashPassword } = await import('../utils/crypto');
      const identifier = currentUser.email || currentUser.username;
      const { data, error }: AuthQuery<UserSalt[]> = await supabase.rpc('get_user_salt', { p_identifier: identifier });

      if (error || !data?.[0]?.salt) throw new Error('Akun belum bisa diverifikasi.');
      const computedHash = await hashPassword(password, data[0].salt);
      const deviceKey = terminalAccounts().find(account => account.id === currentUser.id)?.deviceKey;
      const result = await terminalPinRequest({ action: 'enroll_pin', identifier, computedHash, pin, deviceKey });

      if (!result || typeof result !== 'object' || !('device_key' in result) || typeof result.device_key !== 'string' || !result.device_key) {
        throw new Error('PIN belum tersimpan.');
      }

      rememberTerminalAccount({ id: currentUser.id, name: currentUser.nama_lengkap, deviceKey: result.device_key });

      return { success: true };
    } catch (failure) {
      return { success: false, error: failure instanceof Error ? failure.message : 'PIN belum tersimpan.' };
    }
  };

  const loginWithTerminalPin = async (account: TerminalAccount, pin: string): Promise<TerminalAuthResult> => {
    if (!isOwnerPin(pin)) return { success: false, error: 'Masukkan PIN 6 angka.' };
    if (!await connectivityCheckRef.current()) return { success: false, error: 'Sambungkan internet untuk memakai PIN.' };
    try {
      const result = await terminalPinRequest({ action: 'pin_login', deviceKey: account.deviceKey, pin });
      const session = readTerminalSession(result);

      if (!session || !result || typeof result !== 'object' || !('user' in result) ||
        !isStaffProfile(result.user) || result.user.id !== account.id || !result.user.is_active) {
        throw new Error('Sesi terminal belum valid.');
      }

      const { access_token, expires_at } = session;
      const activeUser = withUserMetadata(result.user);
      const { saveSessionCredentials } = await import('../utils/storageEngine');

      await saveSessionCredentials(access_token, import.meta.env.VITE_SUPABASE_URL || '', import.meta.env.VITE_SUPABASE_ANON_KEY || '', expires_at);
      await saveSecureAuthSession({ user: activeUser, access_token, expires_at,
        local_expires_at: Math.floor(Date.now() / 1000) + LOCAL_SESSION_SECONDS });
      setCurrentUser(activeUser);
      setServerExpiresAt(expires_at);
      setIsLoggedIn(true);

      return { success: true };
    } catch (failure) {
      return { success: false, error: failure instanceof Error ? failure.message : 'Sesi terminal belum bisa dibuka.' };
    }
  };

  const handleLoginSuccess = async (sessionData: SecureAuthSession | null) => {
    if (sessionData) {
      await saveSecureAuthSession(sessionData);
      const { saveSessionCredentials } = await import('../utils/storageEngine');
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
      const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

      await saveSessionCredentials(sessionData.access_token, supabaseUrl, supabaseAnon, sessionData.expires_at);
      setServerExpiresAt(sessionData.expires_at || 0);
    }

    setIsLoggedIn(true);
  };

  const handleLogout = async () => {
    try {
      const { getQueueCount, clearSessionCredentials, clearOfflineUserCredential } = await import('../utils/storageEngine');
      const queueCount = await getQueueCount();
      
      if (queueCount > 0) {
        const errorMsg = `Gagal Keluar: Ada [${queueCount}] data transaksi yang belum sinkron dengan server pusat. Cari koneksi internet dan tunggu hingga sinkronisasi selesai sebelum keluar!`;

        alert(errorMsg);

        return false;
      }

      // Hapus semua credential dari semua store
      await clearSessionCredentials();
      await clearSecureAuthSession();

      // Hapus offline credential dari SECURE_USER_STORE jika user diketahui
      if (currentUser?.email) {
        await clearOfflineUserCredential(currentUser.email);
      }

      if (currentUser?.username) {
        await clearOfflineUserCredential(currentUser.username);
      }

      setIsLoggedIn(false);
      setCurrentUser(null);
      setServerExpiresAt(0);

      return true;
    } catch (err) {
      console.error("Safe Logout Interceptor: Failed to execute secure logout sequence:", err);
      setIsLoggedIn(false);
      setCurrentUser(null);
      setServerExpiresAt(0);

      return true;
    }
  };

  return {
    isLoggedIn, isCheckingAuth, currentUser, handleLogin, handleLoginSuccess, handleLogout, suspendServerSession,
    configureTerminalPin, loginWithTerminalPin,
    hasServerSession: serverExpiresAt * 1000 > Date.now(),
  };
}
