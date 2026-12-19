import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, ilike, inArray, isNull, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  banners,
  brands,
  categories,
  cmsPages,
  coupons,
  orders,
  phoneOtps,
  products,
  quotations,
  reviews,
  siteSettings,
  stockAdjustments,
  supportTickets,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  createAdminSessionToken,
  createCustomerSessionToken,
  getOrCreatePhoneUser,
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { checkPinServiceability, createDelhiveryShipment } from './src/lib/logistics.ts';
import {
  createRazorpayPaymentOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/lib/razorpay.ts';
import { normalizeIndianPhone, sendOtpSms } from './src/lib/sms.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);

// Sliding-window in-memory rate limiter for sensitive endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'ip'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function hashPasscode(passcode: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

function verifyScrypt(passcode: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(passcode, storedSalt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function logAudit(actorEmail: string, action: string, entityType: string, entityId = '', details = '') {
  try {
    await db.insert(auditLogs).values({ actorEmail, action, entityType, entityId, details });
  } catch (err) {
    console.error('Audit log write failed:', err);
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseCsvLines(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  return rows;
}

async function getBusinessConfig() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, 'business_config')).limit(1);
  return (rows[0]?.value ?? {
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
  }) as Record<string, unknown>;
}

const addressSchema = z.object({
  id: z.string().optional().transform((v) => v || crypto.randomUUID()),
  label: z.string().min(1).max(40).default('Primary'),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(7).max(24),
  companyName: z.string().max(160).optional().default(''),
  gstin: z.string().max(20).optional().default(''),
  line1: z.string().min(3).max(250),
  line2: z.string().max(250).optional().default(''),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian PIN code required'),
});

const orderCreateSchema = z.object({
  guestEmail: z.string().email().optional().or(z.literal('')),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(7).max(24),
  companyName: z.string().max(160).optional().default(''),
  gstin: z.string().max(20).optional().default(''),
  billingAddress: addressSchema,
  shippingAddress: addressSchema,
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.string().optional().default(''),
        qty: z.number().int().min(1).max(500),
      }),
    )
    .min(1),
  couponCode: z.string().max(40).optional().default(''),
  paymentMethod: z.enum(['razorpay', 'cod']),
  notes: z.string().max(500).optional().default(''),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Razorpay webhook requires raw body for HMAC verification
  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '512kb' }), async (req, res) => {
    try {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
      if (!verifyRazorpayWebhookSignature(rawBuf, signature)) {
        res.status(400).json({ error: 'Invalid webhook signature' });
        return;
      }
      const event = JSON.parse(rawBuf.toString('utf8')) as {
        event?: string;
        payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
      };
      const entity = event.payload?.payment?.entity;
      if (event.event === 'payment.captured' && entity?.order_id) {
        const matched = await db.select().from(orders).where(eq(orders.razorpayOrderId, entity.order_id)).limit(1);
        if (matched.length > 0) {
          const ord = matched[0];
          const isCod = ord.paymentMethod === 'cod';
          const adv = isCod ? Math.round(ord.totalInr * 0.1) : ord.totalInr;
          const bal = isCod ? Math.max(0, ord.totalInr - adv) : 0;
          await db
            .update(orders)
            .set({
              paymentStatus: isCod ? 'cod_pending' : 'paid',
              orderStatus: 'confirmed',
              advancePaidInr: adv,
              codBalanceInr: bal,
              razorpayPaymentId: entity.id || '',
              updatedAt: new Date(),
            })
            .where(eq(orders.id, ord.id));
        }
      }
      res.json({ received: true });
    } catch (err) {
      console.error('Razorpay webhook error:', err);
      res.status(500).json({ error: 'Webhook processing error' });
    }
  });

  app.use(express.json({ limit: '4mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'machinzo-api' });
  });

  // ==================== SEO & FEEDS ====================
  app.get('/robots.txt', (req, res) => {
    const base = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: ${base}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      await ensureSeeded();
      const base = (process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      const [allCats, allProds] = await Promise.all([
        db.select({ slug: categories.slug }).from(categories).where(eq(categories.isActive, true)),
        db.select({ slug: products.slug, updatedAt: products.updatedAt }).from(products).where(eq(products.isActive, true)),
      ]);
      const staticPaths = ['', '/catalog', '/categories', '/brands', '/deals', '/bulk-orders', '/track-order', '/about-us', '/contact-us', '/faq', '/blog-guides'];
      const urls = [
        ...staticPaths.map((p) => `<url><loc>${escapeXml(base + p)}</loc><changefreq>weekly</changefreq></url>`),
        ...allCats.map((c) => `<url><loc>${escapeXml(`${base}/category/${c.slug}`)}</loc><changefreq>weekly</changefreq></url>`),
        ...allProds.map((p) => `<url><loc>${escapeXml(`${base}/product/${p.slug}`)}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod></url>`),
      ];
      res.type('application/xml').send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
      );
    } catch (err) {
      console.error('Sitemap error:', err);
      res.status(500).send('Failed to generate sitemap');
    }
  });

  app.get('/api/feeds/google-merchant.xml', async (req, res) => {
    try {
      await ensureSeeded();
      const base = (process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      const allProds = await db.select().from(products).where(eq(products.isActive, true));
      const items = allProds
        .map(
          (p) => `<item>
  <g:id>${escapeXml(p.sku)}</g:id>
  <g:title>${escapeXml(p.name)}</g:title>
  <g:description>${escapeXml(p.shortDescription || p.description)}</g:description>
  <g:link>${escapeXml(`${base}/?product=${p.slug}`)}</g:link>
  <g:image_link>${escapeXml(`${base}${p.images[0] || ''}`)}</g:image_link>
  <g:condition>new</g:condition>
  <g:availability>${p.stockAvailable > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>
  <g:price>${p.sellingPriceInr} INR</g:price>
  <g:mpn>${escapeXml(p.modelNumber)}</g:mpn>
</item>`,
        )
        .join('\n');
      res.type('application/xml').send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">\n<channel>\n<title>MACHINZO Product Feed</title>\n<link>${escapeXml(base)}</link>\n${items}\n</channel>\n</rss>`,
      );
    } catch (err) {
      console.error('Merchant feed error:', err);
      res.status(500).json({ error: 'Failed to generate product feed' });
    }
  });

  // ==================== PUBLIC CATALOG & STOREFRONT ====================
  app.get('/api/bootstrap', async (_req, res) => {
    try {
      await ensureSeeded();
      const [allCategories, allBrands, allProducts, allBanners, allCms, allReviews, config] = await Promise.all([
        db.select().from(categories).where(eq(categories.isActive, true)).orderBy(categories.sortOrder),
        db.select().from(brands).where(eq(brands.isActive, true)).orderBy(brands.name),
        db.select().from(products).where(eq(products.isActive, true)).orderBy(desc(products.isBestSeller), products.id),
        db.select().from(banners).where(eq(banners.isActive, true)).orderBy(banners.sortOrder),
        db.select().from(cmsPages),
        db.select().from(reviews).where(eq(reviews.status, 'approved')).orderBy(desc(reviews.createdAt)),
        getBusinessConfig(),
      ]);

      res.json({
        categories: allCategories,
        brands: allBrands,
        products: allProducts,
        banners: allBanners,
        cmsPages: allCms,
        reviews: allReviews,
        settings: config,
      });
    } catch (err) {
      console.error('Bootstrap error:', err);
      res.status(500).json({ error: 'Unable to load storefront catalog. Please try again.' });
    }
  });

  app.get('/api/search', async (req, res) => {
    try {
      await ensureSeeded();
      const q = String(req.query['q'] || '').trim();
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const pattern = `%${q}%`;
      const matched = await db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          sku: products.sku,
          modelNumber: products.modelNumber,
          sellingPriceInr: products.sellingPriceInr,
          images: products.images,
          categoryId: products.categoryId,
        })
        .from(products)
        .where(
          and(
            eq(products.isActive, true),
            or(
              ilike(products.name, pattern),
              ilike(products.sku, pattern),
              ilike(products.modelNumber, pattern),
              ilike(products.shortDescription, pattern),
            ),
          ),
        )
        .limit(8);
      res.json({ results: matched });
    } catch (err) {
      console.error('Search error:', err);
      res.status(500).json({ error: 'Search failed.' });
    }
  });

  app.get('/api/logistics/serviceability', async (req, res) => {
    try {
      const pin = String(req.query['pin'] || '');
      const weightKg = Number(req.query['weightKg'] || 15);
      const orderTotal = Number(req.query['orderTotal'] || 10000);
      const config = await getBusinessConfig();
      const freeThreshold = Number(config['freeShippingThresholdInr'] ?? 25000);
      const result = await checkPinServiceability(pin, weightKg, orderTotal, freeThreshold);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Serviceability check failed';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/coupons/validate', async (req, res) => {
    try {
      const code = String(req.body?.code || '').trim().toUpperCase();
      const subtotalInr = Number(req.body?.subtotalInr || 0);
      if (!code) {
        res.status(400).json({ error: 'Enter a coupon code.' });
        return;
      }
      const rows = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
      if (rows.length === 0 || !rows[0].isActive) {
        res.status(404).json({ error: 'Invalid or inactive coupon code.' });
        return;
      }
      const coupon = rows[0];
      if (coupon.usedCount >= coupon.usageLimit) {
        res.status(400).json({ error: 'Coupon usage limit reached.' });
        return;
      }
      if (subtotalInr < coupon.minOrderInr) {
        res.status(400).json({
          error: `Minimum order of ₹${coupon.minOrderInr.toLocaleString('en-IN')} required for ${coupon.code}.`,
        });
        return;
      }
      let discount =
        coupon.discountType === 'percent'
          ? Math.round((subtotalInr * coupon.discountValue) / 100)
          : coupon.discountValue;
      discount = Math.min(discount, coupon.maxDiscountInr, subtotalInr);
      res.json({
        code: coupon.code,
        description: coupon.description,
        discountInr: discount,
      });
    } catch (err) {
      console.error('Coupon validation error:', err);
      res.status(500).json({ error: 'Unable to validate coupon.' });
    }
  });

  // ==================== ORDERS & CHECKOUT ====================
  app.post('/api/orders', rateLimit(20, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = orderCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order data' });
        return;
      }
      const data = parsed.data;
      const config = await getBusinessConfig();
      const codEnabled = Boolean(config['codEnabled'] ?? true);
      const codMax = Number(config['codMaxOrderInr'] ?? 75000);
      const freeThreshold = Number(config['freeShippingThresholdInr'] ?? 25000);

      if (data.paymentMethod === 'cod' && !codEnabled) {
        res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
        return;
      }

      const dbItems: Array<{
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
        weightKg: number;
      }> = [];

      let grossTotalInr = 0;
      let totalWeightKg = 0;

      for (const reqItem of data.items) {
        const prodRows = await db.select().from(products).where(eq(products.id, reqItem.productId)).limit(1);
        if (prodRows.length === 0 || !prodRows[0].isActive) {
          res.status(404).json({ error: `Product #${reqItem.productId} not found.` });
          return;
        }
        const prod = prodRows[0];
        if (prod.stockAvailable < reqItem.qty) {
          res.status(400).json({ error: `Insufficient stock for ${prod.name} (Available: ${prod.stockAvailable}).` });
          return;
        }
        const variant = prod.variants.find((v) => v.id === reqItem.variantId);
        const unitInclusivePrice = Math.max(100, prod.sellingPriceInr + (variant?.priceDeltaInr ?? 0));
        grossTotalInr += unitInclusivePrice * reqItem.qty;
        totalWeightKg += (prod.weightKg || 10) * reqItem.qty;
        dbItems.push({
          productId: prod.id,
          sku: variant ? `${prod.sku}-${variant.skuSuffix}` : prod.sku,
          modelNumber: prod.modelNumber,
          name: prod.name,
          variantLabel: variant?.label || 'Standard',
          qty: reqItem.qty,
          unitPriceInr: unitInclusivePrice,
          gstRate: prod.gstRate,
          hsnCode: prod.hsnCode,
          imageUrl: prod.images[0] || '',
          weightKg: prod.weightKg || 10,
        });
      }

      // Coupon calculation
      let discountInr = 0;
      let appliedCoupon = '';
      if (data.couponCode.trim()) {
        const code = data.couponCode.trim().toUpperCase();
        const cRows = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
        if (cRows.length > 0 && cRows[0].isActive && grossTotalInr >= cRows[0].minOrderInr) {
          const c = cRows[0];
          discountInr =
            c.discountType === 'percent'
              ? Math.round((grossTotalInr * c.discountValue) / 100)
              : c.discountValue;
          discountInr = Math.min(discountInr, c.maxDiscountInr, grossTotalInr);
          appliedCoupon = c.code;
          await db.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, c.id));
        }
      }

      const netInclusive = Math.max(0, grossTotalInr - discountInr);
      const pinCheck = await checkPinServiceability(
        data.shippingAddress.pincode,
        totalWeightKg,
        netInclusive,
        freeThreshold,
      );
      const shippingInr = pinCheck.shippingInr;
      const totalInr = netInclusive + shippingInr;

      if (data.paymentMethod === 'cod' && totalInr > codMax) {
        res.status(400).json({
          error: `COD is supported up to ₹${codMax.toLocaleString('en-IN')}. Please select Online Payment (Razorpay) or Request Bulk Quote.`,
        });
        return;
      }

      // Back-calculate taxable subtotal and GST breakdown (prices are GST-inclusive)
      const gstTotalInr = Math.round(netInclusive - netInclusive / 1.18);
      const subtotalInr = netInclusive - gstTotalInr;

      const orderNumber = `MCZ-2026-${Math.floor(1000 + Math.random() * 8999)}`;

      const isCod = data.paymentMethod === 'cod';
      const codAdvanceInr = isCod ? Math.round(totalInr * 0.1) : totalInr;
      const codBalanceInr = isCod ? Math.max(0, totalInr - codAdvanceInr) : 0;

      const razorpayPayload = await createRazorpayPaymentOrder(codAdvanceInr, orderNumber);

      // Reserve inventory on order placement
      for (const item of dbItems) {
        await db
          .update(products)
          .set({
            stockAvailable: sql`${products.stockAvailable} - ${item.qty}`,
            stockReserved: sql`${products.stockReserved} + ${item.qty}`,
            updatedAt: new Date(),
          })
          .where(eq(products.id, item.productId));
      }

      const created = await db
        .insert(orders)
        .values({
          orderNumber,
          userId: req.authCtx?.dbUserId || null,
          guestEmail: data.guestEmail || req.authCtx?.email || '',
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          companyName: data.companyName,
          gstin: data.gstin.toUpperCase(),
          billingAddress: data.billingAddress,
          shippingAddress: data.shippingAddress,
          items: dbItems.map(({ weightKg: _w, ...rest }) => rest),
          subtotalInr,
          discountInr,
          couponCode: appliedCoupon,
          gstTotalInr,
          shippingInr,
          totalInr,
          advancePaidInr: 0,
          codBalanceInr,
          paymentMethod: data.paymentMethod,
          paymentStatus: isCod ? 'cod_advance_pending' : 'pending',
          razorpayOrderId: razorpayPayload.razorpayOrderId,
          orderStatus: 'new',
          courierPartner: pinCheck.carrier,
          trackingHistory: [
            {
              status: isCod ? 'Order Created (10% COD Advance Pending)' : 'Order Created',
              location: `${data.shippingAddress.city}, ${data.shippingAddress.state}`,
              description: isCod
                ? `Awaiting mandatory 10% COD advance payment (₹${codAdvanceInr.toLocaleString('en-IN')}). Remaining ₹${codBalanceInr.toLocaleString('en-IN')} payable on delivery.`
                : 'Order initialized. Awaiting online payment verification.',
              timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
            },
          ],
          notes: data.notes,
        })
        .returning();

      res.status(201).json({
        order: created[0],
        razorpay: {
          ...razorpayPayload,
          amountInr: codAdvanceInr,
        },
        codAdvanceInr,
        codBalanceInr,
        emailNotificationStatus: 'Order initialized and awaiting payment verification.',
      });
    } catch (err) {
      console.error('Create order error:', err);
      res.status(500).json({ error: 'Unable to create order. Please try again.' });
    }
  });

  app.post('/api/payments/razorpay/verify', async (req, res) => {
    try {
      const orderId = Number(req.body?.orderId);
      const razorpayOrderId = String(req.body?.razorpayOrderId || '');
      const razorpayPaymentId = String(req.body?.razorpayPaymentId || '');
      const razorpaySignature = String(req.body?.razorpaySignature || '');

      if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: 'Missing payment verification fields.' });
        return;
      }

      const valid = verifyRazorpayPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
      if (!valid) {
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      const existing = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = existing[0];
      const isCod = order.paymentMethod === 'cod';
      const advancePaidInr = isCod ? Math.round(order.totalInr * 0.1) : order.totalInr;
      const codBalanceInr = isCod ? Math.max(0, order.totalInr - advancePaidInr) : 0;

      const history = [
        ...order.trackingHistory,
        {
          status: isCod ? '10% COD Advance Verified' : 'Payment Verified',
          location: 'Online Gateway',
          description: isCod
            ? `Mandatory 10% COD advance (₹${advancePaidInr.toLocaleString('en-IN')}) verified via ${razorpayPaymentId}. Remaining ₹${codBalanceInr.toLocaleString('en-IN')} due on delivery.`
            : `Razorpay payment ${razorpayPaymentId} verified. Ready for packing.`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
      ];

      const updated = await db
        .update(orders)
        .set({
          paymentStatus: isCod ? 'cod_pending' : 'paid',
          orderStatus: 'confirmed',
          advancePaidInr,
          codBalanceInr,
          razorpayPaymentId,
          trackingHistory: history,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId))
        .returning();

      res.json({ verified: true, order: updated[0] });
    } catch (err) {
      console.error('Verify payment error:', err);
      res.status(500).json({ error: 'Payment verification failed.' });
    }
  });

  app.get('/api/orders/track/:orderNumber', async (req, res) => {
    try {
      const ordNum = String(req.params['orderNumber'] || '').trim().toUpperCase();
      if (!ordNum) {
        res.status(400).json({ error: 'Order number is required.' });
        return;
      }
      const rows = await db.select().from(orders).where(eq(orders.orderNumber, ordNum)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: `No order found matching ${ordNum}.` });
        return;
      }
      const ord = rows[0];
      res.json({
        orderNumber: ord.orderNumber,
        orderStatus: ord.orderStatus,
        paymentStatus: ord.paymentStatus,
        courierPartner: ord.courierPartner,
        awbNumber: ord.awbNumber,
        lrnNumber: ord.lrnNumber,
        city: ord.shippingAddress.city,
        state: ord.shippingAddress.state,
        trackingHistory: ord.trackingHistory,
        createdAt: ord.createdAt,
        totalInr: ord.totalInr,
        itemsCount: ord.items.reduce((acc, i) => acc + i.qty, 0),
      });
    } catch (err) {
      console.error('Track order error:', err);
      res.status(500).json({ error: 'Unable to fetch tracking details.' });
    }
  });

  // ==================== B2B QUOTATIONS, REVIEWS, TICKETS, NEWSLETTER ====================
  app.post('/api/quotations', rateLimit(15, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        customerName: z.string().min(2).max(120),
        companyName: z.string().min(2).max(160),
        phone: z.string().min(7).max(24),
        email: z.string().email(),
        gstin: z.string().max(20).optional().default(''),
        deliveryLocation: z.string().min(2).max(160),
        productRequirements: z.string().min(4).max(2000),
        requestedQuantity: z.number().int().min(1).max(10000),
        additionalNotes: z.string().max(2000).optional().default(''),
        poAttachmentName: z.string().max(200).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid RFQ data' });
        return;
      }
      const d = parsed.data;
      const quoteNumber = `QT-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const created = await db
        .insert(quotations)
        .values({
          quoteNumber,
          userId: req.authCtx?.dbUserId || null,
          customerName: d.customerName,
          companyName: d.companyName,
          phone: d.phone,
          email: d.email,
          gstin: d.gstin.toUpperCase(),
          deliveryLocation: d.deliveryLocation,
          productRequirements: d.productRequirements,
          requestedQuantity: d.requestedQuantity,
          additionalNotes: d.additionalNotes,
          poAttachmentName: d.poAttachmentName,
          status: 'requested',
        })
        .returning();
      res.status(201).json({ quotation: created[0] });
    } catch (err) {
      console.error('Quotation submit error:', err);
      res.status(500).json({ error: 'Unable to submit quotation request.' });
    }
  });

  app.post('/api/products/:id/reviews', rateLimit(10, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    try {
      const productId = Number(req.params['id']);
      const schema = z.object({
        authorName: z.string().min(2).max(80),
        companyOrRole: z.string().max(120).optional().default('Verified Customer'),
        rating: z.number().int().min(1).max(5),
        title: z.string().min(3).max(120),
        comment: z.string().min(5).max(1000),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review input' });
        return;
      }
      const created = await db
        .insert(reviews)
        .values({
          productId,
          userId: req.authCtx?.dbUserId || null,
          authorName: parsed.data.authorName,
          companyOrRole: parsed.data.companyOrRole,
          rating: parsed.data.rating,
          title: parsed.data.title,
          comment: parsed.data.comment,
          isVerifiedSample: false,
          status: 'pending',
        })
        .returning();
      res.status(201).json({ review: created[0], message: 'Review submitted for moderation.' });
    } catch (err) {
      console.error('Review submit error:', err);
      res.status(500).json({ error: 'Unable to submit review.' });
    }
  });

  app.post('/api/support/tickets', rateLimit(15, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(120),
        email: z.string().email(),
        phone: z.string().max(24).optional().default(''),
        orderNumber: z.string().max(40).optional().default(''),
        subject: z.string().min(3).max(200),
        message: z.string().min(5).max(2000),
        priority: z.enum(['low', 'normal', 'high']).optional().default('normal'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket input' });
        return;
      }
      const ticketNumber = `TKT-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const created = await db
        .insert(supportTickets)
        .values({
          ticketNumber,
          userId: req.authCtx?.dbUserId || null,
          ...parsed.data,
          status: 'open',
        })
        .returning();
      res.status(201).json({ ticket: created[0] });
    } catch (err) {
      console.error('Support ticket error:', err);
      res.status(500).json({ error: 'Unable to create support ticket.' });
    }
  });

  app.post('/api/newsletter/subscribe', rateLimit(10, 60_000), async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!z.string().email().safeParse(email).success) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const existing = await db.select().from(siteSettings).where(eq(siteSettings.key, 'newsletter_subscribers')).limit(1);
      const list = Array.isArray(existing[0]?.value?.['emails']) ? (existing[0].value['emails'] as string[]) : [];
      if (!list.includes(email)) list.push(email);
      await db
        .insert(siteSettings)
        .values({ key: 'newsletter_subscribers', value: { emails: list } })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: { emails: list }, updatedAt: new Date() },
        });
      res.json({ subscribed: true });
    } catch (err) {
      console.error('Newsletter error:', err);
      res.status(500).json({ error: 'Subscription failed.' });
    }
  });

  // ==================== MOBILE OTP AUTHENTICATION ROUTES ====================
  app.post('/api/auth/otp/send', rateLimit(8, 120_000), async (req, res) => {
    try {
      const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
      const normalizedPhone = normalizeIndianPhone(rawPhone);
      if (!normalizedPhone) {
        res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
        return;
      }

      // Enforce 30-second resend cooldown per mobile number
      const recent = await db
        .select({ id: phoneOtps.id, createdAt: phoneOtps.createdAt })
        .from(phoneOtps)
        .where(eq(phoneOtps.phone, normalizedPhone))
        .orderBy(desc(phoneOtps.createdAt))
        .limit(1);

      if (recent.length > 0 && Date.now() - recent[0].createdAt.getTime() < 30_000) {
        const waitSec = Math.ceil((30_000 - (Date.now() - recent[0].createdAt.getTime())) / 1000);
        res.status(429).json({ error: `Please wait ${waitSec}s before requesting another OTP.` });
        return;
      }

      // Invalidate any older unconsumed OTPs for this phone number
      await db
        .update(phoneOtps)
        .set({ consumedAt: new Date() })
        .where(and(eq(phoneOtps.phone, normalizedPhone), isNull(phoneOtps.consumedAt)));

      const otp = String(crypto.randomInt(100000, 1_000_000));
      const { hash, salt } = hashPasscode(otp);
      const expiresAt = new Date(Date.now() + 5 * 60_000);

      await db.insert(phoneOtps).values({
        phone: normalizedPhone,
        otpHash: hash,
        otpSalt: salt,
        attempts: 0,
        expiresAt,
      });

      const smsResult = await sendOtpSms(normalizedPhone, otp);

      if (smsResult.mode === 'live') {
        res.json({
          sent: true,
          mode: 'live',
          phone: normalizedPhone,
          expiresInSec: 300,
        });
        return;
      }

      // Only expose test OTP when no SMS provider secret is configured
      res.json({
        sent: true,
        mode: 'sandbox',
        phone: normalizedPhone,
        expiresInSec: 300,
        previewOtp: otp,
      });
    } catch (err) {
      console.error('Send OTP error:', err);
      res.status(500).json({ error: 'Unable to send OTP right now. Please try again.' });
    }
  });

  app.post('/api/auth/otp/verify', rateLimit(15, 120_000), async (req, res) => {
    try {
      const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
      const rawOtp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
      const normalizedPhone = normalizeIndianPhone(rawPhone);
      if (!normalizedPhone) {
        res.status(400).json({ error: 'Invalid mobile number.' });
        return;
      }
      if (!/^\d{6}$/.test(rawOtp)) {
        res.status(400).json({ error: 'Please enter a valid 6-digit OTP.' });
        return;
      }

      const activeOtps = await db
        .select()
        .from(phoneOtps)
        .where(and(eq(phoneOtps.phone, normalizedPhone), isNull(phoneOtps.consumedAt)))
        .orderBy(desc(phoneOtps.createdAt))
        .limit(1);

      if (activeOtps.length === 0) {
        res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
        return;
      }

      const otpRow = activeOtps[0];
      if (Date.now() > otpRow.expiresAt.getTime()) {
        await db.update(phoneOtps).set({ consumedAt: new Date() }).where(eq(phoneOtps.id, otpRow.id));
        res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
        return;
      }

      if (otpRow.attempts >= 5) {
        await db.update(phoneOtps).set({ consumedAt: new Date() }).where(eq(phoneOtps.id, otpRow.id));
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
        return;
      }

      const isValid = verifyScrypt(rawOtp, otpRow.otpHash, otpRow.otpSalt);
      if (!isValid) {
        const nextAttempts = otpRow.attempts + 1;
        await db
          .update(phoneOtps)
          .set({
            attempts: nextAttempts,
            ...(nextAttempts >= 5 ? { consumedAt: new Date() } : {}),
          })
          .where(eq(phoneOtps.id, otpRow.id));
        const remaining = Math.max(0, 5 - nextAttempts);
        res.status(400).json({
          error:
            remaining > 0
              ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Too many invalid attempts. Please request a new OTP.',
        });
        return;
      }

      // Consume OTP so it can only be used once
      await db.update(phoneOtps).set({ consumedAt: new Date() }).where(eq(phoneOtps.id, otpRow.id));

      const { user: dbUser, isNewUser } = await getOrCreatePhoneUser(normalizedPhone);
      const token = createCustomerSessionToken(dbUser.id, dbUser.phone || normalizedPhone);

      res.json({
        token,
        user: dbUser,
        isNewUser,
      });
    } catch (err) {
      console.error('Verify OTP error:', err);
      res.status(500).json({ error: 'Unable to verify OTP right now. Please try again.' });
    }
  });

  // ==================== CUSTOMER ACCOUNT ROUTES ====================
  app.get('/api/account/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.authCtx!.isAdminSession) {
        res.json({
          user: {
            id: 0,
            email: req.authCtx!.email,
            phone: '',
            fullName: 'Machinzo Administrator',
            role: 'admin',
            addresses: [],
            wishlist: [],
            recentlyViewed: [],
          },
          orders: [],
          tickets: [],
          quotations: [],
        });
        return;
      }
      const userId = req.authCtx!.dbUserId;
      const userEmail = (req.authCtx!.email || '').trim().toLowerCase();
      const userPhone = (req.authCtx!.phone || '').trim();

      const orderMatchers = [eq(orders.userId, userId)];
      if (userEmail) orderMatchers.push(eq(orders.guestEmail, userEmail));
      if (userPhone) orderMatchers.push(eq(orders.customerPhone, userPhone));

      const ticketMatchers = [eq(supportTickets.userId, userId)];
      if (userEmail) ticketMatchers.push(eq(supportTickets.email, userEmail));
      if (userPhone) ticketMatchers.push(eq(supportTickets.phone, userPhone));

      const quoteMatchers = [eq(quotations.userId, userId)];
      if (userEmail) quoteMatchers.push(eq(quotations.email, userEmail));
      if (userPhone) quoteMatchers.push(eq(quotations.phone, userPhone));

      const [uRows, myOrders, myTickets, myQuotes] = await Promise.all([
        db.select().from(users).where(eq(users.id, userId)).limit(1),
        db
          .select()
          .from(orders)
          .where(orderMatchers.length > 1 ? or(...orderMatchers) : orderMatchers[0])
          .orderBy(desc(orders.createdAt)),
        db
          .select()
          .from(supportTickets)
          .where(ticketMatchers.length > 1 ? or(...ticketMatchers) : ticketMatchers[0])
          .orderBy(desc(supportTickets.createdAt)),
        db
          .select()
          .from(quotations)
          .where(quoteMatchers.length > 1 ? or(...quoteMatchers) : quoteMatchers[0])
          .orderBy(desc(quotations.createdAt)),
      ]);
      res.json({
        user: uRows[0],
        orders: myOrders,
        tickets: myTickets,
        quotations: myQuotes,
      });
    } catch (err) {
      console.error('Account fetch error:', err);
      res.status(500).json({ error: 'Unable to load account details.' });
    }
  });

  app.put('/api/account/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.authCtx!.isAdminSession) {
        res.status(400).json({ error: 'Sign in with a user account to save personal profile.' });
        return;
      }
      const schema = z.object({
        fullName: z.string().trim().max(120).default(''),
        email: z.string().trim().max(180).optional(),
        phone: z.string().trim().max(24).default(''),
        companyName: z.string().trim().max(160).default(''),
        gstin: z.string().trim().max(20).default(''),
        addresses: z.array(addressSchema).max(10).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
        return;
      }

      const nextEmailRaw = parsed.data.email;
      let emailToUpdate: string | undefined;
      if (nextEmailRaw !== undefined) {
        if (nextEmailRaw === '') {
          emailToUpdate = '';
        } else {
          const emailCheck = z.string().email().safeParse(nextEmailRaw);
          if (!emailCheck.success) {
            res.status(400).json({ error: 'Please enter a valid Email ID.' });
            return;
          }
          emailToUpdate = emailCheck.data.toLowerCase();
        }
      }

      // Keep login mobile number locked for phone-OTP sessions
      const isPhoneLogin = req.authCtx!.authMethod === 'phone_otp';
      const phoneToSave = isPhoneLogin && req.authCtx!.phone ? req.authCtx!.phone : parsed.data.phone;

      const updated = await db
        .update(users)
        .set({
          fullName: parsed.data.fullName,
          ...(emailToUpdate !== undefined ? { email: emailToUpdate } : {}),
          phone: phoneToSave,
          companyName: parsed.data.companyName,
          gstin: parsed.data.gstin.toUpperCase(),
          ...(parsed.data.addresses ? { addresses: parsed.data.addresses } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, req.authCtx!.dbUserId))
        .returning();
      res.json({ user: updated[0] });
    } catch (err) {
      console.error('Update profile error:', err);
      res.status(500).json({ error: 'Unable to update profile.' });
    }
  });

  app.put('/api/account/wishlist', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.authCtx!.isAdminSession) {
        res.json({ wishlist: [] });
        return;
      }
      const wishlist = z.array(z.number().int().positive()).max(100).parse(req.body?.wishlist ?? []);
      const updated = await db
        .update(users)
        .set({ wishlist, updatedAt: new Date() })
        .where(eq(users.id, req.authCtx!.dbUserId))
        .returning();
      res.json({ wishlist: updated[0].wishlist });
    } catch (err) {
      console.error('Wishlist update error:', err);
      res.status(400).json({ error: 'Invalid wishlist data.' });
    }
  });

  app.post('/api/account/orders/:id/request', requireAuth, async (req: AuthRequest, res) => {
    try {
      const orderId = Number(req.params['id']);
      const action = z.enum(['cancel', 'return']).parse(req.body?.action);
      const reason = z.string().min(3).max(500).parse(req.body?.reason);
      const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const ord = rows[0];
      const userEmail = (req.authCtx!.email || '').trim().toLowerCase();
      const userPhone = (req.authCtx!.phone || '').trim();
      const matchesEmail = Boolean(userEmail) && ord.guestEmail.toLowerCase() === userEmail;
      const matchesPhone = Boolean(userPhone) && ord.customerPhone === userPhone;
      if (
        ord.userId !== req.authCtx!.dbUserId &&
        !matchesEmail &&
        !matchesPhone &&
        req.authCtx!.role !== 'admin'
      ) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const newStatus = action === 'cancel' ? 'cancelled' : 'return_requested';
      const history = [
        ...ord.trackingHistory,
        {
          status: action === 'cancel' ? 'Cancelled by Customer' : 'Return Requested',
          location: ord.shippingAddress.city,
          description: reason,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
      ];
      const updated = await db
        .update(orders)
        .set({ orderStatus: newStatus, trackingHistory: history, updatedAt: new Date() })
        .where(eq(orders.id, orderId))
        .returning();
      res.json({ order: updated[0] });
    } catch (err) {
      console.error('Order request error:', err);
      res.status(400).json({ error: 'Invalid request.' });
    }
  });

  // ==================== ADMIN PASSCODE BOOTSTRAP & LOGIN ====================
  app.get('/api/admin/auth-status', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
      const credRow = await db.select().from(siteSettings).where(eq(siteSettings.key, 'admin_credential')).limit(1);
      const hasClaimedPasscode = Boolean(credRow[0]?.value?.['hash']);
      const isSignedInAdmin = Boolean(req.authCtx && ['admin', 'manager', 'staff'].includes(req.authCtx.role));
      res.json({
        isAdmin: isSignedInAdmin,
        role: req.authCtx?.role ?? null,
        email: req.authCtx?.email ?? null,
        envConfigured: envPasscode.length > 0,
        needsFirstRunClaim: !envPasscode && !hasClaimedPasscode,
      });
    } catch (err) {
      console.error('Admin auth status error:', err);
      res.status(500).json({ error: 'Failed to check admin status.' });
    }
  });

  app.post('/api/admin/claim', rateLimit(10, 60_000), async (req, res) => {
    try {
      const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
      if (envPasscode) {
        res.status(409).json({ error: 'Admin passcode is configured via server environment.' });
        return;
      }
      const existing = await db.select().from(siteSettings).where(eq(siteSettings.key, 'admin_credential')).limit(1);
      if (existing[0]?.value?.['hash']) {
        res.status(409).json({ error: 'Admin passcode has already been claimed. Please log in.' });
        return;
      }
      const passcode = z.string().min(6).max(128).parse(req.body?.passcode);
      const { hash, salt } = hashPasscode(passcode);
      await db.insert(siteSettings).values({
        key: 'admin_credential',
        value: { hash, salt, claimedAt: new Date().toISOString() },
      });
      const token = createAdminSessionToken('admin@machinzo.local');
      await logAudit('admin@machinzo.local', 'CLAIM_ADMIN', 'auth', 'bootstrap', 'Initial admin passcode claimed');
      res.json({ token, role: 'admin' });
    } catch (err) {
      console.error('Admin claim error:', err);
      res.status(400).json({ error: 'Provide a passcode of at least 6 characters.' });
    }
  });

  app.post('/api/admin/login', rateLimit(15, 60_000), async (req, res) => {
    try {
      const passcode = String(req.body?.passcode || '');
      if (!passcode) {
        res.status(400).json({ error: 'Passcode is required.' });
        return;
      }
      const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
      if (envPasscode) {
        const a = Buffer.from(passcode);
        const b = Buffer.from(envPasscode);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(401).json({ error: 'Invalid admin passcode.' });
          return;
        }
        const token = createAdminSessionToken('admin@machinzo.local');
        res.json({ token, role: 'admin' });
        return;
      }

      const credRow = await db.select().from(siteSettings).where(eq(siteSettings.key, 'admin_credential')).limit(1);
      const storedHash = String(credRow[0]?.value?.['hash'] || '');
      const storedSalt = String(credRow[0]?.value?.['salt'] || '');
      if (!storedHash || !storedSalt) {
        res.status(409).json({ error: 'No admin passcode configured yet. Claim initial setup first.' });
        return;
      }
      if (!verifyScrypt(passcode, storedHash, storedSalt)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      const token = createAdminSessionToken('admin@machinzo.local');
      res.json({ token, role: 'admin' });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ error: 'Admin login failed.' });
    }
  });

  // ==================== ADMIN PANEL API ROUTES ====================
  app.get('/api/admin/dashboard', requireAdmin, async (_req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const [
        allOrders,
        allProducts,
        allCategories,
        allBrands,
        allQuotes,
        allCoupons,
        allBanners,
        allCms,
        allReviews,
        allTickets,
        allUsers,
        allAdjustments,
        allLogs,
        config,
      ] = await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(products).orderBy(products.id),
        db.select().from(categories).orderBy(categories.sortOrder),
        db.select().from(brands).orderBy(brands.name),
        db.select().from(quotations).orderBy(desc(quotations.createdAt)),
        db.select().from(coupons).orderBy(desc(coupons.createdAt)),
        db.select().from(banners).orderBy(banners.sortOrder),
        db.select().from(cmsPages).orderBy(cmsPages.id),
        db.select().from(reviews).orderBy(desc(reviews.createdAt)),
        db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(stockAdjustments).orderBy(desc(stockAdjustments.createdAt)).limit(50),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
        getBusinessConfig(),
      ]);

      const purchaseByProductId = new Map(allProducts.map((p) => [p.id, p.purchasePriceInr]));
      let totalRevenue = 0;
      let totalCost = 0;
      let pendingOrders = 0;
      let deliveredOrders = 0;
      let returnOrders = 0;
      let paidOnlineRevenue = 0;
      let codPendingAmount = 0;
      let codSettledAmount = 0;

      for (const ord of allOrders) {
        if (ord.orderStatus !== 'cancelled') {
          totalRevenue += ord.totalInr;
          for (const item of ord.items) {
            const cost = purchaseByProductId.get(item.productId) || Math.round(item.unitPriceInr * 0.72);
            totalCost += cost * item.qty;
          }
        }
        if (['new', 'confirmed', 'packing', 'ready_to_dispatch', 'shipped', 'in_transit'].includes(ord.orderStatus)) {
          pendingOrders += 1;
        }
        if (ord.orderStatus === 'delivered') deliveredOrders += 1;
        if (['return_requested', 'returned'].includes(ord.orderStatus)) returnOrders += 1;
        if (ord.paymentStatus === 'paid') paidOnlineRevenue += ord.totalInr;
        if (ord.paymentStatus === 'cod_pending') {
          paidOnlineRevenue += ord.advancePaidInr || 0;
          codPendingAmount += ord.codBalanceInr > 0 ? ord.codBalanceInr : ord.totalInr;
        }
        if (ord.paymentStatus === 'cod_settled') {
          paidOnlineRevenue += ord.advancePaidInr || 0;
          codSettledAmount += ord.codBalanceInr > 0 ? ord.codBalanceInr : ord.totalInr;
        }
      }

      const lowStockProducts = allProducts.filter((p) => p.stockAvailable <= p.lowStockThreshold);

      res.json({
        kpis: {
          totalSales: allOrders.filter((o) => o.orderStatus !== 'cancelled').reduce((s, o) => s + o.items.reduce((a, b) => a + b.qty, 0), 0),
          totalOrders: allOrders.length,
          pendingOrders,
          deliveredOrders,
          returnOrders,
          totalRevenue,
          grossProfit: Math.max(0, totalRevenue - totalCost),
          lowStockCount: lowStockProducts.length,
          paidOnlineRevenue,
          codPendingAmount,
          codSettledAmount,
        },
        orders: allOrders,
        products: allProducts,
        categories: allCategories,
        brands: allBrands,
        quotations: allQuotes,
        coupons: allCoupons,
        banners: allBanners,
        cmsPages: allCms,
        reviews: allReviews,
        tickets: allTickets,
        users: allUsers,
        stockAdjustments: allAdjustments,
        auditLogs: allLogs,
        settings: config,
        integrations: {
          razorpayConfigured: Boolean(process.env['RAZORPAY_KEY_ID'] && process.env['RAZORPAY_KEY_SECRET']),
          delhiveryConfigured: Boolean(process.env['DELHIVERY_API_TOKEN']),
        },
      });
    } catch (err) {
      console.error('Admin dashboard error:', err);
      res.status(500).json({ error: 'Unable to load admin dashboard.' });
    }
  });

  // Products CRUD + Duplicate + Bulk CSV + Bulk Update
  app.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const b = req.body;
      const slug = (b.slug || b.name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') + '-' + Math.floor(100 + Math.random() * 899);
      const created = await db
        .insert(products)
        .values({
          sku: String(b.sku).toUpperCase(),
          modelNumber: String(b.modelNumber || b.sku),
          name: String(b.name),
          slug,
          categoryId: Number(b.categoryId),
          subcategorySlug: String(b.subcategorySlug || ''),
          brandId: Number(b.brandId),
          shortDescription: String(b.shortDescription || ''),
          description: String(b.description || ''),
          images: Array.isArray(b.images) && b.images.length > 0 ? b.images : ['/src/assets/images/cat_power_tools_1797526951614.jpg'],
          videoUrl: String(b.videoUrl || ''),
          mrpInr: Number(b.mrpInr),
          sellingPriceInr: Number(b.sellingPriceInr),
          purchasePriceInr: Number(b.purchasePriceInr || 0),
          gstRate: Number(b.gstRate ?? 18),
          hsnCode: String(b.hsnCode || '8467'),
          stockAvailable: Number(b.stockAvailable ?? 10),
          lowStockThreshold: Number(b.lowStockThreshold ?? 5),
          warehouseLocation: String(b.warehouseLocation || 'Bhiwandi Hub, MH'),
          capacitySpec: String(b.capacitySpec || ''),
          motorPowerSpec: String(b.motorPowerSpec || ''),
          weightKg: Number(b.weightKg ?? 10),
          dimensions: String(b.dimensions || ''),
          warrantyInfo: String(b.warrantyInfo || b.warrantySummary || '12 Months Manufacturer Warranty against manufacturing defects.'),
          variants: Array.isArray(b.variants) ? b.variants : [],
          specs: Array.isArray(b.specs) ? b.specs : [],
          features: Array.isArray(b.features) ? b.features : [],
          includedComponents: Array.isArray(b.includedComponents) ? b.includedComponents : [],
          assemblySteps: Array.isArray(b.assemblySteps) ? b.assemblySteps : [],
          isFeatured: Boolean(b.isFeatured),
          isBestSeller: Boolean(b.isBestSeller),
          isNewArrival: Boolean(b.isNewArrival),
          isDeal: Boolean(b.isDeal),
          seoTitle: String(b.seoTitle || b.name),
          seoDescription: String(b.seoDescription || b.shortDescription || ''),
        })
        .returning();
      await logAudit(req.authCtx!.email, 'CREATE_PRODUCT', 'product', String(created[0].id), created[0].sku);
      res.status(201).json({ product: created[0] });
    } catch (err) {
      console.error('Create product error:', err);
      res.status(400).json({ error: 'Unable to create product. Check unique SKU and required fields.' });
    }
  });

  app.put('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body;
      const updated = await db
        .update(products)
        .set({
          ...(b.sku !== undefined ? { sku: String(b.sku).toUpperCase() } : {}),
          ...(b.modelNumber !== undefined ? { modelNumber: String(b.modelNumber) } : {}),
          ...(b.name !== undefined ? { name: String(b.name) } : {}),
          ...(b.slug !== undefined && String(b.slug).trim()
            ? {
                slug: String(b.slug)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/(^-|-$)/g, ''),
              }
            : {}),
          ...(b.categoryId !== undefined ? { categoryId: Number(b.categoryId) } : {}),
          ...(b.subcategorySlug !== undefined ? { subcategorySlug: String(b.subcategorySlug) } : {}),
          ...(b.brandId !== undefined ? { brandId: Number(b.brandId) } : {}),
          ...(b.shortDescription !== undefined ? { shortDescription: String(b.shortDescription) } : {}),
          ...(b.description !== undefined ? { description: String(b.description) } : {}),
          ...(Array.isArray(b.images) ? { images: b.images } : {}),
          ...(b.videoUrl !== undefined ? { videoUrl: String(b.videoUrl) } : {}),
          ...(b.mrpInr !== undefined ? { mrpInr: Number(b.mrpInr) } : {}),
          ...(b.sellingPriceInr !== undefined ? { sellingPriceInr: Number(b.sellingPriceInr) } : {}),
          ...(b.purchasePriceInr !== undefined ? { purchasePriceInr: Number(b.purchasePriceInr) } : {}),
          ...(b.gstRate !== undefined ? { gstRate: Number(b.gstRate) } : {}),
          ...(b.hsnCode !== undefined ? { hsnCode: String(b.hsnCode) } : {}),
          ...(b.stockAvailable !== undefined ? { stockAvailable: Number(b.stockAvailable) } : {}),
          ...(b.stockIncoming !== undefined ? { stockIncoming: Number(b.stockIncoming) } : {}),
          ...(b.stockDamaged !== undefined ? { stockDamaged: Number(b.stockDamaged) } : {}),
          ...(b.lowStockThreshold !== undefined ? { lowStockThreshold: Number(b.lowStockThreshold) } : {}),
          ...(b.warehouseLocation !== undefined ? { warehouseLocation: String(b.warehouseLocation) } : {}),
          ...(b.capacitySpec !== undefined ? { capacitySpec: String(b.capacitySpec) } : {}),
          ...(b.motorPowerSpec !== undefined ? { motorPowerSpec: String(b.motorPowerSpec) } : {}),
          ...(b.weightKg !== undefined ? { weightKg: Number(b.weightKg) } : {}),
          ...(b.dimensions !== undefined ? { dimensions: String(b.dimensions) } : {}),
          ...(b.warrantyInfo !== undefined ? { warrantyInfo: String(b.warrantyInfo) } : b.warrantySummary !== undefined ? { warrantyInfo: String(b.warrantySummary) } : {}),
          ...(Array.isArray(b.variants) ? { variants: b.variants } : {}),
          ...(Array.isArray(b.specs) ? { specs: b.specs } : {}),
          ...(Array.isArray(b.features) ? { features: b.features } : {}),
          ...(Array.isArray(b.includedComponents) ? { includedComponents: b.includedComponents } : {}),
          ...(Array.isArray(b.assemblySteps) ? { assemblySteps: b.assemblySteps } : {}),
          ...(b.isFeatured !== undefined ? { isFeatured: Boolean(b.isFeatured) } : {}),
          ...(b.isBestSeller !== undefined ? { isBestSeller: Boolean(b.isBestSeller) } : {}),
          ...(b.isNewArrival !== undefined ? { isNewArrival: Boolean(b.isNewArrival) } : {}),
          ...(b.isDeal !== undefined ? { isDeal: Boolean(b.isDeal) } : {}),
          ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
          ...(b.seoTitle !== undefined ? { seoTitle: String(b.seoTitle) } : {}),
          ...(b.seoDescription !== undefined ? { seoDescription: String(b.seoDescription) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(products.id, id))
        .returning();
      if (updated.length === 0) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await logAudit(req.authCtx!.email, 'UPDATE_PRODUCT', 'product', String(id), updated[0]?.sku || '');
      res.json({ product: updated[0] });
    } catch (err) {
      console.error('Update product error:', err);
      res.status(400).json({ error: 'Unable to update product.' });
    }
  });

  app.post('/api/admin/products/:id/duplicate', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const orig = rows[0];
      const suffix = Math.floor(100 + Math.random() * 899);
      const created = await db
        .insert(products)
        .values({
          ...orig,
          id: undefined,
          sku: `${orig.sku}-CP${suffix}`,
          slug: `${orig.slug}-copy-${suffix}`,
          name: `${orig.name} (Copy)`,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      await logAudit(req.authCtx!.email, 'DUPLICATE_PRODUCT', 'product', String(created[0].id), created[0].sku);
      res.status(201).json({ product: created[0] });
    } catch (err) {
      console.error('Duplicate product error:', err);
      res.status(500).json({ error: 'Unable to duplicate product.' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const hard = req.query['hard'] === 'true';
      if (hard) {
        await db.delete(reviews).where(eq(reviews.productId, id));
        await db.delete(stockAdjustments).where(eq(stockAdjustments.productId, id));
        await db.delete(products).where(eq(products.id, id));
        await logAudit(req.authCtx!.email, 'DELETE_PRODUCT', 'product', String(id), 'Permanently deleted product');
      } else {
        await db.update(products).set({ isActive: false, updatedAt: new Date() }).where(eq(products.id, id));
        await logAudit(req.authCtx!.email, 'ARCHIVE_PRODUCT', 'product', String(id), 'Marked inactive');
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete product error:', err);
      res.status(500).json({ error: 'Unable to delete product.' });
    }
  });

  app.post('/api/admin/products/clear-demo', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const mode = req.body?.mode === 'all' ? 'all' : 'demo';
      const targetRows =
        mode === 'all'
          ? await db.select({ id: products.id }).from(products)
          : await db.select({ id: products.id }).from(products).where(like(products.sku, 'MCZ-%'));
      const ids = targetRows.map((r) => r.id);
      if (ids.length > 0) {
        await db.delete(reviews).where(inArray(reviews.productId, ids));
        await db.delete(stockAdjustments).where(inArray(stockAdjustments.productId, ids));
        await db.delete(products).where(inArray(products.id, ids));
      }
      await logAudit(
        req.authCtx!.email,
        mode === 'all' ? 'CLEAR_ALL_PRODUCTS' : 'CLEAR_DEMO_PRODUCTS',
        'product',
        '',
        `Deleted ${ids.length} products`,
      );
      res.json({ deletedCount: ids.length });
    } catch (err) {
      console.error('Clear products error:', err);
      res.status(500).json({ error: 'Unable to clear demo products.' });
    }
  });

  app.post('/api/admin/products/bulk-csv', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const csvText = String(req.body?.csvText || '');
      const rows = parseCsvLines(csvText);
      if (rows.length < 2) {
        res.status(400).json({ error: 'CSV must include header row and at least one product row.' });
        return;
      }
      const headers = rows[0].map((h) => h.toLowerCase());
      const [allCats, allBrands] = await Promise.all([db.select().from(categories), db.select().from(brands)]);
      const defaultCatId = allCats[0]?.id || 1;
      const defaultBrandId = allBrands[0]?.id || 1;
      let imported = 0;

      for (const r of rows.slice(1)) {
        const rec = Object.fromEntries(headers.map((h, i) => [h, r[i] || '']));
        if (!rec['sku'] || !rec['name']) continue;
        const cat = allCats.find((c) => c.slug === rec['categoryslug'] || c.name.toLowerCase() === (rec['category'] || '').toLowerCase());
        const br = allBrands.find((b) => b.slug === rec['brandslug'] || b.name.toLowerCase() === (rec['brand'] || '').toLowerCase());
        const sku = rec['sku'].toUpperCase();
        const slug = `${rec['name'].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${sku.toLowerCase()}`;
        await db
          .insert(products)
          .values({
            sku,
            modelNumber: rec['model'] || sku,
            name: rec['name'],
            slug,
            categoryId: cat?.id ?? defaultCatId,
            subcategorySlug: rec['subcategoryslug'] || '',
            brandId: br?.id ?? defaultBrandId,
            shortDescription: rec['shortdescription'] || rec['name'],
            description: rec['description'] || rec['name'],
            images: [cat?.imageUrl || '/src/assets/images/cat_power_tools_1797526951614.jpg'],
            mrpInr: Number(rec['mrp'] || rec['sellingprice'] || 5000),
            sellingPriceInr: Number(rec['sellingprice'] || 4500),
            purchasePriceInr: Number(rec['purchaseprice'] || 3500),
            gstRate: Number(rec['gstrate'] || 18),
            hsnCode: rec['hsncode'] || '8467',
            stockAvailable: Number(rec['stock'] || 10),
            capacitySpec: rec['capacity'] || '',
            motorPowerSpec: rec['motorpower'] || '',
          })
          .onConflictDoUpdate({
            target: products.sku,
            set: {
              sellingPriceInr: Number(rec['sellingprice'] || 4500),
              stockAvailable: Number(rec['stock'] || 10),
              updatedAt: new Date(),
            },
          });
        imported++;
      }
      await logAudit(req.authCtx!.email, 'BULK_CSV_IMPORT', 'product', '', `Imported/updated ${imported} SKUs`);
      res.json({ imported });
    } catch (err) {
      console.error('Bulk CSV error:', err);
      res.status(400).json({ error: 'CSV import failed. Check column formatting.' });
    }
  });

  app.post('/api/admin/products/bulk-update', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const updates = z
        .array(
          z.object({
            id: z.number().int().positive(),
            sellingPriceInr: z.number().int().positive().optional(),
            stockAvailable: z.number().int().min(0).optional(),
          }),
        )
        .parse(req.body?.updates ?? []);

      for (const u of updates) {
        await db
          .update(products)
          .set({
            ...(u.sellingPriceInr !== undefined ? { sellingPriceInr: u.sellingPriceInr } : {}),
            ...(u.stockAvailable !== undefined ? { stockAvailable: u.stockAvailable } : {}),
            updatedAt: new Date(),
          })
          .where(eq(products.id, u.id));
      }
      await logAudit(req.authCtx!.email, 'BULK_UPDATE_PRODUCTS', 'product', '', `Updated ${updates.length} items`);
      res.json({ updatedCount: updates.length });
    } catch (err) {
      console.error('Bulk update error:', err);
      res.status(400).json({ error: 'Bulk update failed.' });
    }
  });

  // Categories & Brands
  app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const b = req.body;
      const slug = (b.slug || b.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const created = await db
        .insert(categories)
        .values({
          name: String(b.name),
          slug,
          description: String(b.description || ''),
          imageUrl: String(b.imageUrl || '/src/assets/images/cat_construction_machinery_1797526951967.jpg'),
          bannerTitle: String(b.bannerTitle || b.name),
          bannerSubtitle: String(b.bannerSubtitle || ''),
          subcategories: Array.isArray(b.subcategories) ? b.subcategories : [],
          sortOrder: Number(b.sortOrder ?? 10),
        })
        .returning();
      await logAudit(req.authCtx!.email, 'CREATE_CATEGORY', 'category', String(created[0].id), created[0].name);
      res.status(201).json({ category: created[0] });
    } catch (err) {
      console.error('Create category error:', err);
      res.status(400).json({ error: 'Unable to create category.' });
    }
  });

  app.put('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body;
      const slug =
        b.slug !== undefined
          ? String(b.slug)
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)/g, '')
          : undefined;
      const updated = await db
        .update(categories)
        .set({
          ...(b.name !== undefined ? { name: String(b.name).trim() } : {}),
          ...(slug ? { slug } : {}),
          ...(b.description !== undefined ? { description: String(b.description) } : {}),
          ...(b.imageUrl !== undefined ? { imageUrl: String(b.imageUrl) } : {}),
          ...(b.bannerTitle !== undefined ? { bannerTitle: String(b.bannerTitle) } : {}),
          ...(b.bannerSubtitle !== undefined ? { bannerSubtitle: String(b.bannerSubtitle) } : {}),
          ...(Array.isArray(b.subcategories) ? { subcategories: b.subcategories } : {}),
          ...(b.sortOrder !== undefined ? { sortOrder: Number(b.sortOrder) } : {}),
          ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
        })
        .where(eq(categories.id, id))
        .returning();
      if (updated.length === 0) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      await logAudit(req.authCtx!.email, 'UPDATE_CATEGORY', 'category', String(id), updated[0].name);
      res.json({ category: updated[0] });
    } catch (err) {
      console.error('Update category error:', err);
      res.status(400).json({ error: 'Unable to update category (slug may already exist).' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const linked = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, id)).limit(1);
      if (linked.length > 0) {
        res.status(400).json({ error: 'Cannot delete a category that has products. Reassign products or mark it Hidden instead.' });
        return;
      }
      await db.delete(categories).where(eq(categories.id, id));
      await logAudit(req.authCtx!.email, 'DELETE_CATEGORY', 'category', String(id), 'Deleted empty category');
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete category error:', err);
      res.status(400).json({ error: 'Unable to delete category.' });
    }
  });

  app.post('/api/admin/brands', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const b = req.body;
      const slug = (b.slug || b.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const created = await db
        .insert(brands)
        .values({
          name: String(b.name),
          slug,
          country: String(b.country || 'India'),
          description: String(b.description || ''),
          featured: Boolean(b.featured ?? true),
        })
        .returning();
      await logAudit(req.authCtx!.email, 'CREATE_BRAND', 'brand', String(created[0].id), created[0].name);
      res.status(201).json({ brand: created[0] });
    } catch (err) {
      console.error('Create brand error:', err);
      res.status(400).json({ error: 'Unable to create brand.' });
    }
  });

  app.put('/api/admin/brands/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body;
      const slug =
        b.slug !== undefined
          ? String(b.slug)
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)/g, '')
          : undefined;
      const updated = await db
        .update(brands)
        .set({
          ...(b.name !== undefined ? { name: String(b.name).trim() } : {}),
          ...(slug ? { slug } : {}),
          ...(b.country !== undefined ? { country: String(b.country) } : {}),
          ...(b.description !== undefined ? { description: String(b.description) } : {}),
          ...(b.featured !== undefined ? { featured: Boolean(b.featured) } : {}),
          ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
        })
        .where(eq(brands.id, id))
        .returning();
      if (updated.length === 0) {
        res.status(404).json({ error: 'Brand not found.' });
        return;
      }
      await logAudit(req.authCtx!.email, 'UPDATE_BRAND', 'brand', String(id), updated[0].name);
      res.json({ brand: updated[0] });
    } catch (err) {
      console.error('Update brand error:', err);
      res.status(400).json({ error: 'Unable to update brand (slug may already exist).' });
    }
  });

  app.delete('/api/admin/brands/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const linked = await db.select({ id: products.id }).from(products).where(eq(products.brandId, id)).limit(1);
      if (linked.length > 0) {
        res.status(400).json({ error: 'Cannot delete a brand that has products. Reassign products or mark it Inactive instead.' });
        return;
      }
      await db.delete(brands).where(eq(brands.id, id));
      await logAudit(req.authCtx!.email, 'DELETE_BRAND', 'brand', String(id), 'Deleted unused brand');
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete brand error:', err);
      res.status(400).json({ error: 'Unable to delete brand.' });
    }
  });

  // Orders & Logistics Dispatch
  app.put('/api/admin/orders/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const existing = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const ord = existing[0];
      const { orderStatus, paymentStatus, courierPartner, awbNumber, lrnNumber, trackingNote } = req.body;
      const nextHistory = [...ord.trackingHistory];
      if (orderStatus && orderStatus !== ord.orderStatus) {
        nextHistory.push({
          status: String(orderStatus).replace(/_/g, ' ').toUpperCase(),
          location: ord.shippingAddress.city,
          description: trackingNote || `Order status updated to ${orderStatus}.`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });
      }
      const updated = await db
        .update(orders)
        .set({
          ...(orderStatus ? { orderStatus } : {}),
          ...(paymentStatus ? { paymentStatus } : {}),
          ...(courierPartner ? { courierPartner } : {}),
          ...(awbNumber !== undefined ? { awbNumber } : {}),
          ...(lrnNumber !== undefined ? { lrnNumber } : {}),
          trackingHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'UPDATE_ORDER', 'order', ord.orderNumber, `Status: ${orderStatus || ord.orderStatus}`);
      res.json({ order: updated[0] });
    } catch (err) {
      console.error('Update order error:', err);
      res.status(400).json({ error: 'Unable to update order.' });
    }
  });

  app.post('/api/admin/orders/:id/dispatch', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const existing = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const ord = existing[0];
      const shipment = await createDelhiveryShipment({
        orderNumber: ord.orderNumber,
        customerName: ord.customerName,
        phone: ord.customerPhone,
        address: ord.shippingAddress.line1,
        city: ord.shippingAddress.city,
        state: ord.shippingAddress.state,
        pincode: ord.shippingAddress.pincode,
        paymentMethod: ord.paymentMethod,
        totalInr: ord.paymentMethod === 'cod' && ord.codBalanceInr > 0 ? ord.codBalanceInr : ord.totalInr,
        weightKg: ord.items.reduce((s, i) => s + i.qty * 12, 10),
        courierPartner: req.body?.courierPartner || ord.courierPartner,
      });

      const history = [
        ...ord.trackingHistory,
        {
          status: 'Shipped',
          location: 'Bhiwandi Hub, MH',
          description: `Dispatched via ${shipment.carrier}. AWB: ${shipment.awbNumber}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
      ];
      const updated = await db
        .update(orders)
        .set({
          orderStatus: 'shipped',
          courierPartner: shipment.carrier,
          awbNumber: shipment.awbNumber,
          lrnNumber: shipment.lrnNumber,
          trackingHistory: history,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'DISPATCH_ORDER', 'order', ord.orderNumber, `AWB ${shipment.awbNumber}`);
      res.json({ order: updated[0], shipment });
    } catch (err) {
      console.error('Dispatch order error:', err);
      res.status(500).json({ error: 'Unable to generate shipment.' });
    }
  });

  // Inventory Adjustment
  app.post('/api/admin/inventory/adjust', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        productId: z.number().int().positive(),
        delta: z.number().int().min(-10000).max(10000),
        reason: z.string().min(2).max(200),
        warehouse: z.string().max(120).optional().default('Bhiwandi Hub, MH'),
        field: z.enum(['available', 'incoming', 'damaged']).optional().default('available'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid stock adjustment.' });
        return;
      }
      const d = parsed.data;
      const rows = await db.select().from(products).where(eq(products.id, d.productId)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const p = rows[0];
      const updateObj: Partial<typeof products.$inferInsert> = {
        warehouseLocation: d.warehouse,
        updatedAt: new Date(),
      };
      if (d.field === 'available') updateObj.stockAvailable = Math.max(0, p.stockAvailable + d.delta);
      if (d.field === 'incoming') updateObj.stockIncoming = Math.max(0, p.stockIncoming + d.delta);
      if (d.field === 'damaged') updateObj.stockDamaged = Math.max(0, p.stockDamaged + d.delta);

      const [updated] = await db.update(products).set(updateObj).where(eq(products.id, p.id)).returning();
      await db.insert(stockAdjustments).values({
        productId: p.id,
        sku: p.sku,
        delta: d.delta,
        reason: `[${d.field}] ${d.reason}`,
        warehouse: d.warehouse,
        performedBy: req.authCtx!.email,
      });
      await logAudit(req.authCtx!.email, 'STOCK_ADJUST', 'product', p.sku, `${d.field} ${d.delta >= 0 ? '+' : ''}${d.delta}`);
      res.json({ product: updated });
    } catch (err) {
      console.error('Inventory adjust error:', err);
      res.status(500).json({ error: 'Stock adjustment failed.' });
    }
  });

  // Quotations CRUD + Convert to Order
  app.put('/api/admin/quotations/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const { lineItems, status, validUntil, additionalNotes } = req.body;
      const totalInr = Array.isArray(lineItems)
        ? lineItems.reduce((sum: number, item: { qty: number; unitPriceInr: number }) => sum + Number(item.qty) * Number(item.unitPriceInr), 0)
        : undefined;
      const updated = await db
        .update(quotations)
        .set({
          ...(Array.isArray(lineItems) ? { lineItems, totalInr } : {}),
          ...(status ? { status } : {}),
          ...(validUntil ? { validUntil } : {}),
          ...(additionalNotes !== undefined ? { additionalNotes } : {}),
          updatedAt: new Date(),
        })
        .where(eq(quotations.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'UPDATE_QUOTATION', 'quotation', String(id), `Status: ${status || 'updated'}`);
      res.json({ quotation: updated[0] });
    } catch (err) {
      console.error('Update quotation error:', err);
      res.status(400).json({ error: 'Unable to update quotation.' });
    }
  });

  app.post('/api/admin/quotations/:id/convert', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const rows = await db.select().from(quotations).where(eq(quotations.id, id)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: 'Quotation not found.' });
        return;
      }
      const q = rows[0];
      if (q.convertedOrderId) {
        res.status(400).json({ error: 'Quotation already converted to an order.' });
        return;
      }
      const items =
        q.lineItems.length > 0
          ? q.lineItems.map((li) => ({
              productId: 1,
              sku: li.sku,
              modelNumber: li.sku,
              name: li.name,
              variantLabel: 'B2B Quoted Spec',
              qty: li.qty,
              unitPriceInr: li.unitPriceInr,
              gstRate: li.gstRate || 18,
              hsnCode: '8467',
              imageUrl: '/src/assets/images/cat_construction_machinery_1797526951967.jpg',
            }))
          : [
              {
                productId: 1,
                sku: 'B2B-CUSTOM',
                modelNumber: q.quoteNumber,
                name: q.productRequirements.slice(0, 80),
                variantLabel: 'Custom Bulk Order',
                qty: q.requestedQuantity,
                unitPriceInr: Math.max(1000, Math.round((q.totalInr || 50000) / Math.max(1, q.requestedQuantity))),
                gstRate: 18,
                hsnCode: '8467',
                imageUrl: '/src/assets/images/hero_construction_machinery_1797526952502.jpg',
              },
            ];
      const totalInr = items.reduce((s, i) => s + i.qty * i.unitPriceInr, 0);
      const gstTotalInr = Math.round(totalInr - totalInr / 1.18);
      const subtotalInr = totalInr - gstTotalInr;
      const addr = {
        id: 'b2b',
        label: 'B2B Delivery',
        fullName: q.customerName,
        phone: q.phone,
        companyName: q.companyName,
        gstin: q.gstin,
        line1: q.deliveryLocation,
        city: q.deliveryLocation.split(',')[0]?.trim() || 'Mumbai',
        state: 'India',
        pincode: '400001',
      };
      const orderNumber = `MCZ-B2B-${Math.floor(1000 + Math.random() * 8999)}`;
      const [createdOrder] = await db
        .insert(orders)
        .values({
          orderNumber,
          userId: q.userId,
          guestEmail: q.email,
          customerName: q.customerName,
          customerPhone: q.phone,
          companyName: q.companyName,
          gstin: q.gstin,
          billingAddress: addr,
          shippingAddress: addr,
          items,
          subtotalInr,
          gstTotalInr,
          shippingInr: 0,
          totalInr,
          paymentMethod: 'razorpay',
          paymentStatus: 'pending',
          orderStatus: 'confirmed',
          trackingHistory: [
            {
              status: 'Converted from Quotation',
              location: addr.city,
              description: `Order created from accepted B2B quotation ${q.quoteNumber}.`,
              timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
            },
          ],
          notes: `Converted from ${q.quoteNumber}`,
        })
        .returning();

      const [updatedQuote] = await db
        .update(quotations)
        .set({ status: 'converted', convertedOrderId: createdOrder.id, updatedAt: new Date() })
        .where(eq(quotations.id, id))
        .returning();

      await logAudit(req.authCtx!.email, 'CONVERT_QUOTATION', 'quotation', q.quoteNumber, `Order ${orderNumber}`);
      res.json({ order: createdOrder, quotation: updatedQuote });
    } catch (err) {
      console.error('Convert quotation error:', err);
      res.status(500).json({ error: 'Unable to convert quotation.' });
    }
  });

  // Coupons, Banners, CMS, Reviews, Tickets, Users, Settings
  app.post('/api/admin/coupons', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const b = req.body;
      const created = await db
        .insert(coupons)
        .values({
          code: String(b.code).trim().toUpperCase(),
          description: String(b.description || ''),
          discountType: b.discountType === 'flat' ? 'flat' : 'percent',
          discountValue: Number(b.discountValue),
          minOrderInr: Number(b.minOrderInr || 0),
          maxDiscountInr: Number(b.maxDiscountInr || 10000),
          usageLimit: Number(b.usageLimit || 500),
          expiresAt: String(b.expiresAt || '2027-12-31'),
        })
        .returning();
      res.status(201).json({ coupon: created[0] });
    } catch (err) {
      console.error('Create coupon error:', err);
      res.status(400).json({ error: 'Unable to create coupon.' });
    }
  });

  app.put('/api/admin/coupons/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const [updated] = await db
        .update(coupons)
        .set({ isActive: Boolean(req.body?.isActive) })
        .where(eq(coupons.id, id))
        .returning();
      res.json({ coupon: updated });
    } catch (err) {
      console.error('Update coupon error:', err);
      res.status(400).json({ error: 'Unable to update coupon.' });
    }
  });

  app.put('/api/admin/banners/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body;
      const [updated] = await db
        .update(banners)
        .set({
          ...(b.title !== undefined ? { title: String(b.title) } : {}),
          ...(b.subtitle !== undefined ? { subtitle: String(b.subtitle) } : {}),
          ...(b.ctaLabel !== undefined ? { ctaLabel: String(b.ctaLabel) } : {}),
          ...(b.ctaTarget !== undefined ? { ctaTarget: String(b.ctaTarget) } : {}),
          ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
        })
        .where(eq(banners.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'UPDATE_BANNER', 'banner', String(id), updated.slot);
      res.json({ banner: updated });
    } catch (err) {
      console.error('Update banner error:', err);
      res.status(400).json({ error: 'Unable to update banner.' });
    }
  });

  app.put('/api/admin/cms/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body;
      const [updated] = await db
        .update(cmsPages)
        .set({
          title: String(b.title),
          content: String(b.content),
          metaTitle: String(b.metaTitle || ''),
          metaDescription: String(b.metaDescription || ''),
          updatedAt: new Date(),
        })
        .where(eq(cmsPages.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'UPDATE_CMS', 'cms_page', updated.slug, updated.title);
      res.json({ page: updated });
    } catch (err) {
      console.error('CMS update error:', err);
      res.status(400).json({ error: 'Unable to update page.' });
    }
  });

  app.put('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const status = z.enum(['pending', 'approved', 'rejected']).parse(req.body?.status);
      const [updated] = await db.update(reviews).set({ status }).where(eq(reviews.id, id)).returning();
      res.json({ review: updated });
    } catch (err) {
      console.error('Review moderation error:', err);
      res.status(400).json({ error: 'Unable to moderate review.' });
    }
  });

  app.put('/api/admin/tickets/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const status = z.enum(['open', 'in_progress', 'resolved']).parse(req.body?.status);
      const adminReply = String(req.body?.adminReply || '');
      const [updated] = await db
        .update(supportTickets)
        .set({ status, adminReply, updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      res.json({ ticket: updated });
    } catch (err) {
      console.error('Ticket update error:', err);
      res.status(400).json({ error: 'Unable to update ticket.' });
    }
  });

  app.put('/api/admin/users/:id/role', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const role = z.enum(['customer', 'staff', 'manager', 'admin']).parse(req.body?.role);
      const permissions = z.array(z.string()).parse(req.body?.permissions ?? []);
      const [updated] = await db
        .update(users)
        .set({ role, permissions, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();
      await logAudit(req.authCtx!.email, 'UPDATE_USER_ROLE', 'user', String(id), `Role -> ${role}`);
      res.json({ user: updated });
    } catch (err) {
      console.error('User role update error:', err);
      res.status(400).json({ error: 'Unable to update user role.' });
    }
  });

  app.put('/api/admin/settings', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const current = await getBusinessConfig();
      const next = { ...current, ...(req.body || {}) };
      await db
        .insert(siteSettings)
        .values({ key: 'business_config', value: next })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: next, updatedAt: new Date() },
        });
      await logAudit(req.authCtx!.email, 'UPDATE_SETTINGS', 'site_settings', 'business_config', 'Updated store config');
      res.json({ settings: next });
    } catch (err) {
      console.error('Settings update error:', err);
      res.status(400).json({ error: 'Unable to save settings.' });
    }
  });

  app.get('/api/admin/reports/export', requireAdmin, async (req, res) => {
    try {
      const kind = String(req.query['type'] || 'sales');
      if (kind === 'inventory') {
        const rows = await db.select().from(products).orderBy(products.id);
        const csv = [
          'SKU,Model,Name,HSN,GST%,MRP,SellingPrice,PurchasePrice,Available,Reserved,Incoming,Damaged,Warehouse',
          ...rows.map(
            (p) =>
              `"${p.sku}","${p.modelNumber}","${p.name.replace(/"/g, '""')}","${p.hsnCode}",${p.gstRate},${p.mrpInr},${p.sellingPriceInr},${p.purchasePriceInr},${p.stockAvailable},${p.stockReserved},${p.stockIncoming},${p.stockDamaged},"${p.warehouseLocation}"`,
          ),
        ].join('\n');
        res.type('text/csv').attachment('machinzo-inventory-report.csv').send(csv);
        return;
      }
      const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
      const csv = [
        'OrderNumber,Date,Customer,Company,GSTIN,PaymentMethod,PaymentStatus,OrderStatus,SubtotalINR,GSTINR,ShippingINR,TotalINR,AWB',
        ...rows.map(
          (o) =>
            `"${o.orderNumber}","${o.createdAt.toISOString().slice(0, 10)}","${o.customerName.replace(/"/g, '""')}","${o.companyName.replace(/"/g, '""')}","${o.gstin}","${o.paymentMethod}","${o.paymentStatus}","${o.orderStatus}",${o.subtotalInr},${o.gstTotalInr},${o.shippingInr},${o.totalInr},"${o.awbNumber}"`,
        ),
      ].join('\n');
      res.type('text/csv').attachment('machinzo-sales-report.csv').send(csv);
    } catch (err) {
      console.error('Export error:', err);
      res.status(500).json({ error: 'Unable to export CSV report.' });
    }
  });

  // ==================== VITE / STATIC SERVING ====================
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MACHINZO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
