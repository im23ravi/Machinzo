import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ShoppingBag, Trash2, X } from 'lucide-react';
import {
  auth,
  authFetch,
  getInMemoryUserToken,
  logOut,
  setInMemoryAdminToken,
  setInMemoryUserToken,
  signInWithGoogle,
} from './lib/firebase.ts';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  CmsPage,
  Order,
  Product,
  Quotation,
  Review,
  SiteSettings,
  UserProfile,
  ViewRoute,
} from './types.ts';
import { formatINR } from './utils/format.ts';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { DocumentModal } from './components/DocumentModal.tsx';
import { OtpLoginModal } from './components/OtpLoginModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CartCheckoutPage, OrderConfirmationPage } from './pages/CartCheckoutPage.tsx';
import { BulkOrdersPage } from './pages/BulkOrdersPage.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AllCategoriesPage, BrandsPage, CmsContentPage, SupportPage, TrackOrderPage } from './pages/InfoPages.tsx';

const DEFAULT_SETTINGS: SiteSettings = {
  brandName: 'MACHINZO',
  legalName: 'Machinzo Industrial Equipment (Demo Store)',
  gstin: '09AMYPY1484G2Z1',
  supportEmail: 'support@machinzo.example',
  supportPhone: '+91 98893 77305',
  whatsappNumber: '919889377305',
  warehouseAddress: '166 B, E-2, KVS, Dada Nagar, Kanpur, Uttar Pradesh, 208022',
  codEnabled: true,
  codMaxOrderInr: 75000,
  freeShippingThresholdInr: 25000,
};

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getInitialRouteFromUrl(): ViewRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  if (path === '/admin' || params.get('page') === 'admin' || window.location.hash === '#/admin') {
    return { name: 'admin' };
  }
  const prodSlug = params.get('product');
  if (prodSlug) {
    return { name: 'product', slug: prodSlug };
  }
  return { name: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<ViewRoute>(() => getInitialRouteFromUrl());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => loadLocal<CartItem[]>('machinzo_cart', []));
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => loadLocal<number[]>('machinzo_wishlist', []));
  const [recentIds, setRecentIds] = useState<number[]>(() => loadLocal<number[]>('machinzo_recent', []));
  const [compareIds, setCompareIds] = useState<number[]>([]);

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [docModal, setDocModal] = useState<{
    type: 'invoice' | 'packing_slip' | 'shipping_label' | 'quotation';
    order?: Order;
    quotation?: Quotation;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Unable to load storefront catalog.');
      const data = await res.json();
      setCategories(data.categories || []);
      setBrands(data.brands || []);
      setProducts(data.products || []);
      setBanners(data.banners || []);
      setCmsPages(data.cmsPages || []);
      setReviews(data.reviews || []);
      if (data.settings) setSettings(data.settings);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to Machinzo catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Sync URL on browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(getInitialRouteFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Firebase Auth listener (ignored when signed in via Mobile OTP token)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (!getInMemoryUserToken()) {
          setUser(null);
        }
        return;
      }
      if (getInMemoryUserToken()) {
        return;
      }
      try {
        const res = await authFetch('/api/account/me');
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          if (Array.isArray(data.user?.wishlist) && data.user.wishlist.length > 0) {
            setWishlistIds(data.user.wishlist);
          }
        }
      } catch {
        // ignore
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('machinzo_cart', JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('machinzo_wishlist', JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem('machinzo_recent', JSON.stringify(recentIds));
    } catch {
      // ignore
    }
  }, [recentIds]);

  // Dynamic SEO Title & Description
  useEffect(() => {
    if (route.name === 'product') {
      const p = products.find((item) => item.slug === route.slug);
      if (p) {
        document.title = p.seoTitle || `${p.name} | MACHINZO`;
      }
    } else if (route.name === 'catalog') {
      const cat = categories.find((c) => c.slug === route.categorySlug);
      document.title = cat ? `${cat.name} | MACHINZO India` : 'Industrial Equipment Catalog | MACHINZO';
    } else if (route.name === 'admin') {
      document.title = 'Admin Console | MACHINZO';
    } else {
      document.title = 'MACHINZO — Industrial Machinery, Power Tools & Lifting Equipment India';
    }
  }, [route, products, categories]);

  const navigate = (nextRoute: ViewRoute) => {
    setRoute(nextRoute);
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (nextRoute.name === 'admin' && currentPath !== '/admin') {
      window.history.pushState({}, '', '/admin');
    } else if (nextRoute.name !== 'admin' && currentPath === '/admin') {
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (nextRoute.name === 'product') {
      const found = products.find((p) => p.slug === nextRoute.slug);
      if (found) {
        setRecentIds((prev) => [found.id, ...prev.filter((id) => id !== found.id)].slice(0, 8));
      }
    }
  };

  const handleOpenSignIn = () => {
    setOtpModalOpen(true);
  };

  const handleOtpAuthenticated = (token: string, loggedInUser: UserProfile, isNewUser: boolean) => {
    setInMemoryUserToken(token);
    setUser(loggedInUser);
    if (Array.isArray(loggedInUser.wishlist) && loggedInUser.wishlist.length > 0) {
      setWishlistIds(loggedInUser.wishlist);
    }
    showToast(
      isNewUser
        ? 'Mobile verified! Add your Email ID in Profile for GST invoices.'
        : 'Signed in via Mobile OTP.',
    );
  };

  const handleGoogleSignIn = async () => {
    try {
      setInMemoryUserToken(null);
      await signInWithGoogle();
      showToast('Signed in successfully.');
    } catch (err) {
      console.error(err);
      showToast('Google sign-in popup was closed.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setInMemoryAdminToken(null);
    setInMemoryUserToken(null);
    setUser(null);
    showToast('Signed out.');
    navigate({ name: 'home' });
  };

  const addToCart = (product: Product, variantId?: string, qty = 1) => {
    const variant = product.variants.find((v) => v.id === variantId) || product.variants[0];
    const sku = variant ? `${product.sku}-${variant.skuSuffix}` : product.sku;
    const unitPriceInr = Math.max(100, product.sellingPriceInr + (variant?.priceDeltaInr ?? 0));

    setCart((prev) => {
      const existing = prev.find((i) => i.sku === sku);
      if (existing) {
        return prev.map((i) => (i.sku === sku ? { ...i, qty: i.qty + qty } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: variant?.id || '',
          variantLabel: variant?.label || 'Standard',
          sku,
          modelNumber: product.modelNumber,
          name: product.name,
          slug: product.slug,
          imageUrl: product.images[0] || '/src/assets/images/cat_power_tools_1797526951614.jpg',
          unitPriceInr,
          mrpInr: product.mrpInr + (variant?.priceDeltaInr ?? 0),
          gstRate: product.gstRate,
          hsnCode: product.hsnCode,
          weightKg: product.weightKg || 10,
          qty,
        },
      ];
    });
    showToast(`Added ${product.name} to cart.`);
    setCartDrawerOpen(true);
  };

  const handleBuyNow = (product: Product, variantId?: string, qty = 1) => {
    addToCart(product, variantId, qty);
    setCartDrawerOpen(false);
    navigate({ name: 'checkout' });
  };

  const updateCartQty = (sku: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.sku !== sku));
      return;
    }
    setCart((prev) => prev.map((i) => (i.sku === sku ? { ...i, qty } : i)));
  };

  const removeFromCart = (sku: string) => {
    setCart((prev) => prev.filter((i) => i.sku !== sku));
  };

  const toggleWishlist = async (productId: number) => {
    const next = wishlistIds.includes(productId)
      ? wishlistIds.filter((id) => id !== productId)
      : [...wishlistIds, productId];
    setWishlistIds(next);
    showToast(wishlistIds.includes(productId) ? 'Removed from wishlist.' : 'Saved to wishlist.');
    if (user) {
      try {
        await authFetch('/api/account/wishlist', {
          method: 'PUT',
          body: JSON.stringify({ wishlist: next }),
        });
      } catch {
        // silent
      }
    }
  };

  const toggleCompare = (productId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 4) {
        showToast('You can compare up to 4 machines at once.');
        return prev;
      }
      return [...prev, productId];
    });
  };

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const cartTotal = cart.reduce((s, i) => s + i.unitPriceInr * i.qty, 0);
  const isAdmin = Boolean(user && ['admin', 'manager', 'staff'].includes(user.role));

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 mx-auto rounded-full border-4 border-[#FFC107] border-t-[#101419] animate-spin" />
          <p className="text-xs font-bold text-[#101419]">Loading MACHINZO Industrial Marketplace...</p>
        </div>
      </div>
    );
  }

  if (loadError && products.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8] p-6">
        <div className="max-w-md rounded-xl border border-neutral-200 bg-white p-8 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#101419]">Unable to Load Storefront</h1>
          <p className="text-xs text-neutral-600">{loadError}</p>
          <button
            type="button"
            onClick={fetchBootstrap}
            className="rounded-lg bg-[#FFC107] px-5 py-2.5 text-xs font-extrabold text-[#101419] cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const activeProduct = route.name === 'product' ? products.find((p) => p.slug === route.slug) : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header
        categories={categories}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        user={user}
        isAdmin={isAdmin}
        settings={settings}
        activeCategorySlug={route.name === 'catalog' ? route.categorySlug : undefined}
        onNavigate={navigate}
        onOpenCartDrawer={() => setCartDrawerOpen(true)}
        onSignIn={handleOpenSignIn}
      />

      {toastMsg && (
        <div className="fixed top-24 right-5 z-50 rounded-lg bg-[#101419] px-4 py-2.5 text-xs font-bold text-[#FFC107] shadow-lg border border-neutral-700">
          {toastMsg}
        </div>
      )}

      <main className="flex-1">
        {route.name === 'home' && (
          <HomePage
            categories={categories}
            brands={brands}
            products={products}
            banners={banners}
            reviews={reviews}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            recentlyViewedIds={recentIds}
            onNavigate={navigate}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            onToggleCompare={toggleCompare}
          />
        )}

        {route.name === 'catalog' && (
          <CatalogPage
            key={`${route.categorySlug || ''}-${route.subcategorySlug || ''}-${route.brandSlug || ''}-${route.dealOnly ? 'd' : ''}-${route.searchQuery || ''}`}
            categories={categories}
            brands={brands}
            products={products}
            initialCategorySlug={route.categorySlug}
            initialSubcategorySlug={route.subcategorySlug}
            initialBrandSlug={route.brandSlug}
            initialDealOnly={route.dealOnly}
            initialSearchQuery={route.searchQuery}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onNavigate={navigate}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            onToggleCompare={toggleCompare}
            onClearCompare={() => setCompareIds([])}
          />
        )}

        {route.name === 'product' && activeProduct && (
          <ProductDetailPage
            product={activeProduct}
            brand={brands.find((b) => b.id === activeProduct.brandId)}
            category={categories.find((c) => c.id === activeProduct.categoryId)}
            allProducts={products}
            brands={brands}
            categories={categories}
            reviews={reviews}
            settings={settings}
            isWishlisted={wishlistIds.includes(activeProduct.id)}
            compareIds={compareIds}
            onNavigate={navigate}
            onAddToCart={addToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={toggleWishlist}
            onToggleCompare={toggleCompare}
            onRefreshBootstrap={fetchBootstrap}
          />
        )}

        {(route.name === 'cart' || route.name === 'checkout') && (
          <CartCheckoutPage
            mode={route.name}
            cart={cart}
            user={user}
            settings={settings}
            onUpdateQty={updateCartQty}
            onRemoveItem={removeFromCart}
            onClearCart={() => setCart([])}
            onNavigate={navigate}
            onSignIn={handleOpenSignIn}
            onOpenInvoice={(order) => setDocModal({ type: 'invoice', order })}
          />
        )}

        {route.name === 'order-confirmation' && (
          <OrderConfirmationPage
            order={route.order}
            onNavigate={navigate}
            onOpenInvoice={(order) => setDocModal({ type: 'invoice', order })}
          />
        )}

        {route.name === 'bulk-orders' && (
          <BulkOrdersPage
            user={user}
            settings={settings}
            prefillProduct={route.prefillProduct}
            onOpenQuoteDoc={(quotation) => setDocModal({ type: 'quotation', quotation })}
          />
        )}

        {route.name === 'account' && (
          <AccountPage
            initialTab={route.tab}
            user={user}
            products={products}
            brands={brands}
            categories={categories}
            wishlistIds={wishlistIds}
            recentlyViewedIds={recentIds}
            compareIds={compareIds}
            onSignIn={handleOpenSignIn}
            onSignOut={handleSignOut}
            onNavigate={navigate}
            onOpenInvoice={(order) => setDocModal({ type: 'invoice', order })}
            onOpenQuote={(quotation) => setDocModal({ type: 'quotation', quotation })}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            onToggleCompare={toggleCompare}
            onUserUpdated={(u) => setUser(u)}
          />
        )}

        {route.name === 'categories' && <AllCategoriesPage categories={categories} onNavigate={navigate} />}
        {route.name === 'brands' && <BrandsPage brands={brands} onNavigate={navigate} />}
        {route.name === 'track-order' && <TrackOrderPage initialOrderNumber={route.initialOrderNumber} />}
        {route.name === 'support' && <SupportPage settings={settings} />}
        {route.name === 'cms' && (
          <CmsContentPage
            page={cmsPages.find((p) => p.slug === route.slug)}
            slug={route.slug}
            onNavigate={navigate}
          />
        )}

        {route.name === 'admin' && (
          <AdminPage
            onOpenDoc={(type, order, quotation) => setDocModal({ type, order, quotation })}
            onRefreshStorefront={fetchBootstrap}
            onSignInGoogle={handleGoogleSignIn}
          />
        )}
      </main>

      <Footer categories={categories} settings={settings} onNavigate={navigate} />

      {/* Slide-Over Cart Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 bg-[#101419] text-white">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#FFC107]" />
                <span className="text-sm font-extrabold">Shopping Cart ({cartCount})</span>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close cart"
                className="rounded p-1 hover:bg-neutral-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="py-16 text-center text-xs text-neutral-500">
                  Your cart is empty. Add power tools or machinery to begin checkout.
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.sku} className="flex gap-3 border-b border-neutral-100 pb-4">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-16 w-20 rounded-lg object-cover bg-[#F5F6F8] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-[#101419] line-clamp-2">{item.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-neutral-500">{item.sku}</div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center rounded border border-neutral-300 text-xs">
                          <button type="button" onClick={() => updateCartQty(item.sku, item.qty - 1)} className="px-2 py-0.5 font-bold cursor-pointer">−</button>
                          <span className="px-2 font-mono font-bold">{item.qty}</span>
                          <button type="button" onClick={() => updateCartQty(item.sku, item.qty + 1)} className="px-2 py-0.5 font-bold cursor-pointer">+</button>
                        </div>
                        <span className="font-mono text-xs font-extrabold">{formatINR(item.unitPriceInr * item.qty)}</span>
                      </div>
                    </div>
                    <button type="button" onClick={() => removeFromCart(item.sku)} className="text-neutral-400 hover:text-red-600 h-fit cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-neutral-200 bg-[#F5F6F8] p-5 space-y-3">
                <div className="flex items-center justify-between text-sm font-extrabold text-[#101419]">
                  <span>Subtotal (Incl. GST)</span>
                  <span className="font-mono tabular-nums">{formatINR(cartTotal)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate({ name: 'cart' });
                    }}
                    className="rounded-lg border border-[#101419] bg-white py-2.5 text-xs font-extrabold text-[#101419] cursor-pointer"
                  >
                    View Full Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate({ name: 'checkout' });
                    }}
                    className="rounded-lg bg-[#FFC107] py-2.5 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
                  >
                    Checkout Now
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Number SMS OTP Login Modal */}
      <OtpLoginModal
        open={otpModalOpen}
        onClose={() => setOtpModalOpen(false)}
        onAuthenticated={handleOtpAuthenticated}
        onGoogleSignIn={handleGoogleSignIn}
      />

      {/* Printable GST Tax Invoice / Packing Slip / Shipping Label / B2B Quotation */}
      {docModal && (
        <DocumentModal
          type={docModal.type}
          order={docModal.order}
          quotation={docModal.quotation}
          settings={settings}
          onClose={() => setDocModal(null)}
        />
      )}
    </div>
  );
}
