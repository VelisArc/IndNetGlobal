import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Customer360Profile,
  CustomerInteraction,
  CustomerHealthScore,
  CustomerSegment,
  CustomerStatus,
  CustomerTier,
  InteractionType,
  InteractionDirection,
  HealthStatus,
} from '../entities';
import {
  CreateCustomer360ProfileDto,
  UpdateCustomer360ProfileDto,
  Customer360ProfileResponseDto,
  ListCustomer360ProfilesDto,
  CreateCustomerInteractionDto,
  CustomerInteractionResponseDto,
  CustomerHealthScoreResponseDto,
  CalculateHealthScoreDto,
  CustomerSegmentDto,
  CreateCustomerSegmentDto,
  Customer360StatsDto,
} from '../dto';

@Injectable()
export class Customer360Service {
  private readonly logger = new Logger(Customer360Service.name);

  constructor(
    @InjectRepository(Customer360Profile)
    private readonly profileRepository: Repository<Customer360Profile>,
    @InjectRepository(CustomerInteraction)
    private readonly interactionRepository: Repository<CustomerInteraction>,
    @InjectRepository(CustomerHealthScore)
    private readonly healthScoreRepository: Repository<CustomerHealthScore>,
    @InjectRepository(CustomerSegment)
    private readonly segmentRepository: Repository<CustomerSegment>,
  ) {}

  async createProfile(
    organizationId: string,
    createDto: CreateCustomer360ProfileDto,
    userId: string,
  ): Promise<Customer360Profile> {
    const customerId = `CUST-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const profile = this.profileRepository.create({
        ...createDto,
        organizationId,
        customerId,
        createdById: userId,
        status: createDto.status || CustomerStatus.ACTIVE,
        tier: createDto.tier || CustomerTier.BRONZE,
        lifetimeValue: createDto.lifetimeValue || 0,
        totalOrders: createDto.totalOrders || 0,
        totalInteractions: 0,
        openSupportTickets: 0,
        healthScore: 0,
        healthStatus: HealthStatus.UNKNOWN,
      });
      return await this.profileRepository.save(profile);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create customer profile: ${error.message}`,
      );
    }
  }

  async findProfiles(
    organizationId: string,
    filters: ListCustomer360ProfilesDto,
  ): Promise<{ data: Customer360Profile[]; total: number }> {
    const query = this.profileRepository
      .createQueryBuilder('profile')
      .where('profile.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('profile.status = :status', { status: filters.status });
    }
    if (filters.tier) {
      query.andWhere('profile.tier = :tier', { tier: filters.tier });
    }
    if (filters.healthStatus) {
      query.andWhere('profile.healthStatus = :healthStatus', {
        healthStatus: filters.healthStatus,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(profile.firstName ILIKE :search OR profile.lastName ILIKE :search OR profile.email ILIKE :search OR profile.company ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('profile.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findProfileById(
    organizationId: string,
    profileId: string,
  ): Promise<Customer360Profile> {
    const profile = await this.profileRepository.findOne({
      where: { id: profileId, organizationId },
      relations: ['interactions', 'healthScores'],
    });

    if (!profile) {
      throw new NotFoundException(`Customer profile not found: ${profileId}`);
    }
    return profile;
  }

  async findProfileByCustomerId(
    organizationId: string,
    customerId: string,
  ): Promise<Customer360Profile> {
    const profile = await this.profileRepository.findOne({
      where: { customerId, organizationId },
      relations: ['interactions', 'healthScores'],
    });

    if (!profile) {
      throw new NotFoundException(
        `Customer profile not found with customerId: ${customerId}`,
      );
    }
    return profile;
  }

  async updateProfile(
    organizationId: string,
    profileId: string,
    updateDto: UpdateCustomer360ProfileDto,
    userId: string,
  ): Promise<Customer360Profile> {
    const profile = await this.findProfileById(organizationId, profileId);
    Object.assign(profile, updateDto, { updatedById: userId });
    return await this.profileRepository.save(profile);
  }

  async deleteProfile(organizationId: string, profileId: string): Promise<void> {
    const profile = await this.findProfileById(organizationId, profileId);
    await this.profileRepository.remove(profile);
  }

  async createInteraction(
    organizationId: string,
    customerId: string,
    createDto: CreateCustomerInteractionDto,
  ): Promise<CustomerInteraction> {
    const profile = await this.findProfileByCustomerId(organizationId, customerId);

    const interactionId = `INT-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const interaction = this.interactionRepository.create({
        ...createDto,
        organizationId,
        customerId: profile.id,
        interactionId,
      });
      const saved = await this.interactionRepository.save(interaction);

      profile.totalInteractions += 1;
      profile.lastInteractionDate = new Date();
      if (createDto.outcome) {
        profile.openSupportTickets =
          createDto.outcome === 'open'
            ? profile.openSupportTickets + 1
            : Math.max(0, profile.openSupportTickets - 1);
      }
      await this.profileRepository.save(profile);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create customer interaction: ${error.message}`,
      );
    }
  }

  async findInteractions(
    organizationId: string,
    customerId: string,
  ): Promise<CustomerInteraction[]> {
    const profile = await this.findProfileByCustomerId(organizationId, customerId);
    return this.interactionRepository.find({
      where: { organizationId, customerId: profile.id },
      order: { createdAt: 'DESC' },
    });
  }

  async calculateHealthScore(
    organizationId: string,
    calculateDto: CalculateHealthScoreDto,
  ): Promise<CustomerHealthScore> {
    const profile = await this.findProfileByCustomerId(
      organizationId,
      calculateDto.customerId,
    );

    const scoreId = `HEALTH-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    let score = 50;
    const factors: Record<string, any> = {};

    if (profile.totalOrders > 0) {
      score += 20;
      factors.orderHistory = 'positive';
    } else {
      factors.orderHistory = 'no_orders';
    }

    if (profile.lastOrderDate) {
      const daysSinceLastOrder =
        (Date.now() - profile.lastOrderDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceLastOrder < 30) {
        score += 20;
        factors.recency = 'recent';
      } else if (daysSinceLastOrder < 90) {
        score += 10;
        factors.recency = 'moderate';
      } else {
        score -= 10;
        factors.recency = 'stale';
      }
    }

    if (profile.totalInteractions > 0) {
      score += 10;
      factors.engagement = 'engaged';
    }

    if (profile.status === CustomerStatus.ACTIVE) {
      score += 10;
    } else if (profile.status === CustomerStatus.CHURNED) {
      score -= 30;
    }

    score = Math.max(0, Math.min(100, score));

    let healthStatus: HealthStatus = HealthStatus.UNKNOWN;
    if (score >= 80) healthStatus = HealthStatus.HEALTHY;
    else if (score >= 50) healthStatus = HealthStatus.AT_RISK;
    else healthStatus = HealthStatus.CRITICAL;

    const trend = score > 60 ? 'improving' : score < 40 ? 'declining' : 'stable';
    const recommendations = this.generateRecommendations(score, profile);

    try {
      const healthScore = this.healthScoreRepository.create({
        organizationId,
        customerId: profile.id,
        scoreId,
        score,
        healthStatus,
        factors,
        trend,
        recommendations,
      });
      const saved = await this.healthScoreRepository.save(healthScore);

      profile.healthScore = score;
      profile.healthStatus = healthStatus;
      await this.profileRepository.save(profile);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to calculate health score: ${error.message}`,
      );
    }
  }

  async findHealthScores(
    organizationId: string,
    customerId: string,
  ): Promise<CustomerHealthScore[]> {
    const profile = await this.findProfileByCustomerId(organizationId, customerId);
    return this.healthScoreRepository.find({
      where: { organizationId, customerId: profile.id },
      order: { calculatedAt: 'DESC' },
    });
  }

  async createSegment(
    organizationId: string,
    createDto: CreateCustomerSegmentDto,
    userId: string,
  ): Promise<CustomerSegment> {
    const segmentId = `SEG-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const segment = this.segmentRepository.create({
        ...createDto,
        organizationId,
        segmentId,
        customerCount: 0,
        isDynamic: createDto.isDynamic ?? false,
      });
      return await this.segmentRepository.save(segment);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create customer segment: ${error.message}`,
      );
    }
  }

  async findSegments(organizationId: string): Promise<CustomerSegment[]> {
    return this.segmentRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getStats(organizationId: string): Promise<Customer360StatsDto> {
    const profiles = await this.profileRepository.find({
      where: { organizationId },
    });

    const totalCustomers = profiles.length;
    const activeCustomers = profiles.filter(
      (p) => p.status === CustomerStatus.ACTIVE,
    ).length;
    const inactiveCustomers = profiles.filter(
      (p) => p.status === CustomerStatus.INACTIVE,
    ).length;
    const prospectCustomers = profiles.filter(
      (p) => p.status === CustomerStatus.PROSPECT,
    ).length;
    const churnedCustomers = profiles.filter(
      (p) => p.status === CustomerStatus.CHURNED,
    ).length;
    const blockedCustomers = profiles.filter(
      (p) => p.status === CustomerStatus.BLOCKED,
    ).length;

    const platinumCustomers = profiles.filter(
      (p) => p.tier === CustomerTier.PLATINUM,
    ).length;
    const goldCustomers = profiles.filter(
      (p) => p.tier === CustomerTier.GOLD,
    ).length;
    const silverCustomers = profiles.filter(
      (p) => p.tier === CustomerTier.SILVER,
    ).length;
    const bronzeCustomers = profiles.filter(
      (p) => p.tier === CustomerTier.BRONZE,
    ).length;

    const totalInteractions = profiles.reduce(
      (sum, p) => sum + p.totalInteractions,
      0,
    );
    const openSupportTickets = profiles.reduce(
      (sum, p) => sum + p.openSupportTickets,
      0,
    );

    const averageHealthScore =
      totalCustomers > 0
        ? profiles.reduce((sum, p) => sum + Number(p.healthScore), 0) /
          totalCustomers
        : 0;

    const healthyCustomers = profiles.filter(
      (p) => p.healthStatus === HealthStatus.HEALTHY,
    ).length;
    const atRiskCustomers = profiles.filter(
      (p) => p.healthStatus === HealthStatus.AT_RISK,
    ).length;
    const criticalCustomers = profiles.filter(
      (p) => p.healthStatus === HealthStatus.CRITICAL,
    ).length;

    const totalLifetimeValue = profiles.reduce(
      (sum, p) => sum + Number(p.lifetimeValue),
      0,
    );

    const customersByStatus: Record<CustomerStatus, number> = {
      [CustomerStatus.ACTIVE]: activeCustomers,
      [CustomerStatus.INACTIVE]: inactiveCustomers,
      [CustomerStatus.PROSPECT]: prospectCustomers,
      [CustomerStatus.CHURNED]: churnedCustomers,
      [CustomerStatus.BLOCKED]: blockedCustomers,
    };

    const customersByTier: Record<CustomerTier, number> = {
      [CustomerTier.PLATINUM]: platinumCustomers,
      [CustomerTier.GOLD]: goldCustomers,
      [CustomerTier.SILVER]: silverCustomers,
      [CustomerTier.BRONZE]: bronzeCustomers,
    };

    const customersByHealth: Record<HealthStatus, number> = {
      [HealthStatus.HEALTHY]: healthyCustomers,
      [HealthStatus.AT_RISK]: atRiskCustomers,
      [HealthStatus.CRITICAL]: criticalCustomers,
      [HealthStatus.UNKNOWN]: 0,
    };

    const recentCustomers = profiles
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((p) => this.toResponseDto(p));

    return {
      totalCustomers,
      activeCustomers,
      inactiveCustomers,
      prospectCustomers,
      churnedCustomers,
      blockedCustomers,
      platinumCustomers,
      goldCustomers,
      silverCustomers,
      bronzeCustomers,
      totalInteractions,
      openSupportTickets,
      averageHealthScore: Math.round(averageHealthScore * 100) / 100,
      healthyCustomers,
      atRiskCustomers,
      criticalCustomers,
      totalLifetimeValue,
      customersByStatus,
      customersByTier,
      customersByHealth,
      recentCustomers,
    };
  }

  private generateRecommendations(
    score: number,
    profile: Customer360Profile,
  ): string {
    const recs: string[] = [];
    if (score < 40) recs.push('Immediate outreach required');
    if (profile.openSupportTickets > 0)
      recs.push('Resolve open support tickets');
    if (!profile.lastOrderDate) recs.push('Conduct onboarding call');
    if (profile.totalInteractions === 0)
      recs.push('Schedule introduction meeting');
    return recs.join('; ');
  }

  private toResponseDto(
    profile: Customer360Profile,
  ): Customer360ProfileResponseDto {
    return {
      id: profile.id,
      organizationId: profile.organizationId,
      customerId: profile.customerId,
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      phone: profile.phone,
      company: profile.company,
      jobTitle: profile.jobTitle,
      status: profile.status,
      tier: profile.tier,
      lifetimeValue: Number(profile.lifetimeValue),
      totalOrders: Number(profile.totalOrders),
      totalInteractions: profile.totalInteractions,
      openSupportTickets: profile.openSupportTickets,
      healthScore: Number(profile.healthScore),
      healthStatus: profile.healthStatus,
      lastOrderDate: profile.lastOrderDate,
      lastInteractionDate: profile.lastInteractionDate,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }
}
