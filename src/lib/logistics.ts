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
  mode: 'delhivery_live' | 'calculated_zone_table';
}

const PIN_PREFIX_MAP: Record<string, { city: string; state: string; zone: string; days: string; baseRate: number }> = {
  '11': { city: 'New Delhi', state: 'Delhi', zone: 'Metro North', days: '2–3 business days', baseRate: 450 },
  '12': { city: 'Gurugram / Faridabad', state: 'Haryana', zone: 'NCR Industrial', days: '2–3 business days', baseRate: 450 },
  '14': { city: 'Ludhiana', state: 'Punjab', zone: 'North Tier-1', days: '3–4 business days', baseRate: 620 },
  '20': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh', zone: 'NCR Industrial', days: '2–3 business days', baseRate: 480 },
  '30': { city: 'Jaipur', state: 'Rajasthan', zone: 'West-North', days: '3–4 business days', baseRate: 650 },
  '38': { city: 'Ahmedabad', state: 'Gujarat', zone: 'West Industrial', days: '2–3 business days', baseRate: 420 },
  '39': { city: 'Surat / Vadodara', state: 'Gujarat', zone: 'West Industrial', days: '2–3 business days', baseRate: 440 },
  '40': { city: 'Mumbai / Navi Mumbai', state: 'Maharashtra', zone: 'Metro West', days: '1–2 business days', baseRate: 280 },
  '41': { city: 'Pune / Chakan', state: 'Maharashtra', zone: 'West Industrial', days: '1–2 business days', baseRate: 320 },
  '42': { city: 'Bhiwandi / Thane', state: 'Maharashtra', zone: 'Origin Hub', days: '1–2 business days', baseRate: 250 },
  '44': { city: 'Nagpur', state: 'Maharashtra', zone: 'Central India', days: '3–4 business days', baseRate: 580 },
  '45': { city: 'Indore', state: 'Madhya Pradesh', zone: 'Central India', days: '3–4 business days', baseRate: 590 },
  '50': { city: 'Hyderabad', state: 'Telangana', zone: 'Metro South', days: '2–4 business days', baseRate: 520 },
  '56': { city: 'Bengaluru', state: 'Karnataka', zone: 'Metro South', days: '2–3 business days', baseRate: 480 },
  '60': { city: 'Chennai', state: 'Tamil Nadu', zone: 'Metro South', days: '2–4 business days', baseRate: 510 },
  '64': { city: 'Coimbatore', state: 'Tamil Nadu', zone: 'South Industrial', days: '3–5 business days', baseRate: 640 },
  '68': { city: 'Kochi', state: 'Kerala', zone: 'South Coastal', days: '4–5 business days', baseRate: 780 },
  '70': { city: 'Kolkata', state: 'West Bengal', zone: 'Metro East', days: '3–5 business days', baseRate: 680 },
  '75': { city: 'Bhubaneswar', state: 'Odisha', zone: 'East Corridor', days: '4–6 business days', baseRate: 790 },
  '78': { city: 'Guwahati', state: 'Assam', zone: 'North East', days: '6–8 business days', baseRate: 1250 },
  '80': { city: 'Patna', state: 'Bihar', zone: 'East Corridor', days: '4–6 business days', baseRate: 820 },
};

export async function checkPinServiceability(
  pincode: string,
  totalWeightKg = 15,
  orderTotalInr = 10000,
  freeThreshold = 25000,
): Promise<ServiceabilityResult> {
  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    throw new Error('Enter a valid 6-digit Indian PIN code.');
  }

  const delhiveryToken = process.env['DELHIVERY_API_TOKEN'];
  const prefix = cleanPin.slice(0, 2);
  const zoneInfo = PIN_PREFIX_MAP[prefix] ?? {
    city: `PIN ${cleanPin} Region`,
    state: 'India',
    zone: 'PAN India Surface',
    days: '4–6 business days',
    baseRate: 750,
  };

  const weightUnits = Math.max(1, Math.ceil(totalWeightKg / 10));
  const calculatedFreight =
    orderTotalInr >= freeThreshold && totalWeightKg < 50
      ? 0
      : zoneInfo.baseRate + (weightUnits - 1) * 180;

  if (delhiveryToken) {
    try {
      const resp = await fetch(
        `https://track.delhivery.com/c/api/pin-codes/json/?filter_codes=${cleanPin}`,
        {
          headers: { Authorization: `Token ${delhiveryToken}` },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          delivery_codes?: Array<{
            postal_code?: {
              pin: number;
              city: string;
              state_code: string;
              cod: string;
              pre_paid: string;
            };
          }>;
        };
        const rec = data.delivery_codes?.[0]?.postal_code;
        if (rec) {
          return {
            pincode: cleanPin,
            serviceable: rec.pre_paid === 'Y' || rec.cod === 'Y',
            city: rec.city || zoneInfo.city,
            state: rec.state_code || zoneInfo.state,
            zone: zoneInfo.zone,
            estimatedDays: zoneInfo.days,
            codAvailable: rec.cod === 'Y' && orderTotalInr <= 75000,
            shippingInr: calculatedFreight,
            carrier: totalWeightKg >= 40 ? 'Delhivery Heavy Surface' : 'Delhivery Surface',
            mode: 'delhivery_live',
          };
        }
      }
    } catch (err) {
      console.warn('Delhivery live API check fell back to zone table:', err);
    }
  }

  return {
    pincode: cleanPin,
    serviceable: true,
    city: zoneInfo.city,
    state: zoneInfo.state,
    zone: zoneInfo.zone,
    estimatedDays: zoneInfo.days,
    codAvailable: orderTotalInr <= 75000,
    shippingInr: calculatedFreight,
    carrier: totalWeightKg >= 40 ? 'Delhivery Heavy Surface' : 'Delhivery Surface',
    mode: 'calculated_zone_table',
  };
}

export async function createDelhiveryShipment(params: {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  paymentMethod: string;
  totalInr: number;
  weightKg: number;
  courierPartner?: string;
}): Promise<{ awbNumber: string; lrnNumber: string; carrier: string; mode: string }> {
  const token = process.env['DELHIVERY_API_TOKEN'];
  const carrier = params.courierPartner || (params.weightKg >= 40 ? 'Delhivery Heavy Surface' : 'Delhivery Surface');

  if (token && carrier.toLowerCase().includes('delhivery')) {
    try {
      const payload = new URLSearchParams({
        format: 'json',
        data: JSON.stringify({
          shipments: [
            {
              name: params.customerName,
              add: params.address,
              pin: params.pincode,
              city: params.city,
              state: params.state,
              country: 'India',
              phone: params.phone,
              order: params.orderNumber,
              payment_mode: params.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
              cod_amount: params.paymentMethod === 'cod' ? String(params.totalInr) : '0',
              total_amount: String(params.totalInr),
              weight: String(params.weightKg * 1000),
              shipping_mode: 'Surface',
            },
          ],
          pickup_location: { name: 'Machinzo Primary Hub' },
        }),
      });
      const resp = await fetch('https://track.delhivery.com/api/cmu/create.json', {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: payload.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const result = (await resp.json()) as { packages?: Array<{ waybill?: string }> };
        const waybill = result.packages?.[0]?.waybill;
        if (waybill) {
          return {
            awbNumber: waybill,
            lrnNumber: `LRN-${params.orderNumber.slice(-4)}`,
            carrier,
            mode: 'delhivery_live',
          };
        }
      }
    } catch (err) {
      console.warn('Delhivery shipment creation fallback:', err);
    }
  }

  const randomSuffix = Math.floor(10000000 + Math.random() * 89999999);
  const prefix = carrier.toLowerCase().includes('bluedart')
    ? 'BD-IND'
    : carrier.toLowerCase().includes('manual')
      ? 'MNL-LR'
      : 'DLV-IND';
  return {
    awbNumber: `${prefix}-${randomSuffix}`,
    lrnNumber: `LRN-${params.pincode.slice(0, 2)}-${String(randomSuffix).slice(0, 5)}`,
    carrier,
    mode: 'manual_or_sandbox',
  };
}
