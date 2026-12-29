import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Pagination from '../components/layout/Pagination';
import RetailProductCard from '../components/pos/RetailProductCard';
import { usePagination } from '../hooks/usePagination';
import { validateShiftCashInput } from '../lib/posSales';
import { matchesProduct } from '../lib/retailProducts';
import { supabase } from '../lib/supabaseClient';
import type { RetailProduct } from '../types';

const emptyForm = { name: '', sku: '', category: '', sell_price: '', stock: '0' };
const fieldStyle = 'mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface-input px-3 text-on-surface';

export default function RetailProductsView({
  products, loading, loadError, isOnline, owner, refresh,
}: {
  products: RetailProduct[];
  loading: boolean;
  loadError: boolean;
  isOnline: boolean;
  owner: boolean;
  refresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<RetailProduct | null>();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const filteredProducts = products.filter(product => matchesProduct(product, search));
  const { rows, pagination } = usePagination(filteredProducts, { pageSize: 9, scope: search });
  const canManage = owner && isOnline;

  useEffect(() => {
    const element = dialog.current;

    if (editing !== undefined && element && !element.open) element.showModal();
  }, [editing]);

  const openForm = (product: RetailProduct | null) => {
    setForm(product ? {
      name: product.name, sku: product.sku, category: product.category,
      sell_price: String(product.sell_price), stock: String(product.stock),
    } : emptyForm);
    setEditing(product);
    setConfirmDelete(null);
    setError('');
    setMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || busy || editing === undefined) return;
    const { amount: price, error: priceError } = validateShiftCashInput(form.sell_price, 'Harga jual');
    const stock = Number(form.stock);
    const values = { name: form.name.trim(), sku: form.sku.trim(), category: form.category.trim() };

    if (!values.name || !values.sku || !values.category || price === null || price <= 0
      || !/^\d+$/.test(form.stock) || !Number.isInteger(stock) || stock > 2_147_483_647) {
      setError(priceError || 'Isi nama, SKU, kategori, harga di atas Rp0, dan stok dalam unit utuh.');

      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = { ...values, sell_price: price, stock };
      const query = editing
        ? supabase.from('products').update(payload).eq('id', editing.id).eq('updated_at', editing.updated_at)
        : supabase.from('products').insert(payload);
      const { data, error: saveError } = await query.select('id').maybeSingle();

      if (saveError) throw saveError;
      if (!data) {
        await refresh();
        setError('Data atau stok baru saja berubah. Tutup formulir dan buka produk lagi.');

        return;
      }

      dialog.current?.close();
      setMessage('Produk tersimpan.');
      await refresh();
    } catch (failure) {
      const duplicateSku = failure && typeof failure === 'object' && 'code' in failure && failure.code === '23505';

      setError(duplicateSku ? 'SKU sudah dipakai produk lain.' : 'Produk gagal disimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const archiveProduct = async (product: RetailProduct) => {
    if (!canManage || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data, error: archiveError } = await supabase.from('products').update({ archived_at: new Date().toISOString() })
        .eq('id', product.id).eq('updated_at', product.updated_at).select('id').maybeSingle();

      if (archiveError) throw archiveError;
      setConfirmDelete(null);
      if (data) setMessage('Produk dihapus dari katalog.');
      else setError('Data produk baru saja berubah. Periksa lagi sebelum menghapus.');
      await refresh();
    } catch {
      setError('Produk gagal dihapus. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="retail-products-view" className="min-w-0 space-y-5">
      <header className="card-premium flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <h1 className="text-xl font-bold text-on-surface">Produk Ritel</h1>
        {owner && <button type="button" disabled={!canManage} onClick={() => openForm(null)} className="btn-primary min-h-12">
          <Plus aria-hidden="true" className="size-4" /> Tambah produk
        </button>}
      </header>

      <label className="relative block max-w-lg">
        <span className="sr-only">Cari produk</span>
        <Search aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input type="search" placeholder="Cari nama, SKU, atau kategori" value={search}
          onChange={event => setSearch(event.target.value)} className={`${fieldStyle} pl-9`} />
      </label>
      {!isOnline && <p role="status" className="text-sm text-muted">Sambungkan internet untuk melihat stok terbaru dan mengelola produk.</p>}
      {message && <p role="status" className="text-sm text-success-strong">{message}</p>}
      {error && editing === undefined && <p role="alert" className="text-sm text-danger">{error}</p>}
      {loadError && <div className="flex flex-wrap items-center gap-3 text-sm">
        <p role="alert" className="text-danger">Daftar produk gagal dimuat.</p>
        <button type="button" onClick={() => void refresh()} disabled={!isOnline} className="btn-secondary min-h-12">Coba lagi</button>
      </div>}
      {loading && <p role="status" className="text-sm text-muted">Memuat produk…</p>}
      {!loading && !loadError && (isOnline || products.length > 0) && !filteredProducts.length &&
        <p className="card-premium p-4 text-sm text-muted">{search.trim() ? 'Produk tidak ditemukan.' : 'Belum ada produk di katalog.'}</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
        {rows.map(product => (
          <RetailProductCard key={product.id} product={product}>
            {owner && (confirmDelete === product.id ? (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-sm text-on-surface">Hapus produk dari katalog? Riwayat penjualan tetap tersimpan.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!canManage || busy} onClick={() => void archiveProduct(product)}
                    className="btn-secondary min-h-12 text-danger">Hapus produk</button>
                  <button type="button" disabled={busy} onClick={() => setConfirmDelete(null)} className="btn-secondary min-h-12">Batal</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <button type="button" disabled={!canManage || busy} onClick={() => openForm(product)}
                  aria-label={`Edit ${product.name}`} className="btn-secondary min-h-12">Edit</button>
                <button type="button" disabled={!canManage || busy} onClick={() => { setConfirmDelete(product.id); setMessage(''); setError(''); }}
                  aria-label={`Hapus ${product.name}`} className="btn-secondary min-h-12 text-danger">Hapus</button>
              </div>
            ))}
          </RetailProductCard>
        ))}
      </div>
      <Pagination label="produk ritel" {...pagination} />

      {editing !== undefined && <dialog ref={dialog} aria-labelledby="retail-form-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => { setEditing(undefined); setError(''); }}
        className="m-auto w-[calc(100%_-_1.5rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-4 text-on-surface shadow-overlay backdrop:bg-inverse-surface/40 sm:p-6">
        <form onSubmit={event => void submit(event)} className="space-y-4">
          <h2 id="retail-form-title" className="text-lg font-bold">{editing ? 'Edit produk' : 'Tambah produk'}</h2>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {!isOnline && <p role="status" className="text-sm text-muted">Sambungkan internet untuk menyimpan produk.</p>}
          <label className="block text-sm font-medium">Nama produk
            <input autoFocus required maxLength={150} placeholder="Contoh: Pomade Matte" className={fieldStyle} value={form.name}
              onChange={event => setForm(previous => ({ ...previous, name: event.target.value }))} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">SKU
              <input required maxLength={40} placeholder="Contoh: RTL-001" className={fieldStyle} value={form.sku}
                onChange={event => setForm(previous => ({ ...previous, sku: event.target.value }))} />
            </label>
            <label className="block text-sm font-medium">Kategori
              <input required maxLength={80} placeholder="Contoh: Penataan rambut" className={fieldStyle} value={form.category}
                onChange={event => setForm(previous => ({ ...previous, category: event.target.value }))} />
            </label>
            <label className="block text-sm font-medium">Harga jual (Rp)
              <input required inputMode="decimal" placeholder="Contoh: 65000" className={fieldStyle} value={form.sell_price}
                onChange={event => setForm(previous => ({ ...previous, sell_price: event.target.value }))} />
            </label>
            <label className="block text-sm font-medium">Stok (unit)
              <input required inputMode="numeric" className={fieldStyle} value={form.stock}
                onChange={event => setForm(previous => ({ ...previous, stock: event.target.value }))} />
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="btn-secondary min-h-12">Batal</button>
            <button type="submit" disabled={!canManage || busy} className="btn-primary min-h-12">{busy ? 'Menyimpan…' : 'Simpan produk'}</button>
          </div>
        </form>
      </dialog>}
    </section>
  );
}
