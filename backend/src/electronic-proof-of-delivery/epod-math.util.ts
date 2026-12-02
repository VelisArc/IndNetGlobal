/**
 * Electronic Proof of Delivery (ePOD) mathematical core.
 *
 * Pure, dependency-free functions for geofence verification, delivery
 * performance calculation and exception classification. Deterministic and
 * side-effect free so they can be unit tested in isolation.
 */

export type EpodStatus =
  | 'scheduled'
  | 'out_for_delivery'
  | 'arrived'
  | 'delivered'
  | 'failed'
  | 'exception'
  | 'closed';

export type EpodExceptionType =
  | 'damaged'
  | 'shortage'
  | 'refused'
  | 'weather'
  | 'access_denied'
  | 'address_not_found'
  | 'vehicle_breakdown'
  | 'other';

export type EpodVerificationMethod = 'gps' | 'signature' | 'photo' | 'pin' | 'manual';

export interface GeofenceCheck {
  inside: boolean;
  distanceMeters: number;
  toleranceMeters: number;
  method: EpodVerificationMethod;
}

export interface DeliveryPerformance {
  totalDeliveries: number;
  onTime: number;
  failed: number;
  exceptions: number;
  onTimeRate: number;
  exceptionRate: number;
  averageTransitMinutes: number | null;
}

export interface EpodDeliverySummary {
  total: number;
  byStatus: Record<EpodStatus, number>;
  byExceptionType: Record<EpodExceptionType, number>;
  onTimeRate: number;
}

/**
 * Haversine great-circle distance between two lat/lng points in metres.
 */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000; // Earth radius in metres
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaPhi = toRad(lat2 - lat1);
  const deltaLambda = toRad(lng2 - lng1);
  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Validate coordinates are finite and within valid ranges.
 */
export function validateCoordinate(value: unknown, field: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${field} must be a finite number`);
  }
  if (field === 'latitude' && (parsed < -90 || parsed > 90)) {
    throw new Error('latitude must be between -90 and 90');
  }
  if (field === 'longitude' && (parsed < -180 || parsed > 180)) {
    throw new Error('longitude must be between -180 and 180');
  }
  return parsed;
}

/**
 * Determine whether a recorded GPS position falls within the delivery
 * geofence centred on the expected location, within the tolerance.
 */
export function checkGeofence(
  expectedLat: number,
  expectedLng: number,
  recordedLat: number,
  recordedLng: number,
  toleranceMeters: number,
): GeofenceCheck {
  const distance = haversineMeters(expectedLat, expectedLng, recordedLat, recordedLng);
  const inside = distance <= toleranceMeters;
  return {
    inside,
    distanceMeters: Math.round(distance * 100) / 100,
    toleranceMeters,
    method: inside ? 'gps' : 'gps',
  };
}

/**
 * Classify a delivery exception type from a free-text reason.
 */
export function classifyException(reason: string): EpodExceptionType {
  const text = String(reason || '').toLowerCase();
  const keywords: Record<EpodExceptionType, string[]> = {
    damaged: ['damage', 'broken', 'cracked', 'leak', 'spoil'],
    shortage: ['short', 'missing', 'partial', 'underdelivery'],
    refused: ['refus', 'rejected', 'declined', 'not accepted'],
    weather: ['weather', 'storm', 'rain', 'flood', 'snow', 'cyclone'],
    access_denied: ['access', 'gate', 'locked', 'closed', 'no entry'],
    address_not_found: ['address not found', 'wrong address', 'not found', 'unable to locate'],
    vehicle_breakdown: ['breakdown', 'vehicle', 'truck', 'mechanical'],
    other: [],
  };
  for (const [type, words] of Object.entries(keywords)) {
    if (words.some((w) => text.includes(w))) {
      return type as EpodExceptionType;
    }
  }
  return 'other';
}

/**
 * Compute delivery performance from a set of deliveries.
 */
export function computeDeliveryPerformance(
  deliveries: Array<{
    status: EpodStatus;
    scheduled_at?: string | Date | null;
    delivered_at?: string | Date | null;
    exception_type?: EpodExceptionType | null;
  }>,
): DeliveryPerformance {
  const total = deliveries.length;
  let onTime = 0;
  let failed = 0;
  let exceptions = 0;
  let transitSum = 0;
  let transitCount = 0;

  for (const d of deliveries) {
    if (d.status === 'failed') failed += 1;
    if (d.exception_type) exceptions += 1;
    if (d.status === 'delivered') onTime += 1;

    if (d.scheduled_at && d.delivered_at) {
      const start = new Date(d.scheduled_at).getTime();
      const end = new Date(d.delivered_at).getTime();
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        transitSum += (end - start) / 60_000; // minutes
        transitCount += 1;
      }
    }
  }

  return {
    totalDeliveries: total,
    onTime,
    failed,
    exceptions,
    onTimeRate: total > 0 ? Math.round((onTime / total) * 10000) / 100 : 0,
    exceptionRate: total > 0 ? Math.round((exceptions / total) * 10000) / 100 : 0,
    averageTransitMinutes: transitCount > 0 ? Math.round((transitSum / transitCount) * 100) / 100 : null,
  };
}

/**
 * Summarize deliveries into counts by status and exception type.
 */
export function summarizeDeliveries(
  deliveries: Array<{ status: EpodStatus; exception_type?: EpodExceptionType | null }>,
): EpodDeliverySummary {
  const byStatus: Record<EpodStatus, number> = {
    scheduled: 0,
    out_for_delivery: 0,
    arrived: 0,
    delivered: 0,
    failed: 0,
    exception: 0,
    closed: 0,
  };
  const byExceptionType: Record<EpodExceptionType, number> = {
    damaged: 0,
    shortage: 0,
    refused: 0,
    weather: 0,
    access_denied: 0,
    address_not_found: 0,
    vehicle_breakdown: 0,
    other: 0,
  };
  let onTime = 0;

  for (const d of deliveries) {
    byStatus[d.status] = (byStatus[d.status] ?? 0) + 1;
    if (d.exception_type) byExceptionType[d.exception_type] = (byExceptionType[d.exception_type] ?? 0) + 1;
    if (d.status === 'delivered') onTime += 1;
  }

  return {
    total: deliveries.length,
    byStatus,
    byExceptionType,
    onTimeRate: deliveries.length > 0 ? Math.round((onTime / deliveries.length) * 10000) / 100 : 0,
  };
}

/**
 * Generate a delivery document number.
 */
export function generateDeliveryCode(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `POD-${date}-${Date.now().toString().slice(-5)}`;
}

/**
 * Round to 2 decimal places.
 */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
