import { useEffect, useState } from 'react';
import {
  FileText,
  Heart,
  LogOut,
  Mail,
  MapPin,
  Package,
  Plus,
  ShieldCheck,
  Ticket,
  Trash2,
  User,
} from 'lucide-react';
import type {
  Brand,
  Category,
  Order,
  Product,
  Quotation,
  SavedAddress,
  SupportTicket,
  UserProfile,
  ViewRoute,
} from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatINR } from '../utils/format.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface AccountPageProps {
  initialTab?: 'profile' | 'orders' | 'addresses' | 'wishlist' | 'tickets' | 'quotations';
  user: UserProfile | null;
  products: Product[];
  brands: Brand[];
  categories: Category[];
  wishlistIds: number[];
  recentlyViewedIds: number[];
  compareIds: number[];
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigate: (route: ViewRoute) => void;
  onOpenInvoice: (order: Order) => void;
  onOpenQuote: (quote: Quotation) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
  onUserUpdated: (user: UserProfile) => void;
}

export function AccountPage({
  initialTab = 'orders',
  user,
  products,
  brands,
  categories,
  wishlistIds,
  recentlyViewedIds,
  compareIds,
  onSignIn,
  onSignOut,
  onNavigate,
  onOpenInvoice,
  onOpenQuote,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onUserUpdated,
}: AccountPageProps) {
  const [tab, setTab] = useState(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(false);

  // Profile fields
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [gstin, setGstin] = useState(user?.gstin || '');
  const [addresses, setAddresses] = useState<SavedAddress[]>(user?.addresses || []);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  // New Address form
  const [newLabel, setNewLabel] = useState('Warehouse');
  const [newLine1, setNewLine1] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('');
  const [newPin, setNewPin] = useState('');

  // Cancel / Return modal
  const [actionOrder, setActionOrder] = useState<{ order: Order; action: 'cancel' | 'return' } | null>(null);
  const [actionReason, setActionReason] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setEmail(user.email || '');
    setPhone(user.phone);
    setCompanyName(user.companyName);
    setGstin(user.gstin);
    setAddresses(user.addresses || []);

    const load = async () => {
      setLoading(true);
      try {
        const res = await authFetch('/api/account/me');
        if (res.ok) {
          const data = await res.json();
          setOrders(data.orders || []);
          setTickets(data.tickets || []);
          setQuotations(data.quotations || []);
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user]);

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));
  const recentProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const saveProfile = async (nextAddresses?: SavedAddress[]) => {
    setProfileMsg('');
    setProfileError('');
    try {
      const res = await authFetch('/api/account/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          email: email.trim(),
          phone,
          companyName,
          gstin,
          addresses: nextAddresses || addresses,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onUserUpdated(data.user);
        setEmail(data.user.email || '');
        setAddresses(data.user.addresses || []);
        setProfileMsg('Account profile saved successfully.');
      } else {
        setProfileError(data.error || 'Could not update profile.');
      }
    } catch {
      setProfileError('Please sign in to save your account profile.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr: SavedAddress = {
      id: `addr_${Date.now()}`,
      label: newLabel,
      fullName: fullName || 'Recipient',
      phone: phone || '+91 9800000000',
      companyName,
      gstin,
      line1: newLine1,
      city: newCity,
      state: newState,
      pincode: newPin,
    };
    const next = [...addresses, addr];
    await saveProfile(next);
    setNewLine1('');
    setNewCity('');
    setNewState('');
    setNewPin('');
  };

  const handleOrderAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionOrder) return;
    try {
      const res = await authFetch(`/api/account/orders/${actionOrder.order.id}/request`, {
        method: 'POST',
        body: JSON.stringify({ action: actionOrder.action, reason: actionReason }),
      });
      if (res.ok) {
        const data = await res.json();
        setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
        setActionOrder(null);
        setActionReason('');
      }
    } catch {
      // silent
    }
  };

  if (!user && tab !== 'wishlist') {
    return (
      <div className="bg-[#F5F6F8] min-h-screen py-14">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center space-y-5">
            <User className="h-10 w-10 mx-auto text-[#101419]" />
            <h1 className="text-2xl font-extrabold text-[#101419]">Customer Account & GST Portal</h1>
            <p className="text-sm text-neutral-600">
              Sign in with your mobile number OTP to view your machinery orders, download GST invoices, add your email ID, and manage warehouse addresses.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-lg bg-[#FFC107] px-6 py-3 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
              >
                Sign In with Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'track-order' })}
                className="rounded-lg border border-neutral-300 px-5 py-3 text-sm font-bold text-[#101419] cursor-pointer"
              >
                Track Guest Order
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isPhoneLoginUser = Boolean(user?.uid?.startsWith('phone:'));

  return (
    <div className="bg-[#F5F6F8] min-h-screen py-8">
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 space-y-6">
        <div className="rounded-xl bg-[#101419] text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#FFC107]">MACHINZO BUYER ACCOUNT</div>
            <h1 className="text-xl font-extrabold mt-1">
              {user ? user.fullName || user.phone || user.email : 'Saved Wishlist & Recent Equipment'}
            </h1>
            {user && (
              <p className="text-xs text-neutral-400 font-mono mt-0.5">
                {[user.phone, user.email, user.gstin ? `GSTIN: ${user.gstin}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          {user && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          )}
        </div>

        {user && !user.email && tab !== 'profile' && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <Mail className="h-4 w-4 text-amber-700 shrink-0" />
              <span>Add your Email ID in Profile &amp; GSTIN to receive GST tax invoices and order updates.</span>
            </div>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className="rounded-lg bg-[#101419] px-3.5 py-1.5 font-bold text-[#FFC107] cursor-pointer"
            >
              Add Email ID
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar Tabs */}
          <aside className="lg:col-span-3 space-y-1.5">
            {(
              [
                { id: 'orders', label: 'My Orders & Invoices', icon: Package },
                { id: 'profile', label: 'Profile & GSTIN', icon: User },
                { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
                { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: Heart },
                { id: 'quotations', label: 'B2B Quotations', icon: FileText },
                { id: 'tickets', label: 'Support Tickets', icon: Ticket },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-xs font-bold cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#101419] text-[#FFC107]'
                      : 'bg-white border border-neutral-200 text-[#101419] hover:bg-neutral-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Active Tab Content */}
          <div className="lg:col-span-9 space-y-6">
            {tab === 'orders' && (
              <div className="space-y-4">
                {loading && <p className="text-xs text-neutral-500">Loading orders...</p>}
                {!loading && orders.length === 0 ? (
                  <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center space-y-3">
                    <p className="text-sm font-bold text-[#101419]">No orders placed under this account yet.</p>
                    <button type="button" onClick={() => onNavigate({ name: 'catalog' })} className="rounded-lg bg-[#FFC107] px-5 py-2.5 text-xs font-extrabold text-[#101419] cursor-pointer">
                      Explore Equipment
                    </button>
                  </div>
                ) : (
                  orders.map((ord) => (
                    <div key={ord.id} className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                        <div>
                          <div className="font-mono text-sm font-extrabold text-[#101419]">{ord.orderNumber}</div>
                          <div className="text-xs text-neutral-500">
                            {ord.createdAt.slice(0, 10)} · {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus}) · Status:{' '}
                            <strong className="text-[#FF8500] uppercase">{ord.orderStatus.replace(/_/g, ' ')}</strong>
                          </div>
                        </div>
                        <div className="font-mono text-base font-extrabold text-[#101419]">{formatINR(ord.totalInr)}</div>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {ord.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span>{it.name} × {it.qty}</span>
                            <span className="font-mono">{formatINR(it.unitPriceInr * it.qty)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2">
                        <button type="button" onClick={() => onOpenInvoice(ord)} className="rounded-lg bg-[#FFC107] px-3.5 py-2 text-xs font-extrabold text-[#101419] cursor-pointer">
                          Download GST Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'track-order', initialOrderNumber: ord.orderNumber })}
                          className="rounded-lg bg-[#101419] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          Track Shipment
                        </button>
                        {['new', 'confirmed', 'packing'].includes(ord.orderStatus) && (
                          <button
                            type="button"
                            onClick={() => setActionOrder({ order: ord, action: 'cancel' })}
                            className="rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-bold text-red-600 cursor-pointer"
                          >
                            Cancel Order
                          </button>
                        )}
                        {ord.orderStatus === 'delivered' && (
                          <button
                            type="button"
                            onClick={() => setActionOrder({ order: ord, action: 'return' })}
                            className="rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-bold text-[#101419] cursor-pointer"
                          >
                            Request Return / Refund
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'profile' && (
              <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                <h2 className="text-base font-extrabold text-[#101419]">Business &amp; Personal Profile</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-bold text-neutral-700">Full Name</label>
                    <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter your full name" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="flex items-center justify-between font-bold text-neutral-700">
                      <span>Mobile Number</span>
                      {isPhoneLoginUser && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          OTP Verified
                        </span>
                      )}
                    </label>
                    <input
                      value={phone}
                      readOnly={isPhoneLoginUser}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className={`mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm font-mono ${
                        isPhoneLoginUser ? 'bg-[#F5F6F8] text-neutral-700 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-neutral-700">Email ID (for GST Invoices &amp; Order Updates)</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">Company Name</label>
                    <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Optional B2B Company Name" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="font-bold text-neutral-700">GSTIN</label>
                    <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} placeholder="15-Digit GSTIN (Optional)" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm uppercase" />
                  </div>
                </div>
                <button type="button" onClick={() => saveProfile()} className="rounded-lg bg-[#FFC107] px-5 py-2.5 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer">
                  Save Profile
                </button>
                {profileMsg && <p className="font-semibold text-emerald-700">{profileMsg}</p>}
                {profileError && <p className="font-semibold text-red-700">{profileError}</p>}
              </div>
            )}

            {tab === 'addresses' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div key={addr.id} className="rounded-xl border border-neutral-200 bg-white p-4 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-extrabold text-[#101419]">{addr.label}</div>
                        <div className="mt-1 text-neutral-700">{addr.line1}</div>
                        <div className="text-neutral-600">{addr.city}, {addr.state} — {addr.pincode}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => saveProfile(addresses.filter((a) => a.id !== addr.id))}
                        className="text-neutral-400 hover:text-red-600 h-fit cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddAddress} className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 text-xs">
                  <h3 className="text-sm font-extrabold text-[#101419]">Add Site / Warehouse Address</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input required value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Label (e.g. Site Office)" className="rounded-lg border border-neutral-300 px-3 py-2" />
                    <input required maxLength={6} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} placeholder="6-Digit PIN *" className="rounded-lg border border-neutral-300 px-3 py-2 font-mono" />
                    <input required value={newLine1} onChange={(e) => setNewLine1(e.target.value)} placeholder="Plot / Street Address *" className="sm:col-span-2 rounded-lg border border-neutral-300 px-3 py-2" />
                    <input required value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="City *" className="rounded-lg border border-neutral-300 px-3 py-2" />
                    <input required value={newState} onChange={(e) => setNewState(e.target.value)} placeholder="State *" className="rounded-lg border border-neutral-300 px-3 py-2" />
                  </div>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] cursor-pointer">
                    <Plus className="h-3.5 w-3.5" />
                    Save Address
                  </button>
                </form>
              </div>
            )}

            {tab === 'wishlist' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-lg font-extrabold text-[#101419] mb-4">Saved Wishlist</h2>
                  {wishlistProducts.length === 0 ? (
                    <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-600">
                      No saved equipment yet. Click the heart icon on any product card to save it here.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {wishlistProducts.map((p) => (
                        <ProductCard
                          key={p.id}
                          product={p}
                          brand={brandMap.get(p.brandId)}
                          category={catMap.get(p.categoryId)}
                          isWishlisted={true}
                          isCompared={compareIds.includes(p.id)}
                          onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                          onAddToCart={onAddToCart}
                          onToggleWishlist={onToggleWishlist}
                          onToggleCompare={onToggleCompare}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {recentProducts.length > 0 && (
                  <div>
                    <h2 className="text-lg font-extrabold text-[#101419] mb-4">Recently Viewed Equipment</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {recentProducts.map((p) => (
                        <ProductCard
                          key={p.id}
                          product={p}
                          brand={brandMap.get(p.brandId)}
                          category={catMap.get(p.categoryId)}
                          isWishlisted={wishlistIds.includes(p.id)}
                          isCompared={compareIds.includes(p.id)}
                          onOpenProduct={(slug) => onNavigate({ name: 'product', slug })}
                          onAddToCart={onAddToCart}
                          onToggleWishlist={onToggleWishlist}
                          onToggleCompare={onToggleCompare}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'quotations' && (
              <div className="space-y-4">
                {quotations.length === 0 ? (
                  <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center space-y-3 text-xs">
                    <p className="font-bold text-sm text-[#101419]">No bulk quotations submitted yet.</p>
                    <button type="button" onClick={() => onNavigate({ name: 'bulk-orders' })} className="rounded-lg bg-[#FFC107] px-5 py-2.5 font-extrabold text-[#101419] cursor-pointer">
                      Request Bulk Quote
                    </button>
                  </div>
                ) : (
                  quotations.map((q) => (
                    <div key={q.id} className="rounded-xl border border-neutral-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="font-mono font-extrabold text-sm text-[#101419]">{q.quoteNumber}</div>
                        <div className="text-neutral-600 mt-0.5">{q.productRequirements}</div>
                        <div className="text-neutral-500 mt-0.5">Qty: {q.requestedQuantity} · Status: <strong className="uppercase">{q.status}</strong></div>
                      </div>
                      <button type="button" onClick={() => onOpenQuote(q)} className="rounded-lg bg-[#FFC107] px-4 py-2 font-extrabold text-[#101419] cursor-pointer">
                        View Quote PDF
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'tickets' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-base font-extrabold text-[#101419]">My Support Tickets</h2>
                  <button type="button" onClick={() => onNavigate({ name: 'support' })} className="rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] cursor-pointer">
                    New Support Ticket
                  </button>
                </div>
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-neutral-200 bg-white p-5 text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="font-mono font-bold text-[#101419]">{t.ticketNumber} · {t.subject}</span>
                      <span className="font-bold uppercase text-[#FF8500]">{t.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-neutral-600">{t.message}</p>
                    {t.adminReply && (
                      <div className="rounded-lg bg-[#F5F6F8] p-3 text-neutral-800">
                        <strong>Support Reply:</strong> {t.adminReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancel / Return Request Modal */}
      {actionOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleOrderAction} className="w-full max-w-md rounded-xl bg-white p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#101419]">
              {actionOrder.action === 'cancel' ? 'Cancel Order' : 'Request Return & Refund'} ({actionOrder.order.orderNumber})
            </h3>
            <textarea
              required
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Provide reason for cancellation or return inspection..."
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs"
            />
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setActionOrder(null)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-bold cursor-pointer">
                Close
              </button>
              <button type="submit" className="rounded-lg bg-[#FFC107] px-4 py-2 text-xs font-extrabold text-[#101419] cursor-pointer">
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
