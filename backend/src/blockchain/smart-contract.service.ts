import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ethers } from 'ethers';
import { BlockchainService } from './blockchain.service';
import { SmartContract, ContractStatus, ContractStandard } from './entities/smart-contract.entity';
import { BlockchainNetwork } from './entities/blockchain-network.entity';

export interface ContractTemplate {
  name: string;
  description: string;
  standard: ContractStandard;
  abi: any[];
  bytecode: string;
  constructorArgsSchema: Record<string, any>;
  verifiedSource?: string;
  tags: string[];
}

export interface ContractUpgradePlan {
  contractId: string;
  newImplementationAddress: string;
  newAbi?: any[];
  newBytecode?: string;
  adminAddress: string;
  timelockDelay?: number;
  description: string;
}

@Injectable()
export class SmartContractService {
  private readonly logger = new Logger(SmartContractService.name);
  private templates: Map<string, ContractTemplate> = new Map();

  constructor(
    @InjectRepository(SmartContract)
    private readonly contractRepository: Repository<SmartContract>,
    @InjectRepository(BlockchainNetwork)
    private readonly networkRepository: Repository<BlockchainNetwork>,
    private readonly blockchainService: BlockchainService,
  ) {
    this.registerStandardTemplates();
  }

  private registerStandardTemplates() {
    // ERC20 Template
    this.templates.set('erc20-standard', {
      name: 'Standard ERC20 Token',
      description: 'OpenZeppelin ERC20 with minting, burning, and voting',
      standard: ContractStandard.ERC20,
      abi: [
        'function name() view returns (string)',
        'function symbol() view returns (string)',
        'function decimals() view returns (uint8)',
        'function totalSupply() view returns (uint256)',
        'function balanceOf(address) view returns (uint256)',
        'function transfer(address,uint256) returns (bool)',
        'function allowance(address,address) view returns (uint256)',
        'function approve(address,uint256) returns (bool)',
        'function transferFrom(address,address,uint256) returns (bool)',
        'function mint(address,uint256)',
        'function burn(uint256)',
        'function burnFrom(address,uint256)',
      ],
      bytecode: '', // Would be compiled bytecode
      constructorArgsSchema: {
        name: { type: 'string', required: true },
        symbol: { type: 'string', required: true },
        decimals: { type: 'number', default: 18 },
        initialSupply: { type: 'string', default: '0' },
        mintable: { type: 'boolean', default: true },
        burnable: { type: 'boolean', default: true },
      },
      tags: ['token', 'erc20', 'fungible'],
    });

    // ERC721 Template
    this.templates.set('erc721-standard', {
      name: 'Standard ERC721 NFT',
      description: 'OpenZeppelin ERC721 with enumerable, URI storage, and royalties',
      standard: ContractStandard.ERC721,
      abi: [
        'function name() view returns (string)',
        'function symbol() view returns (string)',
        'function tokenURI(uint256) view returns (string)',
        'function balanceOf(address) view returns (uint256)',
        'function ownerOf(uint256) view returns (address)',
        'function safeTransferFrom(address,address,uint256)',
        'function safeTransferFrom(address,address,uint256,bytes)',
        'function transferFrom(address,address,uint256)',
        'function approve(address,uint256)',
        'function setApprovalForAll(address,bool)',
        'function getApproved(uint256) view returns (address)',
        'function isApprovedForAll(address,address) view returns (bool)',
        'function mint(address,string) returns (uint256)',
        'function burn(uint256)',
        'function royaltyInfo(uint256,uint256) view returns (address,uint256)',
      ],
      bytecode: '',
      constructorArgsSchema: {
        name: { type: 'string', required: true },
        symbol: { type: 'string', required: true },
        baseURI: { type: 'string', required: true },
        royaltyReceiver: { type: 'string', required: true },
        royaltyFeeNumerator: { type: 'number', default: 250 },
      },
      tags: ['nft', 'erc721', 'non-fungible'],
    });

    // ERC1155 Template
    this.templates.set('erc1155-standard', {
      name: 'Standard ERC1155 Multi-Token',
      description: 'OpenZeppelin ERC1155 with batch operations and royalties',
      standard: ContractStandard.ERC1155,
      abi: [
        'function uri(uint256) view returns (string)',
        'function balanceOf(address,uint256) view returns (uint256)',
        'function balanceOfBatch(address[],uint256[]) view returns (uint256[])',
        'function setApprovalForAll(address,bool)',
        'function isApprovedForAll(address,address) view returns (bool)',
        'function safeTransferFrom(address,address,uint256,uint256,bytes)',
        'function safeBatchTransferFrom(address,address,uint256[],uint256[],bytes)',
        'function mint(address,uint256,uint256,bytes)',
        'function mintBatch(address,uint256[],uint256[],bytes)',
        'function burn(address,uint256)',
        'function burnBatch(address,uint256[])',
      ],
      bytecode: '',
      constructorArgsSchema: {
        uri: { type: 'string', required: true },
      },
      tags: ['multi-token', 'erc1155', 'semi-fungible'],
    });

    // Supply Chain Tracking Template
    this.templates.set('supply-chain-tracker', {
      name: 'Supply Chain Tracker',
      description: 'Track product lifecycle events on-chain with immutable records',
      standard: ContractStandard.CUSTOM,
      abi: [
        'function recordEvent(string productId, string batchId, uint8 eventType, string data, uint256 timestamp) returns (uint256)',
        'function getEvent(uint256 eventId) view returns (tuple)',
        'function getProductEvents(string productId) view returns (uint256[])',
        'function getBatchEvents(string batchId) view returns (uint256[])',
        'function verifyChain(string productId) view returns (bool)',
        'function getMerkleRoot() view returns (bytes32)',
        'function getMerkleProof(uint256 eventId) view returns (bytes32[])',
      ],
      bytecode: '',
      constructorArgsSchema: {
        adminAddress: { type: 'string', required: true },
        merkleTreeDepth: { type: 'number', default: 20 },
      },
      tags: ['supply-chain', 'traceability', 'track-and-trace'],
    });

    // Escrow Template
    this.templates.set('escrow-contract', {
      name: 'Trade Escrow',
      description: 'Secure escrow for B2B transactions with dispute resolution',
      standard: ContractStandard.CUSTOM,
      abi: [
        'function deposit() payable',
        'function release()',
        'function dispute()',
        'function resolve(bool buyerWins)',
        'function getState() view returns (uint8)',
        'function getBuyer() view returns (address)',
        'function getSeller() view returns (address)',
        'function getAmount() view returns (uint256)',
        'function getArbiter() view returns (address)',
      ],
      bytecode: '',
      constructorArgsSchema: {
        buyer: { type: 'string', required: true },
        seller: { type: 'string', required: true },
        arbiter: { type: 'string', required: true },
        amount: { type: 'string', required: true },
        tokenAddress: { type: 'string', required: false },
        timeout: { type: 'number', default: 86400 * 30 },
      },
      tags: ['escrow', 'trade', 'dispute-resolution'],
    });

    // Carbon Credit Template
    this.templates.set('carbon-credit', {
      name: 'Carbon Credit Token',
      description: 'ERC20-compliant carbon credit with retirement tracking and vintage',
      standard: ContractStandard.ERC20,
      abi: [
        'function name() view returns (string)',
        'function symbol() view returns (string)',
        'function decimals() view returns (uint8)',
        'function totalSupply() view returns (uint256)',
        'function balanceOf(address) view returns (uint256)',
        'function transfer(address,uint256) returns (bool)',
        'function mint(address,uint256,uint256,string,string)',
        'function retire(uint256,string,address)',
        'function getCreditInfo(uint256) view returns (tuple)',
        'function getVintageCredits(uint256) view returns (uint256[])',
        'function getProjectCredits(string) view returns (uint256[])',
      ],
      bytecode: '',
      constructorArgsSchema: {
        name: { type: 'string', required: true },
        symbol: { type: 'string', required: true },
        projectId: { type: 'string', required: true },
        registry: { type: 'string', required: true },
        standard: { type: 'string', required: true },
      },
      tags: ['carbon', 'esg', 'sustainability', 'erc20'],
    });
  }

  getTemplates(): ContractTemplate[] {
    return Array.from(this.templates.values());
  }

  getTemplate(key: string): ContractTemplate | undefined {
    return this.templates.get(key);
  }

  async deployFromTemplate(
    templateKey: string,
    networkId: string,
    constructorArgs: Record<string, any>,
    options?: { verifySource?: boolean; tags?: string[] }
  ): Promise<SmartContract> {
    const template = this.templates.get(templateKey);
    if (!template) throw new Error(`Template ${templateKey} not found`);

    // Validate constructor args against schema
    this.validateConstructorArgs(template, constructorArgs);

    return this.blockchainService.deployContract({
      networkId,
      contractName: template.name,
      abi: template.abi,
      bytecode: template.bytecode,
      constructorArgs: Object.values(constructorArgs),
      standard: template.standard,
      verifySource: options?.verifySource,
      tags: [...template.tags, ...(options?.tags || [])],
    });
  }

  private validateConstructorArgs(template: ContractTemplate, args: Record<string, any>) {
    for (const [param, schema] of Object.entries(template.constructorArgsSchema)) {
      if (schema.required && !(param in args)) {
        throw new Error(`Required constructor argument missing: ${param}`);
      }
      if (param in args && schema.type && typeof args[param] !== schema.type) {
        throw new Error(`Constructor argument ${param} must be of type ${schema.type}`);
      }
    }
  }

  async upgradeContract(plan: ContractUpgradePlan): Promise<SmartContract> {
    const contract = await this.blockchainService.getContract(plan.contractId);
    if (!contract) throw new Error(`Contract ${plan.contractId} not found`);

    if (!contract.isProxy) {
      throw new Error('Contract is not upgradeable (not a proxy)');
    }

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const signer = this.blockchainService.getSigner(network.id);
    if (!signer) throw new Error(`No signer for network ${network.id}`);

    // Verify admin
    if (contract.adminAddress?.toLowerCase() !== plan.adminAddress.toLowerCase()) {
      throw new Error('Unauthorized: not contract admin');
    }

    // Upgrade via proxy admin
    const proxyAdmin = new ethers.Contract(
      contract.adminAddress!,
      ['function upgrade(address proxy, address implementation)'],
      signer
    );

    const tx = await proxyAdmin.upgrade(contract.address, plan.newImplementationAddress);
    await tx.wait();

    // Update contract record
    contract.implementationAddress = plan.newImplementationAddress;
    if (plan.newAbi) contract.abi = JSON.stringify(plan.newAbi);
    if (plan.newBytecode) contract.bytecode = plan.newBytecode;
    contract.metadata = {
      ...contract.metadata,
      lastUpgrade: {
        at: new Date().toISOString(),
        by: plan.adminAddress,
        description: plan.description,
        oldImplementation: contract.implementationAddress,
      },
    };

    return this.blockchainService['contractRepository'].save(contract);
  }

  async verifyContract(contractId: string): Promise<boolean> {
    return this.blockchainService.verifyContractSource(contractId);
  }

  async getContractEvents(
    contractId: string,
    eventName: string,
    fromBlock?: number,
    toBlock?: number,
    filters?: Record<string, any>
  ): Promise<any[]> {
    const contract = await this.blockchainService.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const provider = this.blockchainService.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    const abi = typeof contract.abi === 'string' ? JSON.parse(contract.abi) : contract.abi;
    const instance = new ethers.Contract(contract.address, abi, provider);

    const eventFragment = abi.find((f: any) => f.name === eventName && f.type === 'event');
    if (!eventFragment) throw new Error(`Event ${eventName} not found in contract ABI`);

    const filter = instance.filters[eventName](...Object.values(filters || {}));
    const events = await instance.queryFilter(filter, fromBlock || 0, toBlock || 'latest');

    return events.flatMap((event) => 'eventName' in event && event.args ? [{
      eventName: event.eventName,
      args: event.args,
      blockNumber: event.blockNumber,
      transactionHash: event.transactionHash,
      logIndex: event.index,
      timestamp: null, // Would need to fetch block timestamp
    }] : []);
  }

  async estimateGas(
    contractId: string,
    functionName: string,
    args: any[],
    options?: { value?: string; from?: string }
  ): Promise<{ gasLimit: string; gasPrice: string; estimatedCost: string }> {
    const contract = await this.blockchainService.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const provider = this.blockchainService.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    const abi = typeof contract.abi === 'string' ? JSON.parse(contract.abi) : contract.abi;
    const instance = new ethers.Contract(contract.address, abi, provider);

    const func = instance[functionName];
    if (!func) throw new Error(`Function ${functionName} not found`);

    const gasLimit = await func.estimateGas(...args, { value: options?.value || 0, from: options?.from });
    const feeData = await provider.getFeeData();
    const gasPrice = feeData.gasPrice ?? 0n;

    return {
      gasLimit: gasLimit.toString(),
      gasPrice: gasPrice.toString(),
      estimatedCost: (gasLimit * gasPrice).toString(),
    };
  }

  async simulateTransaction(
    contractId: string,
    functionName: string,
    args: any[],
    options?: { value?: string; from?: string; blockTag?: string }
  ): Promise<{ success: boolean; returnValue?: any; error?: string; gasUsed: string }> {
    const contract = await this.blockchainService.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const provider = this.blockchainService.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    const abi = typeof contract.abi === 'string' ? JSON.parse(contract.abi) : contract.abi;
    const instance = new ethers.Contract(contract.address, abi, provider);

    const func = instance[functionName];
    if (!func) throw new Error(`Function ${functionName} not found`);

    try {
      const result = await func.staticCall(...args, {
        value: options?.value || 0,
        from: options?.from,
        blockTag: options?.blockTag || 'latest',
      });

      return {
        success: true,
        returnValue: result,
        gasUsed: '0', // Static call doesn't return gas used
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        gasUsed: '0',
      };
    }
  }

  async getContractStorage(contractId: string, slot: string): Promise<string> {
    const contract = await this.blockchainService.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const provider = this.blockchainService.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    return provider.getStorage(contract.address, slot);
  }

  async getContractCode(contractId: string): Promise<string> {
    const contract = await this.blockchainService.getContract(contractId);
    if (!contract) throw new Error(`Contract ${contractId} not found`);

    const network = await this.blockchainService.getNetwork(contract.networkId);
    if (!network) throw new Error(`Network ${contract.networkId} not found`);

    const provider = this.blockchainService.getProvider(network.id);
    if (!provider) throw new Error(`No provider for network ${network.id}`);

    return provider.getCode(contract.address);
  }
}
