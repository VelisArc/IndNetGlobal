import { BadRequestException, Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SmartContractEntity, ContractType, ContractStatus } from '../entities/smart-contract.entity';

interface ContractDeployment {
  name: string;
  network: string;
  bytecode: string;
  abi: any[];
  constructorArgs: any[];
  deployerAddress: string;
}

@Injectable()
export class SmartContractService implements OnModuleInit {
  private readonly logger = new Logger(SmartContractService.name);
  private providers = new Map<string, any>(); // Web3 providers per network

  constructor(
    @InjectRepository(SmartContractEntity)
    private readonly contractRepo: Repository<SmartContractEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.initializeProviders();
    this.logger.log('Smart contract service initialized');
  }

  private initializeProviders(): void {
    // Initialize Web3 providers for supported networks
    const networks = [
      { name: 'ethereum', rpcUrl: process.env.ETHEREUM_RPC_URL },
      { name: 'polygon', rpcUrl: process.env.POLYGON_RPC_URL },
      { name: 'bsc', rpcUrl: process.env.BSC_RPC_URL },
      { name: 'arbitrum', rpcUrl: process.env.ARBITRUM_RPC_URL },
      { name: 'optimism', rpcUrl: process.env.OPTIMISM_RPC_URL },
    ];

    for (const network of networks) {
      if (network.rpcUrl) {
        // In real implementation, initialize ethers.js or web3.js provider
        this.providers.set(network.name, { rpcUrl: network.rpcUrl });
        this.logger.log(`Initialized provider for ${network.name}`);
      }
    }
  }

  async deployContract(deployment: ContractDeployment): Promise<SmartContractEntity> {
    const provider = this.providers.get(deployment.network);
    if (!provider) {
      throw new ServiceUnavailableException(`No provider configured for network: ${deployment.network}`);
    }

    throw new ServiceUnavailableException(
      `Contract deployment is disabled for ${deployment.network}: no signing wallet is configured`,
    );
  }

  async registerContract(data: Partial<SmartContractEntity>): Promise<SmartContractEntity> {
    if (!data.organization_id || !data.name?.trim() || !data.network?.trim() || !data.address?.trim()) {
      throw new BadRequestException('organization_id, name, network and address are required');
    }
    const contract = this.contractRepo.create({
      ...data,
      name: data.name.trim(),
      network: data.network.trim(),
      address: data.address.trim(),
      status: ContractStatus.DEPLOYED,
    } as SmartContractEntity);

    return this.contractRepo.save(contract);
  }

  async getContract(id: string): Promise<SmartContractEntity | null> {
    return this.contractRepo.findOne({ where: { id } });
  }

  async getContractByAddress(address: string, network: string): Promise<SmartContractEntity | null> {
    return this.contractRepo.findOne({ where: { address, network } });
  }

  async getContracts(organizationId: string, filters?: { type?: ContractType; status?: ContractStatus }): Promise<SmartContractEntity[]> {
    const query = this.contractRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (filters?.type) {
      query.andWhere('c.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('c.status = :status', { status: filters.status });
    }

    return query.orderBy('c.created_at', 'DESC').getMany();
  }

  async verifyContract(id: string): Promise<SmartContractEntity> {
    const contract = await this.getContract(id);
    if (!contract) throw new Error(`Contract ${id} not found`);

    throw new ServiceUnavailableException(
      `Contract verification is not configured for network: ${contract.network}`,
    );
  }

  async pauseContract(id: string): Promise<SmartContractEntity> {
    const contract = await this.getContract(id);
    if (!contract) throw new Error(`Contract ${id} not found`);

    contract.status = ContractStatus.PAUSED;
    return this.contractRepo.save(contract);
  }

  async resumeContract(id: string): Promise<SmartContractEntity> {
    const contract = await this.getContract(id);
    if (!contract) throw new Error(`Contract ${id} not found`);

    contract.status = ContractStatus.DEPLOYED;
    return this.contractRepo.save(contract);
  }

  async deprecateContract(id: string, newVersionId?: string): Promise<SmartContractEntity> {
    const contract = await this.getContract(id);
    if (!contract) throw new Error(`Contract ${id} not found`);

    contract.status = ContractStatus.DEPRECATED;
    contract.deprecated_at = new Date();
    if (newVersionId) {
      contract.previous_version_id = newVersionId;
    }

    return this.contractRepo.save(contract);
  }

  async upgradeContract(
    id: string,
    newImplementationAddress: string,
    adminAddress: string
  ): Promise<SmartContractEntity> {
    const contract = await this.getContract(id);
    if (!contract) throw new Error(`Contract ${id} not found`);

    // For proxy contracts, update implementation address
    contract.implementation_address = newImplementationAddress;
    contract.admin_address = adminAddress;
    contract.version++;

    return this.contractRepo.save(contract);
  }

  async callContractMethod(
    contractId: string,
    method: string,
    params: any[],
    callerAddress: string,
    value?: string
  ): Promise<{
    txHash: string;
    blockNumber: number;
    gasUsed: number;
    returnValue?: any;
  }> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    if (contract.status !== ContractStatus.DEPLOYED && contract.status !== ContractStatus.VERIFIED) {
      throw new Error(`Contract ${contractId} is not active`);
    }

    throw new ServiceUnavailableException(
      `Contract method execution is not configured for network: ${contract.network}`,
    );
  }

  async estimateGas(
    contractId: string,
    method: string,
    params: any[],
    callerAddress: string,
    value?: string
  ): Promise<{ gasLimit: number; gasPrice: string; estimatedCost: string }> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    throw new ServiceUnavailableException(
      `Gas estimation is not configured for network: ${contract.network}`,
    );
  }

  async getContractEvents(
    contractId: string,
    eventName: string,
    fromBlock?: number,
    toBlock?: number
  ): Promise<Array<{
    event: string;
    args: Record<string, any>;
    blockNumber: number;
    transactionHash: string;
    logIndex: number;
  }>> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    throw new ServiceUnavailableException(
      `Contract event queries are not configured for network: ${contract.network}`,
    );
  }

  async watchContractEvents(
    contractId: string,
    eventNames: string[],
    callback: (event: any) => void
  ): Promise<() => void> {
    const contract = await this.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    throw new ServiceUnavailableException(
      `Contract event subscriptions are not configured for network: ${contract.network}`,
    );
  }
}
