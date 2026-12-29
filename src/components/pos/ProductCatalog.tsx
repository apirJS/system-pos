import { useState } from 'react';
import { Search, Plus, ShoppingBag, Lock } from 'lucide-react';
import { usePagination } from '../../hooks/usePagination';
import { Treatment, CartItem, type RetailProduct } from '../../types';
import Pagination from '../layout/Pagination';
import RetailProductCard from './RetailProductCard';

interface ProductCatalogProps {
  filteredTreatments: Treatment[];
  filteredProducts: RetailProduct[];
  productsLoading: boolean;
  productsError: boolean;
  isOnline: boolean;
  addProduct: (product: RetailProduct) => void;
  refreshProducts: () => Promise<void>;
  cart: CartItem[];
  addToCart: (treatment: Treatment) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  onCashExpense: () => void;
  onOpenCloseShift: () => void;
}

export default function ProductCatalog({
  filteredTreatments,
  filteredProducts,
  productsLoading,
  productsError,
  isOnline,
  addProduct,
  refreshProducts,
  cart,
  addToCart,
  searchTerm,
  setSearchTerm,
  onCashExpense,
  onOpenCloseShift,
}: ProductCatalogProps) {
  const [showProducts, setShowProducts] = useState(false);
  const scope = `${showProducts}:${searchTerm}`;
  const productsPage = usePagination(filteredProducts, { pageSize: 9, scope });
  const servicesPage = usePagination(filteredTreatments, { pageSize: 9, scope });

  return (
    <div className='flex-1 flex flex-col min-w-0 font-sans'>
      {/* Search Input */}
      <div className='relative mb-5'>
        <Search className='absolute left-4 top-1/2 -translate-y-1/2 text-primary-muted w-4 h-4' />
        <input
          type='text'
          aria-label={
            showProducts ? 'Cari produk di POS' : 'Cari layanan di POS'
          }
          placeholder={
            showProducts
              ? 'Cari nama, SKU, atau kategori'
              : 'Cari layanan atau kategori di katalog...'
          }
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className='w-full bg-surface border border-border rounded-full py-3 pl-11 pr-4 text-xs font-semibold text-neutral-strong placeholder-placeholder focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/10 shadow-premium-sm transition-all duration-150'
        />
      </div>

      <div className='space-y-4'>
        {/* Catalog Header */}
        <div className='flex flex-wrap gap-2 justify-between items-center'>
          <div>
            <h2 className='text-sm font-extrabold text-primary flex items-center gap-2 relative'>
              <ShoppingBag className='w-4 h-4 text-secondary' />
              {showProducts ? 'Katalog Produk' : 'Katalog Layanan'}
              {!showProducts && (
                <span
                  className='absolute text-[0.1px] opacity-1 text-transparent select-none pointer-events-none'
                  style={{ fontSize: '0.1px' }}
                >
                  Select Treatment Catalog
                </span>
              )}
            </h2>
          </div>

          <div className='flex flex-wrap gap-2'>
            <button
              type='button'
              className='btn-secondary min-h-12 disabled:opacity-50'
              onClick={onCashExpense}
              disabled={!isOnline}
            >
              Kas Keluar
            </button>
            <button
              onClick={onOpenCloseShift}
              className='bg-surface-dim text-primary border border-border hover:bg-secondary hover:text-on-solid hover:border-secondary font-bold px-4 py-2 rounded-full text-[10px] uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer shadow-premium-sm'
            >
              <Lock className='w-3.5 h-3.5' />
              Tutup Shift
            </button>
          </div>
        </div>

        <div
          role='group'
          aria-label='Jenis katalog POS'
          className='flex flex-wrap gap-2'
        >
          <button
            type='button'
            aria-pressed={!showProducts}
            onClick={() => {
              setShowProducts(false);
              setSearchTerm('');
            }}
            className={`${showProducts ? 'btn-secondary' : 'btn-primary'} min-h-12`}
          >
            Layanan
          </button>
          <button
            type='button'
            aria-pressed={showProducts}
            onClick={() => {
              setShowProducts(true);
              setSearchTerm('');
            }}
            className={`${showProducts ? 'btn-primary' : 'btn-secondary'} min-h-12`}
          >
            Produk
          </button>
        </div>

        {showProducts ? (
          <>
            {!isOnline && (
              <p role='status' className='text-sm text-muted'>
                Sambungkan internet untuk menjual produk.
              </p>
            )}
            {productsLoading && (
              <p role='status' className='text-sm text-muted'>
                Memuat produk…
              </p>
            )}
            {productsError && (
              <div className='flex flex-wrap items-center gap-3'>
                <p role='alert' className='text-sm text-danger'>
                  Daftar produk gagal dimuat.
                </p>
                <button
                  type='button'
                  disabled={!isOnline}
                  onClick={() => void refreshProducts()}
                  className='btn-secondary min-h-12'
                >
                  Coba lagi
                </button>
              </div>
            )}
            {isOnline &&
              !productsLoading &&
              !productsError &&
              !filteredProducts.length && (
                <p className='card-premium p-4 text-sm text-muted'>
                  {searchTerm.trim()
                    ? 'Produk tidak ditemukan.'
                    : 'Belum ada produk di katalog.'}
                </p>
              )}
            <div className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3'>
              {productsPage.rows.map((product) => {
                const inCart = cart.find(
                  (item) => item.product?.id === product.id,
                );
                const quantity = inCart?.quantity ?? 0;
                const canAdd =
                  isOnline &&
                  quantity < product.stock &&
                  (!inCart ||
                    (inCart?.product &&
                      inCart.product.sell_price === product.sell_price));

                return (
                  <RetailProductCard key={product.id} product={product}>
                    <button
                      type='button'
                      disabled={!canAdd}
                      onClick={() => addProduct(product)}
                      aria-label={`Tambah ${product.name} ke keranjang`}
                      className='btn-secondary min-h-12 w-full justify-center'
                    >
                      <Plus aria-hidden='true' className='size-4' />
                      {quantity
                        ? `${quantity} di keranjang`
                        : 'Tambah ke keranjang'}
                    </button>
                  </RetailProductCard>
                );
              })}
            </div>
          </>
        ) : filteredTreatments.length === 0 ? (
          <div className='flex flex-col items-center justify-center p-4 sm:p-12 bg-surface border border-border rounded-2xl shadow-premium-sm space-y-4 min-h-75 mt-2'>
            <div className='w-12 h-12 rounded-2xl bg-surface-dim flex items-center justify-center text-secondary'>
              <ShoppingBag className='w-5 h-5' />
            </div>
            <div className='text-center max-w-xs space-y-1'>
              <h3 className='text-xs font-bold text-primary'>
                Layanan Tidak Ditemukan
              </h3>
              <p className='text-[10px] text-muted-light leading-relaxed font-medium'>
                Tidak ada layanan yang cocok dengan pencarian "{searchTerm}".
                Coba gunakan kata kunci lainnya.
              </p>
            </div>
          </div>
        ) : (
          <div className='grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3 pt-2'>
            {servicesPage.rows.map((treatment) => {
              const inCart = cart.reduce(
                (sum, item) =>
                  sum +
                  (item.treatment?.id === treatment.id ? item.quantity : 0),
                0,
              );
              const monogram = treatment.nama_layanan
                .split(' ')
                .map((word) => word[0])
                .slice(0, 2)
                .join('')
                .toUpperCase();

              return (
                <div
                  key={treatment.id}
                  onClick={() => {
                    if (treatment.availableOffline) {
                      addToCart(treatment);
                    }
                  }}
                  className={`relative bg-surface border rounded-2xl p-4 flex flex-col justify-between min-h-40 min-w-0 wrap-anywhere transition-all duration-200 ${
                    treatment.availableOffline
                      ? 'border-border hover:shadow-premium-md hover:border-accent hover:-translate-y-0.5 cursor-pointer shadow-premium-sm'
                      : 'border-border/50 select-none opacity-70 shadow-none'
                  }`}
                >
                  <div
                    className={treatment.availableOffline ? '' : 'opacity-40'}
                  >
                    <div className='flex flex-wrap gap-2 justify-between items-start mb-3'>
                      <div className='w-8 h-8 shrink-0 rounded-xl bg-surface-dim text-secondary flex items-center justify-center font-mono font-bold text-xs'>
                        {monogram}
                      </div>
                      <span className='text-[9px] font-bold text-primary uppercase tracking-wider bg-surface-dim px-2 py-0.5 rounded-full'>
                        {treatment.kategori}
                      </span>
                    </div>

                    <h3 className='text-xs font-bold text-neutral-foreground line-clamp-1'>
                      {treatment.nama_layanan}
                    </h3>
                    <p className='text-[10px] text-muted-light line-clamp-2 mt-1 leading-normal font-medium'>
                      {treatment.description}
                    </p>
                  </div>

                  <div
                    className={`flex flex-wrap gap-2 items-center justify-between mt-auto pt-2 ${treatment.availableOffline ? '' : 'opacity-40'}`}
                  >
                    <span className='text-xs font-extrabold text-primary font-mono'>
                      Rp {treatment.harga_jual.toLocaleString('id-ID')}
                    </span>

                    {treatment.availableOffline ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(treatment);
                        }}
                        className={`min-w-12 min-h-12 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer font-bold text-xs ${
                          inCart
                            ? 'bg-secondary text-on-solid shadow-premium-brand'
                            : 'bg-surface-dim border border-border text-secondary hover:bg-secondary hover:text-on-solid hover:border-secondary hover:shadow-premium-brand'
                        }`}
                      >
                        {inCart ? (
                          <span>+{inCart}</span>
                        ) : (
                          <Plus className='w-3.5 h-3.5' />
                        )}
                      </button>
                    ) : (
                      <div className='min-h-8' />
                    )}
                  </div>

                  {!treatment.availableOffline && (
                    <div className='absolute inset-0 bg-surface/60 backdrop-blur-[1px] flex items-center justify-center rounded-2xl p-2 z-10'>
                      <div className='bg-surface-dim px-3 py-1.5 rounded-full border border-border'>
                        <span className='text-[9px] font-bold text-secondary uppercase tracking-widest leading-none'>
                          Offline Terkunci
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {showProducts
          ? <Pagination label="produk POS" {...productsPage.pagination} />
          : <Pagination label="layanan POS" {...servicesPage.pagination} />}
      </div>
    </div>
  );
}
