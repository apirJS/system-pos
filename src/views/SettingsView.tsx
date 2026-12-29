import {
  CheckCircle,
  Download,
  Info,
  Sliders,
  Smartphone
} from 'lucide-react';
import { lazy, Suspense, type ComponentProps } from 'react';
import OwnerVoidPin from '../components/OwnerVoidPin';
import { TerminalPinSettings } from '../components/TerminalLock';
import type { usePWAInstall } from '../hooks/usePWAInstall';
import { terminalAccounts } from '../lib/terminalPin';
import type { WorkspaceRole } from '../types';

const QueueInspector = lazy(() => import('../components/QueueInspector'));

interface SettingsViewProps {
  isOnline: boolean;
  isNetworkOnline: boolean;
  pendingSyncCount: number;
  hasServerSession: boolean;
  onReauthenticate: () => void;
  pwaInstall: ReturnType<typeof usePWAInstall>;
  currentUserId: string;
  userRole: WorkspaceRole;
  onSavePin: ComponentProps<typeof TerminalPinSettings>['onSave'];
}

export default function SettingsView({ isOnline, isNetworkOnline, pendingSyncCount, hasServerSession, onReauthenticate, pwaInstall, currentUserId, userRole, onSavePin }: SettingsViewProps) {
  const { installed, isInstallable, installApp, showIOSPrompt } = pwaInstall;

  return (
    <div className="space-y-6 max-w-3xl anim-fade-in" id="settings-tab">
      <div className="border-b border-outline-variant pb-4">
        <h2 className="text-xl font-bold text-on-surface font-display flex items-center gap-2">
          <Sliders className="w-5 h-5 text-primary" />
          System Settings
        </h2>
        <p className="text-xs font-medium text-outline mt-1">Configure offline preferences, view local IndexedDB queues, and inspect Supabase trigger configurations.</p>
      </div>

      {/* Network, Role and General System state card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">

        <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4">
          <h3 className="text-sm font-semibold text-on-surface">Status Sinkronisasi Lokal</h3>

          <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
            <span className="text-xs font-semibold">Status Jaringan:</span>
            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isOnline ? 'bg-success-soft text-success-strong' : 'bg-danger-soft text-danger-strong'}`}>
              {isOnline ? 'Terhubung ke Supabase' : isNetworkOnline ? 'Sesi lokal' : 'Jaringan offline'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
            <span className="text-xs font-semibold">Antrean Mutasi Terenkripsi:</span>
            <span className="text-xs font-bold text-on-surface">{pendingSyncCount} Record</span>
          </div>

          <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">

          </div>

          {isNetworkOnline && !hasServerSession && (
            <button
              onClick={onReauthenticate}
              className="w-full bg-primary-container text-on-primary-container py-2.5 rounded-lg text-xs font-bold hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Masuk kembali untuk sinkronisasi
            </button>
          )}
        </div>

        <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-on-surface">Kategori Keanggotaan (Loyalty Tiers)</h3>
            <p className="text-sm text-on-surface-variant leading-relaxed mt-2 font-normal">
              Otomatisasi dijalankan di server Supabase via database trigger dari tabel <code>transactions</code> ketika berstatus **'Done'**:
            </p>
            <ul className="text-sm mt-3 space-y-2 list-disc list-inside font-normal text-on-surface-variant">
              <li><strong className="font-semibold text-on-surface">Silver:</strong> Default tanpa minimal kriteria</li>
              <li><strong className="font-semibold text-gold-foreground">Gold:</strong> Belanja &gt; Rp 2.000.000 ATAU &gt; 10 kunjungan</li>
              <li><strong className="font-semibold text-neutral-foreground">Platinum:</strong> Belanja &gt; Rp 5.000.000 ATAU &gt; 25 kunjungan</li>
            </ul>
          </div>

          <div className="bg-inverse-surface text-on-inverse-surface text-xs font-mono wrap-anywhere p-2 rounded-lg leading-relaxed mt-2 max-h-24 overflow-y-auto">
            -- Supabase Trigger code in triggers.sql<br />
            CREATE TRIGGER trg_on_transaction_finished<br />
            AFTER INSERT OR UPDATE ON transactions...
          </div>
        </div>

      </div>

      {/* Kartu Integrasi PWA */}
      <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-surface-dim flex items-center justify-center border border-border">
            <Download className="w-4 h-4 text-secondary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-on-surface">Aplikasi Native Desktop &amp; Mobile (PWA)</h3>
            <p className="text-[11px] font-medium text-outline mt-0.5">Jalankan AuraDesk langsung dari layar utama untuk kemudahan akses offline.</p>
          </div>
        </div>

        {installed ? (
          <div className="bg-success-container border border-success-border rounded-xl p-4 flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-success mt-0.5 shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-success-strong">Aplikasi Terpasang (Standalone Mode)</h4>
              <p className="text-xs font-normal text-success-strong mt-1 leading-relaxed">
                AuraDesk saat ini berjalan sebagai aplikasi native terinstal. Anda mendapatkan performa optimal dan perlindungan sinkronisasi data offline terbaik.
              </p>
            </div>
          </div>
        ) : isInstallable ? (
          <div className="border border-outline-variant bg-surface-hover rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-primary">Aplikasi Siap Diunduh</h4>
              <p className="text-xs font-normal text-on-surface-variant leading-relaxed max-w-lg">
                Unduh AuraDesk untuk mendapatkan shortcut di desktop komputer atau handphone Anda. Nikmati transisi layar lebih cepat dan keandalan data 100% offline.
              </p>
            </div>
            <button
              onClick={installApp}
              className="bg-secondary text-on-solid hover:bg-primary font-bold text-xs px-5 py-3 rounded-xl transition-all shadow-premium-brand hover:shadow-premium-brand flex items-center gap-2 cursor-pointer shrink-0 self-stretch sm:self-auto justify-center"
            >
              <Download className="w-4 h-4" />
              Pasang Aplikasi
            </button>
          </div>
        ) : showIOSPrompt ? (
          <div className="border border-outline-variant bg-surface-hover rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-secondary" />
              <h4 className="text-xs font-bold text-primary">Petunjuk Instalasi untuk iOS Safari (iPhone / iPad)</h4>
            </div>
            <p className="text-xs font-normal text-on-surface-variant leading-relaxed">
              Browser iOS Safari tidak mendukung unduhan otomatis sekali klik. Silakan ikuti langkah manual berikut untuk memasang AuraDesk:
            </p>
            <ol className="text-xs font-normal text-on-surface-variant space-y-2 pl-4 list-decimal leading-relaxed">
              <li>
                Ketuk tombol <strong>Bagikan (Share)</strong> <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">📥</span> atau <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">⎋</span> di bar bawah Safari Anda.
              </li>
              <li>
                Gulir menu bagikan ke bawah, pilih opsi <strong>"Tambahkan ke Layar Utama" (Add to Home Screen)</strong> <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">＋</span>.
              </li>
              <li>
                Ketuk tombol <strong>"Tambah" (Add)</strong> di sudut kanan atas layar untuk mengonfirmasi.
              </li>
            </ol>
          </div>
        ) : (
          <div className="bg-background border border-neutral-border rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-muted mt-0.5 shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-neutral-strong">Instalasi melalui Browser</h4>
              <p className="text-xs font-normal text-muted mt-1 leading-relaxed">
                Jika tersedia, pilih opsi Pasang Aplikasi atau Tambahkan ke Layar Utama di bilah alamat atau menu browser untuk memasang AuraDesk. Tersedianya opsi ini bergantung pada dukungan browser Anda.
              </p>
            </div>
          </div>
        )}
      </div>

      <TerminalPinSettings key={currentUserId} configured={terminalAccounts().some(account => account.id === currentUserId)}
        isOnline={isOnline} onSave={onSavePin} />
      {userRole === 'Owner/Manager' && <OwnerVoidPin isOnline={isOnline} ownerId={currentUserId} />}
      {/* Detailed IndexedDB Queue Inspector Dashboard */}
      <Suspense fallback={
        <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 shadow-premium-md">
          <div className="w-8 h-8 border-4 border-primary-muted border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-on-surface-variant font-semibold">Memuat Telemetri &amp; Antrean...</p>
        </div>
      }>
        <QueueInspector userRole={userRole} />
      </Suspense>

      {/* Developer walkthrough hints */}
      <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-3">
        <div className="flex items-center gap-1.5 text-primary">
          <Info className="w-4 h-4 text-primary-muted" />
          <span className="font-semibold text-xs uppercase tracking-wide">Developer &amp; QA Walkthrough Guide:</span>
        </div>
        <div className="text-sm font-normal text-on-surface-variant leading-relaxed space-y-1">
          <p>1. **Uji Kasus Offline:** Matikan jaringan dengan memilih tombol **OFFLINE** di kanan atas.</p>
          <p>2. **Proses POS Transaksi:** Pilih menu Terminal POS, isi keranjang, select Pembayaran **Opsi B (Bukti Transfer)**.</p>
          <p>3. **Uji Komperesor Berkas:** Unggah foto acak pada input berkas. Utilitas visual akan menampilkan kompresi instan dari foto asli (misal 5MB) berukuran super kecil (112KB), di bawah batas standar **&lt; 150KB**!</p>
          <p>4. **Selesaikan Transaksi:** Selesaikan dan cetak struk. Transaksi akan langsung masuk ke tabel IndexedDB.</p>
          <p>5. **Kembali Online:** Klik tombol **ONLINE**. Tonton sinkronisasi FIFO instan, total omset bertambah, dan loyalty tier pemilik dihitung ulang secara otomatis berkat database triggers!</p>
        </div>
      </div>

    </div>
  );
}
