import type { CartItem, RetailProduct } from '../types';

export function cartItemDetails(item: CartItem) {
  return item.product
    ? { id: item.product.id, name: item.product.name, price: item.product.sell_price }
    : { id: item.treatment.id, name: item.treatment.nama_layanan, price: item.treatment.harga_jual };
}

export function matchesProduct(product: RetailProduct, search: string) {
  const term = search.trim().toLowerCase();

  return [product.name, product.sku, product.category].some(value => value.toLowerCase().includes(term));
}
