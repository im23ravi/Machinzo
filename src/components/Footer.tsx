import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import type { Category, SiteSettings, ViewRoute } from '../types.ts';
import { MachinzoLogo } from './MachinzoLogo.tsx';

interface FooterProps {
  categories: Category[];
  settings: SiteSettings;
  onNavigate: (route: ViewRoute) => void;
}

export function Footer({ categories, settings, onNavigate }: FooterProps) {
  const [email, setEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setStatusMsg('Subscribed to Machinzo industrial alerts & price drops.');
        setEmail('');
      } else {
        const d = (await res.json()) as { error?: string };
        setStatusMsg(d.error || 'Subscription failed.');
      }
    } catch {
      setStatusMsg('Network error. Try again.');
    }
  };

  const whatsappDigits = (settings.whatsappNumber || '919889377305').replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    'Hello MACHINZO team, I need assistance with industrial machinery.',
  )}`;

  return (
    <>
      <footer className="bg-[#101419] text-neutral-300 border-t border-neutral-800">
        {/* Newsletter Band */}
        <div className="border-b border-neutral-800">
          <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h3 className="text-lg font-extrabold text-white">
                Industrial Procurement Alerts & Fleet Deals
              </h3>
              <p className="text-sm text-neutral-400 mt-1">
                Receive restock updates, GST bulk rate sheets, and seasonal contractor offers.
              </p>
            </div>
            <form onSubmit={handleSubscribe} className="w-full md:w-auto flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your work or business email"
                className="w-full sm:w-80 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FFC107] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#FFC107] px-5 py-2.5 text-xs font-extrabold text-[#101419] hover:bg-[#E5AC00] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Subscribe
              </button>
            </form>
            {statusMsg && <p className="text-xs font-semibold text-[#FFC107]">{statusMsg}</p>}
          </div>
        </div>

        {/* Multi-column Directory */}
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 text-xs">
          <div className="lg:col-span-2 space-y-4">
            <MachinzoLogo variant="dark" />
            <p className="text-neutral-400 leading-relaxed max-w-md text-sm">
              India&apos;s industrial machinery, power tools, material handling, lifting hoists, and rigging hardware marketplace built for contractors, warehouses, and manufacturing plants.
            </p>
            <div className="space-y-1 text-neutral-400 font-mono">
              <div>Legal Entity: {settings.legalName}</div>
              <div>GSTIN: {settings.gstin}</div>
              <div>Hub: {settings.warehouseAddress}</div>
              <div>Support: {settings.supportPhone} · {settings.supportEmail}</div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">Equipment Categories</h4>
            <ul className="space-y-2">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'catalog', categorySlug: cat.slug })}
                    className="hover:text-[#FFC107] text-left cursor-pointer"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'categories' })}
                  className="text-[#FFC107] font-semibold hover:underline cursor-pointer"
                >
                  All Categories Directory
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">Buyer Services</h4>
            <ul className="space-y-2">
              <li><button type="button" onClick={() => onNavigate({ name: 'bulk-orders' })} className="hover:text-[#FFC107] cursor-pointer">Bulk Orders & RFQ</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'track-order' })} className="hover:text-[#FFC107] cursor-pointer">Order Tracking</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'brands' })} className="hover:text-[#FFC107] cursor-pointer">Authorized Brands</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'catalog', dealOnly: true })} className="hover:text-[#FFC107] cursor-pointer">Deals & Offers</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'support' })} className="hover:text-[#FFC107] cursor-pointer">Customer Support</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'blog-guides' })} className="hover:text-[#FFC107] cursor-pointer">Product Buying Guides</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'faq' })} className="hover:text-[#FFC107] cursor-pointer">FAQs</button></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">Company & Policies</h4>
            <ul className="space-y-2">
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'about-us' })} className="hover:text-[#FFC107] cursor-pointer">About Us</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'contact-us' })} className="hover:text-[#FFC107] cursor-pointer">Contact Us</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'shipping-policy' })} className="hover:text-[#FFC107] cursor-pointer">Shipping Policy</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'cancellation-policy' })} className="hover:text-[#FFC107] cursor-pointer">Cancellation Policy</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'return-policy' })} className="hover:text-[#FFC107] cursor-pointer">Return & Refund Policy</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'warranty-policy' })} className="hover:text-[#FFC107] cursor-pointer">Warranty Policy</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'privacy-policy' })} className="hover:text-[#FFC107] cursor-pointer">Privacy Policy</button></li>
              <li><button type="button" onClick={() => onNavigate({ name: 'cms', slug: 'terms-conditions' })} className="hover:text-[#FFC107] cursor-pointer">Terms & Conditions</button></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-800 bg-black/30">
          <div className="mx-auto max-w-[1440px] px-4 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
            <span>© {new Date().getFullYear()} IND First Choice. All rights reserved.</span>
            <span>Razorpay Verified Payments · Delhivery Logistics · GST Compliant Billing</span>
          </div>
        </div>
      </footer>

      {/* Permanent Floating WhatsApp Support Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp Industrial Support"
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#101419] px-4 py-3 text-xs font-extrabold text-white shadow-lg border-2 border-[#FFC107] hover:bg-neutral-800 transition-transform hover:scale-105"
      >
        <MessageCircle className="h-4 w-4 text-[#FFC107]" />
        <span>WhatsApp Support</span>
      </a>
    </>
  );
}
