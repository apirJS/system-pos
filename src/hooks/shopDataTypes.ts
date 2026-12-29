import type { Customer, Treatment } from '../types';

export type ServiceRow = Pick<Treatment, 'id' | 'nama_layanan' | 'kategori' | 'description' | 'is_active' | 'isPending'> & {
  harga_jual: number | string;
  duration_minutes: number | null;
  available_offline: boolean;
};

export type CustomerRow = {
  id: string;
  nama_lengkap: string;
  nomor_telepon: string | null;
  total_kunjungan: number;
  total_omset: number;
  created_at: string;
  membership_tier: Customer['tier'];
  email: string | null;
  customer_type?: Customer['customer_type'];
  catatan_khusus: string | null;
};

export interface ShopDataActions {
  isOnline: boolean;
  notify: (message: string) => void;
  loadQueueCounts: () => Promise<void>;
  triggerManualSync: () => Promise<void>;
}
