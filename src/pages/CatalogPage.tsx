import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  GitCompareArrows,
  Home,
  LayoutGrid,
  List,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Brand, Category, Product, ViewRoute } from '../types.ts';
import { formatINR } from '../utils/format.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface CatalogPageProps {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  initialCategorySlug?: string;
  initialSubcategorySlug?: string;
  initialBrandSlug?: string;
  initialDealOnly?: boolean;
  initialSearchQuery?: string;
  wishlistIds: number[];
  compareIds: number[];
  onNavigate: (route: ViewRoute) => void;
  onAddToCart: (product: Product, variantId?: string, qty?: number) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
  onClearCompare: () => void;
}

export function CatalogPage({
  categories,
  brands,
  products,
  initialCategorySlug,
  initialSubcategorySlug,
  initialBrandSlug,
  initialDealOnly,
  initialSearchQuery,
  wishlistIds,
  compareIds,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onClearCompare,
}: CatalogPageProps) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategorySlug || '');
  const [selectedSubcategory, setSelectedSubcategory] = useState(initialSubcategorySlug || '');
  const [selectedBrands, setSelectedBrands] = useState<string[]>(initialBrandSlug ? [initialBrandSlug] : []);
  const [dealOnly, setDealOnly] = useState(Boolean(initialDealOnly));
  const [availability, setAvailability] = useState<'all' | 'in' | 'out'>('all');
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(80000);
  const [selectedCapacities, setSelectedCapacities] = useState<string[]>([]);
  const [motorFilter, setMotorFilter] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'newest'>('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [compareOpen, setCompareOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const pageSize = 8;
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);

  const capacityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.capacitySpec) counts.set(p.capacitySpec, (counts.get(p.capacitySpec) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [products]);

  const motorOptions = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.motorPowerSpec).filter(Boolean)));
  }, [products]);

  const filtered = useMemo(() => {
    const q = (initialSearchQuery || '').trim().toLowerCase();
    return products
      .filter((p) => {
        if (selectedCategory) {
          const cat = catMap.get(p.categoryId);
          if (!cat || cat.slug !== selectedCategory) return false;
        }
        if (selectedSubcategory && p.subcategorySlug !== selectedSubcategory) return false;
        if (selectedBrands.length > 0) {
          const br = brandMap.get(p.brandId);
          if (!br || !selectedBrands.includes(br.slug)) return false;
        }
        if (dealOnly && !p.isDeal) return false;
        if (availability === 'in' && p.stockAvailable <= 0) return false;
        if (availability === 'out' && p.stockAvailable > 0) return false;
        if (p.sellingPriceInr < minPrice || p.sellingPriceInr > maxPrice) return false;
        if (selectedCapacities.length > 0 && !selectedCapacities.includes(p.capacitySpec)) return false;
        if (motorFilter && p.motorPowerSpec !== motorFilter) return false;
        if (q) {
          const text = `${p.name} ${p.sku} ${p.modelNumber} ${p.shortDescription}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.sellingPriceInr - b.sellingPriceInr;
        if (sortBy === 'price_desc') return b.sellingPriceInr - a.sellingPriceInr;
        if (sortBy === 'newest') return Number(b.isNewArrival) - Number(a.isNewArrival) || b.id - a.id;
        return Number(b.isBestSeller) - Number(a.isBestSeller) || a.id - b.id;
      });
  }, [
    products,
    selectedCategory,
    selectedSubcategory,
    selectedBrands,
    dealOnly,
    availability,
    minPrice,
    maxPrice,
    selectedCapacities,
    motorFilter,
    initialSearchQuery,
    sortBy,
    catMap,
    brandMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
  const compareProducts = products.filter((p) => compareIds.includes(p.id));

  const toggleBrand = (slug: string) => {
    setSelectedBrands((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
    setPage(1);
  };

  const toggleCapacity = (cap: string) => {
    setSelectedCapacities((prev) => (prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]));
    setPage(1);
  };

  const resetFilters = () => {
    setSelectedCategory('');
    setSelectedSubcategory('');
    setSelectedBrands([]);
    setDealOnly(false);
    setAvailability('all');
    setMinPrice(0);
    setMaxPrice(80000);
    setSelectedCapacities([]);
    setMotorFilter('');
    setPage(1);
    onNavigate({ name: 'catalog' });
  };

  const FiltersPanel = (
    <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden text-xs">
      {/* Yellow Filter Header Bar matching Screenshot 2 */}
      <div className="flex items-center justify-between bg-[#FFC107] px-4 py-3 text-[#101419]">
        <div className="flex items-center gap-2 font-extrabold text-sm">
          <SlidersHorizontal className="h-4 w-4" />
          <span>Filter Products</span>
        </div>
        <button type="button" onClick={resetFilters} className="text-[11px] font-extrabold underline cursor-pointer">
          Reset
        </button>
      </div>

      <div className="divide-y divide-neutral-200 p-4 space-y-4">
        {/* Category & Subcategory */}
        <div>
          <div className="flex items-center justify-between font-extrabold text-[#101419] mb-2.5">
            <span>Category</span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
          </div>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
              <input
                type="radio"
                name="cat"
                checked={!selectedCategory}
                onChange={() => {
                  setSelectedCategory('');
                  setSelectedSubcategory('');
                  setPage(1);
                }}
                className="accent-[#101419]"
              />
              <span>All Categories ({products.length})</span>
            </label>
            {categories.map((cat) => {
              const catCount = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <div key={cat.id}>
                  <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                    <input
                      type="radio"
                      name="cat"
                      checked={selectedCategory === cat.slug}
                      onChange={() => {
                        setSelectedCategory(cat.slug);
                        setSelectedSubcategory('');
                        setPage(1);
                      }}
                      className="accent-[#101419]"
                    />
                    <span className={selectedCategory === cat.slug ? 'font-bold text-[#101419]' : ''}>
                      {cat.name} ({catCount})
                    </span>
                  </label>
                  {selectedCategory === cat.slug && (
                    <div className="ml-5 mt-1 space-y-1 border-l border-neutral-200 pl-2.5">
                      {cat.subcategories.map((sub) => (
                        <button
                          key={sub.slug}
                          type="button"
                          onClick={() => {
                            setSelectedSubcategory(sub.slug === selectedSubcategory ? '' : sub.slug);
                            setPage(1);
                          }}
                          className={`block w-full text-left py-0.5 cursor-pointer ${
                            selectedSubcategory === sub.slug ? 'font-extrabold text-[#FF8500]' : 'text-neutral-600'
                          }`}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Price Range */}
        <div className="pt-4">
          <div className="flex items-center justify-between font-extrabold text-[#101419] mb-2.5">
            <span>Price Range</span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
          </div>
          <input
            type="range"
            min={2000}
            max={80000}
            step={1000}
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(Number(e.target.value));
              setPage(1);
            }}
            className="w-full accent-[#FFC107] cursor-pointer"
          />
          <div className="mt-2 flex items-center gap-2 font-mono">
            <input
              type="number"
              value={minPrice}
              onChange={(e) => setMinPrice(Number(e.target.value) || 0)}
              placeholder="₹ Min"
              className="w-1/2 rounded border border-neutral-300 px-2 py-1.5 text-xs"
            />
            <span className="text-neutral-400">–</span>
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value) || 80000)}
              placeholder="₹ Max"
              className="w-1/2 rounded border border-neutral-300 px-2 py-1.5 text-xs"
            />
          </div>
        </div>

        {/* Capacity / Output */}
        <div className="pt-4">
          <div className="font-extrabold text-[#101419] mb-2">Capacity / Spec</div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {capacityOptions.slice(0, 8).map(([cap, cnt]) => (
              <label key={cap} className="flex items-center gap-2 cursor-pointer text-neutral-700">
                <input
                  type="checkbox"
                  checked={selectedCapacities.includes(cap)}
                  onChange={() => toggleCapacity(cap)}
                  className="accent-[#101419]"
                />
                <span>
                  {cap} ({cnt})
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Brand */}
        <div className="pt-4">
          <div className="font-extrabold text-[#101419] mb-2">Brand</div>
          <div className="space-y-1.5">
            {brands.map((b) => (
              <label key={b.id} className="flex items-center gap-2 cursor-pointer text-neutral-700">
                <input
                  type="checkbox"
                  checked={selectedBrands.includes(b.slug)}
                  onChange={() => toggleBrand(b.slug)}
                  className="accent-[#101419]"
                />
                <span>{b.name}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Motor Power */}
        <div className="pt-4">
          <div className="font-extrabold text-[#101419] mb-2">Motor Power / Drive</div>
          <select
            value={motorFilter}
            onChange={(e) => {
              setMotorFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">All Motor Ratings</option>
            {motorOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Availability */}
        <div className="pt-4 space-y-1.5">
          <div className="font-extrabold text-[#101419] mb-1">Availability</div>
          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
            <input
              type="checkbox"
              checked={availability === 'in'}
              onChange={(e) => setAvailability(e.target.checked ? 'in' : 'all')}
              className="accent-[#101419]"
            />
            <span>In Stock ({products.filter((p) => p.stockAvailable > 0).length})</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
            <input
              type="checkbox"
              checked={dealOnly}
              onChange={(e) => setDealOnly(e.target.checked)}
              className="accent-[#101419]"
            />
            <span>Deals &amp; Offers Only</span>
          </label>
        </div>
      </div>
    </div>
  );

  const bannerImage = activeCategoryObj?.imageUrl || '/src/assets/images/hero_construction_machinery_1797526952502.jpg';

  return (
    <div className="bg-white min-h-screen">
      {/* Category Diagonal Hero Banner matching Screenshots 2 & 5 */}
      <section className="relative bg-[#101419] text-white overflow-hidden">
        <div className="relative mx-auto max-w-[1440px] min-h-[155px] flex items-center">
          <div className="absolute inset-0 lg:left-[45%]">
            <img src={bannerImage} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#101419] via-[#101419]/60 to-transparent" />
          </div>
          <div
            className="hidden lg:block absolute inset-y-0 left-0 w-[62%] bg-[#FFC107]"
            style={{ clipPath: 'polygon(0 0, 94% 0, 84% 100%, 0% 100%)' }}
          />
          <div
            className="hidden lg:block absolute inset-y-0 left-0 w-[61%] bg-[#171C24]"
            style={{ clipPath: 'polygon(0 0, 93.5% 0, 83.5% 100%, 0% 100%)' }}
          />

          <div className="relative z-10 px-6 lg:px-10 py-6 max-w-2xl">
            <div className="flex items-stretch gap-3">
              <span className="w-1.5 rounded-full bg-[#FFC107] shrink-0" />
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold">
                  {activeCategoryObj ? (
                    <>
                      {activeCategoryObj.name.split(' ')[0]}{' '}
                      <span className="text-[#FFC107]">{activeCategoryObj.name.split(' ').slice(1).join(' ')}</span>
                    </>
                  ) : dealOnly ? (
                    <>
                      Deals &amp; <span className="text-[#FFC107]">Industrial Offers</span>
                    </>
                  ) : (
                    <>
                      All <span className="text-[#FFC107]">Industrial Equipment</span>
                    </>
                  )}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-neutral-300">
                  {activeCategoryObj?.bannerSubtitle ||
                    (initialSearchQuery
                      ? `Search results matching "${initialSearchQuery}".`
                      : 'Reliable and heavy-duty machines for construction, warehousing, and plant operations.')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Subcategory Card Strip (Screenshot 5) */}
      {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
        <div className="border-b border-neutral-200 bg-[#F5F6F8]">
          <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-4 flex items-center gap-3 overflow-x-auto">
            {activeCategoryObj.subcategories.slice(0, 6).map((sub) => {
              const active = selectedSubcategory === sub.slug;
              return (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSubcategory(active ? '' : sub.slug);
                    setPage(1);
                  }}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#FFC107] bg-[#FFC107] text-[#101419]'
                      : 'border-neutral-200 bg-white text-[#101419] hover:border-[#101419]'
                  }`}
                >
                  <img
                    src={sub.imageUrl || activeCategoryObj.imageUrl}
                    alt={sub.name}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded object-cover shrink-0 bg-white"
                  />
                  <span>{sub.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onNavigate({ name: 'categories' })}
              className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs font-extrabold text-[#101419] hover:border-[#FFC107] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All (36+)</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFC107]">
                <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Breadcrumb Bar */}
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 pt-5">
        <nav className="flex items-center gap-1.5 text-xs text-neutral-600">
          <button type="button" onClick={() => onNavigate({ name: 'home' })} className="inline-flex items-center gap-1 hover:text-[#101419] cursor-pointer">
            <Home className="h-3.5 w-3.5" />
            Home
          </button>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-bold text-[#101419]">
            {activeCategoryObj ? activeCategoryObj.name : dealOnly ? 'Deals & Offers' : 'All Machinery'}
          </span>
          {selectedSubcategory && (
            <>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-bold text-[#FF8500] capitalize">{selectedSubcategory.replace(/-/g, ' ')}</span>
            </>
          )}
        </nav>
      </div>

      {/* Main Content Grid */}
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-7">
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-32">{FiltersPanel}</div>
        </aside>

        <div className="lg:col-span-9">
          {/* Heading + Sort + Yellow View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-xl font-extrabold text-[#101419]">
                {selectedSubcategory
                  ? selectedSubcategory.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
                  : activeCategoryObj?.name || 'All Equipment'}
              </h2>
              <span className="text-xs font-semibold text-neutral-500">({filtered.length} Products)</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-[#101419]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
              </button>

              <div className="flex items-center gap-2 text-xs">
                <span className="hidden sm:inline text-neutral-500 font-semibold">Sort By:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-[#101419]"
                >
                  <option value="popular">Popularity</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="newest">Newest Arrivals</option>
                </select>
              </div>

              <div className="flex items-center rounded-lg border border-neutral-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-2 cursor-pointer ${viewMode === 'grid' ? 'bg-[#FFC107] text-[#101419]' : 'text-neutral-500'}`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-2 cursor-pointer ${viewMode === 'list' ? 'bg-[#FFC107] text-[#101419]' : 'text-neutral-500'}`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {paged.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-[#F5F6F8] p-12 text-center">
              <p className="text-base font-bold text-[#101419]">No equipment matches your filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg bg-[#FFC107] px-5 py-2 text-xs font-extrabold text-[#101419] cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4' : 'space-y-4'}>
              {paged.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  brand={brandMap.get(product.brandId)}
                  category={catMap.get(product.categoryId)}
                  layout={viewMode}
                  isWishlisted={wishlistIds.includes(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                  onAddToCart={onAddToCart}
                  onToggleWishlist={onToggleWishlist}
                  onToggleCompare={onToggleCompare}
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pNum = idx + 1;
                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setPage(pNum)}
                    className={`h-9 w-9 rounded-lg font-mono text-xs font-extrabold cursor-pointer ${
                      page === pNum
                        ? 'bg-[#FFC107] text-[#101419]'
                        : 'border border-neutral-300 bg-white text-[#101419] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    {pNum}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end lg:hidden">
          <div className="w-80 max-w-full bg-white h-full p-4 overflow-y-auto">
            <div className="flex justify-between items-center mb-3">
              <span className="font-extrabold text-sm">Filter Catalog</span>
              <button type="button" onClick={() => setMobileFiltersOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {FiltersPanel}
          </div>
        </div>
      )}

      {/* Compare Bar & Modal */}
      {compareProducts.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 rounded-xl bg-[#101419] text-white p-3.5 shadow-xl border border-neutral-700 flex items-center gap-4">
          <div className="text-xs">
            <span className="font-extrabold text-[#FFC107]">{compareProducts.length}</span> selected to compare
          </div>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-3 py-1.5 text-xs font-extrabold text-[#101419] cursor-pointer"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            Compare Specs
          </button>
          <button type="button" onClick={onClearCompare} className="text-xs text-neutral-400 hover:text-white cursor-pointer">
            Clear
          </button>
        </div>
      )}

      {compareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto">
          <div className="w-full max-w-5xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3 mb-4">
              <h3 className="text-lg font-extrabold text-[#101419]">Technical Comparison</h3>
              <button type="button" onClick={() => setCompareOpen(false)} className="p-1.5 rounded hover:bg-neutral-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-[#F5F6F8]">
                    <th className="p-3 text-left font-bold">Specification</th>
                    {compareProducts.map((p) => (
                      <th key={p.id} className="p-3 text-left font-bold min-w-[180px]">{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  <tr>
                    <td className="p-3 font-semibold text-neutral-500">SKU / Model</td>
                    {compareProducts.map((p) => <td key={p.id} className="p-3 font-mono">{p.sku} · {p.modelNumber}</td>)}
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-neutral-500">Price</td>
                    {compareProducts.map((p) => <td key={p.id} className="p-3 font-mono font-bold">{formatINR(p.sellingPriceInr)}</td>)}
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-neutral-500">Capacity</td>
                    {compareProducts.map((p) => <td key={p.id}>{p.capacitySpec || '—'}</td>)}
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-neutral-500">Motor Power</td>
                    {compareProducts.map((p) => <td key={p.id}>{p.motorPowerSpec || '—'}</td>)}
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-neutral-500">Weight</td>
                    {compareProducts.map((p) => <td key={p.id} className="font-mono">{p.weightKg} kg</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
