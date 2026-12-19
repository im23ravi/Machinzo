import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck, Smartphone, X } from 'lucide-react';
import type { UserProfile } from '../types.ts';

interface OtpLoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile, isNewUser: boolean) => void;
  onGoogleSignIn: () => Promise<void>;
}

export function OtpLoginModal({
  open,
  onClose,
  onAuthenticated,
  onGoogleSignIn,
}: OtpLoginModalProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [previewOtp, setPreviewOtp] = useState('');
  const [smsMode, setSmsMode] = useState<'live' | 'sandbox' | ''>('');

  useEffect(() => {
    if (!open) {
      setErrorMsg('');
      setOtp('');
      return;
    }
  }, [open]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  if (!open) return null;

  const cleanDigits = phoneDigits.replace(/\D/g, '').slice(0, 10);
  const isValidIndianMobile = /^[6-9]\d{9}$/.test(cleanDigits);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    if (!isValidIndianMobile) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanDigits }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not send OTP. Please try again.');
        return;
      }
      setNormalizedPhone(data.phone || `+91${cleanDigits}`);
      setSmsMode(data.mode || 'live');
      setPreviewOtp(data.previewOtp || '');
      setOtp('');
      setStep('otp');
      setResendTimer(30);
    } catch {
      setErrorMsg('Network error while sending OTP. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP.');
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanDigits, otp: cleanOtp }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Invalid OTP. Please check and try again.');
        return;
      }
      onAuthenticated(data.token, data.user, Boolean(data.isNewUser));
      setStep('phone');
      setPhoneDigits('');
      setOtp('');
      setPreviewOtp('');
      setSmsMode('');
      onClose();
    } catch {
      setErrorMsg('Network error while verifying OTP. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleChangeNumber = () => {
    setStep('phone');
    setOtp('');
    setErrorMsg('');
    setPreviewOtp('');
    setSmsMode('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-neutral-200">
        {/* Top Industrial Header */}
        <div className="bg-[#101419] px-6 py-5 text-white flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFC107]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>Mobile OTP Sign In</span>
            </div>
            <h2 className="text-lg font-extrabold">
              {step === 'phone' ? 'Sign In to MACHINZO' : 'Verify Your Mobile'}
            </h2>
            <p className="text-xs text-neutral-300">
              {step === 'phone'
                ? 'Enter your mobile number to receive a 6-digit SMS OTP.'
                : `Enter the 6-digit OTP sent to ${normalizedPhone}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="rounded-lg p-1 text-neutral-300 hover:bg-neutral-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {step === 'phone' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label htmlFor="otp-phone-input" className="block text-xs font-bold text-[#101419] mb-1.5">
                  Mobile Number
                </label>
                <div className="flex items-stretch overflow-hidden rounded-lg border border-neutral-300 focus-within:border-[#101419] focus-within:ring-1 focus-within:ring-[#101419]">
                  <span className="inline-flex items-center bg-[#F5F6F8] px-3.5 text-sm font-bold text-[#101419] border-r border-neutral-300">
                    +91
                  </span>
                  <input
                    id="otp-phone-input"
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    maxLength={10}
                    value={cleanDigits}
                    onChange={(e) => {
                      setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setErrorMsg('');
                    }}
                    placeholder="Enter 10-digit number"
                    className="w-full px-3.5 py-3 text-sm font-mono font-bold tracking-wider text-[#101419] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-neutral-500">
                  You can add or update your Email ID later in Account Details for GST invoices.
                </p>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={sending || cleanDigits.length < 10}
                className="w-full rounded-lg bg-[#FFC107] py-3 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {sending ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <button
                type="button"
                onClick={handleChangeNumber}
                className="inline-flex items-center gap-1 text-xs font-bold text-neutral-600 hover:text-[#101419] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change mobile number
              </button>

              {smsMode === 'sandbox' && previewOtp && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>Test Mode OTP (SMS gateway not configured)</span>
                  </div>
                  <div className="mt-1">
                    Use OTP: <span className="font-mono text-sm font-extrabold tracking-widest">{previewOtp}</span>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="otp-code-input" className="block text-xs font-bold text-[#101419] mb-1.5">
                  6-Digit SMS OTP
                </label>
                <input
                  id="otp-code-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorMsg('');
                  }}
                  placeholder="• • • • • •"
                  className="w-full rounded-lg border border-neutral-300 px-4 py-3 text-center font-mono text-xl font-extrabold tracking-[0.45em] text-[#101419] focus:border-[#101419] focus:outline-none focus:ring-1 focus:ring-[#101419]"
                />
                <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
                  <span>Valid for 5 minutes</span>
                  {resendTimer > 0 ? (
                    <span className="font-semibold text-neutral-600">Resend in {resendTimer}s</span>
                  ) : (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => handleSendOtp()}
                      className="font-bold text-[#FF8500] hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying || otp.length !== 6}
                className="w-full rounded-lg bg-[#FFC107] py-3 text-sm font-extrabold text-[#101419] hover:bg-[#E5AC00] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {verifying ? 'Verifying OTP...' : 'Verify & Sign In'}
              </button>
            </form>
          )}

          {/* Secondary Google Option */}
          <div className="space-y-3 pt-1">
            <div className="relative flex items-center">
              <div className="flex-1 border-t border-neutral-200" />
              <span className="px-3 text-[11px] font-semibold text-neutral-400">OR</span>
              <div className="flex-1 border-t border-neutral-200" />
            </div>

            <button
              type="button"
              onClick={async () => {
                await onGoogleSignIn();
                onClose();
              }}
              className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 text-xs font-bold text-[#101419] hover:bg-[#F5F6F8] transition-colors cursor-pointer"
            >
              Continue with Google Account
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              <span>Secure OTP verification · Add Email anytime in Profile</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
