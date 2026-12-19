import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface SubcategoryItem {
  name: string;
  slug: string;
  imageUrl?: string;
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

export interface TrackingEvent {
  status: string;
  location: string;
  description: string;
  timestamp: string;
}

export interface QuoteLineItem {
  sku: string;
  name: string;
  qty: number;
  unitPriceInr: number;
  gstRate: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  companyName: text('company_name').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  role: text('role').notNull().default('customer'), // customer | staff | manager | admin
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  addresses: jsonb('addresses').$type<SavedAddress[]>().notNull().default([]),
  wishlist: jsonb('wishlist').$type<number[]>().notNull().default([]),
  recentlyViewed: jsonb('recently_viewed').$type<number[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const phoneOtps = pgTable('phone_otps', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull(),
  otpHash: text('otp_hash').notNull(),
  otpSalt: text('otp_salt').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  bannerTitle: text('banner_title').notNull().default(''),
  bannerSubtitle: text('banner_subtitle').notNull().default(''),
  subcategories: jsonb('subcategories').$type<SubcategoryItem[]>().notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  country: text('country').notNull().default('India'),
  description: text('description').notNull().default(''),
  featured: boolean('featured').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  modelNumber: text('model_number').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  subcategorySlug: text('subcategory_slug').notNull().default(''),
  brandId: integer('brand_id')
    .references(() => brands.id)
    .notNull(),
  shortDescription: text('short_description').notNull().default(''),
  description: text('description').notNull().default(''),
  images: jsonb('images').$type<string[]>().notNull().default([]),
  videoUrl: text('video_url').notNull().default(''),
  mrpInr: integer('mrp_inr').notNull(),
  sellingPriceInr: integer('selling_price_inr').notNull(),
  purchasePriceInr: integer('purchase_price_inr').notNull().default(0),
  gstRate: integer('gst_rate').notNull().default(18),
  hsnCode: text('hsn_code').notNull().default('8467'),
  stockAvailable: integer('stock_available').notNull().default(0),
  stockReserved: integer('stock_reserved').notNull().default(0),
  stockIncoming: integer('stock_incoming').notNull().default(0),
  stockDamaged: integer('stock_damaged').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  warehouseLocation: text('warehouse_location').notNull().default('Bhiwandi Hub, MH'),
  capacitySpec: text('capacity_spec').notNull().default(''),
  motorPowerSpec: text('motor_power_spec').notNull().default(''),
  weightKg: integer('weight_kg').notNull().default(10),
  dimensions: text('dimensions').notNull().default(''),
  variants: jsonb('variants').$type<ProductVariant[]>().notNull().default([]),
  specs: jsonb('specs').$type<ProductSpec[]>().notNull().default([]),
  features: jsonb('features').$type<string[]>().notNull().default([]),
  includedComponents: jsonb('included_components').$type<string[]>().notNull().default([]),
  assemblySteps: jsonb('assembly_steps').$type<string[]>().notNull().default([]),
  manualLabel: text('manual_label').notNull().default('Technical Datasheet & Operator Manual (PDF)'),
  warrantyInfo: text('warranty_info').notNull().default('12 Months Manufacturer Warranty against manufacturing defects.'),
  returnPolicyInfo: text('return_policy_info').notNull().default('7-Day replacement for transit damage or manufacturing defects.'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isBestSeller: boolean('is_best_seller').notNull().default(false),
  isNewArrival: boolean('is_new_arrival').notNull().default(false),
  isDeal: boolean('is_deal').notNull().default(false),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  discountType: text('discount_type').notNull().default('percent'), // percent | flat
  discountValue: integer('discount_value').notNull(),
  minOrderInr: integer('min_order_inr').notNull().default(0),
  maxDiscountInr: integer('max_discount_inr').notNull().default(25000),
  usageLimit: integer('usage_limit').notNull().default(500),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: text('expires_at').notNull().default('2027-12-31'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  guestEmail: text('guest_email').notNull().default(''),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  companyName: text('company_name').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  billingAddress: jsonb('billing_address').$type<SavedAddress>().notNull(),
  shippingAddress: jsonb('shipping_address').$type<SavedAddress>().notNull(),
  items: jsonb('items').$type<OrderItemRecord[]>().notNull(),
  subtotalInr: integer('subtotal_inr').notNull(),
  discountInr: integer('discount_inr').notNull().default(0),
  couponCode: text('coupon_code').notNull().default(''),
  gstTotalInr: integer('gst_total_inr').notNull(),
  shippingInr: integer('shipping_inr').notNull().default(0),
  totalInr: integer('total_inr').notNull(),
  advancePaidInr: integer('advance_paid_inr').notNull().default(0),
  codBalanceInr: integer('cod_balance_inr').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('razorpay'), // razorpay | cod
  paymentStatus: text('payment_status').notNull().default('pending'), // pending | paid | failed | cod_advance_pending | cod_pending | cod_settled | refunded
  razorpayOrderId: text('razorpay_order_id').notNull().default(''),
  razorpayPaymentId: text('razorpay_payment_id').notNull().default(''),
  orderStatus: text('order_status').notNull().default('new'), // new | confirmed | packing | ready_to_dispatch | shipped | in_transit | delivered | cancelled | return_requested | returned
  courierPartner: text('courier_partner').notNull().default('Delhivery Surface'),
  awbNumber: text('awb_number').notNull().default(''),
  lrnNumber: text('lrn_number').notNull().default(''),
  trackingHistory: jsonb('tracking_history').$type<TrackingEvent[]>().notNull().default([]),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const quotations = pgTable('quotations', {
  id: serial('id').primaryKey(),
  quoteNumber: text('quote_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  gstin: text('gstin').notNull().default(''),
  deliveryLocation: text('delivery_location').notNull(),
  productRequirements: text('product_requirements').notNull(),
  requestedQuantity: integer('requested_quantity').notNull().default(1),
  additionalNotes: text('additional_notes').notNull().default(''),
  poAttachmentName: text('po_attachment_name').notNull().default(''),
  lineItems: jsonb('line_items').$type<QuoteLineItem[]>().notNull().default([]),
  totalInr: integer('total_inr').notNull().default(0),
  status: text('status').notNull().default('requested'), // requested | quoted | sent | accepted | converted | rejected
  validUntil: text('valid_until').notNull().default('2027-01-31'),
  convertedOrderId: integer('converted_order_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  userId: integer('user_id').references(() => users.id),
  authorName: text('author_name').notNull(),
  companyOrRole: text('company_or_role').notNull().default('Verified Sample Buyer'),
  rating: integer('rating').notNull().default(5),
  title: text('title').notNull(),
  comment: text('comment').notNull(),
  isVerifiedSample: boolean('is_verified_sample').notNull().default(true),
  status: text('status').notNull().default('approved'), // pending | approved | rejected
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  ticketNumber: text('ticket_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull().default(''),
  orderNumber: text('order_number').notNull().default(''),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('open'), // open | in_progress | resolved
  adminReply: text('admin_reply').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stockAdjustments = pgTable('stock_adjustments', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  sku: text('sku').notNull(),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  warehouse: text('warehouse').notNull().default('Bhiwandi Hub, MH'),
  performedBy: text('performed_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  slot: text('slot').notNull(), // hero | promo_1 | promo_2 | bulk_banner
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  ctaLabel: text('cta_label').notNull().default('Shop Now'),
  ctaTarget: text('cta_target').notNull().default('/catalog'),
  imageUrl: text('image_url').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const cmsPages = pgTable('cms_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  metaTitle: text('meta_title').notNull().default(''),
  metaDescription: text('meta_description').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
