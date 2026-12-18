import { Printer, X, Download } from 'lucide-react';
import type { Order, Quotation, SiteSettings } from '../types.ts';
import { downloadTextFile, formatINR } from '../utils/format.ts';
import { MachinzoLogo } from './MachinzoLogo.tsx';

interface DocumentModalProps {
  type: 'invoice' | 'packing_slip' | 'shipping_label' | 'quotation';
  order?: Order;
  quotation?: Quotation;
  settings: SiteSettings;
  onClose: () => void;
}

export function DocumentModal({ type, order, quotation, settings, onClose }: DocumentModalProps) {
  const handleDownloadHtml = () => {
    const el = document.getElementById('machinzo-printable-doc');
    if (!el) return;
    const filename =
      type === 'quotation'
        ? `${quotation?.quoteNumber || 'quotation'}.html`
        : `${order?.orderNumber || 'order'}-${type}.html`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${filename}</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#101419}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #d1d5db;padding:8px;text-align:left;font-size:13px}th{background:#f5f6f8}</style></head><body>${el.innerHTML}</body></html>`;
    downloadTextFile(filename, html);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-xl bg-white shadow-2xl border border-neutral-200 overflow-hidden my-6">
        <div className="no-print flex items-center justify-between border-b border-neutral-200 bg-[#F5F6F8] px-6 py-3.5">
          <span className="text-sm font-bold text-[#101419]">
            {type === 'invoice' && 'GST Tax Invoice'}
            {type === 'packing_slip' && 'Warehouse Packing Slip'}
            {type === 'shipping_label' && 'Courier Shipping Label'}
            {type === 'quotation' && 'Official B2B Proforma Quotation'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#101419] hover:bg-neutral-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download Copy
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-3.5 py-1.5 text-xs font-bold text-[#101419] hover:bg-[#E5AC00] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document"
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-200 hover:text-[#101419] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div id="machinzo-printable-doc" className="p-8 text-[#101419] text-sm max-h-[80vh] overflow-y-auto">
          {type === 'shipping_label' && order && (
            <div className="border-2 border-[#101419] p-6 space-y-5">
              <div className="flex items-start justify-between border-b-2 border-[#101419] pb-4">
                <div>
                  <MachinzoLogo variant="light" />
                  <p className="mt-2 text-xs text-neutral-600">{settings.legalName}</p>
                  <p className="text-xs text-neutral-600">Dispatch: {settings.warehouseAddress}</p>
                </div>
                <div className="text-right font-mono">
                  <div className="text-lg font-bold">{order.courierPartner}</div>
                  <div className="text-xs">AWB: {order.awbNumber || 'PENDING DISPATCH'}</div>
                  <div className="text-xs">LRN: {order.lrnNumber || '—'}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="text-xs font-bold text-neutral-500">SHIP TO</div>
                  <div className="mt-1 text-base font-bold">{order.shippingAddress.fullName}</div>
                  {order.companyName && <div className="font-semibold">{order.companyName}</div>}
                  <div className="text-neutral-700">{order.shippingAddress.line1}</div>
                  <div className="text-neutral-700">
                    {order.shippingAddress.city}, {order.shippingAddress.state} — {order.shippingAddress.pincode}
                  </div>
                  <div className="mt-1 font-mono text-xs">Ph: {order.customerPhone}</div>
                </div>
                <div className="border border-neutral-300 bg-[#F5F6F8] p-4 font-mono">
                  <div className="text-xs text-neutral-500">ORDER / PAYMENT</div>
                  <div className="text-base font-bold">{order.orderNumber}</div>
                  <div className="mt-2 text-sm font-bold">
                    {order.paymentMethod === 'cod'
                      ? `COD COLLECT: ${formatINR((order.codBalanceInr ?? 0) > 0 ? order.codBalanceInr! : order.totalInr)}`
                      : 'PREPAID SHIPMENT'}
                  </div>
                  <div className="mt-1 text-xs">
                    Packages: {order.items.reduce((s, i) => s + i.qty, 0)} Units
                  </div>
                </div>
              </div>
              <div className="border-t border-neutral-300 pt-3 font-mono text-xs flex justify-between">
                <span>PIN: {order.shippingAddress.pincode}</span>
                <span>FRAGILE INDUSTRIAL EQUIPMENT — HANDLE WITH FORKLIFT / CARE</span>
              </div>
            </div>
          )}

          {type === 'packing_slip' && order && (
            <div className="space-y-6">
              <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
                <div>
                  <MachinzoLogo variant="light" />
                  <p className="mt-1 text-xs text-neutral-500">{settings.warehouseAddress}</p>
                </div>
                <div className="text-right">
                  <h2 className="text-lg font-bold">PACKING SLIP</h2>
                  <p className="font-mono text-xs text-neutral-600">Order: {order.orderNumber}</p>
                  <p className="font-mono text-xs text-neutral-600">Date: {order.createdAt.slice(0, 10)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 bg-[#F5F6F8] p-4 rounded-lg text-xs">
                <div>
                  <div className="font-bold text-neutral-500">CONSIGNEE</div>
                  <div className="font-bold text-sm mt-1">{order.customerName}</div>
                  {order.companyName && <div>{order.companyName}</div>}
                  <div>{order.shippingAddress.line1}</div>
                  <div>{order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pincode}</div>
                </div>
                <div className="font-mono">
                  <div className="font-bold text-neutral-500">DISPATCH DETAILS</div>
                  <div className="mt-1">Carrier: {order.courierPartner}</div>
                  <div>AWB: {order.awbNumber || 'Pending'}</div>
                  <div>Status: {order.orderStatus.toUpperCase()}</div>
                </div>
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-300 bg-[#F5F6F8]">
                    <th className="py-2.5 px-3 text-left">SKU</th>
                    <th className="py-2.5 px-3 text-left">Item & Variant</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-center">QC Check</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, idx) => (
                    <tr key={idx} className="border-b border-neutral-200">
                      <td className="py-2.5 px-3 font-mono">{item.sku}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-neutral-500">{item.variantLabel}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">{item.qty}</td>
                      <td className="py-2.5 px-3 text-center">[ &nbsp; ] Verified</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {type === 'invoice' && order && (
            <div className="space-y-6">
              <div className="flex items-start justify-between border-b-2 border-[#101419] pb-4">
                <div>
                  <MachinzoLogo variant="light" />
                  <p className="mt-2 font-bold text-xs">{settings.legalName}</p>
                  <p className="text-xs text-neutral-600">{settings.warehouseAddress}</p>
                  <p className="font-mono text-xs text-neutral-700 mt-1">Seller GSTIN: {settings.gstin}</p>
                </div>
                <div className="text-right">
                  <h2 className="text-xl font-extrabold tracking-tight">TAX INVOICE</h2>
                  <p className="font-mono text-xs text-neutral-600 mt-1">Invoice No: INV-{order.orderNumber}</p>
                  <p className="font-mono text-xs text-neutral-600">Order Ref: {order.orderNumber}</p>
                  <p className="font-mono text-xs text-neutral-600">Date: {order.createdAt.slice(0, 10)}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 text-xs">
                <div className="border border-neutral-200 rounded-lg p-4">
                  <div className="font-bold text-neutral-500">BILLED TO</div>
                  <div className="font-bold text-sm mt-1">{order.companyName || order.customerName}</div>
                  {order.companyName && <div>Attn: {order.customerName}</div>}
                  {order.gstin && <div className="font-mono font-semibold mt-0.5">Buyer GSTIN: {order.gstin}</div>}
                  <div className="mt-1 text-neutral-700">{order.billingAddress.line1}</div>
                  <div className="text-neutral-700">
                    {order.billingAddress.city}, {order.billingAddress.state} — {order.billingAddress.pincode}
                  </div>
                  <div className="mt-1 font-mono">Ph: {order.customerPhone}</div>
                </div>
                <div className="border border-neutral-200 rounded-lg p-4">
                  <div className="font-bold text-neutral-500">SHIPPED TO</div>
                  <div className="font-bold text-sm mt-1">{order.shippingAddress.fullName}</div>
                  <div className="mt-1 text-neutral-700">{order.shippingAddress.line1}</div>
                  <div className="text-neutral-700">
                    {order.shippingAddress.city}, {order.shippingAddress.state} — {order.shippingAddress.pincode}
                  </div>
                  <div className="mt-2 font-mono text-neutral-600">
                    Payment: {order.paymentMethod.toUpperCase()} ({order.paymentStatus.toUpperCase()})
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#101419] text-white">
                    <th className="py-2.5 px-3 text-left">HSN</th>
                    <th className="py-2.5 px-3 text-left">Description</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Taxable</th>
                    <th className="py-2.5 px-3 text-right">GST</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, idx) => {
                    const lineTotal = item.unitPriceInr * item.qty;
                    const taxable = Math.round(lineTotal / (1 + item.gstRate / 100));
                    const gst = lineTotal - taxable;
                    return (
                      <tr key={idx} className="border-b border-neutral-200">
                        <td className="py-2.5 px-3 font-mono">{item.hsnCode}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{item.name}</div>
                          <div className="text-neutral-500 font-mono">SKU: {item.sku} · {item.variantLabel}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{item.qty}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatINR(taxable)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatINR(gst)} ({item.gstRate}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">{formatINR(lineTotal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-72 space-y-1.5 text-xs font-mono border-t border-neutral-200 pt-3">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Taxable Subtotal</span>
                    <span>{formatINR(order.subtotalInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Total GST (CGST+SGST / IGST)</span>
                    <span>{formatINR(order.gstTotalInr)}</span>
                  </div>
                  {order.discountInr > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({order.couponCode})</span>
                      <span>-{formatINR(order.discountInr)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Freight & Handling</span>
                    <span>{order.shippingInr === 0 ? 'FREE' : formatINR(order.shippingInr)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#101419] pt-2 text-sm font-bold">
                    <span>Grand Total (INR)</span>
                    <span>{formatINR(order.totalInr)}</span>
                  </div>
                  {order.paymentMethod === 'cod' && (order.advancePaidInr ?? 0) > 0 && (
                    <>
                      <div className="flex justify-between text-emerald-700 pt-1">
                        <span>10% COD Advance Paid</span>
                        <span>-{formatINR(order.advancePaidInr!)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-[#101419]">
                        <span>Balance Due on Delivery</span>
                        <span>{formatINR(order.codBalanceInr ?? Math.max(0, order.totalInr - order.advancePaidInr!))}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-neutral-500 border-t border-neutral-200 pt-3">
                This is a computer-generated GST tax invoice for demonstration and commercial dispatch records.
              </p>
            </div>
          )}

          {type === 'quotation' && quotation && (
            <div className="space-y-6">
              <div className="flex items-start justify-between border-b-2 border-[#101419] pb-4">
                <div>
                  <MachinzoLogo variant="light" />
                  <p className="mt-2 font-bold text-xs">{settings.legalName}</p>
                  <p className="font-mono text-xs text-neutral-600">GSTIN: {settings.gstin}</p>
                </div>
                <div className="text-right">
                  <h2 className="text-xl font-extrabold">B2B QUOTATION</h2>
                  <p className="font-mono text-xs">Ref: {quotation.quoteNumber}</p>
                  <p className="font-mono text-xs">Valid Until: {quotation.validUntil}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 bg-[#F5F6F8] p-4 rounded-lg text-xs">
                <div>
                  <div className="font-bold text-neutral-500">PREPARED FOR</div>
                  <div className="font-bold text-sm mt-1">{quotation.companyName}</div>
                  <div>Attn: {quotation.customerName}</div>
                  {quotation.gstin && <div className="font-mono">GSTIN: {quotation.gstin}</div>}
                </div>
                <div>
                  <div className="font-bold text-neutral-500">DELIVERY LOCATION</div>
                  <div className="mt-1">{quotation.deliveryLocation}</div>
                  <div className="font-mono">{quotation.phone} · {quotation.email}</div>
                </div>
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#101419] text-white">
                    <th className="py-2 px-3 text-left">SKU</th>
                    <th className="py-2 px-3 text-left">Equipment Description</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Unit Rate (Incl. GST)</th>
                    <th className="py-2 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {quotation.lineItems.length > 0 ? (
                    quotation.lineItems.map((li, idx) => (
                      <tr key={idx} className="border-b border-neutral-200">
                        <td className="py-2.5 px-3 font-mono">{li.sku}</td>
                        <td className="py-2.5 px-3 font-medium">{li.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{li.qty}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatINR(li.unitPriceInr)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">
                          {formatINR(li.qty * li.unitPriceInr)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-b border-neutral-200">
                      <td className="py-2.5 px-3 font-mono">RFQ</td>
                      <td className="py-2.5 px-3">{quotation.productRequirements}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{quotation.requestedQuantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">Pending Pricing</td>
                      <td className="py-2.5 px-3 text-right font-mono">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="flex justify-end font-mono text-sm font-bold border-t border-neutral-200 pt-3">
                <span>Total Quoted Value: {formatINR(quotation.totalInr)} (Incl. GST)</span>
              </div>
              {quotation.additionalNotes && (
                <div className="text-xs text-neutral-600 bg-[#F5F6F8] p-3 rounded">
                  <strong>Terms / Notes:</strong> {quotation.additionalNotes}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
