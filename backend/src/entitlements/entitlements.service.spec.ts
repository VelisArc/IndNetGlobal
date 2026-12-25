import { ForbiddenException } from '@nestjs/common';
import { EntitlementsService } from './entitlements.service';
import { PLATFORM_ORGANIZATION_ID } from '../admin/platform-team.constants';

function makeService(options: {
  plan?: string;
  status?: string;
  end_date?: string | null;
  products?: number;
  users?: number;
  invites?: number;
  storageMb?: number;
  limits?: Record<string, number>;
}) {
  const sub =
    options.plan && options.plan !== 'free'
      ? {
          plan: options.plan,
          status: options.status || 'active',
          end_date: options.end_date ?? null,
          limits: options.limits ?? null,
        }
      : null;
  const subRepo = { findOne: jest.fn().mockResolvedValue(sub) };
  const productRepo = {
    count: jest.fn().mockResolvedValue(options.products ?? 0),
  };
  const userRepo = { count: jest.fn().mockResolvedValue(options.users ?? 1) };
  const invitationRepo = {
    count: jest.fn().mockResolvedValue(options.invites ?? 0),
  };
  const documentRepo = {
    manager: {
      connection: { options: { type: 'sqlite' } },
      query: async () => [{ documents_mb: String(options.storageMb ?? 0), images_bytes: '0' }],
    },
    createQueryBuilder: () => ({
      select: () => ({
        where: () => ({
          andWhere: () => ({
            getRawOne: async () => ({
              used: String(options.storageMb ?? 0),
            }),
          }),
        }),
      }),
    }),
  };
  const productImageRepo = {
    createQueryBuilder: () => ({
      innerJoin: () => ({
        select: () => ({
          where: () => ({
            andWhere: () => ({
              andWhere: () => ({
                getRawOne: async () => ({ bytes: '0' }),
              }),
            }),
          }),
        }),
      }),
    }),
  };
  return new EntitlementsService(
    subRepo as any,
    productRepo as any,
    userRepo as any,
    documentRepo as any,
    productImageRepo as any,
    invitationRepo as any,
  );
}

describe('EntitlementsService', () => {
  it('blocks the 11th live product on the free plan', async () => {
    const service = makeService({ products: 10 });
    await expect(service.assertCanAddProduct('org')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const allowed = makeService({ products: 9 });
    await expect(allowed.assertCanAddProduct('org')).resolves.toBeUndefined();
  });

  it('treats an expired paid plan as free', async () => {
    const service = makeService({
      plan: 'premium',
      end_date: '2020-01-01',
      products: 10,
    });
    await expect(service.assertCanAddProduct('org')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('lets an active paid plan exceed the free product limit', async () => {
    const service = makeService({ plan: 'premium', products: 60 });
    await expect(service.assertCanAddProduct('org')).resolves.toBeUndefined();
    expect(await service.getPlan('org')).toBe('premium');
  });

  it('counts pending invitations against the free team seat', async () => {
    const service = makeService({ users: 1, invites: 0 });
    await expect(service.assertCanInvite('org')).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    const enterprise = makeService({ plan: 'enterprise', users: 20 });
    await expect(enterprise.assertCanInvite('org')).resolves.toBeUndefined();
  });

  it('never limits the internal platform tenant', async () => {
    const service = makeService({ users: 30 });
    await expect(service.getPlan(PLATFORM_ORGANIZATION_ID)).resolves.toBe(
      'enterprise',
    );
    await expect(
      service.assertCanAddTeamMember(PLATFORM_ORGANIZATION_ID),
    ).resolves.toBeUndefined();
  });

  it('rejects uploads past the storage allowance but ignores removals', async () => {
    const service = makeService({ storageMb: 99 });
    await expect(
      service.assertStorageAvailable('org', 2),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.assertStorageAvailable('org', 0.5),
    ).resolves.toBeUndefined();
    await expect(
      service.assertStorageAvailable('org', 0),
    ).resolves.toBeUndefined();
  });

  it('honours the limits stored on a platform-defined custom plan', async () => {
    const limits = {
      max_products: 25,
      max_inquiries: 50,
      max_team_members: 3,
      max_storage_mb: 2000,
    };
    const within = makeService({ plan: 'gold', limits, products: 20 });
    await expect(within.assertCanAddProduct('org')).resolves.toBeUndefined();
    await expect(within.getPlan('org')).resolves.toBe('gold');

    const full = makeService({ plan: 'gold', limits, products: 25 });
    await expect(full.assertCanAddProduct('org')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('falls back to free when a custom plan has lapsed', async () => {
    const service = makeService({
      plan: 'gold',
      end_date: '2020-01-01',
      limits: { max_products: 25 },
      products: 10,
    });
    await expect(service.getPlan('org')).resolves.toBe('free');
    await expect(service.assertCanAddProduct('org')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
