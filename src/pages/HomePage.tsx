import { useState } from 'react';
import {
  ArrowRight,
  FileText,
  Headphones,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import type { Banner, Brand, Category, Product, Review, ViewRoute } from '../types.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface HomePageProps {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  banners: Banner[];
  reviews: Review[];
  wishlistIds: number[];
  compareIds: number[];
  recentlyViewedIds: number[];
  onNavigate: (route: ViewRoute) => void;
  onAddToCart: (product: Product, variantId?: string, qty?: number) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
}

export function HomePage({
  categories,
  brands,
  products,
  banners,
  reviews,
  wishlistIds,
  compareIds,
  recentlyViewedIds,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: HomePageProps) {
  const [heroSlide, setHeroSlide] = useState(0);
  const [activeTab, setActiveTab] = useState<'featured' | 'new' | 'deals'>('featured');

  const heroBanner = banners.find((b) => b.slot === 'hero');
  const promo1 = banners.find((b) => b.slot === 'promo_1');
  const promo2 = banners.find((b) => b.slot === 'promo_2');
  const bulkBanner = banners.find((b) => b.slot === 'bulk_banner');

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const heroSlides = [
    {
      headlineMain: 'Construction & Industrial Machinery,',
      headlineAccent: 'All in One Place',
      sub: 'Power Tools | Material Handling | Construction Machines | Rigging Hardware',
      image: heroBanner?.imageUrl || '/src/assets/images/hero_construction_machinery_1797526952502.jpg',
      target: 'catalog',
      cta: heroBanner?.ctaLabel || 'Shop Now',
    },
    {
      headlineMain: 'Warehouse & Pallet Handling,',
      headlineAccent: 'Built for Heavy Shifts',
      sub: 'Hydraulic Pallet Trucks | Manual Stackers | Scissor Lift Tables | Platform Trolleys',
      image: promo1?.imageUrl || '/src/assets/images/cat_material_handling_1797526952712.jpg',
      target: 'category:material-handling',
      cta: 'Explore Material Handling',
    },
    {
      headlineMain: 'Electric Chain Hoists &',
      headlineAccent: 'Certified Rigging',
      sub: 'G80 Alloy Chain Hoists | Wire Rope Winches | EN 1492-1 Polyester Slings',
      image: promo2?.imageUrl || '/src/assets/images/cat_winches_hoists_1797526952417.jpg',
      target: 'category:winches-and-hoists',
      cta: 'Shop Winches & Hoists',
    },
  ];

  const currentSlide = heroSlides[heroSlide] || heroSlides[0];
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 4);
  const tabbedProducts =
    activeTab === 'featured'
      ? products.filter((p) => p.isFeatured).slice(0, 4)
      : activeTab === 'new'
        ? products.filter((p) => p.isNewArrival).slice(0, 4)
        : products.filter((p) => p.isDeal).slice(0, 4);

  const recentProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 4);

  const handleTarget = (target: string) => {
    if (target.startsWith('category:')) {
      onNavigate({ name: 'catalog', categorySlug: target.replace('category:', '') });
    } else if (target === 'bulk-orders') {
      onNavigate({ name: 'bulk-orders' });
    } else {
      onNavigate({ name: 'catalog' });
    }
  };

  return (
    <div className="bg-white">
      {/* Diagonal Dark & Yellow Industrial Hero Banner matching Screenshot */}
      <section className="relative bg-[#101419] text-white overflow-hidden">
        <div className="relative mx-auto max-w-[1440px] min-h-[380px] lg:min-h-[430px] flex items-center">
          {/* Right Machinery Backdrop */}
          <div className="absolute inset-0 lg:left-[38%]">
            <img
              src={currentSlide.image}
              alt={currentSlide.headlineMain}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#101419] via-[#101419]/65 to-transparent lg:via-[#101419]/20" />
          </div>

          {/* Left Diagonal Dark Panel with Yellow Angled Edge */}
          <div
            className="hidden lg:block absolute inset-y-0 left-0 w-[62%] bg-[#FFC107]"
            style={{ clipPath: 'polygon(0 0, 93% 0, 77% 100%, 0% 100%)' }}
          />
          <div
            className="hidden lg:block absolute inset-y-0 left-0 w-[61%] bg-[#171C24]"
            style={{ clipPath: 'polygon(0 0, 92.5% 0, 76.5% 100%, 0% 100%)' }}
          />

          {/* Hero Content */}
          <div className="relative z-10 w-full lg:w-[56%] px-6 lg:px-12 py-12 space-y-5">
            <div className="flex items-stretch gap-4">
              <div className="w-1.5 rounded-full bg-[#FFC107] shrink-0" />
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.15] tracking-tight text-white [text-wrap:balance]">
                {currentSlide.headlineMain}{' '}
                <span className="text-[#FFC107]">{currentSlide.headlineAccent}</span>
              </h1>
            </div>

            <p className="text-xs sm:text-sm font-medium text-neutral-300 pl-5">{currentSlide.sub}</p>

            {/* 4 Trust Badges Row */}
            <div className="pl-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-neutral-200 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#FFC107]" /> Quality Assured
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-[#FFC107]" /> PAN India Delivery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#FFC107]" /> GST Invoice
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Headphones className="h-4 w-4 text-[#FFC107]" /> Expert Support
              </span>
            </div>

            <div className="pl-5 pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleTarget(currentSlide.target)}
                className="inline-flex items-center gap-2 rounded-full bg-[#FFC107] px-7 py-3 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] transition-colors cursor-pointer"
              >
                <span>{currentSlide.cta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'bulk-orders' })}
                className="inline-flex items-center gap-2 rounded-full border border-neutral-500 bg-black/30 px-5 py-3 text-xs font-bold text-white hover:border-[#FFC107] hover:text-[#FFC107] cursor-pointer"
              >
                Request Bulk Quote
              </button>
            </div>
          </div>

          {/* Slide Dots */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
            {heroSlides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setHeroSlide(idx)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  heroSlide === idx ? 'w-6 bg-[#FFC107]' : 'w-2.5 bg-white/60 hover:bg-white'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Shop by Category Strip matching Reference Screenshot */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 py-10">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#101419]">Shop by Category</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'categories' })}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#101419] hover:text-[#FF8500] cursor-pointer whitespace-nowrap"
          >
            <span>View All Categories</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate({ name: 'catalog', categorySlug: cat.slug })}
              className="group rounded-xl border border-neutral-200 border-b-4 border-b-[#FFC107] bg-white p-3.5 text-center shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F5F6F8]">
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div className="mt-3 text-xs sm:text-sm font-extrabold text-[#101419] leading-snug">
                {cat.name}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Best Selling Products */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 pb-12">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#101419]">Best Selling Products</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'catalog' })}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#101419] hover:text-[#FF8500] cursor-pointer whitespace-nowrap"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {bestSellers.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              brand={brandMap.get(product.brandId)}
              category={catMap.get(product.categoryId)}
              isWishlisted={wishlistIds.includes(product.id)}
              isCompared={compareIds.includes(product.id)}
              onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
              onAddToCart={onAddToCart}
              onToggleWishlist={onToggleWishlist}
              onToggleCompare={onToggleCompare}
            />
          ))}
        </div>
      </section>

      {/* Dual Editable Promotional Banners */}
      {(promo1 || promo2) && (
        <section className="mx-auto max-w-[1440px] px-4 lg:px-8 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[promo1, promo2]
              .filter((b): b is Banner => Boolean(b))
              .map((banner, idx) => (
                <div
                  key={banner.id}
                  className="relative rounded-xl overflow-hidden bg-[#101419] text-white min-h-[210px] grid grid-cols-12"
                >
                  <div className="col-span-7 p-6 flex flex-col justify-between z-10">
                    <div>
                      <div className="text-[11px] font-bold text-[#FFC107]">
                        {idx === 0 ? 'WAREHOUSE FLEET' : 'SAFETY & LIFTING'}
                      </div>
                      <h3 className="mt-1.5 text-lg font-extrabold leading-snug">{banner.title}</h3>
                      <p className="mt-1.5 text-xs text-neutral-300">{banner.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTarget(banner.ctaTarget)}
                      className="mt-4 w-fit inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
                    >
                      <span>{banner.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="col-span-5 relative">
                    <img
                      src={banner.imageUrl}
                      alt={banner.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#101419] to-transparent" />
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Featured Products / New Arrivals / Deals & Offers */}
      <section className="bg-[#F5F6F8] py-12 border-y border-neutral-200">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#101419]">
                Featured, New Arrivals &amp; Deals
              </h2>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg bg-white p-1 border border-neutral-200 w-fit">
              {(
                [
                  { id: 'featured', label: 'Featured' },
                  { id: 'new', label: 'New Arrivals' },
                  { id: 'deals', label: 'Deals & Offers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id ? 'bg-[#FFC107] text-[#101419]' : 'text-neutral-600 hover:text-[#101419]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {tabbedProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                brand={brandMap.get(product.brandId)}
                category={catMap.get(product.categoryId)}
                isWishlisted={wishlistIds.includes(product.id)}
                isCompared={compareIds.includes(product.id)}
                onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Bulk Order & Request Quotation Banner */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 py-12">
        <div className="rounded-2xl bg-[#101419] text-white p-8 lg:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 border-l-4 border-[#FFC107]">
          <div className="max-w-2xl">
            <div className="text-xs font-bold text-[#FFC107]">B2B &amp; CONTRACTOR PROCUREMENT</div>
            <h2 className="mt-1.5 text-2xl font-extrabold">
              {bulkBanner?.title || 'Bulk Order & Formal GST Quotation Desk'}
            </h2>
            <p className="mt-2 text-sm text-neutral-300">
              {bulkBanner?.subtitle ||
                'Submit your project bill of quantities, upload PO references, and receive custom freight-inclusive proforma quotations.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'bulk-orders' })}
              className="rounded-lg bg-[#FFC107] px-6 py-3 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
            >
              {bulkBanner?.ctaLabel || 'Request Bulk Quote'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'track-order' })}
              className="rounded-lg border border-neutral-600 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 cursor-pointer"
            >
              Track Shipment
            </button>
          </div>
        </div>
      </section>

      {/* Shop by Brand */}
      <section className="mx-auto max-w-[1440px] px-4 lg:px-8 pb-12">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
            <h2 className="text-xl font-extrabold text-[#101419]">Shop by Brand</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'brands' })}
            className="text-xs font-extrabold text-[#101419] hover:text-[#FF8500] cursor-pointer"
          >
            All Brands →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {brands.map((brand) => (
            <button
              key={brand.id}
              type="button"
              onClick={() => onNavigate({ name: 'catalog', brandSlug: brand.slug })}
              className="rounded-xl border border-neutral-200 bg-white p-4 text-left hover:border-[#FFC107] hover:shadow-sm transition-all cursor-pointer"
            >
              <div className="text-sm font-extrabold text-[#101419]">{brand.name}</div>
              <div className="text-[11px] text-neutral-500 mt-0.5">{brand.country}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Recently Viewed */}
      {recentProducts.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 lg:px-8 pb-12">
          <div className="flex items-center gap-3 mb-5">
            <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
            <h2 className="text-xl font-extrabold text-[#101419]">Recently Viewed Products</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                brand={brandMap.get(product.brandId)}
                category={catMap.get(product.categoryId)}
                isWishlisted={wishlistIds.includes(product.id)}
                isCompared={compareIds.includes(product.id)}
                onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>
      )}

      {/* Sample Customer Reviews */}
      {reviews.length > 0 && (
        <section className="border-t border-neutral-200 bg-[#F5F6F8] py-10">
          <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
            <div className="flex items-center gap-3 mb-5">
              <span className="h-6 w-1.5 rounded-full bg-[#FFC107]" />
              <div>
                <h2 className="text-xl font-extrabold text-[#101419]">
                  Customer Reviews (Sample Demonstration Data)
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {reviews.slice(0, 3).map((rev) => (
                <div key={rev.id} className="rounded-xl border border-neutral-200 bg-white p-5 space-y-2.5">
                  <div className="flex items-center gap-1 text-[#FFC107]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <h3 className="text-sm font-extrabold text-[#101419]">{rev.title}</h3>
                  <p className="text-xs text-neutral-600 leading-relaxed">{rev.comment}</p>
                  <div className="border-t border-neutral-100 pt-2.5 text-xs">
                    <div className="font-bold text-[#101419]">{rev.authorName}</div>
                    <div className="text-neutral-500">{rev.companyOrRole}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
