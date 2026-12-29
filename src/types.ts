// =========================================================================
// src/types.ts
// FSRMS v2.0 — Type Definitions
// Updated: 2026-05-26 | Fix: Audit 2.1a — Barber decoupled from users auth
// =========================================================================

// -------------------------------------------------------------------------
// Barber — standalone scheduling entity, NOT a system auth user
// Sourced from: barbers table (id, nama, is_active)
// -------------------------------------------------------------------------
export interface Barber {
  id: string;
  nama: string;
  is_active: boolean;
  commission_rate?: number;
  created_at?: string;
}

// -------------------------------------------------------------------------
// Discount — dynamic promotion logic (Issue 2.2 & 3.8)
// Sourced from: discounts table
// -------------------------------------------------------------------------
export interface Discount {
  id: string;
  nama: string;
  tipe: 'percentage' | 'nominal';
  nilai: number;
  is_active: boolean;
  created_at?: string;
}

// -------------------------------------------------------------------------
// Treatment / Service Catalog item
// Sourced from: services table
// -------------------------------------------------------------------------
export interface Treatment {
  id: string;
  nama_layanan: string;
  kategori: string;
  harga_jual: number;
  duration?: number;      // maps to duration_minutes (audit fix — field to be added)
  description?: string | null;
  availableOffline?: boolean;
  is_active?: boolean;
  isPending?: boolean;
}

export interface RetailProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  sell_price: number;
  stock: number;
  updated_at: string;
}

// -------------------------------------------------------------------------
// Customer / Pelanggan
// Sourced from: customers table
// -------------------------------------------------------------------------
export interface Customer {
  id: string;
  name: string;           // maps to nama_lengkap
  phone: string;          // maps to nomor_telepon
  discount_id?: string;   // FK → discounts.id (dynamic promotion coupling)
  totalVisits: number;    // maps to total_kunjungan
  totalOmset?: number;    // maps to total_omset
  joinDate?: string;
  tier: 'Platinum' | 'Gold' | 'Silver';  // maps to membership_tier
  email?: string;
  notes?: string;         // maps to catatan_khusus
  customer_type?: 'STANDARD' | 'PARTIAL';
}

// -------------------------------------------------------------------------
// Appointment — scheduling record
// barber_id → references barbers.id, NOT users.id
// -------------------------------------------------------------------------
export interface Appointment {
  id: string;
  customer_id?: string;
  patientName: string;           // display name (from customers.nama_lengkap)
  barber_id: string;             // FK → barbers.id
  barberName: string;             // display name (from barbers.nama)
  service_id: string;            // FK → services.id (audit fix — service_id is mandatory)
  label: string;                 // display: treatment name
  startTime: string;             // HH:MM format
  endTime: string;               // HH:MM format
  status?: 'Scheduled' | 'In Progress' | 'Done' | 'Cancelled';
  isConflict?: boolean;
  conflictMessage?: string;
  dashed?: boolean;
  notes?: string;
  appointment_ts?: string;       // ISO 8601 — raw DB field
  created_at?: string;
}

// -------------------------------------------------------------------------
// Cart Item — POS terminal
// -------------------------------------------------------------------------
export type CartItem = {
  quantity: number;
  lineId?: string;
} & (
  { treatment: Treatment; product?: never; barber_id?: string } |
  { product: RetailProduct; treatment?: never; barber_id?: never }
);

// -------------------------------------------------------------------------
// Offline Transaction Queue item (IndexedDB)
// -------------------------------------------------------------------------
export type SinglePaymentMethod = 'Cash' | 'QRIS' | 'Bank Transfer';
export type PaymentMethod = SinglePaymentMethod | 'Split';
export type PaymentParts = Partial<Record<SinglePaymentMethod, number>>;

export interface OfflineTransaction {
  id: string;              // UUIDv4 generated locally
  session_id: string;      // UUIDv4 generated locally, always present
  customer_id?: string | null; // Nullable for guest checkout
  customer_name?: string | null; // Customer name (guest/registered)
  customer_phone?: string | null; // Customer phone (guest/registered)
  processed_by: string;    // FK → users.id (casher tracking)
  shift_id?: string;       // FK → cash_shifts.id
  shift_opening?: CashShift; // Local replay can restore the original shift before posting the sale
  walk_in_id?: string;
  cash_received?: number;
  checkout_version?: 1;
  operator_name?: string;  // Nama kasir aktif dari sesi shift harian
  appointment_id?: string; // Sourced from appointments.id (optional)
  discount_id?: string;    // Sourced from discounts.id (optional)
  discount_amount: number; // Recorded precise currency subtraction (mandatory)
  payment_method: PaymentMethod;
  payment_parts?: PaymentParts;
  manual_discount_amount?: number;
  tip_amount?: number;
  tip_barber_id?: string;
  tip_barber_name?: string;
  offline_sender?: string; // Opsi A: nama pengirim
  offline_media?: string;  // Receipt data URL before sync, private Storage path after upload
  status: 'Draft' | 'Done';
  total_amount: number;
  items: OfflineTransactionItem[];
  cart: {
    service_id?: string;
    product_id?: string;
    nama_layanan: string;
    harga_jual: number;
    quantity: number;
    barber_id?: string;
    barber_name?: string;
    commission_rate?: number;
  }[];
  created_at: string;      // ISO — timestamp of original transaction
  synchronized_at?: string;
}

export interface GuestCheckoutInfo {
  customer_name?: string | null;
  customer_phone?: string | null;
}

export interface OfflineTransactionItem {
  service_id?: string | null;
  product_id?: string | null;
  price_at_sale: number;
  quantity: number;
  barber_id?: string;
  commission_rate?: number;
  service_name?: string;
  product_name?: string;
  barber_name?: string;
}

// -------------------------------------------------------------------------
// CashShift — sesi shift harian kasir (Pendekatan 2: nama kasir dinamis)
// Sourced from: cash_shifts table
// operator_name: nama kasir asli yang bertugas, dideklarasikan saat buka shift
// -------------------------------------------------------------------------
export interface CashShift {
  id: string;
  cashier_id: string;      // FK → auth.users.id (akun global kasir)
  operator_name: string;   // Nama kasir asli yang bertugas (dinamis per shift)
  starting_cash: number;
  expected_cash: number;
  actual_cash?: number;
  status: 'Open' | 'Closed';
  start_time?: string;     // ISO 8601
  end_time?: string;       // ISO 8601
  created_at?: string;
}

// -------------------------------------------------------------------------
// SystemUser / Staff — Sourced from users table
// -------------------------------------------------------------------------
export type WorkspaceRole = SystemUser['role'] | 'Terapis';

export interface SystemUser {
  id: string;
  username?: string;
  email: string;
  nama_lengkap: string; // maps to full_name/display name
  role: 'Owner/Manager' | 'Kasir/Front Desk';
  is_active: boolean;
  password_hash?: string;
  password_salt?: string;
  created_at?: string;
  updated_at?: string;
}
