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

export function formatTimestampWithTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let dateObj: Date | null = null;
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!isNaN(parsed.getTime())) {
      dateObj = parsed;
    } else {
      return ts;
    }
  } else if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    dateObj = (ts as { toDate: () => Date }).toDate();
  } else if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: number }).seconds === 'number'
  ) {
    dateObj = new Date((ts as { seconds: number }).seconds * 1000);
  }

  if (!dateObj) return 'Recent';
  return dateObj.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function normalizeAadhaarDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 12);
}

export function formatAadhaarDisplay(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function maskAadhaarNumber(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  if (digits.length !== 12) return 'Not provided';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function isValidAadhaarFormat(raw: string): boolean {
  const digits = normalizeAadhaarDigits(raw);
  if (!/^[2-9][0-9]{11}$/.test(digits)) return false;
  // Reject trivial single-digit repetition such as 222222222222
  return !/^(\d)\1{11}$/.test(digits);
}

export function isVerhoeffValidAadhaar(raw: string): boolean {
  const digits = normalizeAadhaarDigits(raw);
  if (!isValidAadhaarFormat(digits)) return false;
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(reversed[i])]];
  }
  return c === 0;
}
