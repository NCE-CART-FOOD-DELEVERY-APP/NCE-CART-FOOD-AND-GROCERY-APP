import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMapCanvas,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Bike, Clock, MapPin, Navigation, Store } from 'lucide-react';
import type { Order } from '../types';
import {
  haversineKm,
  interpolateLatLng,
  type LatLngLiteral,
  resolveOrderRouteCoords,
} from '../utils/mapCoords';

interface LiveDeliveryMapProps {
  order: Order;
  activeStageIndex: number;
  isSimulated: boolean;
}

interface RouteWaypoint {
  xPct: number;
  yPct: number;
  pathProgress: number;
  etaLabel: string;
  distanceLabel: string;
  riderNote: string;
}

// Waypoints aligned with the SVG fallback Bezier route (viewBox 640x240)
const ROUTE_WAYPOINTS: RouteWaypoint[] = [
  {
    xPct: 14.06,
    yPct: 79.17,
    pathProgress: 0.04,
    etaLabel: '22–26 mins',
    distanceLabel: '3.2 km away',
    riderNote: 'Waiting at NCE Express Kitchen',
  },
  {
    xPct: 23.44,
    yPct: 71.67,
    pathProgress: 0.18,
    etaLabel: '16–19 mins',
    distanceLabel: '2.9 km away',
    riderNote: 'Arriving at kitchen pickup counter',
  },
  {
    xPct: 47.5,
    yPct: 50.83,
    pathProgress: 0.52,
    etaLabel: '10–12 mins',
    distanceLabel: '1.6 km away',
    riderNote: 'Picked up order · Riding via Main Avenue',
  },
  {
    xPct: 72.19,
    yPct: 37.92,
    pathProgress: 0.82,
    etaLabel: '4–5 mins',
    distanceLabel: '0.5 km away',
    riderNote: 'Entering your neighbourhood lane',
  },
  {
    xPct: 85.94,
    yPct: 26.67,
    pathProgress: 1,
    etaLabel: 'Arrived',
    distanceLabel: '0.0 km',
    riderNote: 'Delivered at doorstep',
  },
];

const RIDER_NAMES = ['Vikram S.', 'Arjun K.', 'Deepak R.', 'Manoj P.', 'Karthik N.'];

function getFallbackRiderName(orderId: string): string {
  let hash = 0;
  for (let i = 0; i < orderId.length; i += 1) {
    hash = (hash * 31 + orderId.charCodeAt(i)) % 997;
  }
  return RIDER_NAMES[hash % RIDER_NAMES.length];
}

function isQuotaOrAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('quota') ||
    msg.includes('over_query_limit') ||
    msg.includes('overquotamaperror') ||
    msg.includes('resource_exhausted') ||
    msg.includes('429') ||
    msg.includes('api_key') ||
    msg.includes('invalidkey') ||
    msg.includes('referer')
  );
}

interface RouteMetrics {
  distanceMeters?: number;
  durationMillis?: number;
}

interface RouteRendererProps {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  isDelivered: boolean;
  onMetrics: (metrics: RouteMetrics) => void;
}

const RouteRenderer: React.FC<RouteRendererProps> = ({
  originLat,
  originLng,
  destLat,
  destLng,
  isDelivered,
  onMetrics,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const inFlightRef = useRef(false);
  const lastFetchedKeyRef = useRef('');
  const onMetricsRef = useRef(onMetrics);
  onMetricsRef.current = onMetrics;

  useEffect(() => {
    if (!map || !routesLib) return;

    const routeKey = `${originLat},${originLng}->${destLat},${destLng}`;
    if (lastFetchedKeyRef.current === routeKey || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    let cancelled = false;

    routesLib.Route.computeRoutes({
      origin: { lat: originLat, lng: originLng },
      destination: { lat: destLat, lng: destLng },
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then((result) => {
        lastFetchedKeyRef.current = routeKey;
        if (cancelled) return;

        polylinesRef.current.forEach((p) => p.setMap(null));
        polylinesRef.current = [];

        const primaryRoute = result.routes?.[0];
        if (!primaryRoute) return;

        const created = primaryRoute.createPolylines({
          polylineOptions: {
            strokeColor: isDelivered ? '#15803D' : '#FC8019',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          },
        });
        created.forEach((poly) => poly.setMap(map));
        polylinesRef.current = created;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 44);
        }

        onMetricsRef.current({
          distanceMeters: primaryRoute.distanceMeters,
          durationMillis: primaryRoute.durationMillis ?? undefined,
        });
      })
      .catch((err) => {
        lastFetchedKeyRef.current = routeKey;
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      })
      .finally(() => {
        inFlightRef.current = false;
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originLat, originLng, destLat, destLng, isDelivered]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

export const LiveDeliveryMap: React.FC<LiveDeliveryMapProps> = ({
  order,
  activeStageIndex,
  isSimulated,
}) => {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);

  useEffect(() => {
    const onQuotaError = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaError);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaError);
  }, []);

  const clampedIdx = Math.min(ROUTE_WAYPOINTS.length - 1, Math.max(0, activeStageIndex));
  const waypoint = ROUTE_WAYPOINTS[clampedIdx];
  const isDelivered = clampedIdx === ROUTE_WAYPOINTS.length - 1;
  const isRiderEnRoute = clampedIdx === 2 || clampedIdx === 3;
  const riderName = order.assignedRiderName || getFallbackRiderName(order.id);
  const cityLabel = order.shippingAddress.city || 'Bengaluru';

  const coords = useMemo(
    () => resolveOrderRouteCoords(order.id, order.shippingAddress.pincode, cityLabel),
    [order.id, order.shippingAddress.pincode, cityLabel]
  );

  const hasLiveGps = Boolean(order.riderLocation && !isSimulated && !isDelivered);
  const riderPos: LatLngLiteral = useMemo(() => {
    if (hasLiveGps && order.riderLocation) {
      return { lat: order.riderLocation.lat, lng: order.riderLocation.lng };
    }
    return interpolateLatLng(coords.kitchen, coords.customer, waypoint.pathProgress);
  }, [hasLiveGps, order.riderLocation, coords.kitchen, coords.customer, waypoint.pathProgress]);

  const mapCenter: LatLngLiteral = useMemo(
    () => ({
      lat: (coords.kitchen.lat + coords.customer.lat) / 2,
      lng: (coords.kitchen.lng + coords.customer.lng) / 2,
    }),
    [coords.kitchen.lat, coords.kitchen.lng, coords.customer.lat, coords.customer.lng]
  );

  const computedDistanceLabel = useMemo(() => {
    if (isDelivered) return '0.0 km';
    if (hasLiveGps) {
      const remainingKm = haversineKm(riderPos, coords.customer);
      return `${remainingKm.toFixed(1)} km away`;
    }
    if (routeMetrics?.distanceMeters) {
      const remainingRatio = Math.max(0.1, 1 - waypoint.pathProgress * 0.85);
      const km = (routeMetrics.distanceMeters / 1000) * remainingRatio;
      return `${km.toFixed(1)} km away`;
    }
    return waypoint.distanceLabel;
  }, [isDelivered, hasLiveGps, riderPos, coords.customer, routeMetrics, waypoint]);

  const computedEtaLabel = useMemo(() => {
    if (isDelivered) return 'Arrived';
    if (routeMetrics?.durationMillis && !isSimulated) {
      const baseMins = Math.max(3, Math.round(routeMetrics.durationMillis / 60000));
      const remainingRatio = Math.max(0.15, 1 - waypoint.pathProgress * 0.8);
      const mins = Math.max(2, Math.round(baseMins * remainingRatio) + 4);
      return `${mins}–${mins + 3} mins`;
    }
    return waypoint.etaLabel;
  }, [isDelivered, routeMetrics, isSimulated, waypoint]);

  const useInteractiveGoogleMap = Boolean(mapsApiKey) && !quotaExceeded;
  const ROUTE_LENGTH = 540;
  const dashOffset = Math.round(ROUTE_LENGTH * (1 - waypoint.pathProgress));

  return (
    <div
      aria-label="Live delivery route map"
      className="rounded-2xl border border-zinc-200/90 bg-white overflow-hidden"
    >
      {/* Top Map Status Bar */}
      <div className="px-4 py-2.5 bg-[#F8F8F8] border-b border-zinc-200/80 flex items-center justify-between gap-3 flex-wrap text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation
            className={`w-3.5 h-3.5 shrink-0 ${
              isDelivered ? 'text-[#15803D]' : 'text-[#FC8019]'
            }`}
          />
          <span className="font-semibold text-zinc-900 truncate">
            {isDelivered ? 'Delivery Completed' : 'Live Rider Tracking'}
          </span>
          {hasLiveGps && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[#15803D] text-[10px] font-bold">
              GPS Live
            </span>
          )}
          <span aria-hidden="true" className="text-zinc-300">
            ·
          </span>
          <span className="text-zinc-500 truncate">
            {cityLabel} ({order.shippingAddress.pincode})
            {isSimulated ? ' · Preview' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 text-zinc-700 font-semibold tabular-nums shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
          <span>
            {isDelivered ? 'Arrived at destination' : `Est. Arrival: ${computedEtaLabel}`}
          </span>
        </div>
      </div>

      {/* Interactive Google Maps View OR Crisp Vector Route Fallback */}
      {useInteractiveGoogleMap ? (
        <div className="relative w-full h-64 sm:h-72 bg-[#F3F4F6]">
          <APIProvider apiKey={mapsApiKey} libraries={['routes', 'marker']}>
            <GoogleMapCanvas
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={mapCenter}
              defaultZoom={13}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={false}
              className="w-full h-full"
            >
              <RouteRenderer
                originLat={coords.kitchen.lat}
                originLng={coords.kitchen.lng}
                destLat={coords.customer.lat}
                destLng={coords.customer.lng}
                isDelivered={isDelivered}
                onMetrics={setRouteMetrics}
              />

              {/* Kitchen / Store Origin Marker */}
              <AdvancedMarker
                position={coords.kitchen}
                title={order.acceptedByShopName || 'NCE Express Kitchen'}
              >
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white shadow-md border-2 border-white flex items-center justify-center">
                    <Store className="w-4 h-4" />
                  </div>
                  <span className="mt-1 px-2 py-0.5 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-bold text-zinc-800 shadow-xs whitespace-nowrap max-w-[130px] truncate">
                    {order.acceptedByShopName || 'NCE Kitchen'}
                  </span>
                </div>
              </AdvancedMarker>

              {/* Customer Destination Marker */}
              <AdvancedMarker
                position={coords.customer}
                title={`${order.shippingAddress.addressType} · ${cityLabel}`}
              >
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-xl text-white shadow-md border-2 border-white flex items-center justify-center ${
                      isDelivered ? 'bg-[#15803D]' : 'bg-[#E23744]'
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                  </div>
                  <span className="mt-1 px-2 py-0.5 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-bold text-zinc-800 shadow-xs whitespace-nowrap max-w-[130px] truncate">
                    {order.shippingAddress.addressType} · {cityLabel}
                  </span>
                </div>
              </AdvancedMarker>

              {/* Delivery Rider Live Marker */}
              <AdvancedMarker
                position={riderPos}
                title={`Rider: ${riderName}${hasLiveGps ? ' (GPS Live)' : ''}`}
              >
                <div className="relative flex flex-col items-center">
                  {isRiderEnRoute && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 w-12 h-12 rounded-full bg-[#FC8019]/25 animate-ping motion-reduce:hidden"
                    />
                  )}
                  <div
                    className={`relative w-10 h-10 rounded-full text-white shadow-lg border-2 border-white flex items-center justify-center ${
                      isDelivered ? 'bg-[#15803D]' : 'bg-[#FC8019]'
                    }`}
                  >
                    <Bike className="w-5 h-5" />
                  </div>
                  <span className="mt-1 px-2 py-0.5 rounded-md bg-zinc-900 text-white text-[10px] font-bold shadow-xs whitespace-nowrap">
                    {riderName}
                    {hasLiveGps ? ' · GPS Live' : ''}
                  </span>
                </div>
              </AdvancedMarker>
            </GoogleMapCanvas>
          </APIProvider>
        </div>
      ) : (
        <div className="relative w-full h-64 sm:h-72 bg-[#F3F4F6] overflow-hidden select-none">
          <svg
            viewBox="0 0 640 240"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full block"
            aria-hidden="true"
          >
            <defs>
              <pattern id={`grid-${order.id}`} width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#E5E7EB"
                  strokeWidth="0.75"
                />
              </pattern>
            </defs>

            <rect width="640" height="240" fill="#F4F4F5" />
            <rect width="640" height="240" fill={`url(#grid-${order.id})`} />

            <rect x="28" y="24" width="112" height="58" rx="8" fill="#E4E4E7" opacity="0.55" />
            <rect x="175" y="20" width="96" height="48" rx="8" fill="#DCFCE7" opacity="0.75" />
            <rect x="310" y="18" width="124" height="54" rx="8" fill="#E4E4E7" opacity="0.55" />
            <rect x="468" y="128" width="138" height="74" rx="10" fill="#DCFCE7" opacity="0.65" />
            <rect x="210" y="148" width="132" height="68" rx="8" fill="#E4E4E7" opacity="0.55" />
            <rect x="372" y="162" width="76" height="52" rx="8" fill="#E4E4E7" opacity="0.5" />

            <path
              d="M 0 96 L 640 96 M 0 156 L 640 156 M 160 0 L 160 240 M 360 0 L 360 240 M 510 0 L 510 240"
              stroke="#FFFFFF"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M 0 96 L 640 96 M 0 156 L 640 156 M 160 0 L 160 240 M 360 0 L 360 240 M 510 0 L 510 240"
              stroke="#E4E4E7"
              strokeWidth="1"
            />

            <path
              d="M 20 215 Q 190 165, 304 122 T 585 52"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="14"
              strokeLinecap="round"
            />

            <text x="42" y="90" fill="#71717A" fontSize="9" fontFamily="sans-serif" fontWeight="600">
              Market Link Rd
            </text>
            <text x="236" y="146" fill="#71717A" fontSize="9" fontFamily="sans-serif" fontWeight="600">
              Central Avenue
            </text>
            <text x="498" y="114" fill="#71717A" fontSize="9" fontFamily="sans-serif" fontWeight="600">
              {cityLabel} Sec-4
            </text>

            <path
              d="M 90 190 C 165 168, 225 148, 304 122 C 380 96, 465 92, 550 64"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="4"
              strokeDasharray="6 6"
              strokeLinecap="round"
            />

            <path
              d="M 90 190 C 165 168, 225 148, 304 122 C 380 96, 465 92, 550 64"
              fill="none"
              stroke={isDelivered ? '#15803D' : '#FC8019'}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={ROUTE_LENGTH}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
          </svg>

          {/* Kitchen / Store Origin Pin */}
          <div
            style={{ left: '14.06%', top: '79.17%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
          >
            <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white shadow-md border-2 border-white flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
            <span className="mt-1 px-2 py-0.5 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-bold text-zinc-800 shadow-xs whitespace-nowrap max-w-[130px] truncate">
              {order.acceptedByShopName || 'NCE Kitchen'}
            </span>
          </div>

          {/* Customer Destination Pin */}
          <div
            style={{ left: '85.94%', top: '26.67%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
          >
            <div
              className={`w-8 h-8 rounded-xl text-white shadow-md border-2 border-white flex items-center justify-center transition-colors ${
                isDelivered ? 'bg-[#15803D]' : 'bg-[#E23744]'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </div>
            <span className="mt-1 px-2 py-0.5 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-bold text-zinc-800 shadow-xs whitespace-nowrap max-w-[130px] truncate">
              {order.shippingAddress.addressType} · {cityLabel}
            </span>
          </div>

          {/* Animated Delivery Rider Marker */}
          <div
            style={{ left: `${waypoint.xPct}%`, top: `${waypoint.yPct}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 transition-[left,top] duration-700 ease-out motion-reduce:transition-none pointer-events-none"
          >
            <div className="relative flex items-center justify-center">
              {isRiderEnRoute && (
                <span
                  aria-hidden="true"
                  className="absolute w-12 h-12 rounded-full bg-[#FC8019]/25 animate-ping motion-reduce:hidden"
                />
              )}
              <div
                className={`relative w-10 h-10 rounded-full text-white shadow-lg border-2 border-white flex items-center justify-center transition-colors ${
                  isDelivered ? 'bg-[#15803D]' : 'bg-[#FC8019]'
                }`}
              >
                <Bike className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Rider & ETA Strip */}
      <div className="px-4 py-3 bg-white border-t border-zinc-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-zinc-900 whitespace-nowrap">Rider: {riderName}</span>
          <span aria-hidden="true" className="text-zinc-300">
            ·
          </span>
          <span className="text-zinc-600 truncate">
            {hasLiveGps
              ? 'Sharing live GPS coordinates en route'
              : waypoint.riderNote}
          </span>
        </div>

        <div className="flex items-center gap-2 text-zinc-600 tabular-nums shrink-0">
          <span className="font-mono font-semibold text-zinc-900">{computedDistanceLabel}</span>
          <span aria-hidden="true" className="text-zinc-300">
            ·
          </span>
          <span>
            {order.shippingAddress.street
              ? order.shippingAddress.street.slice(0, 36) +
                (order.shippingAddress.street.length > 36 ? '...' : '')
              : `${cityLabel} ${order.shippingAddress.pincode}`}
          </span>
        </div>
      </div>
    </div>
  );
};
