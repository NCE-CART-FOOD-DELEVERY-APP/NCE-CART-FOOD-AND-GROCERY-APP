export interface DetectedLocation {
  latitude: number;
  longitude: number;
  pincode: string;
  city: string;
  state: string;
  street: string;
  landmark: string;
}

function getBrowserPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('GPS location is not supported on this device or browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      switch (err.code) {
        case err.PERMISSION_DENIED:
          reject(
            new Error(
              'Location permission denied. Please enable Location access in your phone or browser settings.'
            )
          );
          break;
        case err.POSITION_UNAVAILABLE:
          reject(
            new Error(
              'Unable to detect location signal. Please turn on device GPS / Location and try again.'
            )
          );
          break;
        case err.TIMEOUT:
          reject(
            new Error('Location request timed out. Please try again or enter your 6-digit pincode.')
          );
          break;
        default:
          reject(new Error('Could not fetch GPS location. Please enter your pincode manually.'));
      }
    }, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 60000,
    });
  });
}

function cleanIndianPincode(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  return /^[1-9][0-9]{5}$/.test(digits) ? digits : '';
}

async function reverseGeocodeNominatim(
  lat: number,
  lon: number
): Promise<Partial<DetectedLocation> | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lon)}&addressdetails=1&accept-language=en`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      address?: Record<string, string | undefined>;
    };
    const addr = data.address;
    if (!addr) return null;

    const pincode = cleanIndianPincode(addr.postcode);
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.state_district ||
      addr.county ||
      '';
    const state = addr.state || '';
    const streetParts = [
      addr.house_number,
      addr.building,
      addr.road || addr.residential || addr.pedestrian,
      addr.neighbourhood || addr.suburb || addr.city_district,
    ].filter((part): part is string => Boolean(part && part.trim()));

    const street = Array.from(new Set(streetParts)).join(', ').slice(0, 250);
    const landmark = (addr.amenity || addr.shop || addr.public_building || '').slice(0, 120);

    return { pincode, city, state, street, landmark };
  } catch {
    return null;
  }
}

async function reverseGeocodeBigDataCloud(
  lat: number,
  lon: number
): Promise<Partial<DetectedLocation> | null> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      postcode?: string;
      city?: string;
      locality?: string;
      principalSubdivision?: string;
    };

    const pincode = cleanIndianPincode(data.postcode);
    const city = data.city || data.locality || '';
    const state = data.principalSubdivision || '';
    const street = data.locality && data.city && data.locality !== data.city
      ? `${data.locality}, ${data.city}`
      : data.locality || '';

    return { pincode, city, state, street, landmark: '' };
  } catch {
    return null;
  }
}

export async function detectCurrentLocation(): Promise<DetectedLocation> {
  const pos = await getBrowserPosition();
  const latitude = pos.coords.latitude;
  const longitude = pos.coords.longitude;

  const primary = await reverseGeocodeNominatim(latitude, longitude);
  const fallback =
    !primary || (!primary.pincode && !primary.city)
      ? await reverseGeocodeBigDataCloud(latitude, longitude)
      : null;

  const pincode = primary?.pincode || fallback?.pincode || '';
  const city = (primary?.city || fallback?.city || '').trim().slice(0, 80);
  const state = (primary?.state || fallback?.state || '').trim().slice(0, 80);
  const street = (primary?.street || fallback?.street || '').trim().slice(0, 250);
  const landmark = (primary?.landmark || fallback?.landmark || '').trim().slice(0, 120);

  return {
    latitude,
    longitude,
    pincode,
    city,
    state,
    street,
    landmark,
  };
}
