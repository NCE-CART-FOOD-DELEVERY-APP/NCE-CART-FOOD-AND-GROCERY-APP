import type { DeliveryLocation } from '../types';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function getDiscountPercent(mrp: number, price: number): number {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

const PINCODE_DIRECTORY: Record<string, { city: string; state: string; minutes: number }> = {
  '560001': { city: 'Bengaluru', state: 'Karnataka', minutes: 18 },
  '560034': { city: 'Koramangala, Bengaluru', state: 'Karnataka', minutes: 15 },
  '400001': { city: 'Mumbai', state: 'Maharashtra', minutes: 20 },
  '400050': { city: 'Bandra, Mumbai', state: 'Maharashtra', minutes: 18 },
  '110001': { city: 'New Delhi', state: 'Delhi', minutes: 20 },
  '110016': { city: 'Hauz Khas, New Delhi', state: 'Delhi', minutes: 18 },
  '600001': { city: 'Chennai', state: 'Tamil Nadu', minutes: 22 },
  '500001': { city: 'Hyderabad', state: 'Telangana', minutes: 18 },
  '700001': { city: 'Kolkata', state: 'West Bengal', minutes: 24 },
  '411001': { city: 'Pune', state: 'Maharashtra', minutes: 19 },
  '380001': { city: 'Ahmedabad', state: 'Gujarat', minutes: 24 },
  '302001': { city: 'Jaipur', state: 'Rajasthan', minutes: 25 },
  '226001': { city: 'Lucknow', state: 'Uttar Pradesh', minutes: 28 },
  '682001': { city: 'Kochi', state: 'Kerala', minutes: 25 },
};

const REGION_BY_PREFIX: Record<string, { city: string; state: string; minutes: number }> = {
  '1': { city: 'Delhi NCR', state: 'Delhi', minutes: 25 },
  '2': { city: 'Lucknow Zone', state: 'Uttar Pradesh', minutes: 30 },
  '3': { city: 'Ahmedabad Zone', state: 'Gujarat', minutes: 26 },
  '4': { city: 'Mumbai Metro', state: 'Maharashtra', minutes: 22 },
  '5': { city: 'Bengaluru South', state: 'Karnataka', minutes: 18 },
  '6': { city: 'Chennai South', state: 'Tamil Nadu', minutes: 24 },
  '7': { city: 'Kolkata East', state: 'West Bengal', minutes: 28 },
  '8': { city: 'Patna Zone', state: 'Bihar', minutes: 35 },
  '9': { city: 'Hill / Cantonment', state: 'India', minutes: 45 },
};

export function lookupPincode(pincode: string): DeliveryLocation | null {
  const clean = pincode.trim();
  if (!/^[1-9][0-9]{5}$/.test(clean)) return null;

  const exact = PINCODE_DIRECTORY[clean];
  if (exact) {
    return {
      pincode: clean,
      city: exact.city,
      state: exact.state,
      estimatedMinutes: exact.minutes,
      codAvailable: true,
    };
  }

  const fallback = REGION_BY_PREFIX[clean[0]] ?? { city: 'Local Dark Store', state: 'India', minutes: 28 };
  return {
    pincode: clean,
    city: fallback.city,
    state: fallback.state,
    estimatedMinutes: fallback.minutes,
    codAvailable: clean[0] !== '9',
  };
}

export function formatExpressEta(minutesFromNow: number): string {
  const eta = new Date(Date.now() + minutesFromNow * 60 * 1000);
  const timeStr = eta.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `In ${minutesFromNow} mins (by ${timeStr})`;
}

export function sanitizeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function formatDateTime(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return isNaN(d.getTime()) ? ts : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  return 'Recent';
}
