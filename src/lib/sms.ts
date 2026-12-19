/**
 * Pluggable server-side SMS OTP delivery helper.
 * Supports Fast2SMS, MSG91, and Twilio via server-side environment variables.
 * When no provider secret is configured, returns sandbox mode so preview
 * testing works immediately without blocking on external credentials.
 */

export interface SmsDispatchResult {
  sent: boolean;
  mode: 'live' | 'sandbox';
  provider: 'fast2sms' | 'msg91' | 'twilio' | 'preview';
}

export function normalizeIndianPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  let tenDigits = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    tenDigits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    return null;
  }
  return `+91${tenDigits}`;
}

export async function sendOtpSms(normalizedPhone: string, otp: string): Promise<SmsDispatchResult> {
  const tenDigits = normalizedPhone.replace(/^\+91/, '');

  // 1. Fast2SMS (India OTP route)
  const fast2SmsKey = process.env['FAST2SMS_API_KEY']?.trim();
  if (fast2SmsKey) {
    try {
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'otp',
          variables_values: otp,
          numbers: tenDigits,
        }),
      });
      if (res.ok) {
        return { sent: true, mode: 'live', provider: 'fast2sms' };
      }
      console.error('Fast2SMS returned non-OK status:', res.status);
    } catch (err) {
      console.error('Fast2SMS dispatch failed:', err);
    }
    throw new Error('Unable to send OTP SMS via Fast2SMS.');
  }

  // 2. MSG91 (India Flow / OTP API)
  const msg91Key = process.env['MSG91_AUTH_KEY']?.trim();
  const msg91TemplateId = process.env['MSG91_TEMPLATE_ID']?.trim();
  if (msg91Key && msg91TemplateId) {
    try {
      const res = await fetch(
        `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(msg91TemplateId)}&mobile=${encodeURIComponent(`91${tenDigits}`)}&otp=${encodeURIComponent(otp)}`,
        {
          method: 'POST',
          headers: {
            authkey: msg91Key,
            'Content-Type': 'application/json',
          },
        },
      );
      if (res.ok) {
        return { sent: true, mode: 'live', provider: 'msg91' };
      }
      console.error('MSG91 returned non-OK status:', res.status);
    } catch (err) {
      console.error('MSG91 dispatch failed:', err);
    }
    throw new Error('Unable to send OTP SMS via MSG91.');
  }

  // 3. Twilio (Global / India SMS)
  const twilioSid = process.env['TWILIO_ACCOUNT_SID']?.trim();
  const twilioToken = process.env['TWILIO_AUTH_TOKEN']?.trim();
  const twilioFrom = process.env['TWILIO_FROM_NUMBER']?.trim();
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const body = new URLSearchParams({
        To: normalizedPhone,
        From: twilioFrom,
        Body: `Your MACHINZO verification OTP is ${otp}. Valid for 5 minutes. Do not share this code.`,
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      if (res.ok) {
        return { sent: true, mode: 'live', provider: 'twilio' };
      }
      console.error('Twilio returned non-OK status:', res.status);
    } catch (err) {
      console.error('Twilio dispatch failed:', err);
    }
    throw new Error('Unable to send OTP SMS via Twilio.');
  }

  // Sandbox / Preview fallback (no SMS gateway secret configured yet)
  return { sent: false, mode: 'sandbox', provider: 'preview' };
}
