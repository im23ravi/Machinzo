# MACHINZO — Industrial Machinery & Hardware E-Commerce Platform

Complete full-stack industrial e-commerce marketplace built for the Indian market using **React + TypeScript + Tailwind CSS**, **Express (`server.ts`)**, **PostgreSQL (Cloud SQL)** with **Drizzle ORM**, and **Firebase Authentication**.

## Architecture Overview

- **Frontend (`src/`)**: Responsive storefront (`HomePage`, `CatalogPage`, `ProductDetailPage`, `CartCheckoutPage`, `BulkOrdersPage`, `AccountPage`, `AdminPage`, `InfoPages`, `DocumentModal`) with Machinzo brand identity (`#FFC107` Industrial Yellow, `#101419` Black, `#FFFFFF` White, `#F5F6F8` Light Grey, `#FF8500` Accent Orange) and `Manrope` + `JetBrains Mono` typography.
- **Database (`src/db/schema.ts`)**: 14 PostgreSQL tables (`users`, `categories`, `brands`, `products`, `coupons`, `orders`, `quotations`, `reviews`, `support_tickets`, `stock_adjustments`, `banners`, `cms_pages`, `site_settings`, `audit_logs`).
- **Backend (`server.ts`)**: REST APIs for catalog search & filtering, Delhivery PIN serviceability & AWB dispatch (`src/lib/logistics.ts`), Razorpay payment order creation & HMAC-SHA256 verification/webhooks (`src/lib/razorpay.ts`), customer accounts, B2B RFQ quotations, RBAC admin endpoints, CSV bulk import/export, `sitemap.xml`, `robots.txt`, and Google Merchant XML feed (`/api/feeds/google-merchant.xml`).

## Environment Variables (`.env.example`)

Configure confidential credentials in your server environment / AI Studio Secrets panel (never commit secrets or expose them in client bundles):

- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (optional — runs in verified sandbox payment mode when omitted)
- `DELHIVERY_API_TOKEN` (optional — uses Indian PIN-zone freight calculator when omitted)
- `ADMIN_EMAIL` (optional — defaults to workspace owner email)
- `ADMIN_PASSCODE` (optional — if unset, first-run Admin Passcode Claim screen allows setting an `scrypt`-hashed admin passcode)

## Setup & Database Commands

1. Install dependencies: `npm install`
2. Push PostgreSQL schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts`
3. Start development server on port 3000: `npm run dev`
4. Production build: `npm run build` followed by `npm start`

## Testing Checklist

1. **Storefront & Catalog**: Browse categories from the yellow **All Categories** mega menu, test live search autocomplete, filter by brand/capacity/motor power/price, and compare up to 4 products side-by-side.
2. **Product Detail & PIN Freight**: Select capacity/motor variants, check Indian PIN code serviceability (e.g. `400001`, `110001`, `560001`), inspect technical specs, and download the printable technical datasheet.
3. **Cart, Coupons & Checkout**: Apply coupon codes (`MECH10`, `BULK5000`, `FIRST5`), enter optional B2B Company Name & GSTIN, complete Razorpay sandbox verification or Cash on Delivery, and download/print the GST Tax Invoice.
4. **B2B Bulk RFQ**: Submit a bulk order quotation with PO reference on `/bulk-orders`, then review, price, export PDF, and convert it to a live order inside the Admin Console.
5. **Admin Console**: Open **Admin Portal** from the navigation bar, claim/enter your admin passcode (or sign in with the authorized Google account), manage products, import CSVs, generate Delhivery AWBs, adjust warehouse stock, and export sales/inventory CSV reports.
