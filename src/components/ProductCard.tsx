import { useState } from 'react';
import { Heart, ShoppingCart, Star, Wrench } from 'lucide-react';
import type { Brand, Category, Product } from '../types.ts';
import { calcDiscountPercent, formatINR } from '../utils/format.ts';

interface ProductCardProps {
  product: Product;
  brand?: Brand;
  category?: Category;
  isWishlisted: boolean;
  isCompared: boolean;
  layout?: 'grid' | 'list';
  showQtyStepper?: boolean;
  onOpenProduct: (slug: string) => void;
  onAddToCart: (product: Product, variantId?: string, qty?: number) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
}

export function ProductCard({
  product,
  brand,
  category,
  isWishlisted,
  isCompared,
  layout = 'grid',
  showQtyStepper = true,
  onOpenProduct,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const [qty, setQty] = useState(1);
  const discount = calcDiscountPercent(product.mrpInr, product.sellingPriceInr);
  const inStock = product.stockAvailable > 0;
  const imgSrc = product.images[0] || '';

  const promoLabel = product.isBestSeller ? 'Bestseller' : product.isNewArrival ? 'New Arrival' : '';

  if (layout === 'list') {
    return (
      <div className="flex flex-col sm:flex-row gap-5 rounded-xl border border-neutral-200 bg-white p-4 transition-shadow hover:shadow-md">
        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="relative aspect-[4/3] w-full sm:w-56 shrink-0 overflow-hidden rounded-lg bg-white border border-neutral-100 cursor-pointer"
        >
          {!imgError && imgSrc ? (
            <img
              src={imgSrc}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#F5F6F8] text-neutral-500 p-4">
              <Wrench className="h-8 w-8 text-[#FFC107]" />
              <span className="text-xs font-semibold text-center">{product.modelNumber}</span>
            </div>
          )}
        </button>

        <div className="flex flex-1 flex-col justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span className="font-semibold text-[#101419]">{brand?.name || 'Machinzo'}</span>
              <span aria-hidden="true">·</span>
              <span>{category?.name || 'Industrial'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenProduct(product.slug)}
              className="mt-1 text-left text-base font-extrabold text-[#101419] hover:text-[#FF8500] transition-colors cursor-pointer"
            >
              {product.name}
            </button>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600">
              <div className="flex text-[#FFC107]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
              <span className="font-mono text-[11px] text-neutral-500">(4.8)</span>
            </div>
            <p className="mt-1.5 text-xs text-neutral-600 line-clamp-2">{product.shortDescription}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-100 pt-3">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-xl font-extrabold text-[#101419] tabular-nums">
                {formatINR(product.sellingPriceInr)}
              </span>
              {discount > 0 && (
                <>
                  <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                    {formatINR(product.mrpInr)}
                  </span>
                  <span className="rounded bg-[#FFF3CD] px-1.5 py-0.5 text-[11px] font-extrabold text-[#101419]">
                    {discount}% OFF
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`rounded-lg border p-2 transition-colors cursor-pointer ${
                  isWishlisted ? 'border-[#FF8500] bg-orange-50 text-[#FF8500]' : 'border-neutral-200 text-neutral-600 hover:bg-[#F5F6F8]'
                }`}
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onToggleCompare(product.id)}
                className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold cursor-pointer ${
                  isCompared ? 'border-[#101419] bg-[#101419] text-[#FFC107]' : 'border-neutral-200 text-neutral-600 hover:bg-[#F5F6F8]'
                }`}
              >
                {isCompared ? 'Compared' : 'Compare'}
              </button>
              <button
                type="button"
                disabled={!inStock}
                onClick={() => onAddToCart(product, undefined, qty)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group relative flex flex-col justify-between rounded-xl border border-neutral-200 bg-white overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
      {/* Top Corner Promo Ribbon + Heart Wishlist */}
      {promoLabel && (
        <span
          className={`absolute top-2.5 left-0 z-10 px-2.5 py-0.5 text-[11px] font-extrabold text-[#101419] rounded-r ${
            product.isNewArrival && !product.isBestSeller ? 'bg-[#FFC107]' : 'bg-[#FFC107]'
          }`}
        >
          {promoLabel}
        </span>
      )}
      <button
        type="button"
        onClick={() => onToggleWishlist(product.id)}
        aria-label="Save to wishlist"
        className={`absolute top-2.5 right-2.5 z-10 rounded-full p-1.5 transition-colors cursor-pointer ${
          isWishlisted ? 'text-[#FF8500] bg-white shadow-sm' : 'text-neutral-400 hover:text-[#101419] bg-white/80'
        }`}
      >
        <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
      </button>

      <div>
        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="aspect-[4/3] w-full overflow-hidden bg-white p-2 block cursor-pointer"
        >
          {!imgError && imgSrc ? (
            <img
              src={imgSrc}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full rounded-lg object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg bg-[#F5F6F8] text-neutral-500 p-4">
              <Wrench className="h-8 w-8 text-[#FFC107]" />
              <span className="text-xs font-semibold text-center">{product.modelNumber}</span>
            </div>
          )}
        </button>

        <div className="px-4 pt-1 pb-2">
          <button
            type="button"
            onClick={() => onOpenProduct(product.slug)}
            className="text-left text-sm font-extrabold leading-snug text-[#101419] hover:text-[#FF8500] transition-colors line-clamp-2 min-h-[2.4rem] cursor-pointer"
          >
            {product.name}
          </button>

          {/* Technical Spec Line matching reference screenshot */}
          {(product.capacitySpec || product.motorPowerSpec) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600">
              {product.capacitySpec && (
                <span className="rounded border border-neutral-200 bg-[#F5F6F8] px-1.5 py-0.5 font-medium">
                  {product.capacitySpec}
                </span>
              )}
              {product.motorPowerSpec && (
                <span className="rounded border border-neutral-200 bg-[#F5F6F8] px-1.5 py-0.5 font-medium">
                  {product.motorPowerSpec}
                </span>
              )}
            </div>
          )}

          {/* Star Rating */}
          <div className="mt-2 flex items-center gap-1.5">
            <div className="flex text-[#FFC107]">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star key={idx} className="h-3.5 w-3.5 fill-current" />
              ))}
            </div>
            <span className="text-[11px] text-neutral-500">(4.8)</span>
            <button
              type="button"
              onClick={() => onToggleCompare(product.id)}
              className={`ml-auto text-[11px] font-bold cursor-pointer ${
                isCompared ? 'text-[#FF8500]' : 'text-neutral-400 hover:text-[#101419]'
              }`}
            >
              {isCompared ? '✓ Compare' : '+ Compare'}
            </button>
          </div>
        </div>
      </div>

      {/* Price & Quantity Stepper + Yellow Add to Cart */}
      <div className="px-4 pb-4 pt-1 space-y-2.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-lg font-extrabold text-[#101419] tabular-nums">
            {formatINR(product.sellingPriceInr)}
          </span>
          {discount > 0 && (
            <>
              <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                {formatINR(product.mrpInr)}
              </span>
              <span className="rounded bg-[#FFF3CD] px-1.5 py-0.5 text-[10px] font-extrabold text-[#101419]">
                {discount}% OFF
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {showQtyStepper && (
            <div className="inline-flex items-center rounded-lg border border-neutral-300 bg-white text-xs shrink-0">
              <button
                type="button"
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="px-2 py-2 font-bold text-neutral-600 hover:text-[#101419] cursor-pointer"
              >
                −
              </button>
              <span className="w-6 text-center font-mono font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty(Math.min(Math.max(1, product.stockAvailable), qty + 1))}
                className="px-2 py-2 font-bold text-neutral-600 hover:text-[#101419] cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!inStock}
            onClick={() => onAddToCart(product, undefined, qty)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FFC107] px-3 py-2 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>{inStock ? 'Add to Cart' : 'Out of Stock'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
