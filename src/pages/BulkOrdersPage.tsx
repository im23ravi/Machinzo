import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Paperclip, ShieldCheck } from 'lucide-react';
import type { Quotation, SiteSettings, UserProfile } from '../types.ts';
import { optionalAuthFetch } from '../lib/firebase.ts';

interface BulkOrdersPageProps {
  user: UserProfile | null;
  settings: SiteSettings;
  prefillProduct?: string;
  onOpenQuoteDoc: (q: Quotation) => void;
}

export function BulkOrdersPage({ user, prefillProduct, onOpenQuoteDoc }: BulkOrdersPageProps) {
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [gstin, setGstin] = useState(user?.gstin || '');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [productRequirements, setProductRequirements] = useState(prefillProduct || '');
  const [requestedQuantity, setRequestedQuantity] = useState(5);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [poAttachmentName, setPoAttachmentName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdQuote, setCreatedQuote] = useState<Quotation | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await optionalAuthFetch('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          companyName,
          phone,
          email,
          gstin,
          deliveryLocation,
          productRequirements,
          requestedQuantity: Number(requestedQuantity),
          additionalNotes,
          poAttachmentName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Submission failed');
      } else {
        setCreatedQuote(data.quotation);
      }
    } catch {
      setError('Network error submitting RFQ.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F6F8] min-h-screen">
      <section className="bg-[#101419] text-white py-10">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
          <p className="text-xs font-bold text-[#FFC107]">B2B & INSTITUTIONAL PROCUREMENT</p>
          <h1 className="mt-2 text-3xl font-extrabold">Bulk Orders & Request Quotation (RFQ)</h1>
          <p className="mt-2 text-sm text-neutral-300 max-w-2xl">
            Submit machinery quantities, project site PIN code, and PO documents. Our procurement team generates formal GST-compliant quotations convertible directly into confirmed orders.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8">
          {createdQuote ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 space-y-5">
              <div className="flex items-center gap-3 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
                <div>
                  <div className="text-xs font-bold">RFQ SUBMITTED</div>
                  <h2 className="text-xl font-extrabold text-[#101419]">
                    Quotation Reference: <span className="font-mono">{createdQuote.quoteNumber}</span>
                  </h2>
                </div>
              </div>
              <p className="text-sm text-neutral-600">
                Your bulk inquiry for <strong>{createdQuote.requestedQuantity} units</strong> at{' '}
                <strong>{createdQuote.deliveryLocation}</strong> is saved in our admin quotation queue.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => onOpenQuoteDoc(createdQuote)}
                  className="rounded-lg bg-[#FFC107] px-5 py-3 text-xs font-extrabold text-[#101419] cursor-pointer"
                >
                  View / Print RFQ Summary
                </button>
                <button
                  type="button"
                  onClick={() => setCreatedQuote(null)}
                  className="rounded-lg border border-neutral-300 px-5 py-3 text-xs font-bold text-[#101419] cursor-pointer"
                >
                  Submit Another RFQ
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="rounded-xl border border-neutral-200 bg-white p-6 lg:p-8 space-y-5 text-xs">
              <h2 className="text-lg font-extrabold text-[#101419]">Request Formal B2B Quotation</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-neutral-700">Contact Person Name *</label>
                  <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Company / Firm Name *</label>
                  <input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Phone Number *</label>
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Business Email *</label>
                  <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">GSTIN (Optional)</label>
                  <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} placeholder="27AAACM0000A1Z5" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm uppercase" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Delivery Location & PIN Code *</label>
                  <input required value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} placeholder="e.g. Chakan MIDC, Pune (410501)" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-neutral-700">Product / Machinery Requirements *</label>
                  <textarea required rows={3} value={productRequirements} onChange={(e) => setProductRequirements(e.target.value)} placeholder="List machine models, capacity, motor power, or SKU codes..." className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Required Quantity *</label>
                  <input required type="number" min={1} value={requestedQuantity} onChange={(e) => setRequestedQuantity(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm" />
                </div>
                <div>
                  <label className="font-bold text-neutral-700">Attach Purchase Order / BOQ (Optional)</label>
                  <label className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-neutral-400 bg-[#F5F6F8] px-3 py-2.5 cursor-pointer hover:border-[#101419]">
                    <Paperclip className="h-4 w-4 text-neutral-500" />
                    <span className="truncate text-neutral-700">
                      {poAttachmentName || 'Select PDF / CSV / Excel PO'}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => setPoAttachmentName(e.target.files?.[0]?.name || '')}
                    />
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-neutral-700">Additional Requirements / Crane Unloading Notes</label>
                  <textarea rows={2} value={additionalNotes} onChange={(e) => setAdditionalNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
                </div>
              </div>

              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#FFC107] px-6 py-3.5 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting Quotation Request...' : 'Submit Quotation Request'}
              </button>
            </form>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#101419]">
              <FileSpreadsheet className="h-5 w-5 text-[#FF8500]" />
              <span>Why Procure B2B with MACHINZO?</span>
            </div>
            <ul className="space-y-3 text-xs text-neutral-600">
              <li><strong>Slab Volume Discounts:</strong> Dedicated contractor rates on 5+ units of concrete mixers, pallet trucks, and hoists.</li>
              <li><strong>GST Input Tax Credit:</strong> 100% HSN-compliant tax invoices under your company GSTIN.</li>
              <li><strong>Direct Quote-to-Order:</strong> Approved quotations convert into tracked orders with one click.</li>
            </ul>
            <div className="border-t border-neutral-200 pt-3 flex items-center gap-2 text-xs font-semibold text-[#101419]">
              <ShieldCheck className="h-4 w-4 text-[#FF8500]" />
              <span>Direct Fleet Dispatch Across 18,000+ PIN Codes</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
