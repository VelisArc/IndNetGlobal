import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TokenEntity, TokenStandard, TokenType, TokenStatus } from '../entities/token.entity';
import { SmartContractEntity, ContractType } from '../entities/smart-contract.entity';
import { SmartContractService } from './smart-contract.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface MintParams {
  contractId: string;
  toAddress: string;
  amount: string; // For ERC20/ERC1155
  tokenId?: string; // For ERC721/ERC1155
  metadata?: Record<string, any>;
  supplyChainData?: TokenEntity['supply_chain_data'];
}

interface TransferParams {
  tokenId: string;
  fromAddress: string;
  toAddress: string;
  amount?: string; // For ERC20/ERC1155
  reason?: string;
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    @InjectRepository(TokenEntity)
    private readonly tokenRepo: Repository<TokenEntity>,
    @InjectRepository(SmartContractEntity)
    private readonly contractRepo: Repository<SmartContractEntity>,
    private readonly smartContractService: SmartContractService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async mintToken(params: MintParams): Promise<TokenEntity> {
    const contract = await this.contractRepo.findOne({ where: { id: params.contractId } });
    if (!contract) throw new Error(`Contract ${params.contractId} not found`);

    // Call smart contract mint function
    const mintResult = await this.smartContractService.callContractMethod(
      params.contractId,
      'mint',
      [params.toAddress, params.amount || '1', params.tokenId || '0'],
      params.toAddress,
    );

    const token = this.tokenRepo.create({
      organization_id: '', // Would be passed from context
      contract_id: params.contractId,
      contract_address: contract.address,
      network: contract.network,
      standard: contract.type === ContractType.NFT ? TokenStandard.ERC721 : TokenStandard.ERC20,
      type: TokenType.UTILITY,
      name: contract.name,
      symbol: contract.symbol || 'TKN',
      token_id: params.tokenId,
      amount: params.amount || '1',
      decimals: 18,
      owner_address: params.toAddress,
      creator_address: params.toAddress,
      metadata: params.metadata,
      supply_chain_data: params.supplyChainData,
      status: TokenStatus.ACTIVE,
      minted_at: new Date(),
      mint_tx_hash: mintResult.txHash,
      transfer_history: [{
        from: '0x0000000000000000000000000000000000000000',
        to: params.toAddress,
        amount: params.amount || '1',
        tx_hash: mintResult.txHash,
        block_number: mintResult.blockNumber,
        timestamp: new Date(),
        reason: 'mint',
      }],
    });

    const saved = await this.tokenRepo.save(token);

    this.eventEmitter.emit('blockchain.token.minted', {
      tokenId: saved.id,
      contractAddress: contract.address,
      toAddress: params.toAddress,
      txHash: mintResult.txHash,
    });

    this.logger.log(`Token minted: ${saved.name} (${saved.symbol}) to ${params.toAddress}`);
    return saved;
  }

  async mintBatch(
    contractId: string,
    recipients: Array<{ address: string; amount: string; tokenId?: string; metadata?: Record<string, any> }>
  ): Promise<TokenEntity[]> {
    const tokens: TokenEntity[] = [];

    for (const recipient of recipients) {
      const token = await this.mintToken({
        contractId,
        toAddress: recipient.address,
        amount: recipient.amount,
        tokenId: recipient.tokenId,
        metadata: recipient.metadata,
      });
      tokens.push(token);
    }

    return tokens;
  }

  async transferToken(params: TransferParams): Promise<TokenEntity> {
    const token = await this.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    if (token.status !== TokenStatus.ACTIVE) {
      throw new Error(`Token ${params.tokenId} is not active`);
    }

    if (token.owner_address !== params.fromAddress) {
      throw new Error(`Token ${params.tokenId} not owned by ${params.fromAddress}`);
    }

    // Check access control
    if (token.access_control && !token.access_control.can_transfer) {
      throw new Error(`Transfers not allowed for this token`);
    }

    // Call smart contract transfer function
    const transferResult = await this.smartContractService.callContractMethod(
      token.contract_id!,
      token.standard === TokenStandard.ERC721 ? 'safeTransferFrom' : 'transfer',
      token.standard === TokenStandard.ERC721
        ? [params.fromAddress, params.toAddress, token.token_id]
        : [params.toAddress, params.amount || token.amount],
      params.fromAddress,
    );

    // Update token ownership
    token.owner_address = params.toAddress;
    token.transfer_history = [
      ...(token.transfer_history || []),
      {
        from: params.fromAddress,
        to: params.toAddress,
        amount: params.amount || token.amount,
        tx_hash: transferResult.txHash,
        block_number: transferResult.blockNumber,
        timestamp: new Date(),
        reason: params.reason,
      },
    ];

    const saved = await this.tokenRepo.save(token);

    this.eventEmitter.emit('blockchain.token.transferred', {
      tokenId: token.id,
      fromAddress: params.fromAddress,
      toAddress: params.toAddress,
      txHash: transferResult.txHash,
    });

    this.logger.log(`Token transferred: ${token.id} from ${params.fromAddress} to ${params.toAddress}`);
    return saved;
  }

  async burnToken(tokenId: string, fromAddress: string, amount?: string): Promise<TokenEntity> {
    const token = await this.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    if (token.owner_address !== fromAddress) {
      throw new Error(`Token ${tokenId} not owned by ${fromAddress}`);
    }

    if (token.access_control && !token.access_control.can_burn) {
      throw new Error(`Burning not allowed for this token`);
    }

    // Call smart contract burn function
    const burnResult = await this.smartContractService.callContractMethod(
      token.contract_id!,
      'burn',
      token.standard === TokenStandard.ERC721 ? [token.token_id] : [amount || token.amount],
      fromAddress,
    );

    token.status = TokenStatus.BURNED;
    token.burned_at = new Date();
    token.burn_tx_hash = burnResult.txHash;
    token.owner_address = '0x0000000000000000000000000000000000000000';
    token.transfer_history = [
      ...(token.transfer_history || []),
      {
        from: fromAddress,
        to: '0x0000000000000000000000000000000000000000',
        amount: amount || token.amount,
        tx_hash: burnResult.txHash,
        block_number: burnResult.blockNumber,
        timestamp: new Date(),
        reason: 'burn',
      },
    ];

    const saved = await this.tokenRepo.save(token);

    this.eventEmitter.emit('blockchain.token.burned', {
      tokenId: token.id,
      fromAddress,
      txHash: burnResult.txHash,
    });

    return saved;
  }

  async freezeToken(tokenId: string, authorityAddress: string): Promise<TokenEntity> {
    const token = await this.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    // Check if authority can freeze (would check contract permissions)
    token.status = TokenStatus.FROZEN;
    return this.tokenRepo.save(token);
  }

  async unfreezeToken(tokenId: string, authorityAddress: string): Promise<TokenEntity> {
    const token = await this.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    token.status = TokenStatus.ACTIVE;
    return this.tokenRepo.save(token);
  }

  async getToken(id: string): Promise<TokenEntity | null> {
    return this.tokenRepo.findOne({
      where: { id },
      relations: ['contract'],
    });
  }

  async getTokenByContractAndId(contractAddress: string, tokenId: string, network: string): Promise<TokenEntity | null> {
    return this.tokenRepo.findOne({
      where: { contract_address: contractAddress, token_id: tokenId, network },
      relations: ['contract'],
    });
  }

  async getTokens(organizationId: string, filters?: {
    type?: TokenType;
    status?: TokenStatus;
    standard?: TokenStandard;
    ownerAddress?: string;
    contractId?: string;
  }): Promise<TokenEntity[]> {
    const query = this.tokenRepo.createQueryBuilder('t')
      .leftJoinAndSelect('t.contract', 'c')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (filters?.type) {
      query.andWhere('t.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters?.standard) {
      query.andWhere('t.standard = :standard', { standard: filters.standard });
    }
    if (filters?.ownerAddress) {
      query.andWhere('t.owner_address = :owner', { owner: filters.ownerAddress });
    }
    if (filters?.contractId) {
      query.andWhere('t.contract_id = :contractId', { contractId: filters.contractId });
    }

    return query.orderBy('t.created_at', 'DESC').getMany();
  }

  async getTokenBalance(ownerAddress: string, contractAddress: string, network: string): Promise<string> {
    // For ERC20 tokens, sum up all tokens owned by address
    const tokens = await this.tokenRepo.find({
      where: {
        owner_address: ownerAddress,
        contract_address: contractAddress,
        network,
        status: TokenStatus.ACTIVE,
      },
    });

    // In real implementation, query contract balanceOf directly
    // For now, sum local records
    const total = tokens.reduce((sum, t) => {
      const amount = BigInt(t.amount);
      return sum + amount;
    }, BigInt(0));

    return total.toString();
  }

  async getTokenHistory(tokenId: string): Promise<TokenEntity['transfer_history']> {
    const token = await this.getToken(tokenId);
    return token?.transfer_history || [];
  }

  async updateTokenMetadata(tokenId: string, metadata: Record<string, any>): Promise<TokenEntity> {
    const token = await this.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    token.metadata = { ...token.metadata, ...metadata };
    return this.tokenRepo.save(token);
  }

  async updateSupplyChainData(tokenId: string, data: TokenEntity['supply_chain_data']): Promise<TokenEntity> {
    const token = await this.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    token.supply_chain_data = { ...token.supply_chain_data, ...data };
    return this.tokenRepo.save(token);
  }

  async createProductNFT(
    contractId: string,
    productData: {
      name: string;
      description: string;
      image: string;
      attributes: Array<{ trait_type: string; value: any }>;
      productId: string;
      batchId?: string;
      certifications?: Array<{ type: string; issuer: string; issued_at: Date; expires_at?: Date }>;
      carbonFootprint?: number;
      recycledContent?: number;
    },
    toAddress: string
  ): Promise<TokenEntity> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const metadata = {
      name: productData.name,
      description: productData.description,
      image: productData.image,
      attributes: productData.attributes,
      external_url: `https://indnet.in/products/${productData.productId}`,
    };

    return this.mintToken({
      contractId,
      toAddress,
      amount: '1',
      metadata,
      supplyChainData: {
        product_id: productData.productId,
        batch_id: productData.batchId,
        certifications: productData.certifications,
        carbon_footprint_kg_co2e: productData.carbonFootprint,
        recycled_content_percent: productData.recycledContent,
      },
    });
  }

  async createCarbonCreditToken(
    contractId: string,
    creditData: {
      projectId: string;
      vintage: number;
      quantityTonnes: number;
      standard: string; // 'VCS', 'Gold Standard', 'CDM', etc;
      registry: string;
      serialNumber: string;
    },
    toAddress: string
  ): Promise<TokenEntity> {
    const metadata = {
      name: `Carbon Credit ${creditData.standard} ${creditData.vintage}`,
      description: `${creditData.quantityTonnes} tonnes CO2e from ${creditData.projectId}`,
      attributes: [
        { trait_type: 'Standard', value: creditData.standard },
        { trait_type: 'Vintage', value: creditData.vintage },
        { trait_type: 'Quantity (tCO2e)', value: creditData.quantityTonnes },
        { trait_type: 'Registry', value: creditData.registry },
        { trait_type: 'Serial Number', value: creditData.serialNumber },
      ],
    };

    return this.mintToken({
      contractId,
      toAddress,
      amount: creditData.quantityTonnes.toString(),
      metadata,
      supplyChainData: {
        carbon_footprint_kg_co2e: -creditData.quantityTonnes * 1000, // Negative = credit
        certifications: [{
          type: 'carbon_credit',
          issuer: creditData.registry,
          issued_at: new Date(),
        }],
      },
    });
  }

  async getTokenStats(organizationId: string): Promise<{
    totalTokens: number;
    byType: Record<TokenType, number>;
    byStandard: Record<TokenStandard, number>;
    byStatus: Record<TokenStatus, number>;
    totalSupply: string;
    uniqueOwners: number;
  }> {
    const tokens = await this.getTokens(organizationId);

    const byType: Record<TokenType, number> = {} as any;
    const byStandard: Record<TokenStandard, number> = {} as any;
    const byStatus: Record<TokenStatus, number> = {} as any;
    let totalSupply = BigInt(0);
    const owners = new Set<string>();

    for (const token of tokens) {
      byType[token.type] = (byType[token.type] || 0) + 1;
      byStandard[token.standard] = (byStandard[token.standard] || 0) + 1;
      byStatus[token.status] = (byStatus[token.status] || 0) + 1;
      totalSupply += BigInt(token.amount);
      if (token.owner_address) owners.add(token.owner_address);
    }

    return {
      totalTokens: tokens.length,
      byType,
      byStandard,
      byStatus,
      totalSupply: totalSupply.toString(),
      uniqueOwners: owners.size,
    };
  }
}
