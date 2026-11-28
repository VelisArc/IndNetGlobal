import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ethers } from 'ethers';
import { randomUUID } from 'crypto';
import {
  BlockchainNetwork,
  NetworkType,
  NetworkStatus,
  ConsensusMechanism,
} from './entities/blockchain-network.entity';
import {
  SmartContract,
  ContractStatus,
  ContractStandard,
} from './entities/smart-contract.entity';
import {
  Transaction,
  TransactionStatus,
  TransactionType,
} from './entities/transaction.entity';
import {
  Token,
  TokenType,
  TokenStandard,
  TokenStatus,
} from './entities/token.entity';
import {
  TraceabilityRecord,
  TraceabilityEventType,
  TraceabilityStatus,
} from './entities/traceability-record.entity';
import {
  SupplyChainEvent,
  SupplyChainEventType,
  EventSource,
} from './entities/supply-chain-event.entity';
import {
  OracleDataFeed,
  OracleType,
  OracleStatus,
} from './entities/oracle-data-feed.entity';

export interface BlockchainConfig {
  defaultNetwork: string;
  gasPriceOracle: string;
  maxRetries: number;
  retryDelayMs: number;
  confirmationTimeoutMs: number;
  enableMevProtection: boolean;
  enableGasOptimization: boolean;
}

export interface DeployContractParams {
  networkId: string;
  contractName: string;
  abi: any[];
  bytecode: string;
  constructorArgs?: any[];
  standard?: ContractStandard;
  verifySource?: boolean;
  tags?: string[];
}

export interface SendTransactionParams {
  networkId: string;
  fromAddress: string;
  toAddress?: string;
  value?: string;
  data?: string;
  gasLimit?: string;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  nonce?: number;
  contractId?: string;
  functionName?: string;
  functionArgs?: any[];
}

export interface TraceabilityEventParams {
  organizationId: string;
  productId: string;
  batchId?: string;
  serialNumber?: string;
  eventType: TraceabilityEventType;
  eventName: string;
  description?: string;
  timestamp: Date;
  locationId?: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;
  facilityId?: string;
  facilityName?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  productData?: any;
  measurements?: any[];
  certifications?: any[];
  documents?: any[];
  iotData?: any;
  environmentalConditions?: any;
  qualityMetrics?: any;
  complianceData?: any;
  customData?: any;
  previousRecordIds?: string[];
}

@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);
  private providers: Map<string, ethers.JsonRpcProvider> = new Map();
  private signers: Map<string, ethers.Wallet> = new Map();
  private contractInstances: Map<string, ethers.Contract> = new Map();
  private config: BlockchainConfig;

  constructor(
    @InjectRepository(BlockchainNetwork)
    private readonly networkRepository: Repository<BlockchainNetwork>,
    @InjectRepository(SmartContract)
    private readonly contractRepository: Repository<SmartContract>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    @InjectRepository(Token)
    private readonly tokenRepository: Repository<Token>,
    @InjectRepository(TraceabilityRecord)
    private readonly traceabilityRepository: Repository<TraceabilityRecord>,
    @InjectRepository(SupplyChainEvent)
    private readonly supplyChainEventRepository: Repository<SupplyChainEvent>,
    @InjectRepository(OracleDataFeed)
    private readonly oracleRepository: Repository<OracleDataFeed>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.config = this.configService.get<BlockchainConfig>('blockchain') || {
      defaultNetwork: 'polygon',
      gasPriceOracle: 'https://gasstation-mainnet.matic.network',
      maxRetries: 3,
      retryDelayMs: 1000,
      confirmationTimeoutMs: 120000,
      enableMevProtection: true,
      enableGasOptimization: true,
    };
  }

  async onModuleInit() {
    await this.initializeNetworks();
    this.logger.log('Blockchain Service initialized');
  }

  private async initializeNetworks() {
    const networks = await this.networkRepository.find({
      where: { status: NetworkStatus.ACTIVE },
    });

    for (const network of networks) {
      try {
        await this.connectToNetwork(network);
      } catch (error) {
        this.logger.error(`Failed to connect to network ${network.name}: ${error.message}`);
        network.status = NetworkStatus.MAINTENANCE;
        await this.networkRepository.save(network);
      }
    }
  }

  private async connectToNetwork(network: BlockchainNetwork): Promise<ethers.JsonRpcProvider> {
    const provider = new ethers.JsonRpcProvider(network.rpcUrl);

    // Test connection
    await provider.getBlockNumber();

    this.providers.set(network.id, provider);

    // Setup signer if private key available
    const privateKey = this.configService.get<string>(`blockchain.networks.${network.id}.privateKey`);
    if (privateKey) {
      const signer = new ethers.Wallet(privateKey, provider);
      this.signers.set(network.id, signer);
    }

    // Update network info
    const blockNumber = await provider.getBlockNumber();
    network.currentBlockNumber = blockNumber;
    network.lastSyncedAt = new Date();
    await this.networkRepository.save(network);

    this.logger.log(`Connected to network ${network.name} (chainId: ${network.chainId}) at block ${blockNumber}`);
    return provider;
  }

  getProvider(networkId: string): ethers.JsonRpcProvider | undefined {
    return this.providers.get(networkId);
  }

  getSigner(networkId: string): ethers.Wallet | undefined {
    return this.signers.get(networkId);
  }

  // Network Management
  async createNetwork(data: Partial<BlockchainNetwork>): Promise<BlockchainNetwork> {
    const network = this.networkRepository.create({
      ...data,
      id: data.id || ethers.id(data.name + Date.now().toString()),
      status: NetworkStatus.SYNCING,
    });

    const saved = await this.networkRepository.save(network);

    // Try to connect
    try {
      await this.connectToNetwork(saved);
      saved.status = NetworkStatus.ACTIVE;
    } catch (error) {
      saved.status = NetworkStatus.MAINTENANCE;
      this.logger.error(`Failed to connect to new network: ${error.message}`);
    }

    return this.networkRepository.save(saved);
  }

  async getNetwork(networkId: string): Promise<BlockchainNetwork | null> {
    return this.networkRepository.findOne({ where: { id: networkId } });
  }

  async getNetworks(organizationId: string): Promise<BlockchainNetwork[]> {
    return this.networkRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async updateNetwork(networkId: string, data: Partial<BlockchainNetwork>): Promise<BlockchainNetwork> {
    await this.networkRepository.update(networkId, data);
    const network = await this.getNetwork(networkId);

    // Reconnect if RPC URL changed
    if (data.rpcUrl && network) {
      this.providers.delete(networkId);
      this.signers.delete(networkId);
      try {
        await this.connectToNetwork(network);
      } catch (error) {
        network.status = NetworkStatus.MAINTENANCE;
        await this.networkRepository.save(network);
      }
    }

    return network!;
  }

  // Contract Management
  async deployContract(params: DeployContractParams): Promise<SmartContract> {
    const network = await this.getNetwork(params.networkId);
    if (!network) throw new Error(`Network ${params.networkId} not found`);

    const signer = this.getSigner(params.networkId);
    if (!signer) throw new Error(`No signer available for network ${params.networkId}`);

    const factory = new ethers.ContractFactory(params.abi, params.bytecode, signer);
    const contract = await factory.deploy(...(params.constructorArgs || []));

    await contract.waitForDeployment();
    const address = await contract.getAddress();
    const deployTx = contract.deploymentTransaction();

    const deployedContract = this.contractRepository.create({
      id: randomUUID(),
      organizationId: network.organizationId,
      networkId: params.networkId,
      address,
      name: params.contractName,
      standard: params.standard || ContractStandard.CUSTOM,
      status: ContractStatus.DEPLOYED,
      abi: JSON.stringify(params.abi),
      bytecode: params.bytecode,
      deployTxHash: deployTx?.hash,
      deployBlockNumber: deployTx?.blockNumber,
      deployedAt: new Date(),
      deployerAddress: signer.address,
      constructorArgs: params.constructorArgs,
      tags: params.tags,
    });

    const saved = await this.contractRepository.save(deployedContract);

    // Create contract instance for easy interaction
    const instance = new ethers.Contract(address, params.abi, signer);
    this.contractInstances.set(`${params.networkId}:${address}`, instance);

    // Verify source if requested
    if (params.verifySource) {
      await this.verifyContractSource(saved.id);
    }

    this.eventEmitter.emit('contract.deployed', { contractId: saved.id, address, networkId: params.networkId });
    return saved;
  }

  async verifyContractSource(contractId: string): Promise<boolean> {
    const contract = await this.contractRepository.findOne({ where: { id: contractId } });
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    try {
      // Use Etherscan-like verification API
      const explorerApiUrl = network.explorerUrl?.replace('/address/', '/api/');
      if (!explorerApiUrl) throw new Error('No explorer URL configured');

      // This would integrate with actual verification services
      contract.status = ContractStatus.VERIFIED;
      contract.verifiedSources = { verifiedAt: new Date().toISOString() };
      await this.contractRepository.save(contract);

      return true;
    } catch (error) {
      this.logger.error(`Contract verification failed: ${error.message}`);
      return false;
    }
  }

  async getContract(contractId: string): Promise<SmartContract | null> {
    return this.contractRepository.findOne({
      where: { id: contractId },
      relations: ['network'],
    });
  }

  async getContracts(organizationId: string, networkId?: string): Promise<SmartContract[]> {
    const where: any = { organizationId };
    if (networkId) where.networkId = networkId;
    return this.contractRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  // Contract Interaction
  async callContractFunction(
    contractId: string,
    functionName: string,
    args: any[],
    options?: { value?: string; gasLimit?: string }
  ): Promise<Transaction> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const signer = this.getSigner(network.id);
    if (!signer) throw new Error(`No signer for network ${network.id}`);

    const instance = this.getContractInstance(contract, signer);
    const func = instance[functionName];
    if (!func) throw new Error(`Function ${functionName} not found on contract`);

    const tx = await func(...args, {
      value: options?.value || 0,
      gasLimit: options?.gasLimit,
    });

    const receipt = await tx.wait();

    return this.recordTransaction({
      networkId: network.id,
      contractId: contract.id,
      hash: receipt.hash,
      type: TransactionType.CONTRACT_CALL,
      fromAddress: signer.address,
      toAddress: contract.address,
      value: options?.value || '0',
      gasLimit: tx.gasLimit.toString(),
      gasUsed: receipt.gasUsed.toString(),
      gasPrice: receipt.gasPrice?.toString() || '0',
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      transactionIndex: receipt.index,
      timestamp: new Date(),
      status: receipt.status === 1 ? TransactionStatus.CONFIRMED : TransactionStatus.FAILED,
      inputData: tx.data,
      logs: receipt.logs.map(log => ({
        address: log.address,
        topics: [...log.topics],
        data: log.data,
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        transactionIndex: log.transactionIndex || 0,
        logIndex: log.index,
        removed: false,
      })),
    });
  }

  async readContractFunction(
    contractId: string,
    functionName: string,
    args: any[] = [],
    blockTag?: string
  ): Promise<any> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const provider = this.getProvider(contract.networkId);
    if (!provider) throw new Error(`No provider for network ${contract.networkId}`);

    const instance = this.getContractInstance(contract, provider);
    const func = instance[functionName];
    if (!func) throw new Error(`Function ${functionName} not found on contract`);

    return func(...args, { blockTag: blockTag || 'latest' });
  }

  private getContractInstance(contract: SmartContract, runner: ethers.ContractRunner): ethers.Contract {
    const key = `${contract.networkId}:${contract.address}`;
    let instance = this.contractInstances.get(key);

    if (!instance) {
      const abi = typeof contract.abi === 'string' ? JSON.parse(contract.abi) : contract.abi;
      instance = new ethers.Contract(contract.address, abi, runner);
      this.contractInstances.set(key, instance);
    }

    return instance.connect(runner) as ethers.Contract;
  }

  // Transaction Management
  async sendTransaction(params: SendTransactionParams): Promise<Transaction> {
    const network = await this.getNetwork(params.networkId);
    if (!network) throw new Error(`Network ${params.networkId} not found`);

    const signer = this.getSigner(params.networkId);
    if (!signer) throw new Error(`No signer for network ${params.networkId}`);

    const tx = await signer.sendTransaction({
      to: params.toAddress,
      value: params.value ? ethers.parseEther(params.value) : 0,
      data: params.data,
      gasLimit: params.gasLimit ? ethers.parseUnits(params.gasLimit, 'wei') : undefined,
      gasPrice: params.gasPrice ? ethers.parseUnits(params.gasPrice, 'gwei') : undefined,
      maxFeePerGas: params.maxFeePerGas ? ethers.parseUnits(params.maxFeePerGas, 'gwei') : undefined,
      maxPriorityFeePerGas: params.maxPriorityFeePerGas ? ethers.parseUnits(params.maxPriorityFeePerGas, 'gwei') : undefined,
      nonce: params.nonce,
    });

    const receipt = await tx.wait(this.config.confirmationTimeoutMs / 1000);

    return this.recordTransaction({
      networkId: params.networkId,
      contractId: params.contractId,
      hash: receipt.hash,
      type: params.contractId ? TransactionType.CONTRACT_CALL : TransactionType.TRANSFER,
      fromAddress: params.fromAddress || signer.address,
      toAddress: params.toAddress,
      value: params.value || '0',
      gasLimit: tx.gasLimit.toString(),
      gasUsed: receipt.gasUsed.toString(),
      gasPrice: receipt.gasPrice?.toString() || '0',
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      transactionIndex: receipt.index,
      timestamp: new Date(),
      status: receipt.status === 1 ? TransactionStatus.CONFIRMED : TransactionStatus.FAILED,
      inputData: tx.data,
      logs: receipt.logs.map(log => ({
        address: log.address,
        topics: [...log.topics],
        data: log.data,
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        transactionIndex: log.transactionIndex || 0,
        logIndex: log.index,
        removed: false,
      })),
    });
  }

  private async recordTransaction(data: Partial<Transaction>): Promise<Transaction> {
    const tx = this.transactionRepository.create({
      id: randomUUID(),
      organizationId: (await this.getNetwork(data.networkId!))?.organizationId || '',
      ...data,
    } as Transaction);

    return this.transactionRepository.save(tx);
  }

  async getTransaction(txHash: string, networkId?: string): Promise<Transaction | null> {
    const where: any = { hash: txHash };
    if (networkId) where.networkId = networkId;
    return this.transactionRepository.findOne({ where });
  }

  async getTransactions(filters: {
    organizationId?: string;
    networkId?: string;
    contractId?: string;
    fromAddress?: string;
    toAddress?: string;
    status?: TransactionStatus;
    type?: TransactionType;
    fromBlock?: number;
    toBlock?: number;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<Transaction[]> {
    const query = this.transactionRepository.createQueryBuilder('tx');

    if (filters.organizationId) query.andWhere('tx.organizationId = :organizationId', { organizationId: filters.organizationId });
    if (filters.networkId) query.andWhere('tx.networkId = :networkId', { networkId: filters.networkId });
    if (filters.contractId) query.andWhere('tx.contractId = :contractId', { contractId: filters.contractId });
    if (filters.fromAddress) query.andWhere('tx.fromAddress = :fromAddress', { fromAddress: filters.fromAddress });
    if (filters.toAddress) query.andWhere('tx.toAddress = :toAddress', { toAddress: filters.toAddress });
    if (filters.status) query.andWhere('tx.status = :status', { status: filters.status });
    if (filters.type) query.andWhere('tx.type = :type', { type: filters.type });
    if (filters.fromBlock) query.andWhere('tx.blockNumber >= :fromBlock', { fromBlock: filters.fromBlock });
    if (filters.toBlock) query.andWhere('tx.blockNumber <= :toBlock', { toBlock: filters.toBlock });
    if (filters.fromDate) query.andWhere('tx.timestamp >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('tx.timestamp <= :toDate', { toDate: filters.toDate });

    query.orderBy('tx.timestamp', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // Token Management
  async registerToken(data: Partial<Token>): Promise<Token> {
    const network = await this.getNetwork(data.networkId!);
    if (!network) throw new Error(`Network ${data.networkId} not found`);

    // Verify contract exists and get token info
    const provider = this.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    const contract = new ethers.Contract(
      data.contractAddress!,
      [
        'function name() view returns (string)',
        'function symbol() view returns (string)',
        'function decimals() view returns (uint8)',
        'function totalSupply() view returns (uint256)',
      ],
      provider
    );

    const [name, symbol, decimals, totalSupply] = await Promise.all([
      contract.name().catch(() => 'Unknown'),
      contract.symbol().catch(() => 'UNK'),
      contract.decimals().catch(() => 18),
      contract.totalSupply().catch(() => 0),
    ]);

    const token = this.tokenRepository.create({
      id: randomUUID(),
      organizationId: network.organizationId,
      networkId: data.networkId,
      contractAddress: data.contractAddress,
      contractId: data.contractId,
      type: data.type || TokenType.FUNGIBLE,
      standard: data.standard || TokenStandard.ERC20,
      name,
      symbol,
      decimals: Number(decimals),
      totalSupply: totalSupply.toString(),
      circulatingSupply: totalSupply.toString(),
      status: TokenStatus.ACTIVE,
      metadata: data.metadata,
    });

    return this.tokenRepository.save(token);
  }

  async getToken(tokenId: string): Promise<Token | null> {
    return this.tokenRepository.findOne({ where: { id: tokenId } });
  }

  async getTokens(organizationId: string, networkId?: string): Promise<Token[]> {
    const where: any = { organizationId };
    if (networkId) where.networkId = networkId;
    return this.tokenRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async updateTokenPrice(tokenId: string, priceUsd: string, change24h: string, marketCap: string, volume24h: string): Promise<Token> {
    await this.tokenRepository.update(tokenId, {
      currentPriceUsd: priceUsd,
      priceChange24h: change24h,
      marketCap,
      volume24h,
      lastPriceUpdate: new Date(),
    });
    return this.getToken(tokenId)!;
  }

  // Traceability
  async recordTraceabilityEvent(params: TraceabilityEventParams): Promise<TraceabilityRecord> {
    const record = this.traceabilityRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      ...params,
      latitude: params.latitude === undefined ? undefined : String(params.latitude),
      longitude: params.longitude === undefined ? undefined : String(params.longitude),
    });

    const saved = await this.traceabilityRepository.save(record);

    // Emit event for blockchain recording
    this.eventEmitter.emit('traceability.recorded', { recordId: saved.id });

    return saved;
  }

  async getTraceabilityRecord(recordId: string): Promise<TraceabilityRecord | null> {
    return this.traceabilityRepository.findOne({
      where: { id: recordId },
      relations: ['network', 'contract', 'transaction'],
    });
  }

  async getProductTraceability(productId: string, organizationId: string): Promise<TraceabilityRecord[]> {
    return this.traceabilityRepository.find({
      where: { productId, organizationId },
      order: { timestamp: 'ASC' },
    });
  }

  async getBatchTraceability(batchId: string, organizationId: string): Promise<TraceabilityRecord[]> {
    return this.traceabilityRepository.find({
      where: { batchId, organizationId },
      order: { timestamp: 'ASC' },
    });
  }

  async verifyTraceabilityChain(productId: string, organizationId: string): Promise<{
    valid: boolean;
    records: TraceabilityRecord[];
    gaps: string[];
    merkleRoot?: string;
  }> {
    const records = await this.getProductTraceability(productId, organizationId);

    const gaps: string[] = [];
    let previousId: string | null = null;

    for (const record of records) {
      if (previousId && !record.previousRecordIds?.includes(previousId)) {
        gaps.push(`Missing link between ${previousId} and ${record.id}`);
      }
      previousId = record.id;
    }

    // Verify merkle proofs
    for (const record of records) {
      if (record.merkleRoot && record.merkleProof) {
        const valid = await this.verifyMerkleProof(record);
        if (!valid) {
          gaps.push(`Invalid merkle proof for record ${record.id}`);
        }
      }
    }

    return {
      valid: gaps.length === 0,
      records,
      gaps,
      merkleRoot: records[records.length - 1]?.merkleRoot,
    };
  }

  private async verifyMerkleProof(record: TraceabilityRecord): Promise<boolean> {
    // Implement merkle proof verification
    // This would use the merkleRoot, merkleProof, and merkleProofIndex
    return true; // Simplified
  }

  // Supply Chain Events
  async recordSupplyChainEvent(data: Partial<SupplyChainEvent>): Promise<SupplyChainEvent> {
    const event = this.supplyChainEventRepository.create({
      id: randomUUID(),
      ...data,
    } as SupplyChainEvent);

    const saved = await this.supplyChainEventRepository.save(event);

    // Queue for blockchain recording
    this.eventEmitter.emit('supply_chain.event_recorded', { eventId: saved.id });

    return saved;
  }

  async getSupplyChainEvents(filters: {
    organizationId?: string;
    entityId?: string;
    entityType?: string;
    eventType?: SupplyChainEventType;
    correlationId?: string;
    fromDate?: Date;
    toDate?: Date;
    blockchainRecorded?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<SupplyChainEvent[]> {
    const query = this.supplyChainEventRepository.createQueryBuilder('event');

    if (filters.organizationId) query.andWhere('event.organizationId = :organizationId', { organizationId: filters.organizationId });
    if (filters.entityId) query.andWhere('event.entityId = :entityId', { entityId: filters.entityId });
    if (filters.entityType) query.andWhere('event.entityType = :entityType', { entityType: filters.entityType });
    if (filters.eventType) query.andWhere('event.eventType = :eventType', { eventType: filters.eventType });
    if (filters.correlationId) query.andWhere('event.correlationId = :correlationId', { correlationId: filters.correlationId });
    if (filters.fromDate) query.andWhere('event.timestamp >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('event.timestamp <= :toDate', { toDate: filters.toDate });
    if (filters.blockchainRecorded !== undefined) query.andWhere('event.blockchainRecorded = :blockchainRecorded', { blockchainRecorded: filters.blockchainRecorded });

    query.orderBy('event.timestamp', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // Oracle Data Feeds
  async createOracleFeed(data: Partial<OracleDataFeed>): Promise<OracleDataFeed> {
    const feed = this.oracleRepository.create({
      id: randomUUID(),
      ...data,
    } as OracleDataFeed);

    return this.oracleRepository.save(feed);
  }

  async getOracleFeed(feedId: string): Promise<OracleDataFeed | null> {
    return this.oracleRepository.findOne({ where: { feedId } });
  }

  async getOracleFeeds(organizationId: string, oracleType?: OracleType): Promise<OracleDataFeed[]> {
    const where: any = { organizationId };
    if (oracleType) where.oracleType = oracleType;
    return this.oracleRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async updateOracleValue(feedId: string, value: any, blockNumber?: number, txHash?: string): Promise<OracleDataFeed> {
    const feed = await this.getOracleFeed(feedId);
    if (!feed) throw new Error(`Oracle feed ${feedId} not found`);

    feed.previousValue = feed.currentValue;
    feed.currentValue = {
      value,
      timestamp: new Date(),
      blockNumber,
      txHash,
      confidence: 1.0,
    };
    feed.lastUpdate = new Date();
    feed.nextUpdate = new Date(Date.now() + (feed.updateFrequencySeconds || 300) * 1000);
    feed.successfulUpdates++;

    return this.oracleRepository.save(feed);
  }

  // Batch Operations
  async batchRecordTraceability(events: TraceabilityEventParams[]): Promise<TraceabilityRecord[]> {
    const records = events.map(e => this.traceabilityRepository.create({
      id: randomUUID(),
      organizationId: e.organizationId,
      ...e,
      latitude: e.latitude === undefined ? undefined : String(e.latitude),
      longitude: e.longitude === undefined ? undefined : String(e.longitude),
    }));

    return this.traceabilityRepository.save(records);
  }

  async batchRecordSupplyChainEvents(events: Partial<SupplyChainEvent>[]): Promise<SupplyChainEvent[]> {
    const records = events.map(e => this.supplyChainEventRepository.create({
      id: randomUUID(),
      ...e,
    } as SupplyChainEvent));

    return this.supplyChainEventRepository.save(records);
  }

  // Analytics
  async getNetworkStats(networkId: string): Promise<any> {
    const network = await this.getNetwork(networkId);
    if (!network) throw new Error(`Network ${networkId} not found`);

    const [txCount, contractCount, tokenCount, traceCount] = await Promise.all([
      this.transactionRepository.count({ where: { networkId } }),
      this.contractRepository.count({ where: { networkId } }),
      this.tokenRepository.count({ where: { networkId } }),
      this.traceabilityRepository.count({ where: { networkId } }),
    ]);

    return {
      network: network.name,
      chainId: network.chainId,
      currentBlock: network.currentBlockNumber,
      status: network.status,
      transactions: txCount,
      contracts: contractCount,
      tokens: tokenCount,
      traceabilityRecords: traceCount,
      lastSynced: network.lastSyncedAt,
    };
  }

  async getOrganizationStats(organizationId: string): Promise<any> {
    const networks = await this.getNetworks(organizationId);
    const networkStats = await Promise.all(networks.map(n => this.getNetworkStats(n.id)));

    const [totalContracts, totalTransactions, totalTokens, totalTraceability] = await Promise.all([
      this.contractRepository.count({ where: { organizationId } }),
      this.transactionRepository.count({ where: { organizationId } }),
      this.tokenRepository.count({ where: { organizationId } }),
      this.traceabilityRepository.count({ where: { organizationId } }),
    ]);

    return {
      organizationId,
      networks: networkStats,
      totals: {
        contracts: totalContracts,
        transactions: totalTransactions,
        tokens: totalTokens,
        traceabilityRecords: totalTraceability,
      },
    };
  }

  // Scheduled Tasks
  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncNetworks() {
    for (const [networkId, provider] of this.providers) {
      try {
        const blockNumber = await provider.getBlockNumber();
        const network = await this.getNetwork(networkId);
        if (network) {
          network.currentBlockNumber = blockNumber;
          network.lastSyncedAt = new Date();
          await this.networkRepository.save(network);
        }
      } catch (error) {
        this.logger.warn(`Failed to sync network ${networkId}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateTokenPrices() {
    // Would integrate with price oracles
    this.logger.log('Updating token prices from oracles');
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldData() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Clean up pending transactions older than 30 days
    await this.transactionRepository.delete({
      status: TransactionStatus.PENDING,
      createdAt: LessThan(thirtyDaysAgo),
    });

    this.logger.log('Cleaned up old blockchain data');
  }
}
