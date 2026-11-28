import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ethers } from 'ethers';
import { BlockchainService } from './blockchain.service';
import { SmartContractService } from './smart-contract.service';
import { Token, TokenType, TokenStandard, TokenStatus } from './entities/token.entity';
import { TraceabilityService } from './traceability.service';

export interface AssetTokenizationParams {
  organizationId: string;
  networkId: string;
  assetType: 'product' | 'invoice' | 'purchase_order' | 'inventory' | 'carbon_credit' | 'real_estate' | 'commodity' | 'custom';
  assetId: string;
  name: string;
  symbol: string;
  description: string;
  totalSupply: string;
  decimals?: number;
  standard?: TokenStandard;
  metadata?: TokenMetadata;
  royaltyInfo?: RoyaltyInfo;
  accessControl?: AccessControlConfig;
  compliance?: ComplianceConfig;
}

export interface TokenMetadata {
  description?: string;
  image?: string;
  externalUrl?: string;
  animationUrl?: string;
  attributes?: TokenAttribute[];
  properties?: Record<string, any>;
  collection?: CollectionMetadata;
  assetReference?: AssetReference;
}

export interface AssetReference {
  assetType: string;
  assetId: string;
  organizationId: string;
  legalOwner: string;
  custodian?: string;
  jurisdiction: string;
  legalFramework: string;
  externalUrl?: string;
}

export interface TokenAttribute {
  traitType: string;
  value: string | number;
  displayType?: 'string' | 'number' | 'date' | 'boost_percentage' | 'boost_number';
  maxValue?: number;
}

export interface CollectionMetadata {
  name: string;
  description: string;
  image: string;
  externalUrl: string;
  sellerFeeBasisPoints: number;
  feeRecipient: string;
  category: string;
  tags: string[];
}

export interface RoyaltyInfo {
  receiver: string;
  feeNumerator: number;
  feeDenominator: number;
}

export interface AccessControlConfig {
  publicMint: boolean;
  publicBurn: boolean;
  publicTransfer: boolean;
  allowedMinters: string[];
  allowedBurners: string[];
  transferRestrictions: TransferRestriction[];
  kycRequired: boolean;
  amlRequired: boolean;
  jurisdictionWhitelist: string[];
  jurisdictionBlacklist: string[];
}

export interface TransferRestriction {
  type: 'max_per_wallet' | 'max_per_tx' | 'hold_period' | 'whitelist' | 'blacklist' | 'kyc_check';
  params: Record<string, any>;
}

export interface ComplianceConfig {
  regulations: string[];
  kycProvider?: string;
  amlProvider?: string;
  reportingRequirements: string[];
  auditTrail: boolean;
}

export interface FractionalOwnershipParams {
  tokenId: string;
  fractions: number;
  pricePerFraction: string;
  currency: string;
  minInvestment: string;
  maxInvestmentPerWallet: string;
  offeringPeriod: { start: Date; end: Date };
  kycRequired: boolean;
  accreditedOnly: boolean;
}

export interface TokenOfferingParams {
  tokenId: string;
  type: 'public' | 'private' | 'whitelist';
  price: string;
  currency: string;
  hardCap: string;
  softCap: string;
  minPurchase: string;
  maxPurchase: string;
  startDate: Date;
  endDate: Date;
  whitelist?: string[];
  vestingSchedule?: VestingSchedule[];
}

export interface VestingSchedule {
  recipient: string;
  amount: string;
  cliff: number;
  duration: number;
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
  startDate: Date;
}

export interface CarbonCreditParams {
  organizationId: string;
  networkId: string;
  projectId: string;
  projectName: string;
  projectType: string;
  vintage: number;
  standard: string;
  registry: string;
  methodology: string;
  country: string;
  region?: string;
  credits: number;
  pricePerCredit: string;
  currency: string;
  co2eTonnes: number;
  verificationReport: string;
  monitoringReport: string;
  retirementDetails?: RetirementDetails;
}

export interface RetirementDetails {
  beneficiary: string;
  purpose: string;
  quantity: number;
  retiredAt: Date;
  certificateId: string;
}

@Injectable()
export class TokenizationService {
  private readonly logger = new Logger(TokenizationService.name);

  constructor(
    private readonly blockchainService: BlockchainService,
    private readonly smartContractService: SmartContractService,
    private readonly traceabilityService: TraceabilityService,
  ) {}

  async tokenizeAsset(params: AssetTokenizationParams): Promise<Token> {
    // Validate asset exists and get details
    const assetDetails = await this.getAssetDetails(params);

    // Deploy appropriate token contract
    let templateKey: string;
    let constructorArgs: any[];

    switch (params.standard || TokenStandard.ERC20) {
      case TokenStandard.ERC20:
        templateKey = 'erc20-standard';
        constructorArgs = [
          params.name,
          params.symbol,
          params.decimals || 18,
          params.totalSupply,
        ];
        break;
      case TokenStandard.ERC721:
        templateKey = 'erc721-standard';
        constructorArgs = [
          params.name,
          params.symbol,
          params.metadata?.assetReference?.externalUrl || '',
          params.metadata?.collection?.feeRecipient || '',
          params.metadata?.collection?.sellerFeeBasisPoints || 250,
        ];
        break;
      case TokenStandard.ERC1155:
        templateKey = 'erc1155-standard';
        constructorArgs = [
          params.metadata?.assetReference?.externalUrl || '',
        ];
        break;
      default:
        throw new Error(`Unsupported token standard: ${params.standard}`);
    }

    const contract = await this.smartContractService.deployFromTemplate(
      templateKey,
      params.networkId,
      this.buildConstructorArgs(templateKey, constructorArgs),
      { verifySource: true, tags: ['tokenized-asset', params.assetType, params.assetId] }
    );

    // Register token
    const token = await this.blockchainService.registerToken({
      organizationId: params.organizationId,
      networkId: params.networkId,
      contractId: contract.id,
      contractAddress: contract.address,
      type: this.mapAssetTypeToTokenType(params.assetType),
      standard: params.standard || TokenStandard.ERC20,
      name: params.name,
      symbol: params.symbol,
      decimals: params.decimals || 18,
      totalSupply: params.totalSupply,
      circulatingSupply: params.totalSupply,
      status: TokenStatus.ACTIVE,
      metadata: params.metadata,
      royaltyInfo: params.royaltyInfo,
    });

    // Record tokenization event
    await this.traceabilityService.recordEvent({
      organizationId: params.organizationId,
      productId: params.assetId,
      eventType: 'CUSTOM' as any,
      eventName: 'Asset Tokenized',
      description: `Asset tokenized as ${params.symbol} (${params.standard})`,
      timestamp: new Date(),
      actorRole: 'tokenizer',
      customData: {
        tokenId: token.id,
        contractAddress: contract.address,
        tokenStandard: params.standard,
        totalSupply: params.totalSupply,
      },
    });

    this.logger.log(`Asset ${params.assetId} tokenized as ${token.symbol} (${token.id})`);
    return token;
  }

  private buildConstructorArgs(templateKey: string, baseArgs: any[]): Record<string, any> {
    const template = this.smartContractService.getTemplate(templateKey);
    if (!template) throw new Error(`Template ${templateKey} not found`);

    const args: Record<string, any> = {};
    const schemaKeys = Object.keys(template.constructorArgsSchema);

    baseArgs.forEach((value, index) => {
      if (index < schemaKeys.length) {
        args[schemaKeys[index]] = value;
      }
    });

    return args;
  }

  private mapAssetTypeToTokenType(assetType: string): TokenType {
    switch (assetType) {
      case 'product':
      case 'inventory':
      case 'commodity':
        return TokenType.FUNGIBLE;
      case 'invoice':
      case 'purchase_order':
      case 'carbon_credit':
        return TokenType.FUNGIBLE;
      case 'real_estate':
        return TokenType.NON_FUNGIBLE;
      default:
        return TokenType.FUNGIBLE;
    }
  }

  private async getAssetDetails(params: AssetTokenizationParams): Promise<any> {
    // This would integrate with various modules to get asset details
    // For now, return basic validation
    if (!params.assetId || !params.name || !params.symbol) {
      throw new Error('Missing required asset information');
    }
    return { verified: true };
  }

  async createFractionalOwnership(params: FractionalOwnershipParams): Promise<{
    token: Token;
    offering: any;
    vestingContracts: string[];
  }> {
    const token = await this.blockchainService.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    if (token.type !== TokenType.FUNGIBLE) {
      throw new Error('Fractional ownership only supported for fungible tokens');
    }

    // Deploy vesting contracts for each recipient
    const vestingContracts: string[] = [];

    // This would deploy a token vesting contract
    // Simplified for now

    return {
      token,
      offering: {
        fractions: params.fractions,
        pricePerFraction: params.pricePerFraction,
        currency: params.currency,
        minInvestment: params.minInvestment,
        maxInvestmentPerWallet: params.maxInvestmentPerWallet,
        offeringPeriod: params.offeringPeriod,
        kycRequired: params.kycRequired,
        accreditedOnly: params.accreditedOnly,
        status: 'active',
      },
      vestingContracts,
    };
  }

  async createTokenOffering(params: TokenOfferingParams): Promise<any> {
    const token = await this.blockchainService.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    // Deploy offering contract
    // This would be a separate contract for managing the offering

    return {
      tokenId: params.tokenId,
      ...params,
      status: 'pending',
      raised: '0',
      participants: 0,
    };
  }

  async tokenizeCarbonCredit(params: CarbonCreditParams): Promise<Token> {
    // Deploy carbon credit token using specialized template
    const contract = await this.smartContractService.deployFromTemplate(
      'carbon-credit',
      params.networkId || 'polygon', // Default to Polygon for low fees
      {
        name: `Carbon Credit ${params.projectName} ${params.vintage}`,
        symbol: `CC${params.projectId}${params.vintage}`,
        projectId: params.projectId,
        registry: params.registry,
        standard: params.standard,
      },
      { verifySource: true, tags: ['carbon-credit', params.projectId, params.vintage.toString()] }
    );

    const token = await this.blockchainService.registerToken({
      organizationId: params.organizationId,
      networkId: params.networkId || 'polygon',
      contractId: contract.id,
      contractAddress: contract.address,
      type: TokenType.FUNGIBLE,
      standard: TokenStandard.ERC20,
      name: `Carbon Credit ${params.projectName} ${params.vintage}`,
      symbol: `CC${params.projectId}${params.vintage}`,
      decimals: 18,
      totalSupply: (params.credits * 1000000).toString(), // 1 credit = 1M units (for tonnes CO2e)
      circulatingSupply: (params.credits * 1000000).toString(),
      status: TokenStatus.ACTIVE,
      metadata: {
        description: `Carbon credits from ${params.projectName} (${params.projectType})`,
        attributes: [
          { traitType: 'Project ID', value: params.projectId },
          { traitType: 'Project Type', value: params.projectType },
          { traitType: 'Vintage', value: params.vintage, displayType: 'number' },
          { traitType: 'Standard', value: params.standard },
          { traitType: 'Registry', value: params.registry },
          { traitType: 'Methodology', value: params.methodology },
          { traitType: 'Country', value: params.country },
          { traitType: 'CO2e Tonnes', value: params.co2eTonnes, displayType: 'number' },
        ],
      },
    });

    // Record carbon credit tokenization
    await this.traceabilityService.recordEvent({
      organizationId: params.organizationId,
      productId: params.projectId,
      eventType: 'CUSTOM' as any,
      eventName: 'Carbon Credits Tokenized',
      description: `${params.credits} carbon credits tokenized from ${params.projectName}`,
      timestamp: new Date(),
      actorRole: 'carbon_registrar',
      customData: {
        tokenId: token.id,
        credits: params.credits,
        vintage: params.vintage,
        standard: params.standard,
        co2eTonnes: params.co2eTonnes,
      },
    });

    return token;
  }

  async retireCarbonCredits(params: {
    tokenId: string;
    quantity: number;
    beneficiary: string;
    purpose: string;
    retiredBy: string;
  }): Promise<{ txHash: string; certificateId: string }> {
    const token = await this.blockchainService.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    const contract = await this.blockchainService.getContract(token.contractId!);
    if (!contract) throw new Error(`Contract for token ${params.tokenId} not found`);

    // Call retire function on carbon credit contract
    const tx = await this.blockchainService.callContractFunction(
      contract.id,
      'retire',
      [
        (params.quantity * 1000000).toString(), // Convert to base units
        params.purpose,
        params.beneficiary,
      ]
    );

    const certificateId = `RET-${params.tokenId}-${Date.now()}`;

    // Record retirement event
    await this.traceabilityService.recordEvent({
      organizationId: token.organizationId,
      productId: token.id,
      eventType: 'CUSTOM' as any,
      eventName: 'Carbon Credits Retired',
      description: `${params.quantity} carbon credits retired for ${params.purpose}`,
      timestamp: new Date(),
      actorId: params.retiredBy,
      actorRole: 'carbon_retirer',
      customData: {
        quantity: params.quantity,
        beneficiary: params.beneficiary,
        purpose: params.purpose,
        certificateId,
        txHash: tx.hash,
      },
    });

    return { txHash: tx.hash, certificateId };
  }

  async createInvoiceToken(params: {
    organizationId: string;
    networkId: string;
    invoiceId: string;
    invoiceNumber: string;
    amount: string;
    currency: string;
    dueDate: Date;
    supplierId: string;
    supplierName: string;
    buyerId: string;
    buyerName: string;
    discountRate?: number; // Annual percentage for early payment discount
  }): Promise<Token> {
    // Deploy invoice token (ERC20 with specific metadata)
    const contract = await this.smartContractService.deployFromTemplate(
      'erc20-standard',
      params.networkId,
      {
        name: `Invoice ${params.invoiceNumber}`,
        symbol: `INV${params.invoiceNumber}`,
        decimals: 2, // Currency decimals
        initialSupply: params.amount,
        mintable: false,
        burnable: true,
      }
    );

    const token = await this.blockchainService.registerToken({
      organizationId: params.organizationId,
      networkId: params.networkId,
      contractId: contract.id,
      contractAddress: contract.address,
      type: TokenType.FUNGIBLE,
      standard: TokenStandard.ERC20,
      name: `Invoice ${params.invoiceNumber}`,
      symbol: `INV${params.invoiceNumber}`,
      decimals: 2,
      totalSupply: params.amount,
      circulatingSupply: params.amount,
      status: TokenStatus.ACTIVE,
      metadata: {
        description: `Tokenized invoice ${params.invoiceNumber} from ${params.supplierName} to ${params.buyerName}`,
        attributes: [
          { traitType: 'Invoice Number', value: params.invoiceNumber },
          { traitType: 'Supplier', value: params.supplierName },
          { traitType: 'Buyer', value: params.buyerName },
          { traitType: 'Amount', value: params.amount, displayType: 'number' },
          { traitType: 'Currency', value: params.currency },
          { traitType: 'Due Date', value: params.dueDate.toISOString(), displayType: 'date' },
          { traitType: 'Discount Rate', value: params.discountRate || 0, displayType: 'boost_percentage' },
        ],
        assetReference: {
          assetType: 'invoice',
          assetId: params.invoiceId,
          organizationId: params.organizationId,
          legalOwner: params.buyerName,
          custodian: params.supplierName,
          jurisdiction: 'India',
          legalFramework: 'Indian Contract Act, 1872',
        },
      },
    });

    return token;
  }

  async createPOToken(params: {
    organizationId: string;
    networkId: string;
    poId: string;
    poNumber: string;
    amount: string;
    currency: string;
    deliveryDate: Date;
    supplierId: string;
    supplierName: string;
    buyerId: string;
    buyerName: string;
    lineItems: any[];
  }): Promise<Token> {
    const contract = await this.smartContractService.deployFromTemplate(
      'erc20-standard',
      params.networkId,
      {
        name: `Purchase Order ${params.poNumber}`,
        symbol: `PO${params.poNumber}`,
        decimals: 2,
        initialSupply: params.amount,
        mintable: false,
        burnable: true,
      }
    );

    const token = await this.blockchainService.registerToken({
      organizationId: params.organizationId,
      networkId: params.networkId,
      contractId: contract.id,
      contractAddress: contract.address,
      type: TokenType.FUNGIBLE,
      standard: TokenStandard.ERC20,
      name: `Purchase Order ${params.poNumber}`,
      symbol: `PO${params.poNumber}`,
      decimals: 2,
      totalSupply: params.amount,
      circulatingSupply: params.amount,
      status: TokenStatus.ACTIVE,
      metadata: {
        description: `Tokenized PO ${params.poNumber} from ${params.buyerName} to ${params.supplierName}`,
        attributes: [
          { traitType: 'PO Number', value: params.poNumber },
          { traitType: 'Supplier', value: params.supplierName },
          { traitType: 'Buyer', value: params.buyerName },
          { traitType: 'Amount', value: params.amount, displayType: 'number' },
          { traitType: 'Currency', value: params.currency },
          { traitType: 'Delivery Date', value: params.deliveryDate.toISOString(), displayType: 'date' },
          { traitType: 'Line Items', value: params.lineItems.length, displayType: 'number' },
        ],
        assetReference: {
          assetType: 'purchase_order',
          assetId: params.poId,
          organizationId: params.organizationId,
          legalOwner: params.buyerName,
          custodian: params.supplierName,
          jurisdiction: 'India',
          legalFramework: 'Indian Contract Act, 1872',
        },
      },
    });

    return token;
  }

  async getTokenAnalytics(tokenId: string): Promise<{
    token: Token;
    holders: number;
    transfers24h: number;
    volume24h: string;
    priceHistory: PricePoint[];
    holderDistribution: HolderDistribution[];
    topHolders: TopHolder[];
  }> {
    const token = await this.blockchainService.getToken(tokenId);
    if (!token) throw new Error(`Token ${tokenId} not found`);

    // This would query on-chain data and indexer
    // Simplified for now
    return {
      token,
      holders: token.holderCount,
      transfers24h: 0,
      volume24h: '0',
      priceHistory: [],
      holderDistribution: [],
      topHolders: [],
    };
  }

  async transferToken(params: {
    tokenId: string;
    from: string;
    to: string;
    amount: string;
    requireKyc?: boolean;
    requireAml?: boolean;
  }): Promise<{ txHash: string; success: boolean }> {
    const token = await this.blockchainService.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    const contract = await this.blockchainService.getContract(token.contractId!);
    if (!contract) throw new Error(`Contract for token ${params.tokenId} not found`);

    // Check access controls
    if (params.requireKyc || params.requireAml) {
      // Would integrate with KYC/AML providers
      this.logger.log(`KYC/AML check required for transfer`);
    }

    const tx = await this.blockchainService.callContractFunction(
      contract.id,
      'transfer',
      [params.to, params.amount]
    );

    return { txHash: tx.hash, success: tx.status === 'confirmed' };
  }

  async batchTransfer(params: {
    tokenId: string;
    transfers: Array<{ from: string; to: string; amount: string }>;
  }): Promise<{ txHash: string; success: boolean; results: Array<{ success: boolean; error?: string }> }> {
    const token = await this.blockchainService.getToken(params.tokenId);
    if (!token) throw new Error(`Token ${params.tokenId} not found`);

    const contract = await this.blockchainService.getContract(token.contractId!);
    if (!contract) throw new Error(`Contract for token ${params.tokenId} not found`);

    // Use batch transfer if ERC1155, otherwise sequential
    if (token.standard === TokenStandard.ERC1155) {
      const froms = params.transfers.map(t => t.from);
      const tos = params.transfers.map(t => t.to);
      const amounts = params.transfers.map(t => t.amount);

      const tx = await this.blockchainService.callContractFunction(
        contract.id,
        'safeBatchTransferFrom',
        [froms, tos, amounts, '0x']
      );

      return { txHash: tx.hash, success: true, results: [{ success: true }] };
    }

    // Sequential for ERC20
    const results = [];
    for (const transfer of params.transfers) {
      try {
        const tx = await this.blockchainService.callContractFunction(
          contract.id,
          'transfer',
          [transfer.to, transfer.amount]
        );
        results.push({ success: tx.status === 'confirmed' });
      } catch (error) {
        results.push({ success: false, error: error.message });
      }
    }

    return { txHash: '', success: results.every(r => r.success), results };
  }
}

export interface PricePoint {
  timestamp: Date;
  price: string;
  volume: string;
}

export interface HolderDistribution {
  range: string;
  count: number;
  percentage: number;
}

export interface TopHolder {
  address: string;
  balance: string;
  percentage: number;
  isContract: boolean;
  label?: string;
}
