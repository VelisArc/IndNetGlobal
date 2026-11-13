import { ShipmentService } from './shipment.service';

describe('ShipmentService ordered status transitions', () => {
  let repo: any;
  let service: ShipmentService;

  const makeShipment = (over: Record<string, any> = {}) => ({
    id: 'sh_1',
    organization_id: 'org_1',
    status: 'in_transit',
    tracking_events: [],
    shipped_at: null as Date | null,
    actual_delivery: null as Date | null,
    ...over,
  });

  beforeEach(() => {
    repo = {
      findOne: jest.fn(),
      save: jest.fn(async (x: any) => x),
    };
    service = new ShipmentService(repo, {} as any, { log: jest.fn() } as any);
  });

  it('refuses to regress a delivered shipment to pending', async () => {
    repo.findOne.mockResolvedValue(makeShipment({ status: 'delivered' }));
    await expect(
      service.updateStatus('org_1', 'sh_1', 'pending', '', ''),
    ).rejects.toThrow(
      "Cannot transition shipment from 'delivered' to 'pending'",
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('refuses to revive a lost shipment', async () => {
    repo.findOne.mockResolvedValue(makeShipment({ status: 'lost' }));
    await expect(
      service.updateStatus('org_1', 'sh_1', 'in_transit', '', ''),
    ).rejects.toThrow('Cannot transition shipment');
  });

  it('allows the forward flow and keeps the first shipped_at', async () => {
    const firstPickup = new Date('2026-11-01T10:00:00Z');
    const shipment = makeShipment({
      status: 'picked_up',
      shipped_at: firstPickup,
    });
    repo.findOne.mockResolvedValue(shipment);

    await service.updateStatus('org_1', 'sh_1', 'in_transit', 'Hub', 'Arrived');

    expect(shipment.status).toBe('in_transit');
    expect(shipment.shipped_at).toEqual(firstPickup);
    expect(repo.save).toHaveBeenCalledWith(shipment);
  });

  it('allows a delivered shipment to be returned', async () => {
    const shipment = makeShipment({ status: 'delivered' });
    repo.findOne.mockResolvedValue(shipment);
    await service.updateStatus('org_1', 'sh_1', 'returned', '', 'Buyer return');
    expect(shipment.status).toBe('returned');
  });
});
