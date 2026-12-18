export interface SubcategoryItem {
  name: string;
  slug: string;
  imageUrl?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  bannerTitle: string;
  bannerSubtitle: string;
  subcategories: SubcategoryItem[];
  sortOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  country: string;
  description: string;
  featured: boolean;
  isActive: boolean;
}

export interface ProductVariant {
  id: string;
  label: string;
  skuSuffix: string;
  capacity?: string;
  motorPower?: string;
  liftingHeight?: string;
  size?: string;
  priceDeltaInr: number;
  stock: number;
}

export interface ProductSpec {
  key: string;
  value: string;
}

export interface Product {
  id: number;
  sku: string;
  modelNumber: string;
  name: string;
  slug: string;
  categoryId: number;
  subcategorySlug: string;
  brandId: number;
  shortDescription: string;
  description: string;
  images: string[];
  videoUrl: string;
  mrpInr: number;
  sellingPriceInr: number;
  purchasePriceInr: number;
  gstRate: number;
  hsnCode: string;
  stockAvailable: number;
  stockReserved: number;
  stockIncoming: number;
  stockDamaged: number;
  lowStockThreshold: number;
  warehouseLocation: string;
  capacitySpec: string;
  motorPowerSpec: string;
  weightKg: number;
  dimensions: string;
  variants: ProductVariant[];
  specs: ProductSpec[];
  features: string[];
  includedComponents: string[];
  assemblySteps: string[];
  manualLabel: string;
  warrantyInfo: string;
  returnPolicyInfo: string;
  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isDeal: boolean;
  seoTitle: string;
  seoDescription: string;
  isActive: boolean;
}

export interface CartItem {
  productId: number;
  variantId: string;
  variantLabel: string;
  sku: string;
  modelNumber: string;
  name: string;
  slug: string;
  imageUrl: string;
  unitPriceInr: number;
  mrpInr: number;
  gstRate: number;
  hsnCode: string;
  weightKg: number;
  qty: number;
}

export interface SavedAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  companyName?: string;
  gstin?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface TrackingEvent {
  status: string;
  location: string;
  description: string;
  timestamp: string;
}

export interface OrderItemRecord {
  productId: number;
  sku: string;
  modelNumber: string;
  name: string;
  variantLabel: string;
  qty: number;
  unitPriceInr: number;
  gstRate: number;
  hsnCode: string;
  imageUrl: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  userId: number | null;
  guestEmail: string;
  customerName: string;
  customerPhone: string;
  companyName: string;
  gstin: string;
  billingAddress: SavedAddress;
  shippingAddress: SavedAddress;
  items: OrderItemRecord[];
  subtotalInr: number;
  discountInr: number;
  couponCode: string;
  gstTotalInr: number;
  shippingInr: number;
  totalInr: number;
  advancePaidInr?: number;
  codBalanceInr?: number;
  paymentMethod: 'razorpay' | 'cod';
  paymentStatus: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  orderStatus: string;
  courierPartner: string;
  awbNumber: string;
  lrnNumber: string;
  trackingHistory: TrackingEvent[];
  notes: string;
  createdAt: string;
}

export interface QuoteLineItem {
  sku: string;
  name: string;
  qty: number;
  unitPriceInr: number;
  gstRate: number;
}

export interface Quotation {
  id: number;
  quoteNumber: string;
  userId: number | null;
  customerName: string;
  companyName: string;
  phone: string;
  email: string;
  gstin: string;
  deliveryLocation: string;
  productRequirements: string;
  requestedQuantity: number;
  additionalNotes: string;
  poAttachmentName: string;
  lineItems: QuoteLineItem[];
  totalInr: number;
  status: string;
  validUntil: string;
  convertedOrderId: number | null;
  createdAt: string;
}

export interface Review {
  id: number;
  productId: number;
  authorName: string;
  companyOrRole: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedSample: boolean;
  status: string;
  createdAt: string;
}

export interface Banner {
  id: number;
  slot: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaTarget: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
}

export interface CmsPage {
  id: number;
  slug: string;
  title: string;
  content: string;
  metaTitle: string;
  metaDescription: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: number;
  ticketNumber: string;
  name: string;
  email: string;
  phone: string;
  orderNumber: string;
  subject: string;
  message: string;
  priority: string;
  status: string;
  adminReply: string;
  createdAt: string;
}

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discountType: string;
  discountValue: number;
  minOrderInr: number;
  maxDiscountInr: number;
  usageLimit: number;
  usedCount: number;
  expiresAt: string;
  isActive: boolean;
}

export interface UserProfile {
  id: number;
  uid?: string;
  email: string;
  fullName: string;
  phone: string;
  companyName: string;
  gstin: string;
  role: string;
  permissions?: string[];
  addresses: SavedAddress[];
  wishlist: number[];
  recentlyViewed: number[];
}

export interface SiteSettings {
  brandName: string;
  legalName: string;
  gstin: string;
  supportEmail: string;
  supportPhone: string;
  whatsappNumber: string;
  warehouseAddress: string;
  codEnabled: boolean;
  codMaxOrderInr: number;
  freeShippingThresholdInr: number;
  ga4MeasurementId?: string;
  metaPixelId?: string;
  googleAdsConversionId?: string;
}

export interface ServiceabilityResult {
  pincode: string;
  serviceable: boolean;
  city: string;
  state: string;
  zone: string;
  estimatedDays: string;
  codAvailable: boolean;
  shippingInr: number;
  carrier: string;
  mode: string;
}

export type ViewRoute =
  | { name: 'home' }
  | { name: 'catalog'; categorySlug?: string; subcategorySlug?: string; brandSlug?: string; dealOnly?: boolean; searchQuery?: string }
  | { name: 'product'; slug: string }
  | { name: 'categories' }
  | { name: 'brands' }
  | { name: 'cart' }
  | { name: 'checkout' }
  | { name: 'order-confirmation'; order: Order }
  | { name: 'account'; tab?: 'profile' | 'orders' | 'addresses' | 'wishlist' | 'tickets' | 'quotations' }
  | { name: 'bulk-orders'; prefillProduct?: string }
  | { name: 'track-order'; initialOrderNumber?: string }
  | { name: 'support' }
  | { name: 'cms'; slug: string }
  | { name: 'admin' };
