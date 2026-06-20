import { SubscriptionService } from './subscription.service';
import {
  FOUNDING_PRO_TRIAL_EMAIL,
  FOUNDING_PRO_TRIAL_SOURCE,
  PLAN_FEATURES,
  PLAN_LIMITS,
} from './subscription.constants';
import { Subscription } from './entities/subscription.entity';

const createRepo = <T>(entity?: T) => ({
  findOne: jest.fn().mockResolvedValue(entity),
  create: jest.fn((value) => value),
  save: jest.fn(async (value) => value),
});

const createService = (subscription?: Partial<Subscription>) => {
  const subRepo = createRepo(subscription as Subscription);
  const service = new SubscriptionService(
    subRepo as any,
    createRepo() as any,
    createRepo() as any,
    createRepo() as any,
    createRepo() as any,
    createRepo() as any,
    { log: jest.fn() } as any,
    {} as any,
    {} as any,
  );

  return { service, subRepo };
};

describe('SubscriptionService entitlements', () => {
  it('keeps the allowlisted founding Pro trial active with 1Cr request quota', async () => {
    const { service, subRepo } = createService({
      organization_id: 'org-1',
      plan: 'premium',
      status: 'trial',
      start_date: '2099-01-01',
      end_date: '2099-01-31',
      features: [],
      limits: {} as any,
      billing: {
        plan_id: 'premium',
        amount: 0,
        currency: 'INR',
        interval: 'monthly',
        next_billing_date: '2099-01-31',
        trial_end: '2099-01-31',
        trial_grant: {
          source: FOUNDING_PRO_TRIAL_SOURCE,
          email: FOUNDING_PRO_TRIAL_EMAIL,
          granted_at: '2099-01-01T00:00:00.000Z',
          duration_days: 30,
          request_limit_per_month: PLAN_LIMITS.premium.max_requests_per_month,
        },
      },
    });

    const subscription = await service.getSubscription('org-1');

    expect(subscription.plan).toBe('premium');
    expect(subscription.status).toBe('trial');
    expect(subscription.limits.max_requests_per_month).toBe(10_000_000);
    expect(subRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        plan: 'premium',
        status: 'trial',
        limits: expect.objectContaining({
          max_requests_per_month: 10_000_000,
        }),
      }),
    );
  });

  it('downgrades an expired founding Pro trial back to free', async () => {
    const { service, subRepo } = createService({
      organization_id: 'org-1',
      plan: 'premium',
      status: 'trial',
      start_date: '2000-01-01',
      end_date: '2000-01-31',
      features: PLAN_FEATURES.premium,
      limits: PLAN_LIMITS.premium,
      billing: {
        plan_id: 'premium',
        amount: 0,
        currency: 'INR',
        interval: 'monthly',
        next_billing_date: '2000-01-31',
        trial_end: '2000-01-31',
        trial_grant: {
          source: FOUNDING_PRO_TRIAL_SOURCE,
          email: FOUNDING_PRO_TRIAL_EMAIL,
          granted_at: '2000-01-01T00:00:00.000Z',
          duration_days: 30,
          request_limit_per_month: PLAN_LIMITS.premium.max_requests_per_month,
        },
      },
    });

    const subscription = await service.getSubscription('org-1');

    expect(subscription.plan).toBe('free');
    expect(subscription.status).toBe('active');
    expect(subscription.end_date).toBeNull();
    expect(subRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ plan: 'free', status: 'active' }),
    );
  });

  it('does not keep a paid plan without a captured payment or allowed trial', async () => {
    const { service } = createService({
      organization_id: 'org-1',
      plan: 'premium',
      status: 'active',
      start_date: '2099-01-01',
      end_date: '2099-01-31',
      features: [],
      limits: {} as any,
      billing: {
        plan_id: 'premium',
        amount: 0,
        currency: 'INR',
        interval: 'monthly',
        next_billing_date: '2099-01-31',
      },
    });

    const subscription = await service.getSubscription('org-1');

    expect(subscription.plan).toBe('free');
    expect(subscription.status).toBe('active');
  });
});
