export interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface CityHub {
  center: LatLngLiteral;
  zoneLabel: string;
}

const CITY_PREFIX_HUBS: Record<string, CityHub> = {
  '560': { center: { lat: 12.9716, lng: 77.5946 }, zoneLabel: 'Bengaluru Metro' },
  '400': { center: { lat: 19.076, lng: 72.8777 }, zoneLabel: 'Mumbai Express Zone' },
  '110': { center: { lat: 28.6139, lng: 77.209 }, zoneLabel: 'New Delhi Central' },
  '201': { center: { lat: 28.5355, lng: 77.391 }, zoneLabel: 'Noida & NCR' },
  '122': { center: { lat: 28.4595, lng: 77.0266 }, zoneLabel: 'Gurugram Express' },
  '500': { center: { lat: 17.385, lng: 78.4867 }, zoneLabel: 'Hyderabad Hub' },
  '600': { center: { lat: 13.0827, lng: 80.2707 }, zoneLabel: 'Chennai Metro' },
  '700': { center: { lat: 22.5726, lng: 88.3639 }, zoneLabel: 'Kolkata Express' },
  '411': { center: { lat: 18.5204, lng: 73.8567 }, zoneLabel: 'Pune Kitchen Hub' },
  '380': { center: { lat: 23.0225, lng: 72.5714 }, zoneLabel: 'Ahmedabad Express' },
  '302': { center: { lat: 26.9124, lng: 75.7873 }, zoneLabel: 'Jaipur Express' },
  '226': { center: { lat: 26.8467, lng: 80.9462 }, zoneLabel: 'Lucknow Central' },
  '800': { center: { lat: 25.5941, lng: 85.1376 }, zoneLabel: 'Patna Hub' },
  '846': { center: { lat: 26.1542, lng: 85.8918 }, zoneLabel: 'Darbhanga Kitchen Zone' },
  '847': { center: { lat: 26.3489, lng: 86.0713 }, zoneLabel: 'Madhubani Express Zone' },
  '682': { center: { lat: 9.9312, lng: 76.2673 }, zoneLabel: 'Kochi Express' },
  '160': { center: { lat: 30.7333, lng: 76.7794 }, zoneLabel: 'Chandigarh Hub' },
};

const CITY_NAME_HUBS: Array<{ keyword: string; hub: CityHub }> = [
  { keyword: 'bengaluru', hub: { center: { lat: 12.9716, lng: 77.5946 }, zoneLabel: 'Bengaluru Metro' } },
  { keyword: 'bangalore', hub: { center: { lat: 12.9716, lng: 77.5946 }, zoneLabel: 'Bengaluru Metro' } },
  { keyword: 'mumbai', hub: { center: { lat: 19.076, lng: 72.8777 }, zoneLabel: 'Mumbai Express Zone' } },
  { keyword: 'delhi', hub: { center: { lat: 28.6139, lng: 77.209 }, zoneLabel: 'New Delhi Central' } },
  { keyword: 'hyderabad', hub: { center: { lat: 17.385, lng: 78.4867 }, zoneLabel: 'Hyderabad Hub' } },
  { keyword: 'chennai', hub: { center: { lat: 13.0827, lng: 80.2707 }, zoneLabel: 'Chennai Metro' } },
  { keyword: 'kolkata', hub: { center: { lat: 22.5726, lng: 88.3639 }, zoneLabel: 'Kolkata Express' } },
  { keyword: 'pune', hub: { center: { lat: 18.5204, lng: 73.8567 }, zoneLabel: 'Pune Kitchen Hub' } },
  { keyword: 'patna', hub: { center: { lat: 25.5941, lng: 85.1376 }, zoneLabel: 'Patna Hub' } },
  { keyword: 'darbhanga', hub: { center: { lat: 26.1542, lng: 85.8918 }, zoneLabel: 'Darbhanga Kitchen Zone' } },
];

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resolveOrderRouteCoords(
  orderId: string,
  pincode: string,
  city?: string
): {
  kitchen: LatLngLiteral;
  customer: LatLngLiteral;
  zoneLabel: string;
} {
  const cleanPin = (pincode || '').replace(/\D/g, '');
  const prefix = cleanPin.slice(0, 3);
  const cityLower = (city || '').trim().toLowerCase();

  let hub: CityHub | undefined = CITY_PREFIX_HUBS[prefix];
  if (!hub && cityLower) {
    hub = CITY_NAME_HUBS.find((entry) => cityLower.includes(entry.keyword))?.hub;
  }
  if (!hub) {
    hub = CITY_PREFIX_HUBS['560'];
  }

  const h1 = deterministicHash(`${orderId}:${cleanPin}:k`);
  const h2 = deterministicHash(`${cleanPin}:${cityLower}:${orderId}:c`);

  // Kitchen near city commercial center (~0.4–1.0 km offset)
  const kitchenLatOffset = (((h1 % 100) / 100) - 0.5) * 0.012;
  const kitchenLngOffset = ((((h1 >> 8) % 100) / 100) - 0.5) * 0.012;

  // Customer guaranteed at least ~1.8–3.6 km away from kitchen along a realistic bearing
  const angleRad = (((h2 % 360) * Math.PI) / 180);
  const radiusDeg = 0.017 + (((h2 >> 9) % 100) / 100) * 0.013;

  const kitchen: LatLngLiteral = {
    lat: Number((hub.center.lat + kitchenLatOffset).toFixed(6)),
    lng: Number((hub.center.lng + kitchenLngOffset).toFixed(6)),
  };

  const customer: LatLngLiteral = {
    lat: Number((kitchen.lat + Math.sin(angleRad) * radiusDeg).toFixed(6)),
    lng: Number((kitchen.lng + Math.cos(angleRad) * radiusDeg).toFixed(6)),
  };

  return {
    kitchen,
    customer,
    zoneLabel: city?.trim() ? `${city.trim()} · ${hub.zoneLabel}` : hub.zoneLabel,
  };
}

export function interpolateLatLng(
  start: LatLngLiteral,
  end: LatLngLiteral,
  progress: number
): LatLngLiteral {
  const t = Math.min(1, Math.max(0, progress));
  return {
    lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(6)),
    lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(6)),
  };
}

export function haversineKm(a: LatLngLiteral, b: LatLngLiteral): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
