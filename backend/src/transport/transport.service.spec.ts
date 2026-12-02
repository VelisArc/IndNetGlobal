import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  VEHICLE_PROFILE,
  computeFreightCharges,
  expectedDeliveryDate,
  pincodeZone,
} from './entities/transport.entity';
import { TransportService } from './transport.service';

const actor = { id: 'user-1', organization_id: 'org-1', role: 'owner' };

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  save: jest.fn(async (v) => ({ id: v.id || 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', ...v })),
});

const buildService = (overrides: Record<string, any> = {}) =>
  new TransportService(
    (overrides.carrierRepo ?? makeRepo()) as any,
    (overrides.rateCardRepo ?? makeRepo()) as any,
    (overrides.bookingRepo ?? makeRepo()) as any,
    (overrides.dataSource ?? { transaction: jest.fn() }) as any,
    { log: jest.fn().mockResolvedValue({}) } as any,
    (overrides.inboundService ?? { addLandedCost: jest.fn().mockResolvedValue({}) }) as any,
    { dispatchEvent: jest.fn().mockResolvedValue(undefined) } as any,
  );

describe('freight engine', () => {
  it('bills the greater of actual weight and the vehicle minimum', () => {
    const breakdown = computeFreightCharges({
      vehicle_type: 'truck_17ft',
      rate: 3,
      basis: 'per_kg',
      weight_kg: 100,
      fuel_surcharge_percent: 10,
      docket_charge: 60,
      gst_percent: 5,
    });
    const minWeight = VEHICLE_PROFILE.truck_17ft.min_weight_kg;
    expect(breakdown.chargeable_weight_kg).toBe(minWeight);
    expect(breakdown.base_amount).toBe(3 * minWeight);
    expect(breakdown.subtotal).toBe(3 * minWeight + 0.1 * 3 * minWeight + 60);
  });

  it('honours the published minimum charge', () => {
    const breakdown = computeFreightCharges({
      vehicle_type: 'pickup',
      rate: 2,
      basis: 'per_kg',
      weight_kg: 300,
      min_charge: 2500,
      gst_percent: 0,
    });
    expect(breakdown.base_amount).toBe(2500);
  });

  it('maps pin prefixes to freight zones', () => {
    expect(pincodeZone('110001').zone).toBe('ncr');
    expect(pincodeZone('560001').zone).toBe('south');
    expect(pincodeZone('999999').zone).toBe('unknown');
  });

  it('skips Sunday when projecting delivery', () => {
    expect(expectedDeliveryDate('2026-11-27', 1)).toBe('2026-11-28');
    expect(expectedDeliveryDate('2026-11-27', 2)).toBe('2026-11-30');
  });
});

describe('TransportService', () => {
  const rateCardRepoWith = (cards: any[]) => {
    const repo = makeRepo();
    repo.find = jest.fn().mockResolvedValue(cards);
    return repo;
  };

  const tataAceLane = {
    id: 'card-1',
    carrier_id: null,
    origin_zone: 'ncr',
    dest_zone: 'south',
    vehicle_type: 'tata_ace',
    basis: 'per_kg',
    rate: 4,
    min_charge: 500,
    fuel_surcharge_percent: 8,
    docket_charge: 60,
    transit_days: 4,
    is_active: true,
  };

  it('rejects bookings above the vehicle capacity', async () => {
    const service = buildService({ rateCardRepo: rateCardRepoWith([tataAceLane]) });
    await expect(
      service.createBooking(actor, {
        vehicle_type: 'tata_ace',
        from_pincode: '110001',
        to_pincode: '560001',
        weight_kg: 900,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a booking with the computed charge snapshot', async () => {
    const service = buildService({
      bookingRepo: makeRepo(),
      rateCardRepo: rateCardRepoWith([
        {
          id: 'card-2',
          carrier_id: null,
          origin_zone: 'ncr',
          dest_zone: 'south',
          vehicle_type: 'truck_17ft',
          basis: 'per_kg',
          rate: 3,
          min_charge: 1000,
          fuel_surcharge_percent: 8,
          docket_charge: 60,
          transit_days: 5,
          is_active: true,
        },
      ]),
    });
    const booking = await service.createBooking(actor, {
      vehicle_type: 'truck_17ft',
      from_pincode: '110001',
      to_pincode: '560001',
      weight_kg: 2000,
    });
    expect(booking.booking_number).toMatch(/^FB\/\d{4}\/00001$/);
    expect(booking.chargeable_weight_kg).toBe(2000);
    expect(booking.grand_total).toBeGreaterThan(0);
    expect(booking.expected_delivery).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('enforces the booking state machine', async () => {
    const service = buildService();
    const bookingId = '11111111-1111-4111-8111-111111111111';
    (service as any).bookingRepo = {
      findOne: jest.fn().mockResolvedValue({ id: bookingId, status: 'booked', version: 1 }),
      save: jest.fn(async (v) => v),
    };
    await expect(
      service.transitionBooking(actor, bookingId, 'delivered', {}),
    ).rejects.toThrow(ConflictException);
  });

  it('requires a lorry receipt number before pick-up', async () => {
    const service = buildService();
    const bookingId = '11111111-1111-4111-8111-111111111111';
    (service as any).bookingRepo = {
      findOne: jest.fn().mockResolvedValue({ id: bookingId, status: 'assigned', version: 1 }),
      save: jest.fn(async (v) => v),
    };
    await expect(
      service.transitionBooking(actor, bookingId, 'picked_up', {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('allocates freight to landed cost when the booking is delivered', async () => {
    const inbound = { addLandedCost: jest.fn().mockResolvedValue({}) };
    const service = buildService({ inboundService: inbound });
    const bookingId = '11111111-1111-4111-8111-111111111111';
    (service as any).bookingRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: bookingId,
        status: 'at_destination',
        version: 2,
        grand_total: 5400,
        linked_inbound_plan_id: 'plan-1',
        linked_inbound_receipt_id: 'receipt-1',
        organization_id: 'org-1',
      }),
      save: jest.fn(async (v) => v),
    };
    await service.transitionBooking(actor, bookingId, 'delivered', {});
    expect(inbound.addLandedCost).toHaveBeenCalledWith(
      actor,
      'plan-1',
      expect.objectContaining({ cost_type: 'freight', amount: 5400 }),
    );
  });

  it('estimates lane distance for e-way declarations', () => {
    const service = buildService();
    expect(service.estimateDistance('110001', '560001')).toBeGreaterThan(1000);
  });
});