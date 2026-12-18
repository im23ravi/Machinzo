import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  Headphones,
  Heart,
  Home,
  Maximize2,
  MessageCircle,
  PlayCircle,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { Brand, Category, Product, Review, ServiceabilityResult, SiteSettings, ViewRoute } from '../types.ts';
import { calcBaseAndGst, calcDiscountPercent, downloadTextFile, formatINR } from '../utils/format.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface ProductDetailPageProps {
  product: Product;
  brand?: Brand;
  category?: Category;
  allProducts: Product[];
  brands: Brand[];
  categories: Category[];
  reviews: Review[];
  settings: SiteSettings;
  isWishlisted: boolean;
  compareIds: number[];
  onNavigate: (route: ViewRoute) => void;
  onAddToCart: (product: Product, variantId?: string, qty?: number) => void;
  onBuyNow: (product: Product, variantId?: string, qty?: number) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
  onRefreshBootstrap: () => void;
}

export function ProductDetailPage({
  product,
  brand,
  category,
  allProducts,
  brands,
  categories,
  reviews,
  settings,
  isWishlisted,
  compareIds,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onToggleCompare,
  onRefreshBootstrap,
}: ProductDetailPageProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [showVideoTab, setShowVideoTab] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'description' | 'specs' | 'box' | 'downloads' | 'reviews'>('description');

  // PIN code delivery check
  const [pincode, setPincode] = useState('400001');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinResult, setPinResult] = useState<ServiceabilityResult | null>(null);
  const [pinError, setPinError] = useState('');

  // Review submission
  const [revName, setRevName] = useState('');
  const [revCompany, setRevCompany] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  useEffect(() => {
    setSelectedImageIdx(0);
    setSelectedVariantId(product.variants[0]?.id || '');
    setQty(1);
    setShowVideoTab(false);
  }, [product]);

  useEffect(() => {
    const ldJson = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      mpn: product.modelNumber,
      description: product.shortDescription,
      brand: { '@type': 'Brand', name: brand?.name || 'MACHINZO' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: product.sellingPriceInr,
        availability: product.stockAvailable > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    };
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'machinzo-product-jsonld';
    script.textContent = JSON.stringify(ldJson);
    document.getElementById('machinzo-product-jsonld')?.remove();
    document.head.appendChild(script);
    return () => {
      document.getElementById('machinzo-product-jsonld')?.remove();
    };
  }, [product, brand]);

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId);
  const finalPrice = Math.max(100, product.sellingPriceInr + (activeVariant?.priceDeltaInr ?? 0));
  const finalMrp = Math.max(finalPrice, product.mrpInr + (activeVariant?.priceDeltaInr ?? 0));
  const discount = calcDiscountPercent(finalMrp, finalPrice);
  const { base, gst } = calcBaseAndGst(finalPrice, product.gstRate);
  const activeStock = activeVariant ? activeVariant.stock : product.stockAvailable;

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id && (p.categoryId === product.categoryId || p.brandId === product.brandId))
    .slice(0, 4);

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const checkPincode = async () => {
    setPinLoading(true);
    setPinError('');
    try {
      const res = await fetch(
        `/api/logistics/serviceability?pin=${encodeURIComponent(pincode)}&weightKg=${product.weightKg * qty}&orderTotal=${finalPrice * qty}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || 'PIN check failed');
        setPinResult(null);
      } else {
        setPinResult(data);
      }
    } catch {
      setPinError('Network error checking PIN code.');
    } finally {
      setPinLoading(false);
    }
  };

  const handleDownloadManual = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${product.sku} Datasheet</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#101419}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}</style></head><body>
      <h1>MACHINZO TECHNICAL DATASHEET</h1>
      <h2>${product.name}</h2>
      <p><strong>SKU:</strong> ${product.sku} | <strong>Model:</strong> ${product.modelNumber} | <strong>HSN:</strong> ${product.hsnCode}</p>
      <p>${product.description}</p>
      <h3>Specifications</h3>
      <table>${product.specs.map((s) => `<tr><th>${s.key}</th><td>${s.value}</td></tr>`).join('')}</table>
      <h3>Included Components</h3><ul>${product.includedComponents.map((c) => `<li>${c}</li>`).join('')}</ul>
      <h3>Assembly & Safety Instructions</h3><ol>${product.assemblySteps.map((a) => `<li>${a}</li>`).join('')}</ol>
      <p><strong>Warranty:</strong> ${product.warrantyInfo}</p>
    </body></html>`;
    downloadTextFile(`${product.sku}-technical-manual.html`, html);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevMsg('');
    try {
      const res = await fetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: revName,
          companyOrRole: revCompany || 'Industrial Buyer',
          rating: revRating,
          title: revTitle,
          comment: revComment,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRevMsg('Thank you! Your review has been submitted for admin moderation.');
        setRevName('');
        setRevCompany('');
        setRevTitle('');
        setRevComment('');
        onRefreshBootstrap();
      } else {
        setRevMsg(data.error || 'Could not submit review.');
      }
    } catch {
      setRevMsg('Failed to submit review.');
    }
  };

  const whatsappDigits = (settings.whatsappNumber || '917355287418').replace(/\D/g, '');
  const whatsappHref = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hello MACHINZO, I would like a quote/details for ${product.name} (SKU: ${product.sku}, Model: ${product.modelNumber}).`,
  )}`;
  const currentImg = product.images[selectedImageIdx] || product.images[0] || '/src/assets/images/cat_power_tools_1797526951614.jpg';

  return (
    <div className="bg-white">
      {/* Breadcrumb */}
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 pt-4 pb-2 flex items-center gap-1.5 text-xs text-neutral-600 overflow-x-auto whitespace-nowrap">
        <button type="button" onClick={() => onNavigate({ name: 'home' })} className="inline-flex items-center gap-1 hover:text-[#101419] cursor-pointer">
          <Home className="h-3.5 w-3.5" />
          Home
        </button>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        {category && (
          <>
            <button type="button" onClick={() => onNavigate({ name: 'catalog', categorySlug: category.slug })} className="hover:text-[#101419] cursor-pointer">
              {category.name}
            </button>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </>
        )}
        <span className="font-bold text-[#101419] truncate">{product.name}</span>
      </div>

      {/* 3-Column PDP Layout matching Screenshot 4 */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 py-5 grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Column 1: Vertical Thumbnails + Main White-Framed Image */}
        <div className="lg:col-span-5 flex flex-col-reverse sm:flex-row gap-3">
          {/* Vertical Thumbnails */}
          <div className="flex sm:flex-col gap-2.5 overflow-x-auto shrink-0">
            {product.images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setShowVideoTab(false);
                  setSelectedImageIdx(idx);
                }}
                className={`h-16 w-16 overflow-hidden rounded-lg border-2 cursor-pointer shrink-0 ${
                  !showVideoTab && selectedImageIdx === idx ? 'border-[#FFC107]' : 'border-neutral-200'
                }`}
              >
                <img src={img} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowVideoTab(true)}
              className={`h-16 w-16 flex flex-col items-center justify-center rounded-lg border-2 text-[10px] font-bold cursor-pointer shrink-0 ${
                showVideoTab ? 'border-[#FFC107] bg-[#101419] text-[#FFC107]' : 'border-neutral-200 bg-[#F5F6F8] text-[#101419]'
              }`}
            >
              <PlayCircle className="h-5 w-5 text-[#FF8500]" />
              <span>Video</span>
            </button>
          </div>

          {/* Main Image Display */}
          <div className="relative flex-1 aspect-[4/3] sm:aspect-square rounded-xl border border-neutral-200 bg-white overflow-hidden">
            {showVideoTab ? (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[#101419] text-white p-6 text-center">
                <PlayCircle className="h-12 w-12 text-[#FFC107]" />
                <h3 className="mt-3 text-sm font-bold">{product.name}</h3>
                <p className="mt-1 text-xs text-neutral-300">
                  {product.videoUrl || 'Pre-dispatch inspection covers motor load test, hydraulic seal test, and safety check.'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowVideoTab(false)}
                  className="mt-4 rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] cursor-pointer"
                >
                  Back to Photos
                </button>
              </div>
            ) : (
              <img
                src={currentImg}
                alt={product.name}
                referrerPolicy="no-referrer"
                onClick={() => setZoomed(!zoomed)}
                className={`h-full w-full object-cover transition-transform duration-200 cursor-zoom-in ${
                  zoomed ? 'scale-150 cursor-zoom-out' : ''
                }`}
              />
            )}
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              aria-label="Full screen gallery"
              className="absolute top-3 right-3 rounded-lg border border-neutral-200 bg-white/95 p-2 text-[#101419] shadow-sm hover:bg-[#FFC107] cursor-pointer"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Column 2: Product Info, Price, Key Bullet Highlights & Action Buttons */}
        <div className="lg:col-span-4 space-y-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#101419] leading-snug">{product.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
              <div className="flex items-center gap-1 text-[#FFC107]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
              <span className="font-bold text-[#101419]">4.8</span>
              <span>({productReviews.length} Reviews)</span>
              <span>|</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            {product.isBestSeller && (
              <span className="mt-2 inline-block rounded bg-[#FFC107] px-2.5 py-0.5 text-[11px] font-extrabold text-[#101419]">
                Bestseller
              </span>
            )}
          </div>

          <div className="border-y border-neutral-200 py-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono text-3xl font-extrabold text-[#101419] tabular-nums">
                {formatINR(finalPrice)}
              </span>
              {discount > 0 && (
                <>
                  <span className="font-mono text-sm text-neutral-400 line-through tabular-nums">
                    {formatINR(finalMrp)}
                  </span>
                  <span className="rounded bg-[#FFF3CD] px-2 py-0.5 text-xs font-extrabold text-[#101419]">
                    {discount}% Off
                  </span>
                </>
              )}
            </div>
            <div className="mt-1 text-xs text-neutral-600">
              Inclusive of all taxes ({product.gstRate}% GST · Base {formatINR(base)} + GST {formatINR(gst)})
            </div>
          </div>

          {/* 5 Yellow Checkmark Highlights matching Screenshot 4 */}
          <ul className="space-y-2 text-xs font-medium text-[#101419]">
            {product.capacitySpec && (
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#FFC107] fill-[#101419] shrink-0" />
                <span>Capacity / Output: <strong>{product.capacitySpec}</strong></span>
              </li>
            )}
            {product.motorPowerSpec && (
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#FFC107] fill-[#101419] shrink-0" />
                <span>Motor / Drive: <strong>{product.motorPowerSpec}</strong></span>
              </li>
            )}
            {product.features.slice(0, 3).map((f, i) => (
              <li key={i} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#FFC107] fill-[#101419] shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>

          {/* Variant Selector */}
          {product.variants.length > 0 && (
            <div>
              <div className="text-xs font-bold text-[#101419] mb-1.5">Select Variant:</div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      selectedVariantId === v.id
                        ? 'border-[#101419] bg-[#101419] text-[#FFC107]'
                        : 'border-neutral-300 bg-white text-[#101419]'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity + Add to Cart + Buy Now + Bulk Quote */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-neutral-700">Quantity :</span>
              <div className="inline-flex items-center rounded-lg border border-neutral-300 bg-white">
                <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} className="px-3 py-2 text-xs font-bold cursor-pointer">
                  −
                </button>
                <span className="w-8 text-center font-mono text-xs font-bold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty(Math.min(Math.max(1, activeStock), qty + 1))}
                  className="px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                disabled={activeStock <= 0}
                onClick={() => onAddToCart(product, selectedVariantId, qty)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#FFC107] px-4 py-2.5 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-45 cursor-pointer"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Cart
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={activeStock <= 0}
                onClick={() => onBuyNow(product, selectedVariantId, qty)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white py-2.5 text-xs font-extrabold text-[#101419] hover:border-[#101419] cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 text-[#FF8500]" />
                Buy Now
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'bulk-orders', prefillProduct: `${product.name} (${product.sku})` })}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white py-2.5 text-xs font-extrabold text-[#101419] hover:border-[#101419] cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Get Bulk Quote
              </button>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-[#F5F6F8] py-2 text-xs font-bold text-[#101419] hover:bg-neutral-200"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#FF8500]" />
                WhatsApp Inquiry
              </a>
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-[#F5F6F8] px-3 py-2 text-xs font-bold text-[#101419] cursor-pointer"
              >
                <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-[#FF8500] text-[#FF8500]' : ''}`} />
                {isWishlisted ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>

          {/* PIN Delivery Check */}
          <div className="rounded-lg border border-neutral-200 bg-[#F5F6F8] p-3 space-y-2 text-xs">
            <div className="font-bold text-[#101419]">Check PIN Delivery &amp; Freight</div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit PIN"
                className="flex-1 rounded border border-neutral-300 bg-white px-2.5 py-1.5 font-mono"
              />
              <button type="button" disabled={pinLoading} onClick={checkPincode} className="rounded bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer">
                {pinLoading ? '...' : 'Check'}
              </button>
            </div>
            {pinError && <p className="text-red-600 font-semibold">{pinError}</p>}
            {pinResult && (
              <p className="text-neutral-700">
                <strong>{pinResult.city}</strong> · ETA {pinResult.estimatedDays} · Freight{' '}
                <strong className="font-mono">{pinResult.shippingInr === 0 ? 'FREE' : formatINR(pinResult.shippingInr)}</strong>
              </p>
            )}
          </div>
        </div>

        {/* Column 3: Right Trust Card + Yellow-Header Key Specifications Table (Screenshot 4) */}
        <div className="lg:col-span-3 space-y-4">
          {/* Trust Card */}
          <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3 text-xs">
            {[
              { icon: Truck, title: 'PAN India Delivery', sub: 'Safe & Reliable Heavy Freight' },
              { icon: ShieldCheck, title: 'Quality Assured', sub: 'Tested & Trusted Machinery' },
              { icon: FileText, title: 'GST Invoice', sub: 'Available on All Orders' },
              { icon: Headphones, title: 'Expert Support', sub: `Call/WhatsApp: ${settings.supportPhone}` },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.title} className="flex items-center gap-3 border-b last:border-b-0 border-neutral-100 pb-2.5 last:pb-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF3CD] text-[#101419]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-extrabold text-[#101419]">{b.title}</div>
                    <div className="text-[11px] text-neutral-500">{b.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Yellow-Header Key Specifications Table */}
          <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
            <div className="bg-[#FFC107] px-4 py-2.5 text-sm font-extrabold text-[#101419]">
              Key Specifications
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody className="divide-y divide-neutral-200">
                <tr>
                  <td className="bg-[#F5F6F8] px-3 py-2 font-semibold text-neutral-600">Model No.</td>
                  <td className="px-3 py-2 font-mono font-bold text-[#101419]">{product.modelNumber}</td>
                </tr>
                <tr>
                  <td className="bg-[#F5F6F8] px-3 py-2 font-semibold text-neutral-600">HSN / GST</td>
                  <td className="px-3 py-2 font-mono text-[#101419]">{product.hsnCode} ({product.gstRate}%)</td>
                </tr>
                <tr>
                  <td className="bg-[#F5F6F8] px-3 py-2 font-semibold text-neutral-600">Net Weight</td>
                  <td className="px-3 py-2 font-mono text-[#101419]">{product.weightKg} kg</td>
                </tr>
                {product.specs.slice(0, 5).map((s, idx) => (
                  <tr key={idx}>
                    <td className="bg-[#F5F6F8] px-3 py-2 font-semibold text-neutral-600">{s.key}</td>
                    <td className="px-3 py-2 font-semibold text-[#101419]">{s.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom Tabbed Documentation & Engineering Icons */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 py-6">
        <div className="flex flex-wrap gap-1 border-b border-neutral-200">
          {(
            [
              { id: 'description', label: 'Description' },
              { id: 'specs', label: 'Specifications' },
              { id: 'box', label: "What's in the Box" },
              { id: 'downloads', label: 'Downloads & Assembly' },
              { id: 'reviews', label: `Reviews (${productReviews.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-t-lg px-5 py-2.5 text-xs font-extrabold cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'bg-[#FFC107] text-[#101419]'
                  : 'border border-b-0 border-neutral-200 bg-white text-neutral-700 hover:bg-[#F5F6F8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-b-xl border border-t-0 border-neutral-200 bg-white p-6">
          {activeTab === 'description' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 text-sm text-neutral-700 leading-relaxed space-y-2">
                <p>{product.description}</p>
                <p className="text-xs text-neutral-500">
                  <strong>Warranty:</strong> {product.warrantyInfo} · <strong>Returns:</strong> {product.returnPolicyInfo}
                </p>
              </div>
              <div className="lg:col-span-6 grid grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-neutral-200 pt-4 lg:pt-0 lg:pl-6 text-xs">
                <div className="flex items-center gap-2.5">
                  <Wrench className="h-7 w-7 text-[#101419] shrink-0" />
                  <span className="font-bold">Higher Efficiency</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-7 w-7 text-[#101419] shrink-0" />
                  <span className="font-bold">Heavy-Duty Build</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Truck className="h-7 w-7 text-[#101419] shrink-0" />
                  <span className="font-bold">Site Ready Dispatch</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'specs' && (
            <table className="w-full max-w-2xl text-xs border-collapse">
              <tbody className="divide-y divide-neutral-200">
                <tr><td className="py-2 font-semibold text-neutral-500">SKU</td><td className="py-2 font-mono font-bold">{product.sku}</td></tr>
                <tr><td className="py-2 font-semibold text-neutral-500">Dimensions</td><td className="py-2 font-mono">{product.dimensions || 'Standard'}</td></tr>
                {product.specs.map((s, i) => (
                  <tr key={i}><td className="py-2 font-semibold text-neutral-500">{s.key}</td><td className="py-2 font-bold">{s.value}</td></tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'box' && (
            <ul className="space-y-2 text-xs text-neutral-700">
              {product.includedComponents.map((c, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FF8500]">0{i + 1}.</span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          )}

          {activeTab === 'downloads' && (
            <div className="space-y-4 text-xs">
              <ol className="list-decimal pl-5 space-y-1.5 text-neutral-700">
                {product.assemblySteps.map((step, i) => <li key={i}>{step}</li>)}
              </ol>
              <button type="button" onClick={handleDownloadManual} className="inline-flex items-center gap-2 rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer">
                <Download className="h-4 w-4" />
                Download {product.manualLabel}
              </button>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-4">
                {productReviews.length === 0 ? (
                  <p className="text-xs text-neutral-500">No reviews yet for this model.</p>
                ) : (
                  productReviews.map((r) => (
                    <div key={r.id} className="border-b border-neutral-200 pb-3 space-y-1">
                      <div className="flex text-[#FFC107]">
                        {Array.from({ length: r.rating }).map((_, idx) => <Star key={idx} className="h-3.5 w-3.5 fill-current" />)}
                      </div>
                      <div className="text-xs font-extrabold">{r.title}</div>
                      <p className="text-xs text-neutral-600">{r.comment}</p>
                      <div className="text-[11px] text-neutral-500">{r.authorName} · {r.companyOrRole}</div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleReviewSubmit} className="lg:col-span-5 rounded-xl bg-[#F5F6F8] p-4 space-y-2.5 text-xs">
                <h4 className="font-extrabold text-[#101419]">Write a Review</h4>
                <input required value={revName} onChange={(e) => setRevName(e.target.value)} placeholder="Your Name" className="w-full rounded border border-neutral-300 bg-white px-3 py-2" />
                <input value={revCompany} onChange={(e) => setRevCompany(e.target.value)} placeholder="Company / Role" className="w-full rounded border border-neutral-300 bg-white px-3 py-2" />
                <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))} className="w-full rounded border border-neutral-300 bg-white px-3 py-2">
                  <option value={5}>5 Stars</option>
                  <option value={4}>4 Stars</option>
                  <option value={3}>3 Stars</option>
                  <option value={2}>2 Stars</option>
                  <option value={1}>1 Star</option>
                </select>
                <input required value={revTitle} onChange={(e) => setRevTitle(e.target.value)} placeholder="Review Headline" className="w-full rounded border border-neutral-300 bg-white px-3 py-2" />
                <textarea required rows={3} value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Your feedback..." className="w-full rounded border border-neutral-300 bg-white px-3 py-2" />
                <button type="submit" className="w-full rounded-lg bg-[#FFC107] py-2 font-extrabold text-[#101419] cursor-pointer">
                  Submit Review
                </button>
                {revMsg && <p className="font-semibold text-[#101419]">{revMsg}</p>}
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 lg:px-8 py-10">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
              <h2 className="text-xl font-extrabold text-[#101419]">Related Products</h2>
            </div>
            <button type="button" onClick={() => onNavigate({ name: 'catalog' })} className="text-xs font-extrabold text-[#101419] hover:text-[#FF8500] cursor-pointer">
              View All →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedProducts.map((rp) => (
              <ProductCard
                key={rp.id}
                product={rp}
                brand={brandMap.get(rp.brandId)}
                category={catMap.get(rp.categoryId)}
                isWishlisted={false}
                isCompared={compareIds.includes(rp.id)}
                onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>
      )}

      {/* Fullscreen Lightbox */}
      {fullscreenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6">
          <button
            type="button"
            onClick={() => setFullscreenOpen(false)}
            className="absolute top-5 right-5 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-6 w-6" />
          </button>
          <img src={currentImg} alt={product.name} referrerPolicy="no-referrer" className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
}
