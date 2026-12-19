import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Lock,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  CartItem,
  Order,
  ServiceabilityResult,
  SiteSettings,
  UserProfile,
  ViewRoute,
} from '../types.ts';
import { calcBaseAndGst, formatINR, validateGstin } from '../utils/format.ts';
import { optionalAuthFetch } from '../lib/firebase.ts';

interface CartCheckoutPageProps {
  mode: 'cart' | 'checkout';
  cart: CartItem[];
  user: UserProfile | null;
  settings: SiteSettings;
  onUpdateQty: (sku: string, qty: number) => void;
  onRemoveItem: (sku: string) => void;
  onClearCart: () => void;
  onNavigate: (route: ViewRoute) => void;
  onSignIn: () => void;
  onOpenInvoice: (order: Order) => void;
}

export function CartCheckoutPage({
  mode,
  cart,
  user,
  settings,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onNavigate,
  onSignIn,
  onOpenInvoice,
}: CartCheckoutPageProps) {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number; description: string } | null>(null);
  const [couponError, setCouponError] = useState('');

  // Checkout form state
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [guestEmail, setGuestEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [gstin, setGstin] = useState(user?.gstin || '');

  const defaultAddr = user?.addresses?.[0];
  const [shipLine1, setShipLine1] = useState(defaultAddr?.line1 || '');
  const [shipCity, setShipCity] = useState(defaultAddr?.city || '');
  const [shipState, setShipState] = useState(defaultAddr?.state || 'Maharashtra');
  const [shipPin, setShipPin] = useState(defaultAddr?.pincode || '400001');
  const [sameBilling, setSameBilling] = useState(true);
  const [billLine1, setBillLine1] = useState('');
  const [billCity, setBillCity] = useState('');
  const [billState, setBillState] = useState('');
  const [billPin, setBillPin] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'cod'>('razorpay');
  const [notes, setNotes] = useState('');
  const [shippingCheck, setShippingCheck] = useState<ServiceabilityResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Sandbox Razorpay verification modal state
  const [pendingRazorpay, setPendingRazorpay] = useState<{
    order: Order;
    razorpayOrderId: string;
    amountInr: number;
    isCodAdvance?: boolean;
    codBalanceInr?: number;
  } | null>(null);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.fullName);
      if (!guestEmail) setGuestEmail(user.email);
      if (!customerPhone) setCustomerPhone(user.phone);
      if (!companyName) setCompanyName(user.companyName);
      if (!gstin) setGstin(user.gstin);
    }
  }, [user]);

  const grossSubtotal = cart.reduce((sum, item) => sum + item.unitPriceInr * item.qty, 0);
  const totalWeightKg = cart.reduce((sum, item) => sum + item.weightKg * item.qty, 0);
  const discountInr = appliedCoupon?.discountInr || 0;
  const netInclusive = Math.max(0, grossSubtotal - discountInr);
  const { base: taxableSubtotal, gst: gstTotal } = calcBaseAndGst(netInclusive, 18);

  useEffect(() => {
    if (!/^[1-9][0-9]{5}$/.test(shipPin)) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/logistics/serviceability?pin=${shipPin}&weightKg=${Math.max(10, totalWeightKg)}&orderTotal=${netInclusive}`,
        );
        if (res.ok) {
          setShippingCheck(await res.json());
        }
      } catch {
        // ignore
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [shipPin, totalWeightKg, netInclusive]);

  const shippingInr = shippingCheck?.shippingInr ?? (netInclusive >= settings.freeShippingThresholdInr ? 0 : 650);
  const grandTotal = netInclusive + shippingInr;
  const codAdvanceInr = Math.round(grandTotal * 0.1);
  const codBalanceInr = Math.max(0, grandTotal - codAdvanceInr);
  const codAllowed = settings.codEnabled && grandTotal <= settings.codMaxOrderInr;

  const handleApplyCoupon = async () => {
    setCouponError('');
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput, subtotalInr: grossSubtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || 'Invalid coupon');
        setAppliedCoupon(null);
      } else {
        setAppliedCoupon(data);
      }
    } catch {
      setCouponError('Unable to validate coupon.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (gstin.trim() && !validateGstin(gstin)) {
      setCheckoutError('Enter a valid 15-character GSTIN (e.g. 27AAACM0000A1Z5) or leave blank.');
      return;
    }
    setSubmitting(true);
    try {
      const shippingAddress = {
        label: 'Delivery',
        fullName: customerName,
        phone: customerPhone,
        companyName,
        gstin,
        line1: shipLine1,
        city: shipCity,
        state: shipState,
        pincode: shipPin,
      };
      const billingAddress = sameBilling
        ? shippingAddress
        : {
            label: 'Billing',
            fullName: customerName,
            phone: customerPhone,
            companyName,
            gstin,
            line1: billLine1 || shipLine1,
            city: billCity || shipCity,
            state: billState || shipState,
            pincode: billPin || shipPin,
          };

      const res = await optionalAuthFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          guestEmail,
          customerName,
          customerPhone,
          companyName,
          gstin,
          billingAddress,
          shippingAddress,
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            qty: c.qty,
          })),
          couponCode: appliedCoupon?.code || '',
          paymentMethod,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Order submission failed.');
        return;
      }

      // Razorpay online payment verification (100% for Razorpay, 10% mandatory advance for COD)
      const isCodAdvance = paymentMethod === 'cod';
      setPendingRazorpay({
        order: data.order,
        razorpayOrderId: data.razorpay.razorpayOrderId,
        amountInr: data.razorpay?.amountInr ?? (isCodAdvance ? codAdvanceInr : data.order.totalInr),
        isCodAdvance,
        codBalanceInr: data.codBalanceInr ?? (isCodAdvance ? codBalanceInr : 0),
      });
    } catch {
      setCheckoutError('Network error while placing order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRazorpayVerification = async () => {
    if (!pendingRazorpay) return;
    setSubmitting(true);
    try {
      const paymentId = `pay_mcz_sandbox_${Date.now()}`;
      const res = await fetch('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: pendingRazorpay.order.id,
          razorpayOrderId: pendingRazorpay.razorpayOrderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: 'sandbox_verified',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Payment verification failed.');
        return;
      }
      setPendingRazorpay(null);
      onClearCart();
      onNavigate({ name: 'order-confirmation', order: data.order });
    } catch {
      setCheckoutError('Unable to verify online payment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-[#101419]">Your Industrial Equipment Cart is Empty</h1>
        <p className="text-sm text-neutral-600">
          Browse our power tools, concrete mixers, material handling pallet trucks, and lifting hoists.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'catalog' })}
            className="rounded-lg bg-[#FFC107] px-6 py-3 text-xs font-extrabold text-[#101419] cursor-pointer"
          >
            Browse Equipment Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'bulk-orders' })}
            className="rounded-lg border border-[#101419] px-6 py-3 text-xs font-bold text-[#101419] cursor-pointer"
          >
            Request Bulk Quote
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5F6F8] min-h-screen py-8">
      <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-extrabold text-[#101419]">
            {mode === 'cart' ? 'Shopping Cart' : 'Secure GST Checkout'}
          </h1>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'catalog' })}
            className="text-xs font-bold text-[#101419] underline hover:text-[#FF8500] cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Cart Items or Checkout Form */}
          <div className="lg:col-span-8 space-y-6">
            {mode === 'cart' ? (
              <div className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-200">
                {cart.map((item) => (
                  <div key={item.sku} className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-20 w-24 rounded-lg object-cover bg-[#F5F6F8] border border-neutral-200 shrink-0"
                      />
                      <div>
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'product', slug: item.slug })}
                          className="text-sm font-bold text-[#101419] hover:text-[#FF8500] text-left cursor-pointer"
                        >
                          {item.name}
                        </button>
                        <div className="mt-1 font-mono text-xs text-neutral-500">
                          SKU: {item.sku} · {item.variantLabel} · HSN: {item.hsnCode}
                        </div>
                        <div className="mt-1 font-mono text-sm font-extrabold text-[#101419]">
                          {formatINR(item.unitPriceInr)} <span className="text-xs font-normal text-neutral-500">(Incl. {item.gstRate}% GST)</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-end sm:self-center">
                      <div className="inline-flex items-center rounded-lg border border-neutral-300">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.sku, item.qty - 1)}
                          className="px-3 py-1.5 text-sm font-bold hover:bg-[#F5F6F8] cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-bold">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.sku, item.qty + 1)}
                          className="px-3 py-1.5 text-sm font-bold hover:bg-[#F5F6F8] cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <div className="w-24 text-right font-mono text-sm font-extrabold tabular-nums">
                        {formatINR(item.unitPriceInr * item.qty)}
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.sku)}
                        aria-label="Remove item"
                        className="p-2 text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-6">
                {!user && (
                  <div className="rounded-xl border border-neutral-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-neutral-700">
                      Checking out as <strong>Guest Buyer</strong>. Sign in with your mobile OTP to save addresses and track orders in your dashboard.
                    </div>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="rounded-lg bg-[#101419] px-4 py-2 text-xs font-bold text-[#FFC107] cursor-pointer"
                    >
                      Sign In with Mobile OTP
                    </button>
                  </div>
                )}

                {/* Contact & B2B GSTIN */}
                <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-[#101419]">1. Buyer Contact & GST Invoice Details</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="font-bold text-neutral-700">Full Name *</label>
                      <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Mobile Phone *</label>
                      <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+91 98..." className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Order Email (for GST Invoice) *</label>
                      <input required type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">Company Name (Optional B2B)</label>
                      <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="e.g. Apex InfraBuild Pvt Ltd" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-bold text-neutral-700">15-Digit Buyer GSTIN (For Input Tax Credit)</label>
                      <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} placeholder="27AAACM0000A1Z5 (Optional)" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm uppercase" />
                    </div>
                  </div>
                </div>

                {/* Shipping & Billing Address */}
                <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-[#101419]">2. Site / Warehouse Delivery Address</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="sm:col-span-2">
                      <label className="font-bold text-neutral-700">Street / Plot / Industrial Estate *</label>
                      <input required value={shipLine1} onChange={(e) => setShipLine1(e.target.value)} placeholder="Plot 12, MIDC Phase II" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">City *</label>
                      <input required value={shipCity} onChange={(e) => setShipCity(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">State *</label>
                      <input required value={shipState} onChange={(e) => setShipState(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="font-bold text-neutral-700">6-Digit PIN Code *</label>
                      <input required maxLength={6} value={shipPin} onChange={(e) => setShipPin(e.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm" />
                    </div>
                    <div className="flex items-end">
                      {shippingCheck && (
                        <div className="w-full rounded-lg bg-[#F5F6F8] px-3 py-2 text-xs">
                          <span className="font-bold">{shippingCheck.city}</span> · ETA {shippingCheck.estimatedDays} ·{' '}
                          <span className="font-mono font-bold">
                            {shippingCheck.shippingInr === 0 ? 'FREE Freight' : formatINR(shippingCheck.shippingInr)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 pt-2 cursor-pointer">
                    <input type="checkbox" checked={sameBilling} onChange={(e) => setSameBilling(e.target.checked)} className="accent-[#101419]" />
                    Billing address is same as delivery address
                  </label>

                  {!sameBilling && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-100 text-xs">
                      <div className="sm:col-span-2">
                        <label className="font-bold text-neutral-700">Billing Street Address *</label>
                        <input required value={billLine1} onChange={(e) => setBillLine1(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                      </div>
                      <div>
                        <label className="font-bold text-neutral-700">Billing City *</label>
                        <input required value={billCity} onChange={(e) => setBillCity(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                      </div>
                      <div>
                        <label className="font-bold text-neutral-700">Billing State & PIN *</label>
                        <div className="flex gap-2 mt-1">
                          <input required value={billState} onChange={(e) => setBillState(e.target.value)} placeholder="State" className="w-1/2 rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                          <input required maxLength={6} value={billPin} onChange={(e) => setBillPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN" className="w-1/2 rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Payment Method */}
                <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-[#101419]">3. Payment Method</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('razorpay')}
                      className={`rounded-xl border-2 p-4 text-left transition-colors cursor-pointer ${
                        paymentMethod === 'razorpay' ? 'border-[#101419] bg-[#F5F6F8]' : 'border-neutral-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#101419]">Razorpay Online</span>
                        <CreditCard className="h-4 w-4 text-[#FF8500]" />
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">UPI, Credit/Debit Cards, NetBanking, Corporate Cards</p>
                    </button>

                    <button
                      type="button"
                      disabled={!codAllowed}
                      onClick={() => setPaymentMethod('cod')}
                      className={`rounded-xl border-2 p-4 text-left transition-colors ${
                        paymentMethod === 'cod' ? 'border-[#101419] bg-[#FFFBEB]' : 'border-neutral-200'
                      } ${!codAllowed ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#101419]">Cash on Delivery (COD)</span>
                        <span className="rounded bg-[#FFC107] px-2 py-0.5 text-[10px] font-extrabold text-[#101419] shrink-0">
                          10% Advance
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">
                        {codAllowed
                          ? `Mandatory 10% advance (${formatINR(codAdvanceInr)}) online · Pay remaining 90% (${formatINR(codBalanceInr)}) on delivery`
                          : `Available up to ${formatINR(settings.codMaxOrderInr)}`}
                      </p>
                    </button>
                  </div>

                  {paymentMethod === 'cod' && codAllowed && (
                    <div className="rounded-xl border border-[#FFC107] bg-[#FFFBEB] p-4 text-xs space-y-2">
                      <div className="font-extrabold text-[#101419]">
                        COD Split Payment Summary (Mandatory 10% Token Advance)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="rounded-lg bg-white border border-amber-200 p-3">
                          <div className="text-neutral-500">Pay Now Online (10% Mandatory)</div>
                          <div className="font-mono text-base font-extrabold text-[#101419]">{formatINR(codAdvanceInr)}</div>
                        </div>
                        <div className="rounded-lg bg-white border border-neutral-200 p-3">
                          <div className="text-neutral-500">Pay Cash / UPI on Delivery (90%)</div>
                          <div className="font-mono text-base font-extrabold text-[#101419]">{formatINR(codBalanceInr)}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-bold text-neutral-700">Delivery / Site Instructions (Optional)</label>
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Forklift available at gate, call supervisor before arrival..." className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs" />
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Right Column: Order Summary & Coupons */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-5 sticky top-32">
              <h2 className="text-base font-extrabold text-[#101419]">Order & GST Summary</h2>

              {/* Coupon Input */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="h-3.5 w-3.5 text-neutral-400 absolute left-3 top-3" />
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon (MECH10 / BULK5000)"
                      className="w-full rounded-lg border border-neutral-300 pl-8 pr-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="rounded-lg bg-[#101419] px-4 py-2 text-xs font-bold text-[#FFC107] cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponError && <p className="text-xs text-red-600">{couponError}</p>}
                {appliedCoupon && (
                  <p className="text-xs font-semibold text-emerald-700">
                    {appliedCoupon.code} applied: -{formatINR(appliedCoupon.discountInr)}
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-neutral-200 pt-4 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Taxable Subtotal (Excl. GST)</span>
                  <span className="font-mono">{formatINR(taxableSubtotal)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>GST (18% ITC Eligible)</span>
                  <span className="font-mono">{formatINR(gstTotal)}</span>
                </div>
                {discountInr > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon Discount</span>
                    <span className="font-mono">-{formatINR(discountInr)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>Heavy Freight / Delivery</span>
                  <span className="font-mono">{shippingInr === 0 ? 'FREE' : formatINR(shippingInr)}</span>
                </div>
                <div className="flex justify-between border-t border-neutral-200 pt-3 text-base font-extrabold text-[#101419]">
                  <span>Total Order Value</span>
                  <span className="font-mono tabular-nums">{formatINR(grandTotal)}</span>
                </div>
                {mode === 'checkout' && paymentMethod === 'cod' && (
                  <div className="rounded-lg bg-[#FFFBEB] border border-amber-300 p-2.5 space-y-1">
                    <div className="flex justify-between font-extrabold text-[#101419]">
                      <span>Pay Now (10% COD Advance)</span>
                      <span className="font-mono">{formatINR(codAdvanceInr)}</span>
                    </div>
                    <div className="flex justify-between text-neutral-700">
                      <span>Balance on Delivery (90% COD)</span>
                      <span className="font-mono">{formatINR(codBalanceInr)}</span>
                    </div>
                  </div>
                )}
              </div>

              {checkoutError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
                  {checkoutError}
                </div>
              )}

              {mode === 'cart' ? (
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'checkout' })}
                  className="w-full rounded-lg bg-[#FFC107] py-3.5 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
                >
                  Proceed to GST Checkout
                </button>
              ) : (
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FFC107] py-3.5 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  {submitting
                    ? 'Processing Order...'
                    : paymentMethod === 'cod'
                      ? `Pay 10% COD Advance (${formatINR(codAdvanceInr)}) & Place Order`
                      : `Pay Securely via Razorpay (${formatINR(grandTotal)})`}
                </button>
              )}

              <div className="flex items-center gap-2 text-[11px] text-neutral-500 pt-1">
                <ShieldCheck className="h-4 w-4 text-[#FF8500] shrink-0" />
                <span>256-bit SSL secured checkout · Instant downloadable GST invoice</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Razorpay Verification Modal (Server-Verified Checkout Flow) */}
      {pendingRazorpay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <span className="text-sm font-extrabold text-[#101419]">
                {pendingRazorpay.isCodAdvance ? '10% Mandatory COD Advance Payment' : 'Razorpay Payment Authorization'}
              </span>
              <span className="font-mono text-xs text-neutral-500">{pendingRazorpay.razorpayOrderId}</span>
            </div>
            <div className="rounded-lg bg-[#F5F6F8] p-4 space-y-1 text-xs">
              <div className="text-neutral-600">Order Reference: <strong className="font-mono">{pendingRazorpay.order.orderNumber}</strong></div>
              <div className="text-lg font-extrabold font-mono text-[#101419]">{formatINR(pendingRazorpay.amountInr)}</div>
              {pendingRazorpay.isCodAdvance && (
                <div className="font-semibold text-[#101419]">
                  10% Advance Paid Now · Remaining 90% COD Balance on Delivery:{' '}
                  <span className="font-mono">{formatINR(pendingRazorpay.codBalanceInr || 0)}</span>
                </div>
              )}
              <div className="text-neutral-500">Supports UPI, RuPay/Visa/Mastercard, and Corporate NetBanking</div>
            </div>
            <p className="text-xs text-neutral-600">
              {pendingRazorpay.isCodAdvance
                ? 'Complete this mandatory 10% advance payment to confirm your COD order and schedule dispatch.'
                : 'Click below to complete server-side signature verification and generate your confirmed GST Tax Invoice.'}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCompleteRazorpayVerification}
                className="flex-1 rounded-lg bg-[#FFC107] py-3 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
              >
                {submitting
                  ? 'Verifying Signature...'
                  : pendingRazorpay.isCodAdvance
                    ? `Pay ${formatINR(pendingRazorpay.amountInr)} & Confirm COD Order`
                    : 'Authorize & Complete Payment'}
              </button>
              <button
                type="button"
                onClick={() => setPendingRazorpay(null)}
                className="rounded-lg border border-neutral-300 px-4 py-3 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface OrderConfirmationPageProps {
  order: Order;
  onNavigate: (route: ViewRoute) => void;
  onOpenInvoice: (order: Order) => void;
}

export function OrderConfirmationPage({ order, onNavigate, onOpenInvoice }: OrderConfirmationPageProps) {
  return (
    <div className="bg-[#F5F6F8] min-h-screen py-12">
      <div className="mx-auto max-w-3xl px-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-bold text-emerald-700">ORDER CONFIRMED</p>
              <h1 className="text-2xl font-extrabold text-[#101419]">
                Thank you, {order.customerName}
              </h1>
              <p className="mt-1 text-sm text-neutral-600">
                Order <strong className="font-mono text-[#101419]">{order.orderNumber}</strong> has been confirmed and queued for dispatch. Confirmation summary prepared for {order.guestEmail || order.customerPhone}.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-[#F5F6F8] p-4 text-xs">
            <div>
              <div className="text-neutral-500">Order Total</div>
              <div className="font-mono text-base font-extrabold text-[#101419]">{formatINR(order.totalInr)}</div>
              {order.paymentMethod === 'cod' && (order.advancePaidInr || 0) > 0 && (
                <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                  10% Advance Paid: <span className="font-mono">{formatINR(order.advancePaidInr || 0)}</span> · COD Bal:{' '}
                  <span className="font-mono">{formatINR(order.codBalanceInr || 0)}</span>
                </div>
              )}
            </div>
            <div>
              <div className="text-neutral-500">Payment Mode</div>
              <div className="font-bold text-[#101419] uppercase">{order.paymentMethod} ({order.paymentStatus})</div>
            </div>
            <div>
              <div className="text-neutral-500">Logistics Carrier</div>
              <div className="font-bold text-[#101419]">{order.courierPartner}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onOpenInvoice(order)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#FFC107] px-5 py-3 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              Download GST Tax Invoice
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'track-order', initialOrderNumber: order.orderNumber })}
              className="rounded-lg bg-[#101419] px-5 py-3 text-xs font-bold text-white cursor-pointer"
            >
              Track Shipment
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'catalog' })}
              className="rounded-lg border border-neutral-300 px-5 py-3 text-xs font-bold text-[#101419] cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
