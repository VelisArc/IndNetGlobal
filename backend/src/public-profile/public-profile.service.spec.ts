import { ForbiddenException } from '@nestjs/common';
import { PublicProfileService } from './public-profile.service';

describe('PublicProfileService review eligibility', () => {
  let service: PublicProfileService;
  let profileRepo: any;
  let reviewRepo: any;
  let orderRepo: any;
  let quoteRepo: any;
  let orgRepo: any;
  let userRepo: any;
  let auditService: any;

  const quoteBuilder = (result: any) => ({
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(result),
  });

  beforeEach(() => {
    profileRepo = { findOne: jest.fn() };
    reviewRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    orderRepo = { findOne: jest.fn() };
    quoteRepo = { createQueryBuilder: jest.fn() };
    orgRepo = { findOne: jest.fn() };
    userRepo = { findOne: jest.fn() };
    auditService = { log: jest.fn() };

    service = new PublicProfileService(
      profileRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      reviewRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      orgRepo,
      userRepo,
      {} as any,
      orderRepo,
      quoteRepo,
      auditService,
    );

    profileRepo.findOne.mockResolvedValue({
      id: 'profile-1',
      org_id: 'company-1',
    });
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      organization_id: 'reviewer-1',
    });
  });

  it('rejects a review when there is no completed trade', async () => {
    orderRepo.findOne.mockResolvedValue(null);
    quoteRepo.createQueryBuilder.mockReturnValue(quoteBuilder(null));

    await expect(
      service.submitReview(
        'company-1',
        { title: 'Great', comment: 'Good work', rating: 5 },
        'user-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(reviewRepo.save).not.toHaveBeenCalled();
  });

  it('accepts a delivered marketplace order and marks the review verified', async () => {
    orderRepo.findOne.mockResolvedValue({ id: 'order-1', status: 'delivered' });
    orgRepo.findOne.mockResolvedValue({
      id: 'reviewer-1',
      name: 'Buyer Industries',
      type: 'company',
    });

    await service.submitReview(
      'company-1',
      { title: 'Great', comment: 'Good work', rating: 5 },
      'user-1',
    );

    expect(reviewRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: 'profile-1',
        reviewer_id: 'user-1',
        reviewer_name: 'Buyer Industries',
        is_verified: true,
        is_approved: false,
      }),
    );
  });

  it('accepts an accepted procurement quote when no marketplace order exists', async () => {
    orderRepo.findOne.mockResolvedValue(null);
    quoteRepo.createQueryBuilder.mockReturnValue(
      quoteBuilder({ id: 'quote-1', status: 'accepted' }),
    );
    orgRepo.findOne.mockResolvedValue({
      id: 'reviewer-1',
      name: 'Buyer Industries',
      type: 'company',
    });

    await service.submitReview(
      'company-1',
      { title: 'Great', comment: 'Good work', rating: 4 },
      'user-1',
    );

    expect(reviewRepo.save).toHaveBeenCalled();
  });

  it('hides a personal reviewer behind a neutral verified label', async () => {
    orderRepo.findOne.mockResolvedValue({ id: 'order-1', status: 'delivered' });
    orgRepo.findOne.mockResolvedValue({
      id: 'reviewer-1',
      name: 'Private Person',
      type: 'personal',
    });

    await service.submitReview(
      'company-1',
      { title: 'Great', comment: 'Good work', rating: 5 },
      'user-1',
    );

    expect(reviewRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ reviewer_name: 'Verified buyer' }),
    );
  });
});

describe('PublicProfileService supplier discovery filters', () => {
  let service: PublicProfileService;
  let profileRepo: any;
  let qb: any;

  beforeEach(() => {
    qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      distinct: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(1),
      getMany: jest.fn().mockResolvedValue([
        {
          id: 'profile-1',
          company_name: 'Acme Industries',
          certifications: [],
          organization: { id: 'org-1', name: 'Acme', country: 'India' },
        },
      ]),
    };
    profileRepo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
    service = new PublicProfileService(
      profileRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
  });

  it('returns an empty page when there is neither a term nor a filter', async () => {
    const result = await service.searchSuppliers({ page: 1, limit: 20 });
    expect(result).toEqual({ suppliers: [], total: 0, totalPages: 0 });
    expect(profileRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('applies the category filter instead of silently ignoring it', async () => {
    const result = await service.searchSuppliers({
      category: 'cat-1',
      page: 1,
      limit: 20,
    });

    expect(qb.andWhere).toHaveBeenCalledWith('prod.category_id = :categoryId', {
      categoryId: 'cat-1',
    });
    expect(result.total).toBe(1);
    expect(result.suppliers[0].company_name).toBe('Acme Industries');
  });

  it('allows browsing by country without a search term', async () => {
    await service.searchSuppliers({ location: 'India', page: 1, limit: 20 });
    expect(profileRepo.createQueryBuilder).toHaveBeenCalled();
    expect(qb.andWhere).toHaveBeenCalled();
  });
});
