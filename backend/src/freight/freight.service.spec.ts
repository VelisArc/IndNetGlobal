import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FreightService } from './freight.service';
import { FreightLane } from './entities/freight-lane.entity';

const actor = {
  id: '11111111-1111-4111-8111-111111111111',
  organization_id: 'org-1',
  first_name: 'Asha',
  last_name: 'Patel',
};

const makeLane = (overrides: Partial<FreightLane> = {}): FreightLane =>
  ({
    id: 'lane-1',
    organization_id: 'org-1',
    origin: 'Chennai',
    destination: 'Bengaluru',
    origin_state: 'Tamil Nadu',
    destination_state: 'Karnataka',
    distance_km: 350,
    mode: 'road',
    carrier_name: 'Sathya Roadlines',
    carrier_code: 'SYR',
    service_level: 'standard',
    rate_basis: 'per_kg',
    rate: 6,
    min_charge: 1500,
    fuel_surcharge_pct: 10,
    surcharge_type: 'fuel',
    transit_days: 2,
    is_active: true,
    notes: null,
    version: 1,
    created_at: new Date('2026-11-01T00:00:00.000Z'),
    updated_at: new Date('2026-11-01T00:00:00.000Z'),
    ...overrides,
  }) as FreightLane;

const makeRepo = (rows: any[] = []) => {
  const qb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
    getManyAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
  };
  return {
    qb,
    find: jest.fn().mockResolvedValue(rows),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value: any) => ({ id: 'booking-1', ...value })),
    save: jest.fn(async (value: any) => ({ id: 'booking-1', ...value })),
    createQueryBuilder: jest.fn(() => qb),
  };
};

const makeAudit = () => ({ log: jest.fn().mockResolvedValue({}) });
const makeWebhooks = () => ({
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
});

describe('FreightService', () => {
  it('rates a lane pair across carriers, applies the volumetric minimum and fuel surcharge, and flags the cheapest quote', async () => {
    const expensive = makeLane();
    const cheaper = makeLane({
      id: 'lane-2',
      carrier_name: 'Blue Dart Logistics',
      carrier_code: 'BDL',
      rate: 5,
      transit_days: 1,
      service_level: 'express',
    });
    const laneRepo = makeRepo([expensive, cheaper]);

    const service = new FreightService(
      laneRepo as any,
      makeRepo() as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
      makeWebhooks() as any,
    );

    const result = await service.quoteFreight('org-1', {
      origin: 'Chennai Port',
      destination: 'Bengaluru',
      actual_weight_kg: 1000,
      length_cm: 120,
      width_cm: 100,
      height_cm: 100,
      pieces: 5,
      declared_value: 100000,
    });

    // Volumetric weight 240 kg per piece x 5 pieces beats the 1000 kg actual.
    expect(result.summary.volumetric_weight_kg).toBe(1200);
    expect(result.summary.chargeable_weight_kg).toBe(1200);
    expect(result.quotes).toHaveLength(2);
    expect(result.quotes[0].carrier_name).toBe('Blue Dart Logistics');
    expect(result.quotes[0].is_recommended).toBe(true);
    expect(result.quotes[1].is_recommended).toBe(false);

    // 1200 kg x 5 = 6000 freight, +10% fuel, +0.2% risk on 100000, +18% GST.
    expect(result.quotes[0].freight_cost).toBe(6000);
    expect(result.quotes[0].fuel_surcharge).toBe(600);
    expect(result.quotes[0].risk_surcharge).toBe(200);
    expect(result.quotes[0].tax_amount).toBe(1224);
    expect(result.quotes[0].total_cost).toBe(8024);
    expect(result.summary.rate_source).toBe('direct');
  });

  it('falls back to the reverse lane when the exact pair has no rate card', async () => {
    const laneRepo = makeRepo([makeLane()]);
    const service = new FreightService(
      laneRepo as any,
      makeRepo() as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
    );

    const result = await service.quoteFreight('org-1', {
      origin: 'Bengaluru',
      destination: 'Chennai',
      actual_weight_kg: 100,
    });

    expect(result.summary.rate_source).toBe('reverse_lane');
    expect(result.quotes).toHaveLength(1);
    // Per-kg 100 kg x 6 = 600, but the 1500 minimum charge floors the freight.
    expect(result.quotes[0].freight_cost).toBe(1500);
  });

  it('creates a booking from an inline payload inside a transaction, audits it and emits freight.booking_created', async () => {
    const lane = makeLane();
    const laneRepo = makeRepo([lane]);
    const bookingRepo = makeRepo();
    const manager = { getRepository: jest.fn(() => bookingRepo) };
    const dataSource = {
      transaction: jest.fn(async (cb: any) => cb(manager)),
      getRepository: jest.fn(() => ({ findOne: jest.fn().mockResolvedValue({ id: 'ship-1' }) })),
    } as unknown as DataSource;
    const audit = makeAudit();
    const webhooks = makeWebhooks();

    const service = new FreightService(
      laneRepo as any,
      bookingRepo as any,
      makeRepo() as any,
      dataSource,
      audit as any,
      webhooks as any,
    );

    const booking = await service.createBooking(actor, {
      origin: 'Chennai',
      destination: 'Bengaluru',
      actual_weight_kg: 1000,
      pieces: 1,
      declared_value: 0,
      shipment_id: '22222222-2222-4222-8222-222222222222',
    });

    expect(booking.status).toBe('booked');
    expect(booking.booking_number).toMatch(/^FRT-\d{8}-\d{4}$/);
    // 1000 kg x 6 per kg = 6000 freight, +10% fuel = 600, +18% GST on 6600 = 1188.
    expect(booking.freight_cost).toBe(6000);
    expect(booking.fuel_surcharge).toBe(600);
    expect(booking.tax_amount).toBe(1188);
    expect(booking.total_cost).toBe(7788);
    // Expected delivery = booking date + the 2-day lane transit time.
    const expectedDelivery = new Date();
    expectedDelivery.setUTCDate(expectedDelivery.getUTCDate() + 2);
    expect(booking.expected_delivery).toBe(expectedDelivery.toISOString().slice(0, 10));
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'freight.booking_created' }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'freight.booking_created',
      expect.objectContaining({ carrier_name: 'Sathya Roadlines' }),
    );
  });

  it('rejects a lane rate card whose rate is not positive', async () => {
    const service = new FreightService(
      makeRepo() as any,
      makeRepo() as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
    );

    await expect(
      service.createLane(actor, {
        origin: 'Chennai',
        destination: 'Bengaluru',
        carrier_name: 'Sathya Roadlines',
        rate: 0,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a fuel surcharge above 100% on a lane update', async () => {
    const laneRepo = makeRepo([makeLane()]);
    laneRepo.findOne.mockResolvedValue(makeLane());
    const service = new FreightService(
      laneRepo as any,
      makeRepo() as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
    );

    await expect(
      service.updateLane(actor, 'lane-1', { fuel_surcharge_pct: 120 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks an out-of-order booking status transition and reopening a cancelled booking', async () => {
    const bookingRepo = makeRepo();
    bookingRepo.findOne.mockResolvedValue({
      id: 'booking-1',
      organization_id: 'org-1',
      booking_number: 'FRT-20261129-1234',
      status: 'quote',
      version: 1,
    });
    const webhooks = makeWebhooks();
    const service = new FreightService(
      makeRepo() as any,
      bookingRepo as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
      webhooks as any,
    );

    await expect(
      service.updateBookingStatus(actor, 'booking-1', { status: 'delivered' }),
    ).rejects.toThrow(ConflictException);

    bookingRepo.findOne.mockResolvedValue({
      id: 'booking-1',
      organization_id: 'org-1',
      booking_number: 'FRT-20261129-1234',
      status: 'cancelled',
      version: 1,
    });
    await expect(
      service.updateBookingStatus(actor, 'booking-1', { status: 'booked' }),
    ).rejects.toThrow(ConflictException);
  });

  it('advances a booking along the lifecycle and emits freight.booking_status_changed', async () => {
    const bookingRepo = makeRepo();
    bookingRepo.findOne.mockResolvedValue({
      id: 'booking-1',
      organization_id: 'org-1',
      booking_number: 'FRT-20261129-1234',
      status: 'booked',
      lr_number: null,
      vehicle_number: null,
      delivered_at: null,
      version: 1,
    });
    const audit = makeAudit();
    const webhooks = makeWebhooks();
    const service = new FreightService(
      makeRepo() as any,
      bookingRepo as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      audit as any,
      webhooks as any,
    );

    const updated = await service.updateBookingStatus(actor, 'booking-1', {
      status: 'in_transit',
      lr_number: 'LR-8891',
      vehicle_number: 'TN 09 AB 1234',
    });

    expect(updated.status).toBe('in_transit');
    expect(updated.lr_number).toBe('LR-8891');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'freight.booking_status_changed',
      expect.objectContaining({ status: 'in_transit' }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'freight.booking_status_changed',
        metadata: expect.objectContaining({ from: 'booked', to: 'in_transit' }),
      }),
    );
  });

  it('marks an invoice matched within tolerance and variance beyond it, then refuses to settle an unreconciled invoice', async () => {
    const invoiceRepo = makeRepo();
    invoiceRepo.findOne.mockResolvedValue({
      id: 'invoice-1',
      organization_id: 'org-1',
      invoice_number: 'FIV-20261129-1234',
      booking_id: 'booking-1',
      carrier_name: 'Sathya Roadlines',
      status: 'unreconciled',
      invoiced_amount: 7080,
      variance: 7080,
      version: 1,
    });
    const webhooks = makeWebhooks();
    const service = new FreightService(
      makeRepo() as any,
      makeRepo() as any,
      invoiceRepo as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
      webhooks as any,
    );

    const matched = await service.reconcileFreightInvoice(actor, 'invoice-1', {
      invoiced_amount: 7080,
      reconciled_amount: 7079.5,
    });
    expect(matched.status).toBe('matched');
    expect(matched.variance).toBe(0.5);

    const variance = await service.reconcileFreightInvoice(actor, 'invoice-1', {
      invoiced_amount: 7600,
      reconciled_amount: 7080,
    });
    expect(variance.status).toBe('variance');
    expect(variance.variance).toBe(520);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'freight.invoice_reconciled',
      expect.objectContaining({ variance: 520, status: 'variance' }),
    );

    invoiceRepo.findOne.mockResolvedValue({
      ...variance,
      status: 'unreconciled',
    });
    await expect(service.settleFreightInvoice(actor, 'invoice-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('settles a reconciled invoice', async () => {
    const invoiceRepo = makeRepo();
    invoiceRepo.findOne.mockResolvedValue({
      id: 'invoice-1',
      organization_id: 'org-1',
      invoice_number: 'FIV-20261129-1234',
      status: 'matched',
      variance: 0,
      version: 1,
    });
    const audit = makeAudit();
    const service = new FreightService(
      makeRepo() as any,
      makeRepo() as any,
      invoiceRepo as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      audit as any,
    );

    const settled = await service.settleFreightInvoice(actor, 'invoice-1');
    expect(settled.status).toBe('settled');
    expect(settled.settled_at).toBeInstanceOf(Date);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'freight.invoice_settle' }),
    );
  });

  it('builds a zero-filled monthly spend series and carrier breakdown', async () => {
    const bookingRepo = makeRepo([
      {
        id: 'booking-1',
        organization_id: 'org-1',
        carrier_name: 'Sathya Roadlines',
        mode: 'road',
        total_cost: 7080,
        status: 'booked',
        created_at: new Date(),
      },
      {
        id: 'booking-2',
        organization_id: 'org-1',
        carrier_name: 'Blue Dart Logistics',
        mode: 'road',
        total_cost: null,
        status: 'cancelled',
        created_at: new Date(),
      },
    ]);
    const service = new FreightService(
      makeRepo() as any,
      bookingRepo as any,
      makeRepo() as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
    );

    const report = await service.getSpendReport('org-1', { months: 3 });
    expect(report.monthly_series).toHaveLength(3);
    expect(report.monthly_series.every((bucket: any) => typeof bucket.spend === 'number')).toBe(
      true,
    );
    expect(report.total_freight_spend).toBe(7080);
    expect(report.carrier_breakdown[0].carrier_name).toBe('Sathya Roadlines');
    expect(report.cancelled_bookings).toBe(1);
  });

  it('summarises spend by mode, period movement and open invoice variance', async () => {
    const now = new Date();
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
    const laneRepo = makeRepo([makeLane()]);
    const bookingRepo = makeRepo([
      {
        id: 'booking-1',
        organization_id: 'org-1',
        mode: 'road',
        carrier_name: 'Sathya Roadlines',
        total_cost: 1000,
        status: 'delivered',
        created_at: now,
        booking_date: '2026-11-01',
        delivered_at: new Date('2026-11-03T00:00:00.000Z'),
      },
      {
        id: 'booking-2',
        organization_id: 'org-1',
        mode: 'air',
        carrier_name: 'Blue Dart Logistics',
        total_cost: 500,
        status: 'delivered',
        created_at: lastMonth,
        booking_date: '2026-10-01',
        delivered_at: new Date('2026-10-02T00:00:00.000Z'),
      },
    ]);
    const invoiceRepo = makeRepo([
      {
        id: 'invoice-1',
        organization_id: 'org-1',
        status: 'variance',
        variance: 250,
      },
    ]);

    const service = new FreightService(
      laneRepo as any,
      bookingRepo as any,
      invoiceRepo as any,
      { transaction: jest.fn(), getRepository: jest.fn() } as unknown as DataSource,
      makeAudit() as any,
    );

    const summary = await service.getSummary('org-1');
    expect(summary.total_bookings).toBe(2);
    expect(summary.total_freight_spend).toBe(1500);
    expect(summary.spend_by_mode.map((row: any) => row.mode).sort()).toEqual(['air', 'road']);
    expect(summary.current_period.spend).toBe(1000);
    expect(summary.previous_period.spend).toBe(500);
    expect(summary.period_change_pct).toBe(100);
    expect(summary.avg_transit_days).toBe(1.5);
    expect(summary.open_invoice_variance).toEqual({ count: 1, value: 250 });
    expect(summary.cheapest_carrier.carrier_name).toBe('Blue Dart Logistics');
    expect(summary.highest_carrier.carrier_name).toBe('Sathya Roadlines');
  });
});