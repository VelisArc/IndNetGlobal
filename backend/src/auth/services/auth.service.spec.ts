import { AuthService } from './auth.service';
import {
  FOUNDING_PRO_TRIAL_EMAIL,
  FOUNDING_PRO_TRIAL_SOURCE,
} from '../../subscription/subscription.constants';

const repo = () => ({
  findOne: jest.fn(),
  create: jest.fn((value) => value),
  save: jest.fn(async (value) => value),
});

const createService = () => {
  const subscriptionRepository = repo();
  const service = new AuthService(
    repo() as any,
    repo() as any,
    repo() as any,
    repo() as any,
    repo() as any,
    repo() as any,
    subscriptionRepository as any,
    {} as any,
    {} as any,
  );

  return { service, subscriptionRepository };
};

describe('AuthService founding Pro trial', () => {
  it('grants one-month premium trial only to the allowlisted Gmail', async () => {
    const { service, subscriptionRepository } = createService();
    subscriptionRepository.findOne.mockResolvedValue(null);

    await (service as any).grantFoundingProTrialIfEligible(
      FOUNDING_PRO_TRIAL_EMAIL,
      'org-1',
    );

    expect(subscriptionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: 'org-1',
        plan: 'premium',
        status: 'trial',
        limits: expect.objectContaining({
          max_requests_per_month: 10_000_000,
        }),
        billing: expect.objectContaining({
          amount: 0,
          trial_grant: expect.objectContaining({
            source: FOUNDING_PRO_TRIAL_SOURCE,
            email: FOUNDING_PRO_TRIAL_EMAIL,
            request_limit_per_month: 10_000_000,
          }),
        }),
      }),
    );
  });

  it('does not grant the trial to any other email', async () => {
    const { service, subscriptionRepository } = createService();

    await (service as any).grantFoundingProTrialIfEligible(
      'user@example.com',
      'org-1',
    );

    expect(subscriptionRepository.findOne).not.toHaveBeenCalled();
    expect(subscriptionRepository.save).not.toHaveBeenCalled();
  });

  it('does not renew an already-granted founding Pro trial', async () => {
    const { service, subscriptionRepository } = createService();
    subscriptionRepository.findOne.mockResolvedValue({
      organization_id: 'org-1',
      billing: {
        trial_grant: {
          source: FOUNDING_PRO_TRIAL_SOURCE,
          email: FOUNDING_PRO_TRIAL_EMAIL,
        },
      },
    });

    await (service as any).grantFoundingProTrialIfEligible(
      FOUNDING_PRO_TRIAL_EMAIL,
      'org-1',
    );

    expect(subscriptionRepository.save).not.toHaveBeenCalled();
  });
});
