import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BlockchainToken,
  TokenTransfer,
  TokenStatus,
  TokenStandard,
} from '../entities';
import {
  CreateTokenDto,
  UpdateTokenDto,
  ListTokensDto,
  TokenResponseDto,
} from '../dto';

@Injectable()
export class BlockchainTokenizationService {
  private readonly logger = new Logger(BlockchainTokenizationService.name);

  constructor(
    @InjectRepository(BlockchainToken)
    private readonly tokenRepository: Repository<BlockchainToken>,
    @InjectRepository(TokenTransfer)
    private readonly transferRepository: Repository<TokenTransfer>,
  ) {}

  async createToken(
    dto: CreateTokenDto,
    organizationId: string,
    userId: string,
  ): Promise<TokenResponseDto> {
    const existing = await this.tokenRepository.findOne({
      where: {
        organization_id: organizationId,
        symbol: dto.symbol,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Token with symbol '${dto.symbol}' already exists`,
      );
    }

    const token = this.tokenRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? TokenStatus.DRAFT,
      token_standard: dto.token_standard,
      total_supply: dto.total_supply ?? 0,
      circulating_supply: 0,
      decimals: dto.decimals ?? 18,
      metadata: dto.metadata ?? {},
      roles: dto.roles ?? [],
      permissions: dto.permissions ?? {},
      tokenomics: dto.tokenomics ?? {},
      holder_count: 0,
      market_cap_usd: 0,
      price_usd: 0,
    });
    const saved = await this.tokenRepository.save(token);
    return this.toResponse(saved);
  }

  async listTokens(
    dto: ListTokensDto,
    organizationId: string,
  ): Promise<{ data: TokenResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.tokenRepository
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(t.name ILIKE :search OR t.symbol ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.token_type) {
      qb.andWhere('t.token_type = :type', { type: dto.token_type });
    }
    if (dto.status) {
      qb.andWhere('t.status = :status', { status: dto.status });
    }

    qb.orderBy('t.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getToken(
    id: string,
    organizationId: string,
  ): Promise<TokenResponseDto> {
    const token = await this.tokenRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!token) {
      throw new NotFoundException('Token not found');
    }
    return this.toResponse(token);
  }

  async updateToken(
    id: string,
    dto: UpdateTokenDto,
    organizationId: string,
  ): Promise<TokenResponseDto> {
    const token = await this.tokenRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!token) {
      throw new NotFoundException('Token not found');
    }
    Object.assign(token, dto);
    const saved = await this.tokenRepository.save(token);
    return this.toResponse(saved);
  }

  async deleteToken(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const token = await this.tokenRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!token) {
      throw new NotFoundException('Token not found');
    }
    await this.tokenRepository.remove(token);
  }

  async recordTransfer(
    organizationId: string,
    tokenId: string,
    fromAddress: string,
    toAddress: string,
    amount: number,
    transactionHash?: string,
    blockNumber?: string,
    transferType?: string,
    metadata?: any,
  ): Promise<any> {
    const token = await this.tokenRepository.findOne({
      where: { id: tokenId, organization_id: organizationId },
    });
    if (!token) {
      throw new NotFoundException('Token not found');
    }

    const transfer = this.transferRepository.create({
      organization_id: organizationId,
      token_id: tokenId,
      from_address: fromAddress,
      to_address: toAddress,
      amount,
      transaction_hash: transactionHash,
      block_number: blockNumber,
      transfer_type: transferType,
      metadata: metadata ?? {},
    });
    const saved = await this.transferRepository.save(transfer);

    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const tokens = await this.tokenRepository.find({
      where: { organization_id: organizationId },
    });
    const transfers = await this.transferRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_tokens: tokens.length,
      active_tokens: tokens.filter((t) => t.status === TokenStatus.ACTIVE).length,
      by_status: tokens.reduce((acc, t) => {
        acc[t.status] = (acc[t.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: tokens.reduce((acc, t) => {
        acc[t.token_type] = (acc[t.token_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_supply: tokens.reduce(
        (s, t) => s + Number(t.total_supply || 0),
        0,
      ),
      total_transfers: transfers.length,
      total_holders: tokens.reduce((s, t) => s + t.holder_count, 0),
      total_market_cap_usd: tokens.reduce(
        (s, t) => s + Number(t.market_cap_usd || 0),
        0,
      ),
    };
  }

  private toResponse(token: BlockchainToken): TokenResponseDto {
    return {
      id: token.id,
      organization_id: token.organization_id,
      created_by_id: token.created_by_id,
      name: token.name,
      symbol: token.symbol,
      description: token.description,
      token_type: token.token_type,
      status: token.status,
      token_standard: token.token_standard,
      blockchain_network: token.blockchain_network,
      contract_address: token.contract_address,
      transaction_hash: token.transaction_hash,
      total_supply: token.total_supply,
      circulating_supply: token.circulating_supply,
      decimals: token.decimals,
      metadata: token.metadata,
      roles: token.roles,
      permissions: token.permissions,
      tokenomics: token.tokenomics,
      audit_report_url: token.audit_report_url,
      holder_count: token.holder_count,
      market_cap_usd: token.market_cap_usd,
      price_usd: token.price_usd,
      deployed_at: token.deployed_at,
      created_at: token.created_at,
      updated_at: token.updated_at,
    };
  }
}
