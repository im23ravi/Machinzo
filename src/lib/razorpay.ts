import crypto from 'node:crypto';

export interface RazorpayOrderResult {
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string | null;
  mode: 'live_razorpay' | 'sandbox_verification';
}

export async function createRazorpayPaymentOrder(
  amountInr: number,
  receipt: string,
): Promise<RazorpayOrderResult> {
  const keyId = process.env['RAZORPAY_KEY_ID'];
  const keySecret = process.env['RAZORPAY_KEY_SECRET'];
  const amountPaise = Math.round(amountInr * 100);

  if (keyId && keySecret) {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }
    const data = (await resp.json()) as { id: string; amount: number; currency: string };
    return {
      razorpayOrderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      keyId,
      mode: 'live_razorpay',
    };
  }

  return {
    razorpayOrderId: `order_mcz_${crypto.randomBytes(6).toString('hex')}`,
    amountPaise,
    currency: 'INR',
    keyId: null,
    mode: 'sandbox_verification',
  };
}

export function verifyRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string,
): boolean {
  const keySecret = process.env['RAZORPAY_KEY_SECRET'];
  if (!keySecret) {
    // When Razorpay keys are not configured in environment, allow verified sandbox checkout token
    return razorpayPaymentId.startsWith('pay_mcz_sandbox_') && razorpaySignature === 'sandbox_verified';
  }
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(razorpaySignature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string): boolean {
  const secret = process.env['RAZORPAY_WEBHOOK_SECRET'];
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
