import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsDecimal,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ContractType,
  AuditStatus,
  RiskLevel,
  Severity,
  RemediationStatus,
} from '../entities';

export class CreateSmartContractAuditDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsString()
  contractAddress: string;

  @IsEnum(ContractType)
  contractType: ContractType;

  @IsOptional()
  @IsString()
  contractName?: string;

  @IsOptional()
  @IsString()
  compilerVersion?: string;

  @IsOptional()
  @IsString()
  optimizationEnabled?: string;

  @IsOptional()
  @IsString()
  license?: string;

  @IsOptional()
  @IsObject()
  sourceCode?: Record<string, any>;

  @IsOptional()
  @IsObject()
  abi?: Record<string, any>;

  @IsOptional()
  @IsString()
  bytecode?: string;

  @IsOptional()
  @IsString()
  deployedBytecode?: string;

  @IsOptional()
  @IsObject()
  auditMetadata?: Record<string, any>;
}

export class UpdateSmartContractAuditDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AuditStatus)
  status?: AuditStatus;

  @IsOptional()
  @IsObject()
  auditMetadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  toolResults?: Record<string, any>;

  @IsOptional()
  @IsObject()
  summary?: Record<string, any>;
}

export class AuditResponseDto {
  id: string;
  organizationId: string;
  auditId: string;
  name: string;
  description: string;
  contractAddress: string;
  contractType: ContractType;
  contractName?: string;
  compilerVersion?: string;
  status: AuditStatus;
  securityScore: number;
  riskScore: number;
  totalFindings: number;
  criticalFindings: number;
  highFindings: number;
  mediumFindings: number;
  lowFindings: number;
  infoFindings: number;
  startedAt?: Date;
  completedAt?: Date;
  durationSeconds?: number;
  createdAt: Date;
  updatedAt: Date;
}

export class ListSmartContractAuditsDto {
  @IsOptional()
  @IsString()
  status?: AuditStatus;

  @IsOptional()
  @IsString()
  contractType?: ContractType;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateContractVulnerabilityDto {
  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsEnum(Severity)
  severity: Severity;

  @IsEnum(RiskLevel)
  riskLevel: RiskLevel;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  subcategory?: string;

  @IsOptional()
  @IsString()
  cweId?: string;

  @IsOptional()
  @IsString()
  owaspCategory?: string;

  @IsOptional()
  @IsString()
  swcRegistryId?: string;

  @IsOptional()
  @IsString()
  contractName?: string;

  @IsOptional()
  @IsString()
  functionName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  lineNumber?: number;

  @IsOptional()
  @IsString()
  codeSnippet?: string;

  @IsOptional()
  @IsObject()
  location?: Record<string, any>;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  impact?: Record<string, any>;

  @IsOptional()
  @IsString()
  remediation?: string;

  @IsOptional()
  @IsObject()
  remediationCode?: Record<string, any>;

  @IsOptional()
  @IsString()
  references?: string;

  @IsOptional()
  @IsBoolean()
  isExploitable?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  cvssScore?: number;

  @IsOptional()
  @IsObject()
  cvssVector?: Record<string, any>;

  @IsOptional()
  @IsString()
  detectedBy?: string;

  @IsOptional()
  @IsBoolean()
  falsePositive?: boolean;
}

export class CreateAuditFindingDto {
  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsEnum(Severity)
  severity: Severity;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  subcategory?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsString()
  recommendation?: string;

  @IsOptional()
  @IsString()
  references?: string;

  @IsOptional()
  @IsBoolean()
  isExploitable?: boolean;

  @IsOptional()
  @IsBoolean()
  falsePositive?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateContractRemediationDto {
  @IsUUID()
  vulnerabilityId: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsString()
  originalCode: string;

  @IsString()
  remediatedCode: string;

  @IsOptional()
  @IsString()
  diff?: string;

  @IsOptional()
  @IsEnum(Severity)
  severity?: Severity;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  assignedToName?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  estimatedEffort?: string;

  @IsOptional()
  @IsObject()
  verificationSteps?: Record<string, any>;

  @IsOptional()
  @IsObject()
  testCases?: Record<string, any>;
}

export class UpdateContractRemediationDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(RemediationStatus)
  status?: RemediationStatus;

  @IsOptional()
  @IsString()
  verificationResult?: string;

  @IsOptional()
  @IsObject()
  testCases?: Record<string, any>;
}

export class AuditStatsDto {
  totalAudits: number;
  pendingAudits: number;
  inProgressAudits: number;
  completedAudits: number;
  failedAudits: number;
  totalFindings: number;
  criticalFindings: number;
  highFindings: number;
  mediumFindings: number;
  lowFindings: number;
  infoFindings: number;
  averageSecurityScore: number;
  averageRiskScore: number;
  auditsByType: Record<ContractType, number>;
  findingsBySeverity: Record<Severity, number>;
  recentAudits: AuditResponseDto[];
}

export class SecurityScoreBreakdownDto {
  contractAddress: string;
  contractName?: string;
  securityScore: number;
  riskScore: number;
  totalFindings: number;
  criticalFindings: number;
  highFindings: number;
  lastAuditDate?: Date;
  status: AuditStatus;
}
