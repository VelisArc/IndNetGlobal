import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/* ------------------------------------------------------------------ */
/* Shared domain vocabulary                                            */
/* ------------------------------------------------------------------ */

export const FREIGHT_VEHICLES = [
  'tata_ace',
  'pickup',
  'tempo_14ft',
  'truck_17ft',
  'truck_22ft',
  'truck_32ft',
  'container_20ft',
  'container_40ft',
  'trailer_40ft',
] as const;
export type FreightVehicle = (typeof FREIGHT_VEHICLES)[number];

/** Indicative payload in kg and the minimum booking weight per vehicle. */
export const VEHICLE_PROFILE: Record<
  FreightVehicle,
  { label: string; capacity_kg: number; min_weight_kg: number; length_ft: number }
> = {
  tata_ace: { label: 'Tata Ace (mini)', capacity_kg: 750, min_weight_kg: 250, length_ft: 7 },
  pickup: { label: 'Pick-up / Bolero', capacity_kg: 1500, min_weight_kg: 400, length_ft: 8 },
  tempo_14ft: { label: 'Tempo 14ft', capacity_kg: 3000, min_weight_kg: 600, length_ft: 14 },
  truck_17ft: { label: 'Truck 17ft', capacity_kg: 4000, min_weight_kg: 800, length_ft: 17 },
  truck_22ft: { label: 'Truck 22ft', capacity_kg: 7000, min_weight_kg: 1200, length_ft: 22 },
  truck_32ft: { label: 'Truck 32ft SXL', capacity_kg: 15000, min_weight_kg: 2500, length_ft: 32 },
  container_20ft: { label: 'Container 20ft', capacity_kg: 22000, min_weight_kg: 3500, length_ft: 20 },
  container_40ft: { label: 'Container 40ft', capacity_kg: 26000, min_weight_kg: 4500, length_ft: 40 },
  trailer_40ft: { label: 'Trailer 40ft', capacity_kg: 30000, min_weight_kg: 6000, length_ft: 40 },
};

export const FREIGHT_RATE_BASES = [
  'per_trip',
  'per_kg',
  'per_quintal',
  'per_km',
] as const;
export type FreightRateBasis = (typeof FREIGHT_RATE_BASES)[number];

export const FREIGHT_MODES = ['road', 'rail', 'air', 'sea', 'courier'] as const;
export type FreightMode = (typeof FREIGHT_MODES)[number];

export const FREIGHT_BOOKING_STATUSES = [
  'booked',
  'assigned',
  'picked_up',
  'in_transit',
  'at_destination',
  'delivered',
  'cancelled',
] as const;
export type FreightBookingStatus = (typeof FREIGHT_BOOKING_STATUSES)[number];

export const FREIGHT_TRANSITIONS: Record<FreightBookingStatus, FreightBookingStatus[]> = {
  booked: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'cancelled'],
  picked_up: ['in_transit'],
  in_transit: ['at_destination'],
  at_destination: ['delivered'],
  delivered: [],
  cancelled: [],
};

/**
 * PIN-code prefix to freight zone. Zones make rate cards compact: one card
 * per lane rather than per pincode pair;
 */
export const PINCODE_ZONES: [prefix: string, zone: string, label: string][] = [
  ['11', 'ncr', 'Delhi NCR'],
  ['12', 'north', 'Haryana'],
  ['13', 'north', 'Haryana / North'],
  ['14', 'north', 'Punjab'],
  ['15', 'north', 'Punjab'],
  ['16', 'north', 'Chandigarh'],
  ['17', 'north_hill', 'Himachal Pradesh'],
  ['18', 'northeast', 'Assam / North-East'],
  ['19', 'northeast', 'North-East'],
  ['20', 'east', 'Bihar / Jharkhand'],
  ['21', 'east', 'Odisha'],
  ['22', 'central', 'Chhattisgarh'],
  ['23', 'central', 'Madhya Pradesh'],
  ['24', 'west', 'Gujarat'],
  ['25', 'west', 'Gujarat / Rajasthan'],
  ['26', 'west', 'Dadra & Nagar Haveli'],
  ['27', 'west', 'Maharashtra'],
  ['28', 'west', 'Maharashtra / Vidarbha'],
  ['29', 'south', 'Karnataka'],
  ['30', 'south', 'Goa'],
  ['31', 'south', 'Kerala / Lakshadweep'],
  ['32', 'south', 'Kerala'],
  ['33', 'south', 'Tamil Nadu'],
  ['34', 'south', 'Puducherry'],
  ['35', 'islands', 'Andaman & Nicobar'],
  ['36', 'south', 'Telangana / Andhra'],
  ['37', 'south', 'Andhra Pradesh'],
  ['38', 'north_hill', 'Ladakh'],
  ['39', 'west', 'Rajasthan'],
  ['40', 'west', 'Rajasthan / Gujarat'],
  ['41', 'south', 'Andhra / Telangana'],
  ['42', 'central', 'Madhya Pradesh'],
  ['43', 'central', 'Madhya Pradesh'],
  ['44', 'central', 'Madhya Pradesh'],
  ['45', 'central', 'Madhya Pradesh'],
  ['46', 'central', 'Madhya Pradesh'],
  ['47', 'central', 'Madhya Pradesh'],
  ['48', 'central', 'Madhya Pradesh'],
  ['49', 'east', 'Chhattisgarh'],
  ['50', 'south', 'Telangana'],
  ['51', 'central', 'Chhattisgarh'],
  ['56', 'south', 'Karnataka'],
  ['57', 'south', 'Andhra Pradesh'],
  ['58', 'central', 'Madhya Pradesh'],
  ['59', 'central', 'Madhya Pradesh'],
  ['60', 'south', 'Tamil Nadu'],
  ['61', 'south', 'Tamil Nadu'],
  ['62', 'south', 'Tamil Nadu'],
  ['63', 'south', 'Tamil Nadu'],
  ['64', 'south', 'Tamil Nadu'],
  ['66', 'south', 'Tamil Nadu'],
  ['67', 'south', 'Kerala'],
  ['68', 'south', 'Kerala'],
  ['69', 'south', 'Kerala'],
  ['70', 'west', 'Gujarat'],
  ['71', 'west', 'Gujarat'],
  ['72', 'west', 'Gujarat'],
  ['74', 'west', 'Gujarat'],
  ['75', 'east', 'Odisha'],
  ['76', 'east', 'Odisha'],
  ['77', 'east', 'Odisha'],
  ['78', 'northeast', 'Assam'],
  ['79', 'northeast', 'North-East'],
  ['80', 'east', 'Bihar'],
  ['81', 'east', 'Bihar / Jharkhand'],
  ['82', 'east', 'Jharkhand'],
  ['83', 'north_hill', 'Uttarakhand'],
  ['84', 'east', 'Bihar / Jharkhand'],
  ['85', 'east', 'Bihar'],
  ['86', 'east', 'Jharkhand'],
  ['90', 'west', 'Uttar Pradesh'],
  ['91', 'north', 'Uttar Pradesh'],
  ['92', 'north', 'Uttar Pradesh'],
  ['93', 'north', 'Uttar Pradesh'],
  ['94', 'north', 'Uttar Pradesh'],
];

export function pincodeZone(pincode: string): { zone: string; label: string } {
  const digits = String(pincode || '').replace(/[^0-9]/g, '');
  const prefix = digits.slice(0, 2);
  const match = PINCODE_ZONES.find((row) => row[0] === prefix);
  return { zone: match?.[1] ?? 'unknown', label: match?.[2] ?? 'Unmapped region' };
}

export interface FreightBreakdown {
  basis: FreightRateBasis;
  rate: number;
  chargeable_weight_kg: number;
  base_amount: number;
  fuel_surcharge: number;
  docket_charge: number;
  hamali_charge: number;
  other_charge: number;
  subtotal: number;
  gst_percent: number;
  gst_amount: number;
  reverse_charge: boolean;
  grand_total: number;
}

/**
 * Deterministic freight charge engine. Chargeable weight follows the Indian
 * LTL practice of billing the greater of actual weight and the vehicle
 * minimum; fuel surcharge applies on the base amount only;
 */
export function computeFreightCharges(params: {
  vehicle_type: FreightVehicle;
  rate: number;
  basis: FreightRateBasis;
  weight_kg: number;
  min_charge?: number;
  fuel_surcharge_percent?: number;
  docket_charge?: number;
  hamali_charge?: number;
  other_charge?: number;
  distance_km?: number;
  gst_percent?: number;
  reverse_charge?: boolean;
}): FreightBreakdown {
  const profile = VEHICLE_PROFILE[params.vehicle_type];
  if (!profile) throw new Error(`Unknown vehicle type ${params.vehicle_type}`);
  const actualWeight = Number(params.weight_kg);
  if (!Number.isFinite(actualWeight) || actualWeight <= 0) {
    throw new Error('weight_kg must be a positive number');
  }
  const chargeable = Math.max(actualWeight, profile.min_weight_kg);
  const rate = Math.max(0, Number(params.rate));
  // Rate-card floor: the carrier never bills below the published minimum;
  const minCharge = Math.max(0, Number(params.min_charge ?? 0));
  let baseAmount = rate;
  switch (params.basis) {
    case 'per_trip':
      baseAmount = rate;
      break;
    case 'per_kg':
      baseAmount = rate * chargeable;
      break;
    case 'per_quintal':
      baseAmount = rate * (chargeable / 100);
      break;
    case 'per_km':
      baseAmount = rate * Math.max(0, Number(params.distance_km ?? 0));
      break;
    default:
      baseAmount = rate * chargeable;
  }

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  baseAmount = round2(Math.max(baseAmount, minCharge));
  const fuelSurcharge = round2((baseAmount * (Number(params.fuel_surcharge_percent ?? 0))) / 100);
  const docket = round2(Number(params.docket_charge ?? 0));
  const hamali = round2(Number(params.hamali_charge ?? 0));
  const other = round2(Number(params.other_charge ?? 0));
  const subtotal = round2(baseAmount + fuelSurcharge + docket + hamali + other);
  const gstPercent = Math.max(0, Number(params.gst_percent ?? 5));
  const gstAmount = round2((subtotal * gstPercent) / 100);
  const reverseCharge = Boolean(params.reverse_charge);
  const grandTotal = round2(subtotal + (reverseCharge ? 0 : gstAmount));
  return {
    basis: params.basis,
    rate,
    chargeable_weight_kg: round2(chargeable),
    base_amount: round2(baseAmount),
    fuel_surcharge: fuelSurcharge,
    docket_charge: docket,
    hamali_charge: hamali,
    other_charge: other,
    subtotal,
    gst_percent: gstPercent,
    gst_amount: gstAmount,
    reverse_charge: reverseCharge,
    grand_total: grandTotal,
  };
}

/** GTA freight invoices attract 5% GST; other transport modes stay at 18%. */
export function freightGstPercent(mode: FreightMode, reverseCharge = false): number {
  if (reverseCharge) return 0;
  return mode === 'road' ? 5 : 18;
}

/** Expected delivery date: transit days, skipping Sunday roll-over. */
export function expectedDeliveryDate(from: Date | string, transitDays: number): string {
  const date = new Date(from);
  const days = Math.max(1, Number(transitDays) || 1);
  date.setDate(date.getDate() + days);
  while (date.getDay() === 0) date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Entities (table namespace: transport_*)                             */
/* ------------------------------------------------------------------ */

@Entity('transport_carriers')
@Index(['organization_id', 'is_active'])
export class TransportCarrier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 20, default: '' })
  code: string;

  @Column({ length: 15, default: '' })
  gstin: string;

  @Column({ length: 120, default: '' })
  contact_name: string;

  @Column({ length: 20, default: '' })
  contact_phone: string;

  @Column({ length: 150, default: '' })
  contact_email: string;

  @Column({ type: 'simple-json', default: '[]' })
  modes: FreightMode[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('transport_rate_cards')
@Index('IDX_transport_rate_cards_lane', [
  'organization_id',
  'origin_zone',
  'dest_zone',
  'vehicle_type',
])
export class TransportRateCard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true, type: 'uuid' })
  carrier_id: string | null;

  @Column({ length: 40 })
  origin_zone: string;

  @Column({ length: 40 })
  dest_zone: string;

  @Column({ type: 'varchar', length: 20 })
  vehicle_type: FreightVehicle;

  @Column({ type: 'varchar', length: 20, default: 'per_kg' })
  basis: FreightRateBasis;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  rate: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  min_charge: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 8 })
  fuel_surcharge_percent: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 60 })
  docket_charge: number;

  @Column({ type: 'int', default: 3 })
  transit_days: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('transport_bookings')
@Index('IDX_transport_bookings_org_status', [
  'organization_id',
  'status',
  'booking_date',
])
export class TransportBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  booking_number: string;

  @Column({ length: 30, default: '' })
  lr_number: string;

  @Column({ nullable: true, type: 'uuid' })
  carrier_id: string | null;

  @Column({ length: 200, default: '' })
  carrier_name: string;

  @Column({ type: 'varchar', length: 20 })
  vehicle_type: FreightVehicle;

  @Column({ type: 'varchar', length: 20, default: 'road' })
  mode: FreightMode;

  @Column({ type: 'varchar', length: 24, default: 'booked' })
  status: FreightBookingStatus;

  @Column({ length: 15 })
  from_pincode: string;

  @Column({ length: 120, default: '' })
  from_city: string;

  @Column({ length: 60, default: '' })
  from_state: string;

  @Column({ length: 15 })
  to_pincode: string;

  @Column({ length: 120, default: '' })
  to_city: string;

  @Column({ length: 60, default: '' })
  to_state: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  consignment_weight_kg: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  chargeable_weight_kg: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  declared_value: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  distance_km: number;

  @Column({ type: 'int', default: 3 })
  transit_days: number;

  @Column({ type: Date })
  booking_date: string;

  @Column({ type: Date, nullable: true })
  expected_delivery: string | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  freight_subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  gst_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  grand_total: number;

  @Column({ default: false })
  reverse_charge: boolean;

  @Column({ type: 'simple-json', nullable: true })
  charge_breakdown: FreightBreakdown | null;

  @Column({ length: 20, default: '' })
  vehicle_number: string;

  @Column({ length: 120, default: '' })
  driver_name: string;

  @Column({ length: 20, default: '' })
  driver_phone: string;

  @Column({ length: 500, default: '' })
  pod_document_url: string;

  @Column({ nullable: true, type: 'uuid' })
  linked_inbound_plan_id: string | null;

  @Column({ nullable: true, type: 'uuid' })
  linked_inbound_receipt_id: string | null;

  @Column({ length: 500, default: '' })
  linked_reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'text', default: '' })
  status_note: string;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
