import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Copy,
  Download,
  FileSpreadsheet,
  FolderTree,
  ImagePlus,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  Upload,
  Users,
} from 'lucide-react';
import type {
  Banner,
  Brand,
  Category,
  CmsPage,
  Coupon,
  Order,
  Product,
  ProductVariant,
  Quotation,
  Review,
  SiteSettings,
  SupportTicket,
  UserProfile,
} from '../types.ts';
import { authFetch, setInMemoryAdminToken } from '../lib/firebase.ts';
import { formatINR } from '../utils/format.ts';

async function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Unable to read image file'));
    reader.readAsDataURL(file);
  });
}

interface AdminDashboardData {
  kpis: {
    totalSales: number;
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    returnOrders: number;
    totalRevenue: number;
    grossProfit: number;
    lowStockCount: number;
    paidOnlineRevenue: number;
    codPendingAmount: number;
    codSettledAmount: number;
  };
  orders: Order[];
  products: Product[];
  categories: Category[];
  brands: Brand[];
  quotations: Quotation[];
  coupons: Coupon[];
  banners: Banner[];
  cmsPages: CmsPage[];
  reviews: Review[];
  tickets: SupportTicket[];
  users: UserProfile[];
  stockAdjustments: Array<{ id: number; sku: string; delta: number; reason: string; warehouse: string; performedBy: string; createdAt: string }>;
  auditLogs: Array<{ id: number; actorEmail: string; action: string; entityType: string; entityId: string; details: string; createdAt: string }>;
  settings: SiteSettings;
  integrations: { razorpayConfigured: boolean; delhiveryConfigured: boolean };
}

interface AdminPageProps {
  onOpenDoc: (type: 'invoice' | 'packing_slip' | 'shipping_label' | 'quotation', order?: Order, quotation?: Quotation) => void;
  onRefreshStorefront: () => void;
  onSignInGoogle: () => void;
}

type AdminSection =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'inventory'
  | 'quotations'
  | 'marketing'
  | 'customers'
  | 'reviews_tickets'
  | 'settings';

export function AdminPage({ onOpenDoc, onRefreshStorefront, onSignInGoogle }: AdminPageProps) {
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    isAdmin: boolean;
    needsFirstRunClaim: boolean;
    email: string | null;
  }>({ checked: false, isAdmin: false, needsFirstRunClaim: false, email: null });

  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [section, setSection] = useState<AdminSection>('overview');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  // Product Form & Edit State
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [clearDemoConfirm, setClearDemoConfirm] = useState(false);
  const [newProd, setNewProd] = useState({
    sku: '',
    modelNumber: '',
    name: '',
    categoryId: 1,
    subcategorySlug: '',
    brandId: 1,
    mrpInr: 12000,
    sellingPriceInr: 9500,
    purchasePriceInr: 7200,
    gstRate: 18,
    hsnCode: '8467',
    stockAvailable: 15,
    capacitySpec: '',
    motorPowerSpec: '',
    weightKg: 10,
    warrantyInfo: '12 Months Manufacturer Warranty against manufacturing defects.',
    shortDescription: '',
    description: '',
    videoUrl: '',
    images: [] as string[],
    variants: [] as ProductVariant[],
    isBestSeller: false,
    isFeatured: false,
    isNewArrival: true,
    isDeal: false,
    seoTitle: '',
  });
  const [newProdImgUrl, setNewProdImgUrl] = useState('');
  const [newProdVar, setNewProdVar] = useState({ label: '', skuSuffix: '', capacity: '', motorPower: '', priceInr: 9500, stock: 10 });

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editProdImgUrl, setEditProdImgUrl] = useState('');
  const [editProdVar, setEditProdVar] = useState({ label: '', skuSuffix: '', capacity: '', motorPower: '', priceInr: 0, stock: 10 });
  const [editSpecKey, setEditSpecKey] = useState('');
  const [editSpecVal, setEditSpecVal] = useState('');

  // Bulk CSV State
  const [csvText, setCsvText] = useState('sku,model,name,categorySlug,brandSlug,mrp,sellingPrice,purchasePrice,gstRate,hsnCode,stock,capacity,motorPower\nMCZ-PT-9901,M99,Machinzo 125mm Cordless Grinder,power-tools,machinzo-pro,9500,7490,5600,18,84672900,22,125mm,18V Brushless');

  // Category & Brand creation / editing
  const [newCatName, setNewCatName] = useState('');
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandCountry, setNewBrandCountry] = useState('India');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newSubcatName, setNewSubcatName] = useState('');
  const [newSubcatImgUrl, setNewSubcatImgUrl] = useState('');
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);

  // Inventory adjustment
  const [adjProdId, setAdjProdId] = useState<number>(1);
  const [adjDelta, setAdjDelta] = useState<number>(5);
  const [adjField, setAdjField] = useState<'available' | 'incoming' | 'damaged'>('available');
  const [adjWarehouse, setAdjWarehouse] = useState('Bhiwandi Hub, MH');
  const [adjReason, setAdjReason] = useState('Physical cycle count');

  // Order filter
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  // Quotation editor
  const [editingQuote, setEditingQuote] = useState<Quotation | null>(null);
  const [quoteUnitPrice, setQuoteUnitPrice] = useState(25000);

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(10);
  const [couponType, setCouponType] = useState<'percent' | 'flat'>('percent');

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const checkAdminAccess = async () => {
    try {
      let headers: Record<string, string> = {};
      try {
        const res = await authFetch('/api/admin/auth-status');
        if (res.ok) {
          const d = await res.json();
          setAuthStatus({ checked: true, ...d });
          if (d.isAdmin) loadDashboard();
          return;
        }
      } catch {
        // user not signed in yet, fetch unauthenticated status
      }
      const res = await fetch('/api/admin/auth-status', { headers });
      const d = await res.json();
      setAuthStatus({ checked: true, ...d });
    } catch {
      setAuthStatus({ checked: true, isAdmin: false, needsFirstRunClaim: false, email: null });
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/dashboard');
      if (res.ok) {
        const d = (await res.json()) as AdminDashboardData;
        setData(d);
        setSettingsDraft(d.settings);
        if (d.products[0]) setAdjProdId(d.products[0].id);
        if (d.categories[0]) setNewProd((p) => ({ ...p, categoryId: d.categories[0].id }));
        if (d.brands[0]) setNewProd((p) => ({ ...p, brandId: d.brands[0].id }));
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAdminAccess();
  }, []);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = authStatus.needsFirstRunClaim ? '/api/admin/claim' : '/api/admin/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAuthError(d.error || 'Authentication failed.');
        return;
      }
      setInMemoryAdminToken(d.token);
      setPasscodeInput('');
      setAuthStatus({ checked: true, isAdmin: true, needsFirstRunClaim: false, email: 'admin@machinzo.local' });
      loadDashboard();
    } catch {
      setAuthError('Network error during admin authentication.');
    }
  };

  if (!authStatus.checked) {
    return <div className="p-12 text-center text-sm text-neutral-600">Checking admin authorization...</div>;
  }

  if (!authStatus.isAdmin) {
    return (
      <div className="bg-[#F5F6F8] min-h-screen py-14">
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 space-y-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#101419] text-[#FFC107]">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-[#101419]">
                  {authStatus.needsFirstRunClaim ? 'Claim Machinzo Admin Access' : 'Machinzo Admin Console'}
                </h1>
                <p className="text-xs text-neutral-500">Server-verified Role-Based Access Control</p>
              </div>
            </div>

            {authStatus.needsFirstRunClaim && (
              <p className="rounded-lg bg-[#F5F6F8] p-3 text-xs text-neutral-700 leading-relaxed">
                No server admin passcode is configured yet. Create your first-run admin passcode below (stored hashed with scrypt in PostgreSQL) or sign in with your owner Google account.
              </p>
            )}

            <form onSubmit={handlePasscodeSubmit} className="space-y-3 text-xs">
              <label className="font-bold text-neutral-700 block">
                {authStatus.needsFirstRunClaim ? 'Set Admin Passcode (min 6 chars)' : 'Enter Admin Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter admin passcode..."
                className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm"
              />
              {authError && <p className="font-semibold text-red-600">{authError}</p>}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#FFC107] py-3 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
              >
                {authStatus.needsFirstRunClaim ? 'Claim & Open Admin Console' : 'Unlock Admin Console'}
              </button>
            </form>

            <div className="border-t border-neutral-200 pt-4 text-center space-y-2">
              <p className="text-[11px] text-neutral-500">Or sign in with an authorized Admin Google account:</p>
              <button
                type="button"
                onClick={async () => {
                  await onSignInGoogle();
                  setTimeout(checkAdminAccess, 600);
                }}
                className="w-full rounded-lg bg-[#101419] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Sign In with Google
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(newProd) });
    if (res.ok) {
      setShowAddProduct(false);
      setNewProd({
        sku: '',
        modelNumber: '',
        name: '',
        categoryId: data?.categories[0]?.id || 1,
        subcategorySlug: '',
        brandId: data?.brands[0]?.id || 1,
        mrpInr: 12000,
        sellingPriceInr: 9500,
        purchasePriceInr: 7200,
        gstRate: 18,
        hsnCode: '8467',
        stockAvailable: 15,
        capacitySpec: '',
        motorPowerSpec: '',
        weightKg: 10,
        warrantyInfo: '12 Months Manufacturer Warranty against manufacturing defects.',
        shortDescription: '',
        description: '',
        videoUrl: '',
        images: [],
        variants: [],
        isBestSeller: false,
        isFeatured: false,
        isNewArrival: true,
        isDeal: false,
        seoTitle: '',
      });
      notify('Product added to catalog.');
      await loadDashboard();
      onRefreshStorefront();
    } else {
      const err = await res.json();
      notify(err.error || 'Failed to add product.');
    }
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    const res = await authFetch(`/api/admin/products/${editingProduct.id}`, {
      method: 'PUT',
      body: JSON.stringify(editingProduct),
    });
    if (res.ok) {
      setEditingProduct(null);
      notify('Product updated.');
      await loadDashboard();
      onRefreshStorefront();
    } else {
      const err = await res.json();
      notify(err.error || 'Failed to update product.');
    }
  };

  const handleClearDemoProducts = async (mode: 'demo' | 'all') => {
    const res = await authFetch('/api/admin/products/clear-demo', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
    const d = await res.json();
    if (res.ok) {
      setClearDemoConfirm(false);
      setEditingProduct(null);
      notify(`Cleared ${d.deletedCount} ${mode === 'all' ? 'catalog' : 'demo'} products.`);
      await loadDashboard();
      onRefreshStorefront();
    } else {
      notify(d.error || 'Unable to clear products.');
    }
  };

  const handleBulkCsvImport = async () => {
    const res = await authFetch('/api/admin/products/bulk-csv', {
      method: 'POST',
      body: JSON.stringify({ csvText }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(`Imported / updated ${d.imported} SKUs.`);
      await loadDashboard();
      onRefreshStorefront();
    } else {
      notify(d.error || 'CSV import failed.');
    }
  };

  const handleDuplicateProduct = async (id: number) => {
    const res = await authFetch(`/api/admin/products/${id}/duplicate`, { method: 'POST' });
    if (res.ok) {
      notify('Product duplicated.');
      await loadDashboard();
      onRefreshStorefront();
    }
  };

  const handleDeleteProduct = async (id: number, hard = false) => {
    const res = await authFetch(`/api/admin/products/${id}${hard ? '?hard=true' : ''}`, { method: 'DELETE' });
    if (res.ok) {
      notify(hard ? 'Product deleted permanently.' : 'Product archived.');
      await loadDashboard();
      onRefreshStorefront();
    }
  };

  const handleOrderUpdate = async (id: number, patch: Record<string, string>) => {
    const res = await authFetch(`/api/admin/orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      notify('Order updated.');
      await loadDashboard();
    }
  };

  const handleDispatchOrder = async (id: number, courierPartner: string) => {
    const res = await authFetch(`/api/admin/orders/${id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ courierPartner }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(`Dispatched! AWB: ${d.shipment.awbNumber}`);
      await loadDashboard();
    }
  };

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({
        productId: adjProdId,
        delta: adjDelta,
        field: adjField,
        warehouse: adjWarehouse,
        reason: adjReason,
      }),
    });
    if (res.ok) {
      notify('Stock level adjusted.');
      await loadDashboard();
      onRefreshStorefront();
    }
  };

  const handleExportReport = async (type: 'sales' | 'inventory') => {
    const res = await authFetch(`/api/admin/reports/export?type=${type}`);
    if (res.ok) {
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `machinzo-${type}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard & Reports', icon: BarChart3 },
    { id: 'products', label: 'Products & Bulk CSV', icon: Package },
    { id: 'categories', label: 'Categories & Brands', icon: FolderTree },
    { id: 'orders', label: 'Orders & Dispatch', icon: Truck },
    { id: 'inventory', label: 'Inventory & Stock', icon: Boxes },
    { id: 'quotations', label: 'B2B Quotations', icon: FileSpreadsheet },
    { id: 'marketing', label: 'Coupons, Banners & CMS', icon: Tag },
    { id: 'customers', label: 'Customers & RBAC', icon: Users },
    { id: 'reviews_tickets', label: 'Reviews & Tickets', icon: MessageSquare },
    { id: 'settings', label: 'Settings & Audit Logs', icon: Settings },
  ];

  const filteredOrders =
    data?.orders.filter((o) => orderStatusFilter === 'all' || o.orderStatus === orderStatusFilter) || [];

  return (
    <div className="bg-[#F5F6F8] min-h-screen">
      {/* Admin Top Bar */}
      <div className="bg-[#101419] text-white border-b border-neutral-800 px-4 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[#FFC107]" />
          <div>
            <div className="text-sm font-extrabold">MACHINZO Operations & Admin Console</div>
            <div className="text-[11px] text-neutral-400">Signed in: {authStatus.email}</div>
          </div>
        </div>
        {toast && (
          <div className="rounded-lg bg-[#FFC107] px-4 py-1.5 text-xs font-extrabold text-[#101419]">
            {toast}
          </div>
        )}
      </div>

      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-xs font-bold cursor-pointer ${
                  section === item.id
                    ? 'bg-[#101419] text-[#FFC107]'
                    : 'bg-white border border-neutral-200 text-[#101419] hover:bg-neutral-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 space-y-6">
          {loading && !data && <div className="rounded-xl bg-white p-8 text-xs text-neutral-600">Loading admin metrics...</div>}

          {data && section === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-[#101419]">Sales, Revenue & Fulfillment Overview</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportReport('sales')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#101419] px-3.5 py-2 text-xs font-bold text-[#FFC107] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Sales CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport('inventory')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-[#101419] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Inventory CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', val: formatINR(data.kpis.totalRevenue) },
                  { label: 'Gross Profit (Est.)', val: formatINR(data.kpis.grossProfit) },
                  { label: 'Total Orders', val: String(data.kpis.totalOrders) },
                  { label: 'Units Sold', val: String(data.kpis.totalSales) },
                  { label: 'Pending / Active', val: String(data.kpis.pendingOrders) },
                  { label: 'Delivered Orders', val: String(data.kpis.deliveredOrders) },
                  { label: 'Return Orders', val: String(data.kpis.returnOrders) },
                  { label: 'Low-Stock SKUs', val: String(data.kpis.lowStockCount) },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-neutral-200 bg-white p-4">
                    <div className="text-xs text-neutral-500">{k.label}</div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-[#101419] tabular-nums">{k.val}</div>
                  </div>
                ))}
              </div>

              {/* Payment Reconciliation Summary */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-[#101419]">Payment & COD Settlement Report</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-lg bg-[#F5F6F8] p-4">
                    <div className="text-neutral-500">Razorpay Online Paid</div>
                    <div className="font-mono text-lg font-extrabold text-[#101419]">{formatINR(data.kpis.paidOnlineRevenue)}</div>
                  </div>
                  <div className="rounded-lg bg-[#F5F6F8] p-4">
                    <div className="text-neutral-500">COD Pending Settlement</div>
                    <div className="font-mono text-lg font-extrabold text-[#FF8500]">{formatINR(data.kpis.codPendingAmount)}</div>
                  </div>
                  <div className="rounded-lg bg-[#F5F6F8] p-4">
                    <div className="text-neutral-500">COD Settled</div>
                    <div className="font-mono text-lg font-extrabold text-emerald-700">{formatINR(data.kpis.codSettledAmount)}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {data && section === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-[#101419]">Product Catalog Management ({data.products.length})</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setClearDemoConfirm(!clearDemoConfirm)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Demo Products
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddProduct(!showAddProduct);
                      setEditingProduct(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add New Product
                  </button>
                </div>
              </div>

              {clearDemoConfirm && (
                <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-extrabold text-red-900">Clear Sample / Demo Catalog Products</div>
                    <p className="text-red-700 mt-0.5">
                      Choose to remove only seeded demo products (SKUs starting with <span className="font-mono">MCZ-</span>) or clear every product in the catalog so you can start completely fresh.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleClearDemoProducts('demo')}
                      className="rounded-lg bg-red-600 px-3.5 py-2 font-bold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Clear Demo SKUs (MCZ-*)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearDemoProducts('all')}
                      className="rounded-lg bg-[#101419] px-3.5 py-2 font-bold text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      Delete ALL Products
                    </button>
                    <button
                      type="button"
                      onClick={() => setClearDemoConfirm(false)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-bold text-neutral-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Edit Existing Product Full Panel */}
              {editingProduct && (
                <form onSubmit={handleSaveEditedProduct} className="rounded-xl border-2 border-[#FFC107] bg-[#FFFBEB] p-6 space-y-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
                    <div>
                      <h3 className="text-base font-extrabold text-[#101419]">Edit Product: {editingProduct.name}</h3>
                      <div className="font-mono text-[11px] text-neutral-600">ID #{editingProduct.id} · SKU {editingProduct.sku}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(null)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-bold text-neutral-700 cursor-pointer"
                    >
                      Close Editor
                    </button>
                  </div>

                  {/* Basic Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-bold text-neutral-700">SKU *</label>
                      <input
                        required
                        value={editingProduct.sku}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Model Number *</label>
                      <input
                        required
                        value={editingProduct.modelNumber}
                        onChange={(e) => setEditingProduct({ ...editingProduct, modelNumber: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Product Name *</label>
                      <input
                        required
                        value={editingProduct.name}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Category</label>
                      <select
                        value={editingProduct.categoryId}
                        onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: Number(e.target.value), subcategorySlug: '' })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      >
                        {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Subcategory</label>
                      <select
                        value={editingProduct.subcategorySlug}
                        onChange={(e) => setEditingProduct({ ...editingProduct, subcategorySlug: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      >
                        <option value="">-- Select Subcategory --</option>
                        {(data.categories.find((c) => c.id === editingProduct.categoryId)?.subcategories || []).map((s) => (
                          <option key={s.slug} value={s.slug}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Brand</label>
                      <select
                        value={editingProduct.brandId}
                        onChange={(e) => setEditingProduct({ ...editingProduct, brandId: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      >
                        {data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">MRP (₹)</label>
                      <input
                        type="number"
                        required
                        value={editingProduct.mrpInr}
                        onChange={(e) => setEditingProduct({ ...editingProduct, mrpInr: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Selling Price (₹)</label>
                      <input
                        type="number"
                        required
                        value={editingProduct.sellingPriceInr}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sellingPriceInr: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Purchase Price (₹)</label>
                      <input
                        type="number"
                        value={editingProduct.purchasePriceInr}
                        onChange={(e) => setEditingProduct({ ...editingProduct, purchasePriceInr: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">HSN Code</label>
                      <input
                        value={editingProduct.hsnCode}
                        onChange={(e) => setEditingProduct({ ...editingProduct, hsnCode: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">GST %</label>
                      <input
                        type="number"
                        value={editingProduct.gstRate}
                        onChange={(e) => setEditingProduct({ ...editingProduct, gstRate: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Stock Available</label>
                      <input
                        type="number"
                        value={editingProduct.stockAvailable}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stockAvailable: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Capacity Spec</label>
                      <input
                        value={editingProduct.capacitySpec}
                        onChange={(e) => setEditingProduct({ ...editingProduct, capacitySpec: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Motor Power Spec</label>
                      <input
                        value={editingProduct.motorPowerSpec}
                        onChange={(e) => setEditingProduct({ ...editingProduct, motorPowerSpec: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Weight (Kg)</label>
                      <input
                        type="number"
                        value={editingProduct.weightKg}
                        onChange={(e) => setEditingProduct({ ...editingProduct, weightKg: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Dimensions</label>
                      <input
                        value={editingProduct.dimensions}
                        onChange={(e) => setEditingProduct({ ...editingProduct, dimensions: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Warranty Info</label>
                      <input
                        value={editingProduct.warrantyInfo}
                        onChange={(e) => setEditingProduct({ ...editingProduct, warrantyInfo: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Video URL (Optional)</label>
                      <input
                        value={editingProduct.videoUrl}
                        onChange={(e) => setEditingProduct({ ...editingProduct, videoUrl: e.target.value })}
                        placeholder="https://youtube.com/..."
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-bold text-neutral-700">Short Description</label>
                      <input
                        value={editingProduct.shortDescription}
                        onChange={(e) => setEditingProduct({ ...editingProduct, shortDescription: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-bold text-neutral-700">Full Description</label>
                      <textarea
                        rows={3}
                        value={editingProduct.description}
                        onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                      />
                    </div>
                  </div>

                  {/* Product Images URL & File Upload */}
                  <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
                    <div className="font-extrabold text-[#101419] flex items-center gap-1.5">
                      <ImagePlus className="h-4 w-4 text-[#FF8500]" />
                      Product Images (URL or Upload)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={editProdImgUrl}
                        onChange={(e) => setEditProdImgUrl(e.target.value)}
                        placeholder="Paste image URL (https://... or /src/assets/...)"
                        className="flex-1 min-w-[200px] rounded-lg border border-neutral-300 px-3 py-2 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!editProdImgUrl.trim()) return;
                          setEditingProduct({
                            ...editingProduct,
                            images: [...editingProduct.images, editProdImgUrl.trim()],
                          });
                          setEditProdImgUrl('');
                        }}
                        className="rounded-lg bg-[#101419] px-3.5 py-2 font-bold text-[#FFC107] cursor-pointer"
                      >
                        + Add URL
                      </button>
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#101419] px-3.5 py-2 font-bold text-[#101419] hover:bg-[#F5F6F8] cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload Image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await readImageFileAsDataUrl(f);
                            setEditingProduct({ ...editingProduct, images: [...editingProduct.images, url] });
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {editingProduct.images.map((imgUrl, idx) => (
                        <div key={`${idx}-${imgUrl.slice(0, 24)}`} className="rounded-lg border border-neutral-200 bg-[#F5F6F8] p-2 w-28 space-y-1.5">
                          <img src={imgUrl} alt="" className="h-20 w-full rounded object-contain bg-white" />
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            {idx === 0 ? (
                              <span className="font-bold text-emerald-700">Main</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...editingProduct.images];
                                  const [moved] = next.splice(idx, 1);
                                  next.unshift(moved);
                                  setEditingProduct({ ...editingProduct, images: next });
                                }}
                                className="font-bold text-[#101419] underline cursor-pointer"
                              >
                                Set Main
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...editingProduct,
                                  images: editingProduct.images.filter((_, i) => i !== idx),
                                })
                              }
                              className="text-red-600 font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Product Variants & Pricing */}
                  <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
                    <div className="font-extrabold text-[#101419]">
                      Product Variants &amp; Variant Pricing ({editingProduct.variants.length})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <input
                        placeholder="Label (e.g. 3 HP)"
                        value={editProdVar.label}
                        onChange={(e) => setEditProdVar({ ...editProdVar, label: e.target.value })}
                        className="rounded border border-neutral-300 px-2.5 py-1.5"
                      />
                      <input
                        placeholder="SKU Suffix"
                        value={editProdVar.skuSuffix}
                        onChange={(e) => setEditProdVar({ ...editProdVar, skuSuffix: e.target.value })}
                        className="rounded border border-neutral-300 px-2.5 py-1.5 font-mono uppercase"
                      />
                      <input
                        placeholder="Capacity"
                        value={editProdVar.capacity}
                        onChange={(e) => setEditProdVar({ ...editProdVar, capacity: e.target.value })}
                        className="rounded border border-neutral-300 px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        placeholder="Variant Price ₹"
                        value={editProdVar.priceInr || editingProduct.sellingPriceInr}
                        onChange={(e) => setEditProdVar({ ...editProdVar, priceInr: Number(e.target.value) })}
                        className="rounded border border-neutral-300 px-2.5 py-1.5 font-mono"
                      />
                      <input
                        type="number"
                        placeholder="Stock"
                        value={editProdVar.stock}
                        onChange={(e) => setEditProdVar({ ...editProdVar, stock: Number(e.target.value) })}
                        className="rounded border border-neutral-300 px-2.5 py-1.5 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!editProdVar.label.trim()) return;
                          const targetPrice = editProdVar.priceInr || editingProduct.sellingPriceInr;
                          const nextVar: ProductVariant = {
                            id: `var-${Date.now()}`,
                            label: editProdVar.label.trim(),
                            skuSuffix: (editProdVar.skuSuffix || editProdVar.label).trim().toUpperCase().replace(/[^A-Z0-9]+/g, ''),
                            capacity: editProdVar.capacity.trim() || undefined,
                            motorPower: editProdVar.motorPower.trim() || undefined,
                            priceDeltaInr: targetPrice - editingProduct.sellingPriceInr,
                            stock: Number(editProdVar.stock) || 0,
                          };
                          setEditingProduct({ ...editingProduct, variants: [...editingProduct.variants, nextVar] });
                          setEditProdVar({ label: '', skuSuffix: '', capacity: '', motorPower: '', priceInr: editingProduct.sellingPriceInr, stock: 10 });
                        }}
                        className="rounded bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                      >
                        + Add Variant
                      </button>
                    </div>
                    {editingProduct.variants.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {editingProduct.variants.map((v, idx) => (
                          <div key={`${v.id}-${idx}`} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center bg-[#F5F6F8] p-2 rounded">
                            <input
                              value={v.label}
                              onChange={(e) => {
                                const next = [...editingProduct.variants];
                                next[idx] = { ...v, label: e.target.value };
                                setEditingProduct({ ...editingProduct, variants: next });
                              }}
                              className="rounded border border-neutral-300 bg-white px-2 py-1"
                            />
                            <input
                              value={v.skuSuffix}
                              onChange={(e) => {
                                const next = [...editingProduct.variants];
                                next[idx] = { ...v, skuSuffix: e.target.value };
                                setEditingProduct({ ...editingProduct, variants: next });
                              }}
                              className="rounded border border-neutral-300 bg-white px-2 py-1 font-mono"
                            />
                            <input
                              value={v.capacity || ''}
                              placeholder="Capacity"
                              onChange={(e) => {
                                const next = [...editingProduct.variants];
                                next[idx] = { ...v, capacity: e.target.value };
                                setEditingProduct({ ...editingProduct, variants: next });
                              }}
                              className="rounded border border-neutral-300 bg-white px-2 py-1"
                            />
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-neutral-500">₹</span>
                              <input
                                type="number"
                                value={editingProduct.sellingPriceInr + v.priceDeltaInr}
                                onChange={(e) => {
                                  const next = [...editingProduct.variants];
                                  next[idx] = { ...v, priceDeltaInr: Number(e.target.value) - editingProduct.sellingPriceInr };
                                  setEditingProduct({ ...editingProduct, variants: next });
                                }}
                                className="w-full rounded border border-neutral-300 bg-white px-2 py-1 font-mono"
                              />
                            </div>
                            <input
                              type="number"
                              value={v.stock}
                              onChange={(e) => {
                                const next = [...editingProduct.variants];
                                next[idx] = { ...v, stock: Number(e.target.value) };
                                setEditingProduct({ ...editingProduct, variants: next });
                              }}
                              className="rounded border border-neutral-300 bg-white px-2 py-1 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...editingProduct,
                                  variants: editingProduct.variants.filter((_, i) => i !== idx),
                                })
                              }
                              className="text-red-600 font-bold text-left px-2 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Key Specifications */}
                  <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-2">
                    <div className="font-extrabold text-[#101419]">Technical Specifications ({editingProduct.specs.length})</div>
                    <div className="flex gap-2">
                      <input
                        placeholder="Spec Name (e.g. Drum Capacity)"
                        value={editSpecKey}
                        onChange={(e) => setEditSpecKey(e.target.value)}
                        className="flex-1 rounded border border-neutral-300 px-2.5 py-1.5"
                      />
                      <input
                        placeholder="Value (e.g. 250 LTR)"
                        value={editSpecVal}
                        onChange={(e) => setEditSpecVal(e.target.value)}
                        className="flex-1 rounded border border-neutral-300 px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!editSpecKey.trim() || !editSpecVal.trim()) return;
                          setEditingProduct({
                            ...editingProduct,
                            specs: [...editingProduct.specs, { key: editSpecKey.trim(), value: editSpecVal.trim() }],
                          });
                          setEditSpecKey('');
                          setEditSpecVal('');
                        }}
                        className="rounded bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                      >
                        + Add Spec
                      </button>
                    </div>
                    {editingProduct.specs.map((sp, idx) => (
                      <div key={`${sp.key}-${idx}`} className="flex gap-2 items-center">
                        <input
                          value={sp.key}
                          onChange={(e) => {
                            const next = [...editingProduct.specs];
                            next[idx] = { ...sp, key: e.target.value };
                            setEditingProduct({ ...editingProduct, specs: next });
                          }}
                          className="flex-1 rounded border border-neutral-300 px-2 py-1"
                        />
                        <input
                          value={sp.value}
                          onChange={(e) => {
                            const next = [...editingProduct.specs];
                            next[idx] = { ...sp, value: e.target.value };
                            setEditingProduct({ ...editingProduct, specs: next });
                          }}
                          className="flex-1 rounded border border-neutral-300 px-2 py-1"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingProduct({
                              ...editingProduct,
                              specs: editingProduct.specs.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-red-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Flags & Save */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-amber-200">
                    <div className="flex flex-wrap gap-4 font-bold text-[#101419]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.isActive}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isActive: e.target.checked })}
                        />
                        Active / Visible
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.isBestSeller}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isBestSeller: e.target.checked })}
                        />
                        Best Seller
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.isFeatured}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })}
                        />
                        Featured
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.isNewArrival}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isNewArrival: e.target.checked })}
                        />
                        New Arrival
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.isDeal}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isDeal: e.target.checked })}
                        />
                        Deal / Offer
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(null)}
                        className="rounded-lg border border-neutral-300 bg-white px-4 py-2 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#FFC107] px-5 py-2 font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
                      >
                        Save Product Changes
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {showAddProduct && (
                <form onSubmit={handleCreateProduct} className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                  <h3 className="text-sm font-extrabold">Create Product SKU</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input required placeholder="SKU *" value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono uppercase" />
                    <input required placeholder="Model Number *" value={newProd.modelNumber} onChange={(e) => setNewProd({ ...newProd, modelNumber: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input required placeholder="Product Name *" value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2" />
                    <select value={newProd.categoryId} onChange={(e) => setNewProd({ ...newProd, categoryId: Number(e.target.value), subcategorySlug: '' })} className="rounded-lg border border-neutral-300 px-3 py-2">
                      {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select value={newProd.subcategorySlug} onChange={(e) => setNewProd({ ...newProd, subcategorySlug: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2">
                      <option value="">-- Subcategory (Optional) --</option>
                      {(data.categories.find((c) => c.id === newProd.categoryId)?.subcategories || []).map((s) => (
                        <option key={s.slug} value={s.slug}>{s.name}</option>
                      ))}
                    </select>
                    <select value={newProd.brandId} onChange={(e) => setNewProd({ ...newProd, brandId: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2">
                      {data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <input placeholder="HSN Code" value={newProd.hsnCode} onChange={(e) => setNewProd({ ...newProd, hsnCode: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input type="number" placeholder="MRP INR" value={newProd.mrpInr} onChange={(e) => setNewProd({ ...newProd, mrpInr: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input type="number" placeholder="Selling Price INR" value={newProd.sellingPriceInr} onChange={(e) => setNewProd({ ...newProd, sellingPriceInr: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input type="number" placeholder="Purchase Price INR" value={newProd.purchasePriceInr} onChange={(e) => setNewProd({ ...newProd, purchasePriceInr: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input placeholder="Capacity (e.g. 2 Ton)" value={newProd.capacitySpec} onChange={(e) => setNewProd({ ...newProd, capacitySpec: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2" />
                    <input placeholder="Motor Power (e.g. 2 HP)" value={newProd.motorPowerSpec} onChange={(e) => setNewProd({ ...newProd, motorPowerSpec: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2" />
                    <input type="number" placeholder="GST %" value={newProd.gstRate} onChange={(e) => setNewProd({ ...newProd, gstRate: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input type="number" placeholder="Initial Stock" value={newProd.stockAvailable} onChange={(e) => setNewProd({ ...newProd, stockAvailable: Number(e.target.value) })} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input placeholder="Warranty Info" value={newProd.warrantyInfo} onChange={(e) => setNewProd({ ...newProd, warrantyInfo: e.target.value })} className="rounded-lg border border-neutral-300 px-3 py-2" />
                  </div>
                  <input placeholder="Short Description" value={newProd.shortDescription} onChange={(e) => setNewProd({ ...newProd, shortDescription: e.target.value })} className="w-full rounded-lg border border-neutral-300 px-3 py-2" />
                  <textarea rows={2} placeholder="Full Description" value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="w-full rounded-lg border border-neutral-300 px-3 py-2" />

                  {/* Images for New Product */}
                  <div className="rounded-lg border border-neutral-200 bg-[#F5F6F8] p-3 space-y-2">
                    <div className="font-bold text-[#101419]">Product Images (URL or Upload)</div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={newProdImgUrl}
                        onChange={(e) => setNewProdImgUrl(e.target.value)}
                        placeholder="Paste image URL (https://...)"
                        className="flex-1 min-w-[200px] rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newProdImgUrl.trim()) return;
                          setNewProd({ ...newProd, images: [...newProd.images, newProdImgUrl.trim()] });
                          setNewProdImgUrl('');
                        }}
                        className="rounded-lg bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                      >
                        + Add Image URL
                      </button>
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#101419] bg-white px-3 py-1.5 font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await readImageFileAsDataUrl(f);
                            setNewProd({ ...newProd, images: [...newProd.images, url] });
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {newProd.images.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {newProd.images.map((u, idx) => (
                          <div key={idx} className="relative rounded border border-neutral-300 bg-white p-1">
                            <img src={u} alt="" className="h-14 w-14 object-contain" />
                            <button
                              type="button"
                              onClick={() => setNewProd({ ...newProd, images: newProd.images.filter((_, i) => i !== idx) })}
                              className="block w-full text-[10px] text-red-600 font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Variants & Price for New Product */}
                  <div className="rounded-lg border border-neutral-200 bg-[#F5F6F8] p-3 space-y-2">
                    <div className="font-bold text-[#101419]">Variants &amp; Prices (Optional)</div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <input placeholder="Label (e.g. 250L)" value={newProdVar.label} onChange={(e) => setNewProdVar({ ...newProdVar, label: e.target.value })} className="rounded border border-neutral-300 bg-white px-2 py-1.5" />
                      <input placeholder="SKU Suffix" value={newProdVar.skuSuffix} onChange={(e) => setNewProdVar({ ...newProdVar, skuSuffix: e.target.value })} className="rounded border border-neutral-300 bg-white px-2 py-1.5 font-mono uppercase" />
                      <input placeholder="Capacity" value={newProdVar.capacity} onChange={(e) => setNewProdVar({ ...newProdVar, capacity: e.target.value })} className="rounded border border-neutral-300 bg-white px-2 py-1.5" />
                      <input type="number" placeholder="Price ₹" value={newProdVar.priceInr} onChange={(e) => setNewProdVar({ ...newProdVar, priceInr: Number(e.target.value) })} className="rounded border border-neutral-300 bg-white px-2 py-1.5 font-mono" />
                      <input type="number" placeholder="Stock" value={newProdVar.stock} onChange={(e) => setNewProdVar({ ...newProdVar, stock: Number(e.target.value) })} className="rounded border border-neutral-300 bg-white px-2 py-1.5 font-mono" />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newProdVar.label.trim()) return;
                          const nextVar: ProductVariant = {
                            id: `var-${Date.now()}`,
                            label: newProdVar.label.trim(),
                            skuSuffix: (newProdVar.skuSuffix || newProdVar.label).trim().toUpperCase().replace(/[^A-Z0-9]+/g, ''),
                            capacity: newProdVar.capacity.trim() || undefined,
                            priceDeltaInr: (Number(newProdVar.priceInr) || newProd.sellingPriceInr) - newProd.sellingPriceInr,
                            stock: Number(newProdVar.stock) || 0,
                          };
                          setNewProd({ ...newProd, variants: [...newProd.variants, nextVar] });
                          setNewProdVar({ label: '', skuSuffix: '', capacity: '', motorPower: '', priceInr: newProd.sellingPriceInr, stock: 10 });
                        }}
                        className="rounded bg-[#101419] px-2.5 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                      >
                        + Variant
                      </button>
                    </div>
                    {newProd.variants.map((v, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded bg-white px-3 py-1.5 border border-neutral-200">
                        <span>
                          <strong>{v.label}</strong> ({v.skuSuffix}) · {formatINR(newProd.sellingPriceInr + v.priceDeltaInr)} · Stock {v.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewProd({ ...newProd, variants: newProd.variants.filter((_, i) => i !== idx) })}
                          className="text-red-600 font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-4 font-bold text-[#101419]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newProd.isBestSeller} onChange={(e) => setNewProd({ ...newProd, isBestSeller: e.target.checked })} />
                      Best Seller
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newProd.isFeatured} onChange={(e) => setNewProd({ ...newProd, isFeatured: e.target.checked })} />
                      Featured
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newProd.isNewArrival} onChange={(e) => setNewProd({ ...newProd, isNewArrival: e.target.checked })} />
                      New Arrival
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newProd.isDeal} onChange={(e) => setNewProd({ ...newProd, isDeal: e.target.checked })} />
                      Deal / Offer
                    </label>
                  </div>

                  <button type="submit" className="rounded-lg bg-[#FFC107] px-5 py-2.5 font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer">
                    Save Product
                  </button>
                </form>
              )}

              {/* Product List with Full Edit, Duplicate & Delete */}
              <div className="rounded-xl border border-neutral-200 bg-white overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F5F6F8] border-b border-neutral-200">
                      <th className="p-3 text-left">Product</th>
                      <th className="p-3 text-left">SKU</th>
                      <th className="p-3 text-right">Selling (INR)</th>
                      <th className="p-3 text-right">Variants</th>
                      <th className="p-3 text-right">Stock</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {data.products.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-neutral-500">
                          No products in catalog. Click <strong>Add New Product</strong> or import via CSV below.
                        </td>
                      </tr>
                    ) : (
                      data.products.map((p) => (
                        <tr key={p.id} className={!p.isActive ? 'opacity-50' : ''}>
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={p.images[0] || '/src/assets/images/cat_power_tools_1797526951614.jpg'}
                                alt={p.name}
                                className="h-10 w-10 rounded object-contain bg-[#F5F6F8] border border-neutral-200 shrink-0"
                              />
                              <div>
                                <div className="font-bold text-[#101419]">{p.name}</div>
                                <div className="text-neutral-500 font-mono">
                                  HSN {p.hsnCode} · GST {p.gstRate}% {!p.isActive ? '· HIDDEN' : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 font-mono font-bold">{p.sku}</td>
                          <td className="p-3 text-right font-mono">{formatINR(p.sellingPriceInr)}</td>
                          <td className="p-3 text-right font-mono">{p.variants.length}</td>
                          <td className="p-3 text-right font-mono">{p.stockAvailable}</td>
                          <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(p);
                                setShowAddProduct(false);
                                setEditProdImgUrl('');
                                setEditProdVar({ label: '', skuSuffix: '', capacity: '', motorPower: '', priceInr: p.sellingPriceInr, stock: 10 });
                              }}
                              className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1 font-bold text-[#101419] hover:border-[#FFC107] hover:bg-[#FFFBEB] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateProduct(p.id)}
                              aria-label="Duplicate"
                              title="Duplicate product"
                              className="p-1.5 text-neutral-600 hover:text-[#101419] cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id, true)}
                              aria-label="Delete"
                              title="Delete product permanently"
                              className="p-1.5 text-neutral-500 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bulk CSV Import */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-[#101419]">Bulk Product Listing &amp; Inventory via CSV</h3>
                <textarea
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 p-3 font-mono text-xs"
                />
                <button type="button" onClick={handleBulkCsvImport} className="rounded-lg bg-[#101419] px-4 py-2 font-bold text-[#FFC107] cursor-pointer">
                  Import / Update CSV Rows
                </button>
              </div>
            </div>
          )}

          {data && section === 'categories' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Manage Categories */}
                <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#101419]">Manage Categories &amp; Subcategories</h3>
                    <span className="text-[11px] text-neutral-500">{data.categories.length} categories</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="New Category Name"
                      className="flex-1 rounded-lg border border-neutral-300 px-3 py-2"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newCatName.trim()) return;
                        const res = await authFetch('/api/admin/categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: newCatName }),
                        });
                        if (res.ok) {
                          setNewCatName('');
                          notify('Category added.');
                          loadDashboard();
                          onRefreshStorefront();
                        } else {
                          const err = await res.json();
                          notify(err.error || 'Could not add category.');
                        }
                      }}
                      className="rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  {/* Category Edit Drawer/Card */}
                  {editingCategory && (
                    <div className="rounded-xl border-2 border-[#FFC107] bg-[#FFFBEB] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#101419]">
                          Editing Category: {editingCategory.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          className="text-xs font-bold text-neutral-600 hover:text-[#101419] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-bold text-neutral-700">Category Name</label>
                          <input
                            value={editingCategory.name}
                            onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-neutral-700">URL Slug</label>
                          <input
                            value={editingCategory.slug}
                            onChange={(e) => setEditingCategory({ ...editingCategory, slug: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-neutral-700">Banner Title</label>
                          <input
                            value={editingCategory.bannerTitle}
                            onChange={(e) => setEditingCategory({ ...editingCategory, bannerTitle: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-neutral-700">Sort Order</label>
                          <input
                            type="number"
                            value={editingCategory.sortOrder}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, sortOrder: Number(e.target.value) })
                            }
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-neutral-700">Banner Subtitle</label>
                          <input
                            value={editingCategory.bannerSubtitle}
                            onChange={(e) => setEditingCategory({ ...editingCategory, bannerSubtitle: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-neutral-700">Category Image URL or Upload</label>
                          <div className="mt-1 flex gap-2">
                            <input
                              value={editingCategory.imageUrl}
                              onChange={(e) => setEditingCategory({ ...editingCategory, imageUrl: e.target.value })}
                              className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                            />
                            <label className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 font-bold cursor-pointer">
                              <Upload className="h-3.5 w-3.5" />
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const url = await readImageFileAsDataUrl(f);
                                  setEditingCategory({ ...editingCategory, imageUrl: url });
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-neutral-700">Description</label>
                          <textarea
                            rows={2}
                            value={editingCategory.description}
                            onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                      </div>

                      {/* Subcategories Editor with Images */}
                      <div className="space-y-2 border-t border-amber-200 pt-3">
                        <div className="font-bold text-[#101419]">
                          Subcategories &amp; Images ({editingCategory.subcategories.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <input
                            value={newSubcatName}
                            onChange={(e) => setNewSubcatName(e.target.value)}
                            placeholder="Add Subcategory Name..."
                            className="flex-1 min-w-[130px] rounded-lg border border-neutral-300 bg-white px-3 py-1.5"
                          />
                          <input
                            value={newSubcatImgUrl}
                            onChange={(e) => setNewSubcatImgUrl(e.target.value)}
                            placeholder="Image URL (optional)"
                            className="flex-1 min-w-[140px] rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-mono"
                          />
                          <label className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 font-bold cursor-pointer">
                            <Upload className="h-3.5 w-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                const url = await readImageFileAsDataUrl(f);
                                setNewSubcatImgUrl(url);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              if (!newSubcatName.trim()) return;
                              const slug = newSubcatName
                                .trim()
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/(^-|-$)/g, '');
                              setEditingCategory({
                                ...editingCategory,
                                subcategories: [
                                  ...editingCategory.subcategories,
                                  {
                                    name: newSubcatName.trim(),
                                    slug,
                                    ...(newSubcatImgUrl.trim() ? { imageUrl: newSubcatImgUrl.trim() } : {}),
                                  },
                                ],
                              });
                              setNewSubcatName('');
                              setNewSubcatImgUrl('');
                            }}
                            className="rounded-lg bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                        <div className="max-h-60 overflow-y-auto space-y-2">
                          {editingCategory.subcategories.map((sub, idx) => (
                            <div key={`${sub.slug}-${idx}`} className="rounded border border-neutral-200 bg-white p-2 space-y-1.5">
                              <div className="flex items-center gap-2">
                                <img
                                  src={sub.imageUrl || editingCategory.imageUrl}
                                  alt={sub.name}
                                  className="h-8 w-8 rounded object-cover border border-neutral-200 shrink-0"
                                />
                                <input
                                  value={sub.name}
                                  onChange={(e) => {
                                    const next = [...editingCategory.subcategories];
                                    next[idx] = { ...sub, name: e.target.value };
                                    setEditingCategory({ ...editingCategory, subcategories: next });
                                  }}
                                  className="flex-1 rounded border border-neutral-300 bg-white px-2 py-1"
                                />
                                <input
                                  value={sub.slug}
                                  onChange={(e) => {
                                    const next = [...editingCategory.subcategories];
                                    next[idx] = { ...sub, slug: e.target.value };
                                    setEditingCategory({ ...editingCategory, subcategories: next });
                                  }}
                                  className="w-28 rounded border border-neutral-300 bg-white px-2 py-1 font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCategory({
                                      ...editingCategory,
                                      subcategories: editingCategory.subcategories.filter((_, i) => i !== idx),
                                    });
                                  }}
                                  className="rounded p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Remove subcategory"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  value={sub.imageUrl || ''}
                                  placeholder="Subcategory image URL..."
                                  onChange={(e) => {
                                    const next = [...editingCategory.subcategories];
                                    next[idx] = { ...sub, imageUrl: e.target.value };
                                    setEditingCategory({ ...editingCategory, subcategories: next });
                                  }}
                                  className="flex-1 rounded border border-neutral-300 bg-[#F5F6F8] px-2 py-1 font-mono text-[11px]"
                                />
                                <label className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2 py-1 text-[11px] font-bold cursor-pointer hover:bg-[#F5F6F8]">
                                  <Upload className="h-3 w-3" />
                                  Upload
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      if (!f) return;
                                      const url = await readImageFileAsDataUrl(f);
                                      const next = [...editingCategory.subcategories];
                                      next[idx] = { ...sub, imageUrl: url };
                                      setEditingCategory({ ...editingCategory, subcategories: next });
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-200">
                        <label className="inline-flex items-center gap-2 font-bold text-[#101419] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingCategory.isActive}
                            onChange={(e) => setEditingCategory({ ...editingCategory, isActive: e.target.checked })}
                          />
                          Visible on Storefront
                        </label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCategory(null)}
                            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/categories/${editingCategory.id}`, {
                                method: 'PUT',
                                body: JSON.stringify(editingCategory),
                              });
                              if (res.ok) {
                                notify('Category updated.');
                                setEditingCategory(null);
                                loadDashboard();
                                onRefreshStorefront();
                              } else {
                                const err = await res.json();
                                notify(err.error || 'Failed to update category.');
                              }
                            }}
                            className="rounded-lg bg-[#FFC107] px-4 py-1.5 font-extrabold text-[#101419] cursor-pointer"
                          >
                            Save Category
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-neutral-200">
                    {data.categories.map((c) => (
                      <div key={c.id} className="py-3 flex justify-between items-center gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#101419]">{c.name}</span>
                            {!c.isActive && (
                              <span className="rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-700">
                                Hidden
                              </span>
                            )}
                          </div>
                          <div className="text-neutral-500">
                            {c.subcategories.length} subcategories · <span className="font-mono">{c.slug}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategory(c);
                              setNewSubcatName('');
                            }}
                            className="rounded border border-neutral-300 bg-white px-2.5 py-1 font-bold text-[#101419] hover:border-[#FFC107] hover:bg-[#FFFBEB] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                              if (res.ok) {
                                notify('Category deleted.');
                                loadDashboard();
                                onRefreshStorefront();
                              } else {
                                const err = await res.json();
                                notify(err.error || 'Cannot delete category.');
                              }
                            }}
                            className="rounded border border-neutral-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete category"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Manage Brands */}
                <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#101419]">Manage Brands</h3>
                    <span className="text-[11px] text-neutral-500">{data.brands.length} brands</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={newBrandName}
                      onChange={(e) => setNewBrandName(e.target.value)}
                      placeholder="New Brand Name"
                      className="flex-1 min-w-[140px] rounded-lg border border-neutral-300 px-3 py-2"
                    />
                    <input
                      value={newBrandCountry}
                      onChange={(e) => setNewBrandCountry(e.target.value)}
                      placeholder="Country"
                      className="w-28 rounded-lg border border-neutral-300 px-3 py-2"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newBrandName.trim()) return;
                        const res = await authFetch('/api/admin/brands', {
                          method: 'POST',
                          body: JSON.stringify({ name: newBrandName, country: newBrandCountry || 'India' }),
                        });
                        if (res.ok) {
                          setNewBrandName('');
                          notify('Brand added.');
                          loadDashboard();
                          onRefreshStorefront();
                        } else {
                          const err = await res.json();
                          notify(err.error || 'Could not add brand.');
                        }
                      }}
                      className="rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  {/* Brand Edit Card */}
                  {editingBrand && (
                    <div className="rounded-xl border-2 border-[#FFC107] bg-[#FFFBEB] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#101419]">
                          Editing Brand: {editingBrand.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingBrand(null)}
                          className="text-xs font-bold text-neutral-600 hover:text-[#101419] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-bold text-neutral-700">Brand Name</label>
                          <input
                            value={editingBrand.name}
                            onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-neutral-700">URL Slug</label>
                          <input
                            value={editingBrand.slug}
                            onChange={(e) => setEditingBrand({ ...editingBrand, slug: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-neutral-700">Country</label>
                          <input
                            value={editingBrand.country}
                            onChange={(e) => setEditingBrand({ ...editingBrand, country: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div className="flex items-end gap-4 pb-2">
                          <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingBrand.featured}
                              onChange={(e) => setEditingBrand({ ...editingBrand, featured: e.target.checked })}
                            />
                            Featured
                          </label>
                          <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingBrand.isActive}
                              onChange={(e) => setEditingBrand({ ...editingBrand, isActive: e.target.checked })}
                            />
                            Active
                          </label>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-neutral-700">Description</label>
                          <textarea
                            rows={2}
                            value={editingBrand.description}
                            onChange={(e) => setEditingBrand({ ...editingBrand, description: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-2 border-t border-amber-200">
                        <button
                          type="button"
                          onClick={() => setEditingBrand(null)}
                          className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authFetch(`/api/admin/brands/${editingBrand.id}`, {
                              method: 'PUT',
                              body: JSON.stringify(editingBrand),
                            });
                            if (res.ok) {
                              notify('Brand updated.');
                              setEditingBrand(null);
                              loadDashboard();
                              onRefreshStorefront();
                            } else {
                              const err = await res.json();
                              notify(err.error || 'Failed to update brand.');
                            }
                          }}
                          className="rounded-lg bg-[#FFC107] px-4 py-1.5 font-extrabold text-[#101419] cursor-pointer"
                        >
                          Save Brand
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-neutral-200">
                    {data.brands.map((b) => (
                      <div key={b.id} className="py-3 flex justify-between items-center gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#101419]">{b.name}</span>
                            {b.featured && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-[#101419]">
                                Featured
                              </span>
                            )}
                            {!b.isActive && (
                              <span className="rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-700">
                                Hidden
                              </span>
                            )}
                          </div>
                          <div className="text-neutral-500">
                            {b.country} · <span className="font-mono">{b.slug}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingBrand(b)}
                            className="rounded border border-neutral-300 bg-white px-2.5 py-1 font-bold text-[#101419] hover:border-[#FFC107] hover:bg-[#FFFBEB] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/brands/${b.id}`, { method: 'DELETE' });
                              if (res.ok) {
                                notify('Brand deleted.');
                                loadDashboard();
                                onRefreshStorefront();
                              } else {
                                const err = await res.json();
                                notify(err.error || 'Cannot delete brand.');
                              }
                            }}
                            className="rounded border border-neutral-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete brand"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {data && section === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-[#101419]">Orders, Dispatch & Logistics</h2>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="all">All Order Statuses ({data.orders.length})</option>
                  {['new', 'confirmed', 'packing', 'ready_to_dispatch', 'shipped', 'in_transit', 'delivered', 'cancelled', 'return_requested', 'returned'].map((st) => (
                    <option key={st} value={st}>{st.replace(/_/g, ' ').toUpperCase()}</option>
                  ))}
                </select>
              </div>

              {filteredOrders.map((ord) => (
                <div key={ord.id} className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                    <div>
                      <div className="font-mono text-sm font-extrabold text-[#101419]">
                        {ord.orderNumber} · {ord.customerName}
                      </div>
                      <div className="text-neutral-500">
                        {ord.shippingAddress.city}, {ord.shippingAddress.pincode} · {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus}) · AWB:{' '}
                        <span className="font-mono">{ord.awbNumber || 'Unassigned'}</span>
                      </div>
                      {ord.paymentMethod === 'cod' && (ord.advancePaidInr ?? 0) > 0 && (
                        <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                          10% Advance Paid: <span className="font-mono">{formatINR(ord.advancePaidInr!)}</span> · COD Balance Due:{' '}
                          <span className="font-mono">{formatINR(ord.codBalanceInr ?? 0)}</span>
                        </div>
                      )}
                    </div>
                    <div className="font-mono text-base font-extrabold">{formatINR(ord.totalInr)}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={ord.orderStatus}
                      onChange={(e) => handleOrderUpdate(ord.id, { orderStatus: e.target.value })}
                      className="rounded-lg border border-neutral-300 bg-[#F5F6F8] px-3 py-1.5 font-bold"
                    >
                      {['new', 'confirmed', 'packing', 'ready_to_dispatch', 'shipped', 'in_transit', 'delivered', 'cancelled', 'return_requested', 'returned'].map((st) => (
                        <option key={st} value={st}>{st.replace(/_/g, ' ').toUpperCase()}</option>
                      ))}
                    </select>

                    {ord.paymentMethod === 'cod' && ord.paymentStatus === 'cod_pending' && (
                      <button
                        type="button"
                        onClick={() => handleOrderUpdate(ord.id, { paymentStatus: 'cod_settled' })}
                        className="rounded-lg border border-emerald-600 px-3 py-1.5 font-bold text-emerald-700 cursor-pointer"
                      >
                        Mark COD Settled
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDispatchOrder(ord.id, ord.courierPartner)}
                      className="rounded-lg bg-[#FFC107] px-3 py-1.5 font-extrabold text-[#101419] cursor-pointer"
                    >
                      Generate Delhivery AWB
                    </button>
                    <button type="button" onClick={() => onOpenDoc('invoice', ord)} className="rounded-lg border border-neutral-300 px-3 py-1.5 font-bold cursor-pointer">
                      GST Invoice
                    </button>
                    <button type="button" onClick={() => onOpenDoc('packing_slip', ord)} className="rounded-lg border border-neutral-300 px-3 py-1.5 font-bold cursor-pointer">
                      Packing Slip
                    </button>
                    <button type="button" onClick={() => onOpenDoc('shipping_label', ord)} className="rounded-lg border border-neutral-300 px-3 py-1.5 font-bold cursor-pointer">
                      Shipping Label
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data && section === 'inventory' && (
            <div className="space-y-6">
              <form onSubmit={handleStockAdjustment} className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                <h2 className="text-base font-extrabold text-[#101419]">Warehouse Stock Adjustment</h2>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <select value={adjProdId} onChange={(e) => setAdjProdId(Number(e.target.value))} className="sm:col-span-2 rounded-lg border border-neutral-300 px-3 py-2">
                    {data.products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
                  </select>
                  <select value={adjField} onChange={(e) => setAdjField(e.target.value as typeof adjField)} className="rounded-lg border border-neutral-300 px-3 py-2">
                    <option value="available">Available Stock</option>
                    <option value="incoming">Incoming Stock</option>
                    <option value="damaged">Damaged Stock</option>
                  </select>
                  <input type="number" value={adjDelta} onChange={(e) => setAdjDelta(Number(e.target.value))} className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  <input value={adjWarehouse} onChange={(e) => setAdjWarehouse(e.target.value)} className="rounded-lg border border-neutral-300 px-3 py-2" />
                </div>
                <div className="flex gap-3">
                  <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Adjustment reason" className="flex-1 rounded-lg border border-neutral-300 px-3 py-2" />
                  <button type="submit" className="rounded-lg bg-[#FFC107] px-5 py-2 font-extrabold text-[#101419] cursor-pointer">
                    Apply Stock Change
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-neutral-200 bg-white overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F5F6F8] border-b border-neutral-200">
                      <th className="p-3 text-left">SKU & Warehouse</th>
                      <th className="p-3 text-right">Available</th>
                      <th className="p-3 text-right">Reserved</th>
                      <th className="p-3 text-right">Incoming</th>
                      <th className="p-3 text-right">Damaged</th>
                      <th className="p-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 font-mono">
                    {data.products.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-sans">
                          <div className="font-bold">{p.sku} · {p.name}</div>
                          <div className="text-neutral-500">{p.warehouseLocation}</div>
                        </td>
                        <td className="p-3 text-right font-bold">{p.stockAvailable}</td>
                        <td className="p-3 text-right">{p.stockReserved}</td>
                        <td className="p-3 text-right">{p.stockIncoming}</td>
                        <td className="p-3 text-right">{p.stockDamaged}</td>
                        <td className="p-3 font-sans">
                          {p.stockAvailable <= p.lowStockThreshold ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#FF8500]">
                              <AlertTriangle className="h-3.5 w-3.5" /> Low Stock
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700">Healthy</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {data && section === 'quotations' && (
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-[#101419]">B2B Quotations & RFQ Pipeline</h2>
              {data.quotations.map((q) => (
                <div key={q.id} className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-sm font-extrabold text-[#101419]">
                        {q.quoteNumber} · {q.companyName}
                      </div>
                      <div className="text-neutral-600">{q.customerName} · {q.phone} · {q.deliveryLocation}</div>
                      <div className="mt-1 text-neutral-700">{q.productRequirements} (Qty: {q.requestedQuantity})</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-base font-extrabold">{formatINR(q.totalInr)}</div>
                      <div className="font-bold uppercase text-[#FF8500]">{q.status}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuote(q);
                        setQuoteUnitPrice(q.lineItems[0]?.unitPriceInr || 25000);
                      }}
                      className="rounded-lg bg-[#101419] px-3 py-1.5 font-bold text-[#FFC107] cursor-pointer"
                    >
                      Set Price & Send Quote
                    </button>
                    <button type="button" onClick={() => onOpenDoc('quotation', undefined, q)} className="rounded-lg border border-neutral-300 px-3 py-1.5 font-bold cursor-pointer">
                      Print / PDF Quotation
                    </button>
                    {!q.convertedOrderId && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await authFetch(`/api/admin/quotations/${q.id}/convert`, { method: 'POST' });
                          if (res.ok) {
                            notify('Quotation converted to live Order!');
                            loadDashboard();
                          }
                        }}
                        className="rounded-lg bg-[#FFC107] px-3 py-1.5 font-extrabold text-[#101419] cursor-pointer"
                      >
                        Convert to Order
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {editingQuote && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                  <div className="w-full max-w-md rounded-xl bg-white p-6 space-y-4 text-xs">
                    <h3 className="text-base font-extrabold">Price Quotation {editingQuote.quoteNumber}</h3>
                    <div>
                      <label className="font-bold text-neutral-700">Unit Rate (INR, Incl. GST)</label>
                      <input type="number" value={quoteUnitPrice} onChange={(e) => setQuoteUnitPrice(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm" />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingQuote(null)} className="rounded-lg border border-neutral-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                      <button
                        type="button"
                        onClick={async () => {
                          const lineItems = [{ sku: 'B2B-RFQ', name: editingQuote.productRequirements.slice(0, 80), qty: editingQuote.requestedQuantity, unitPriceInr: quoteUnitPrice, gstRate: 18 }];
                          await authFetch(`/api/admin/quotations/${editingQuote.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ lineItems, status: 'sent' }),
                          });
                          setEditingQuote(null);
                          notify('Quotation priced & marked sent.');
                          loadDashboard();
                        }}
                        className="rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer"
                      >
                        Save & Mark Sent
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {data && section === 'marketing' && (
            <div className="space-y-6">
              {/* Coupons */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                <h3 className="text-base font-extrabold text-[#101419]">Coupons & Discounts</h3>
                <div className="flex flex-wrap gap-2">
                  <input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="CODE (e.g. SITE15)" className="rounded-lg border border-neutral-300 px-3 py-2 font-mono uppercase" />
                  <select value={couponType} onChange={(e) => setCouponType(e.target.value as 'percent' | 'flat')} className="rounded-lg border border-neutral-300 px-3 py-2">
                    <option value="percent">% Off</option>
                    <option value="flat">Flat INR Off</option>
                  </select>
                  <input type="number" value={couponDiscount} onChange={(e) => setCouponDiscount(Number(e.target.value))} className="w-24 rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!couponCode) return;
                      await authFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify({ code: couponCode, discountType: couponType, discountValue: couponDiscount }) });
                      setCouponCode('');
                      notify('Coupon created.');
                      loadDashboard();
                    }}
                    className="rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer"
                  >
                    Create Coupon
                  </button>
                </div>
                <div className="divide-y divide-neutral-200">
                  {data.coupons.map((c) => (
                    <div key={c.id} className="py-2.5 flex justify-between items-center">
                      <div>
                        <span className="font-mono font-bold text-[#101419]">{c.code}</span> · {c.discountValue}{c.discountType === 'percent' ? '%' : ' INR'} · Used {c.usedCount}/{c.usageLimit}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/coupons/${c.id}`, { method: 'PUT', body: JSON.stringify({ isActive: !c.isActive }) });
                          loadDashboard();
                        }}
                        className="font-bold text-[#FF8500] cursor-pointer"
                      >
                        {c.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Banners */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                <h3 className="text-base font-extrabold text-[#101419]">Homepage Banners</h3>
                {data.banners.map((b) => (
                  <div key={b.id} className="border border-neutral-200 rounded-lg p-3 space-y-2">
                    <div className="font-mono font-bold text-neutral-500">Slot: {b.slot}</div>
                    <input
                      defaultValue={b.title}
                      onBlur={async (e) => {
                        if (e.target.value !== b.title) {
                          await authFetch(`/api/admin/banners/${b.id}`, { method: 'PUT', body: JSON.stringify({ title: e.target.value }) });
                          notify('Banner title saved.');
                          onRefreshStorefront();
                        }
                      }}
                      className="w-full rounded border border-neutral-300 px-3 py-1.5 font-bold"
                    />
                  </div>
                ))}
              </div>

              {/* CMS Pages */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                <h3 className="text-base font-extrabold text-[#101419]">CMS Policy & Information Pages</h3>
                {data.cmsPages.map((pg) => (
                  <details key={pg.id} className="border border-neutral-200 rounded-lg p-3">
                    <summary className="font-bold cursor-pointer">{pg.title} (/{pg.slug})</summary>
                    <textarea
                      rows={4}
                      defaultValue={pg.content}
                      onBlur={async (e) => {
                        if (e.target.value !== pg.content) {
                          await authFetch(`/api/admin/cms/${pg.id}`, { method: 'PUT', body: JSON.stringify({ title: pg.title, content: e.target.value }) });
                          notify(`Updated ${pg.title}`);
                          onRefreshStorefront();
                        }
                      }}
                      className="mt-2 w-full rounded border border-neutral-300 p-2 text-xs"
                    />
                  </details>
                ))}
              </div>
            </div>
          )}

          {data && section === 'customers' && (
            <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
              <h2 className="text-base font-extrabold text-[#101419]">Customers, Employees & Role-Based Access Control</h2>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[#F5F6F8] border-b border-neutral-200">
                    <th className="p-3 text-left">User</th>
                    <th className="p-3 text-left">Company / GSTIN</th>
                    <th className="p-3 text-left">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3">
                        <div className="font-bold">{u.fullName || u.email}</div>
                        <div className="font-mono text-neutral-500">{u.email}</div>
                      </td>
                      <td className="p-3">{u.companyName || '—'} {u.gstin ? `· ${u.gstin}` : ''}</td>
                      <td className="p-3">
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            await authFetch(`/api/admin/users/${u.id}/role`, {
                              method: 'PUT',
                              body: JSON.stringify({ role: e.target.value, permissions: e.target.value === 'admin' ? ['all'] : [] }),
                            });
                            notify('Role updated.');
                            loadDashboard();
                          }}
                          className="rounded border border-neutral-300 px-2 py-1 font-bold"
                        >
                          <option value="customer">Customer</option>
                          <option value="staff">Staff</option>
                          <option value="manager">Manager</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && section === 'reviews_tickets' && (
            <div className="space-y-6 text-xs">
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                <h3 className="text-base font-extrabold text-[#101419]">Customer Reviews Moderation</h3>
                {data.reviews.map((r) => (
                  <div key={r.id} className="border-b border-neutral-200 pb-3 flex justify-between items-start gap-4">
                    <div>
                      <div className="font-bold">{r.title} ({r.rating}/5)</div>
                      <div className="text-neutral-600">{r.comment}</div>
                      <div className="text-neutral-500 mt-0.5">{r.authorName} · Status: <strong>{r.status}</strong></div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => { await authFetch(`/api/admin/reviews/${r.id}`, { method: 'PUT', body: JSON.stringify({ status: 'approved' }) }); loadDashboard(); }} className="rounded bg-emerald-700 px-2.5 py-1 font-bold text-white cursor-pointer">Approve</button>
                      <button type="button" onClick={async () => { await authFetch(`/api/admin/reviews/${r.id}`, { method: 'PUT', body: JSON.stringify({ status: 'rejected' }) }); loadDashboard(); }} className="rounded bg-neutral-200 px-2.5 py-1 font-bold text-[#101419] cursor-pointer">Reject</button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                <h3 className="text-base font-extrabold text-[#101419]">Support Tickets</h3>
                {data.tickets.map((t) => (
                  <div key={t.id} className="border border-neutral-200 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between font-bold">
                      <span>{t.ticketNumber} · {t.subject}</span>
                      <span className="uppercase text-[#FF8500]">{t.status}</span>
                    </div>
                    <p className="text-neutral-600">{t.message}</p>
                    <input
                      defaultValue={t.adminReply}
                      placeholder="Write support reply and press Enter..."
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          await authFetch(`/api/admin/tickets/${t.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ status: 'resolved', adminReply: (e.target as HTMLInputElement).value }),
                          });
                          notify('Ticket resolved & replied.');
                          loadDashboard();
                        }
                      }}
                      className="w-full rounded border border-neutral-300 px-3 py-1.5"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {data && section === 'settings' && settingsDraft && (
            <div className="space-y-6 text-xs">
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                <h3 className="text-base font-extrabold text-[#101419]">Business, Payment & Logistics Settings</h3>
                <div className="flex flex-wrap gap-3 text-xs">
                  <div className="rounded-lg bg-[#F5F6F8] px-3 py-2">
                    Razorpay Live Keys: <strong>{data.integrations.razorpayConfigured ? 'Configured' : 'Sandbox Verification Mode'}</strong>
                  </div>
                  <div className="rounded-lg bg-[#F5F6F8] px-3 py-2">
                    Delhivery Live API: <strong>{data.integrations.delhiveryConfigured ? 'Connected' : 'Calculated Zone Freight Mode'}</strong>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-bold text-neutral-700">Legal Business Name</label>
                    <input value={settingsDraft.legalName} onChange={(e) => setSettingsDraft({ ...settingsDraft, legalName: e.target.value })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">Seller GSTIN</label>
                    <input value={settingsDraft.gstin} onChange={(e) => setSettingsDraft({ ...settingsDraft, gstin: e.target.value })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">WhatsApp Business Number (with country code)</label>
                    <input value={settingsDraft.whatsappNumber} onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">Support Phone & Email</label>
                    <input value={settingsDraft.supportPhone} onChange={(e) => setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">COD Max Order Limit (INR)</label>
                    <input type="number" value={settingsDraft.codMaxOrderInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, codMaxOrderInr: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">Free Shipping Threshold (INR)</label>
                    <input type="number" value={settingsDraft.freeShippingThresholdInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, freeShippingThresholdInr: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                  </div>
                </div>
                <label className="flex items-center gap-2 font-bold">
                  <input type="checkbox" checked={settingsDraft.codEnabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, codEnabled: e.target.checked })} />
                  Enable Cash on Delivery (COD)
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(settingsDraft) });
                    notify('Settings updated.');
                    onRefreshStorefront();
                  }}
                  className="rounded-lg bg-[#FFC107] px-5 py-2.5 font-extrabold text-[#101419] cursor-pointer"
                >
                  Save Business Settings
                </button>
              </div>

              {/* Audit Logs */}
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3">
                <h3 className="text-base font-extrabold text-[#101419]">Security & Admin Audit Logs</h3>
                <div className="max-h-60 overflow-y-auto divide-y divide-neutral-200 font-mono text-[11px]">
                  {data.auditLogs.map((log) => (
                    <div key={log.id} className="py-2 flex justify-between gap-4">
                      <span><strong>{log.action}</strong> · {log.entityType} ({log.entityId}) — {log.details}</span>
                      <span className="text-neutral-500 shrink-0">{log.actorEmail}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
