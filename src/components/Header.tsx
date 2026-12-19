import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Headphones,
  LayoutDashboard,
  Menu,
  Phone,
  Search,
  ShoppingCart,
  Truck,
  User,
  X,
} from 'lucide-react';
import type { Category, Product, SiteSettings, UserProfile, ViewRoute } from '../types.ts';
import { formatINR } from '../utils/format.ts';
import { MachinzoLogo } from './MachinzoLogo.tsx';

interface HeaderProps {
  categories: Category[];
  cartCount: number;
  wishlistCount: number;
  user: UserProfile | null;
  isAdmin: boolean;
  settings: SiteSettings;
  activeCategorySlug?: string;
  onNavigate: (route: ViewRoute) => void;
  onOpenCartDrawer: () => void;
  onSignIn: () => void;
}

export function Header({
  categories,
  cartCount,
  user,
  isAdmin,
  settings,
  activeCategorySlug,
  onNavigate,
  onOpenCartDrawer,
  onSignIn,
}: HeaderProps) {
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeCatSlug, setActiveCatSlug] = useState<string>(categories[0]?.slug || 'power-tools');
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<
    Array<Pick<Product, 'id' | 'name' | 'slug' | 'sku' | 'modelNumber' | 'sellingPriceInr' | 'images'>>
  >([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.slug === activeCatSlug)) {
      setActiveCatSlug(categories[0].slug);
    }
  }, [categories, activeCatSlug]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as { results: typeof suggestions };
          setSuggestions(data.results || []);
          setShowSuggest(true);
        }
      } catch {
        // silent
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggest(false);
    onNavigate({ name: 'catalog', searchQuery: searchTerm.trim() });
  };

  const activeCategory = categories.find((c) => c.slug === activeCatSlug) || categories[0];

  const topNavCategories = [
    { label: 'Power Tools', slug: 'power-tools' },
    { label: 'Material Handling', slug: 'material-handling' },
    { label: 'Construction Machinery', slug: 'construction-machinery' },
    { label: 'Rigging Hardware', slug: 'rigging-hardware' },
    { label: 'Winches & Hoists', slug: 'winches-and-hoists' },
    { label: 'Spare Parts', slug: 'additional-categories', sub: 'spare-parts' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white shadow-xs">
      {/* Main White Utility Header */}
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
        <div className="flex h-16 lg:h-[76px] items-center justify-between gap-4 lg:gap-8">
          {/* Brand + Mobile Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden rounded-lg p-2 text-[#101419] hover:bg-[#F5F6F8] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className="flex items-center p-0 cursor-pointer focus:outline-none rounded"
            >
              <MachinzoLogo variant="light" />
            </button>
          </div>

          {/* Search Bar with Yellow Button */}
          <div ref={searchRef} className="relative hidden md:block flex-1 max-w-2xl">
            <form onSubmit={handleSearchSubmit} className="flex items-center">
              <input
                type="text"
                value={searchTerm}
                onFocus={() => suggestions.length > 0 && setShowSuggest(true)}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search for Machinery, Tools & Equipment..."
                className="w-full rounded-l-lg border border-r-0 border-neutral-300 bg-white py-2.5 pl-4 pr-4 text-sm text-[#101419] placeholder:text-neutral-400 focus:border-[#101419] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Search products"
                className="inline-flex items-center justify-center rounded-r-lg border border-[#FFC107] bg-[#FFC107] px-4 py-2.5 text-[#101419] hover:bg-[#E5AC00] transition-colors cursor-pointer shrink-0"
              >
                <Search className="h-4 w-4 stroke-[2.5]" />
              </button>
            </form>

            {showSuggest && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-xl border border-neutral-200 bg-white shadow-xl overflow-hidden">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowSuggest(false);
                      onNavigate({ name: 'product', slug: item.slug });
                    }}
                    className="flex w-full items-center justify-between gap-3 border-b border-neutral-100 px-4 py-2.5 text-left hover:bg-[#F5F6F8] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#101419]">{item.name}</div>
                      <div className="font-mono text-xs text-neutral-500">
                        {item.sku} · {item.modelNumber}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#101419] shrink-0">
                      {formatINR(item.sellingPriceInr)}
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="w-full bg-[#F5F6F8] px-4 py-2 text-xs font-bold text-[#101419] hover:bg-neutral-200 cursor-pointer"
                >
                  View all results for &ldquo;{searchTerm}&rdquo;
                </button>
              </div>
            )}
          </div>

          {/* Right Utility Actions (Phone, Help & Support, Sign In / My Account, Cart) */}
          <div className="flex items-center gap-3 lg:gap-5 shrink-0">
            <a
              href={`tel:${settings.supportPhone.replace(/\s+/g, '')}`}
              className="hidden xl:flex items-center gap-2 border-r border-neutral-200 pr-5 text-left hover:opacity-80"
            >
              <Phone className="h-4 w-4 text-[#101419] shrink-0" />
              <div className="leading-tight">
                <div className="font-mono text-xs font-extrabold text-[#101419]">{settings.supportPhone}</div>
                <div className="text-[10px] text-neutral-500">Mon – Sat, 9 AM – 7 PM</div>
              </div>
            </a>

            <button
              type="button"
              onClick={() => onNavigate({ name: 'support' })}
              className="hidden sm:flex flex-col items-center justify-center text-[#101419] hover:text-[#FF8500] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Headphones className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">Help &amp; Support</span>
            </button>

            <button
              type="button"
              onClick={() => (user ? onNavigate({ name: 'account' }) : onSignIn())}
              className="inline-flex items-center gap-2 text-left text-[#101419] hover:text-[#FF8500] cursor-pointer whitespace-nowrap shrink-0 border-l border-neutral-200 pl-3 lg:pl-4"
            >
              <User className="h-5 w-5 shrink-0" />
              <div className="hidden sm:block leading-tight">
                <div className="text-[11px] text-neutral-500">{user ? 'Welcome' : 'Sign In'}</div>
                <div className="text-xs font-bold flex items-center gap-0.5">
                  <span>
                    {user
                      ? user.fullName.split(' ')[0] ||
                        (user.phone ? user.phone.replace(/^\+91/, '') : 'My Account')
                      : 'My Account'}
                  </span>
                  <ChevronDown className="h-3 w-3" />
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenCartDrawer}
              aria-label="Open shopping cart"
              className="relative inline-flex items-center justify-center p-2 text-[#101419] hover:text-[#FF8500] cursor-pointer shrink-0"
            >
              <ShoppingCart className="h-6 w-6" />
              <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FFC107] px-1 font-mono text-[11px] font-extrabold text-[#101419] tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Search Row */}
        <form onSubmit={handleSearchSubmit} className="pb-3 md:hidden flex items-center">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search for Machinery, Tools & Equipment..."
            className="w-full rounded-l-lg border border-r-0 border-neutral-300 bg-white py-2 pl-3 pr-3 text-sm text-[#101419] focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="rounded-r-lg bg-[#FFC107] px-4 py-2 text-[#101419] font-bold"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Black Navigation Bar with Yellow Rounded All Categories Button */}
      <div className="hidden lg:block bg-[#101419] text-white">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8 flex items-center justify-between h-12">
          <div className="flex items-center gap-4">
            <div ref={megaRef} className="relative flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMegaOpen(!megaOpen)}
                aria-label="Toggle mega menu"
                className="p-1 text-white hover:text-[#FFC107] cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setMegaOpen(!megaOpen)}
                className="inline-flex items-center gap-2 rounded-md bg-[#FFC107] px-4 py-1.5 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>All Categories</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`} />
              </button>

              {megaOpen && (
                <div className="absolute left-0 top-full z-50 mt-2 w-[880px] rounded-b-xl border border-neutral-200 bg-white text-[#101419] shadow-2xl grid grid-cols-12 overflow-hidden">
                  <div className="col-span-4 border-r border-neutral-200 bg-[#F5F6F8] py-2">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onMouseEnter={() => setActiveCatSlug(cat.slug)}
                        onClick={() => {
                          setMegaOpen(false);
                          onNavigate({ name: 'catalog', categorySlug: cat.slug });
                        }}
                        className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold transition-colors cursor-pointer ${
                          activeCatSlug === cat.slug
                            ? 'bg-white text-[#101419]'
                            : 'text-neutral-700 hover:bg-neutral-200/70'
                        }`}
                      >
                        <span>{cat.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                      </button>
                    ))}
                    <div className="px-3 pt-2 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMegaOpen(false);
                          onNavigate({ name: 'categories' });
                        }}
                        className="w-full rounded-lg bg-[#101419] py-2 text-center text-xs font-bold text-[#FFC107] hover:bg-neutral-800 cursor-pointer"
                      >
                        View All Categories
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMegaOpen(false);
                          onNavigate({ name: 'catalog', dealOnly: true });
                        }}
                        className="w-full rounded-lg border border-neutral-300 bg-white py-1.5 text-center text-xs font-bold text-[#101419] hover:bg-neutral-100 cursor-pointer"
                      >
                        Deals &amp; Offers
                      </button>
                    </div>
                  </div>

                  <div className="col-span-8 p-6 flex flex-col justify-between">
                    {activeCategory && (
                      <div>
                        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                          <div>
                            <h4 className="text-base font-extrabold text-[#101419]">{activeCategory.name}</h4>
                            <p className="text-xs text-neutral-500 mt-0.5">{activeCategory.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setMegaOpen(false);
                              onNavigate({ name: 'catalog', categorySlug: activeCategory.slug });
                            }}
                            className="text-xs font-bold text-[#FF8500] hover:underline whitespace-nowrap cursor-pointer"
                          >
                            Shop Category
                          </button>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
                          {activeCategory.subcategories.map((sub) => (
                            <button
                              key={sub.slug}
                              type="button"
                              onClick={() => {
                                setMegaOpen(false);
                                onNavigate({
                                  name: 'catalog',
                                  categorySlug: activeCategory.slug,
                                  subcategorySlug: sub.slug,
                                });
                              }}
                              className="text-left text-xs font-semibold text-neutral-700 hover:text-[#FF8500] py-1 cursor-pointer"
                            >
                              {sub.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="mt-6 rounded-lg bg-[#F5F6F8] p-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-700">
                        Need 5+ machines or formal GST quotation?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMegaOpen(false);
                          onNavigate({ name: 'bulk-orders' });
                        }}
                        className="text-xs font-bold text-[#101419] underline hover:text-[#FF8500] cursor-pointer"
                      >
                        Request Bulk Quote
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <nav className="flex items-center divide-x divide-neutral-700 text-xs font-semibold text-neutral-200">
              {topNavCategories.map((item) => {
                const isActive = activeCategorySlug === item.slug;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'catalog',
                        categorySlug: item.slug,
                        subcategorySlug: item.sub,
                      })
                    }
                    className={`px-4 py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer relative ${
                      isActive ? 'text-[#FFC107]' : 'hover:text-[#FFC107]'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span className="absolute left-4 right-4 -bottom-2 h-[3px] bg-[#FFC107] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'track-order' })}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-200 hover:text-[#FFC107] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Truck className="h-4 w-4 text-[#FFC107]" />
              <span>PAN India Delivery</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'admin' })}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#FFC107] hover:underline whitespace-nowrap shrink-0 cursor-pointer border-l border-neutral-700 pl-3"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>{isAdmin ? 'Admin Console' : 'Admin'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-neutral-200 bg-white px-4 py-4 space-y-3 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate({ name: 'catalog' });
              }}
              className="rounded-lg bg-[#FFC107] px-3 py-2.5 text-xs font-bold text-[#101419]"
            >
              Shop All Equipment
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate({ name: 'bulk-orders' });
              }}
              className="rounded-lg bg-[#101419] px-3 py-2.5 text-xs font-bold text-white"
            >
              Bulk Quote (B2B)
            </button>
          </div>
          <div className="space-y-1">
            {categories.map((cat) => (
              <div key={cat.id} className="border-b border-neutral-100 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate({ name: 'catalog', categorySlug: cat.slug });
                  }}
                  className="w-full text-left text-sm font-bold text-[#101419]"
                >
                  {cat.name}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold text-neutral-700">
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate({ name: 'track-order' }); }}>Track Order</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate({ name: 'brands' }); }}>Brands</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate({ name: 'support' }); }}>Support</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate({ name: 'admin' }); }} className="text-[#FF8500]">Admin Portal</button>
          </div>
        </div>
      )}
    </header>
  );
}
