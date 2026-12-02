import {
  IsString,
  IsEmail,
  IsOptional,
  IsArray,
  ValidateNested,
  IsDateString,
  IsUrl,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsNotEmpty,
  IsIn,
  IsEnum,
} from 'class-validator';
import { Type, plainToInstance } from 'class-transformer';
import type {
  EdiProtocol,
  EdiPartnerStatus,
  EdiDirection,
  EdiInterchangeStatus,
  EdiTransactionType,
  EdiTransactionStatus,
  EdiMappingStatus,
  EdiAckStatus,
} from '../entities';

const EDI_PROTOCOLS: EdiProtocol[] = ['x12', 'edifact'];
const PARTNER_STATUSES: EdiPartnerStatus[] = [
  'active',
  'inactive',
  'pending',
  'suspended',
];
const DIRECTIONS: EdiDirection[] = ['inbound', 'outbound'];
const INTERCHANGE_STATUSES: EdiInterchangeStatus[] = [
  'received',
  'processing',
  'processed',
  'failed',
  'acknowledged',
];
const TRANSACTION_TYPES: EdiTransactionType[] = [
  '850',
  '810',
  '856',
  '997',
  '855',
  '846',
  '820',
];
const TRANSACTION_STATUSES: EdiTransactionStatus[] = [
  'pending',
  'mapped',
  'internal_created',
  'failed',
];
const MAPPING_STATUSES: EdiMappingStatus[] = ['active', 'inactive', 'draft'];
const ACK_STATUSES: EdiAckStatus[] = ['accepted', 'rejected', 'partial', 'pending'];

/* ---------------------------------------------------------------- Partners */

export class EdiPartnerDto {
  @IsString()
  @IsNotEmpty()
  partnerCode!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  contactName?: string | null;

  @IsEmail()
  @IsOptional()
  contactEmail?: string | null;

  @IsEnum(EDI_PROTOCOLS)
  protocol!: EdiProtocol;

  @IsString()
  @IsNotEmpty()
  senderId!: string;

  @IsString()
  @IsNotEmpty()
  receiverId!: string;

  @IsString()
  @IsOptional()
  qualifierSender?: string;

  @IsString()
  @IsOptional()
  qualifierReceiver?: string;

  @IsString()
  @IsOptional()
  communicationMethod?: string;

  @IsUrl()
  @IsOptional()
  as2Endpoint?: string | null;

  @IsString()
  @IsOptional()
  as2From?: string | null;

  @IsString()
  @IsOptional()
  as2To?: string | null;

  @IsString()
  @IsOptional()
  certificateRef?: string | null;

  @IsOptional()
  sftpConfig?: {
    host: string;
    port: number;
    username: string;
    keyRef: string;
  } | null;

  @IsBoolean()
  @IsOptional()
  isProduction?: boolean;

  @IsEnum(PARTNER_STATUSES)
  @IsOptional()
  status?: EdiPartnerStatus;

  @IsString()
  @IsOptional()
  notes?: string | null;
}

export class EdiPartnerResponseDto {
  id!: string;
  organizationId!: string;
  partnerCode!: string;
  name!: string;
  contactName?: string | null;
  contactEmail?: string | null;
  protocol!: EdiProtocol;
  senderId!: string;
  receiverId!: string;
  qualifierSender!: string;
  qualifierReceiver!: string;
  communicationMethod!: string;
  as2Endpoint?: string | null;
  as2From?: string | null;
  as2To?: string | null;
  certificateRef?: string | null;
  sftpConfig?: any;
  isProduction!: boolean;
  status!: EdiPartnerStatus;
  createdBy!: string;
  notes?: string | null;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(entity: any): EdiPartnerResponseDto {
    const dto = new EdiPartnerResponseDto();
    dto.id = entity.id;
    dto.organizationId = entity.organizationId;
    dto.partnerCode = entity.partnerCode;
    dto.name = entity.name;
    dto.contactName = entity.contactName;
    dto.contactEmail = entity.contactEmail;
    dto.protocol = entity.protocol;
    dto.senderId = entity.senderId;
    dto.receiverId = entity.receiverId;
    dto.qualifierSender = entity.qualifierSender;
    dto.qualifierReceiver = entity.qualifierReceiver;
    dto.communicationMethod = entity.communicationMethod;
    dto.as2Endpoint = entity.as2Endpoint;
    dto.as2From = entity.as2From;
    dto.as2To = entity.as2To;
    dto.certificateRef = entity.certificateRef;
    dto.sftpConfig = entity.sftpConfig;
    dto.isProduction = entity.isProduction;
    dto.status = entity.status;
    dto.createdBy = entity.createdBy;
    dto.notes = entity.notes;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}

export class ListEdiPartnersQuery {
  @IsOptional()
  @IsString()
  status?: EdiPartnerStatus;

  @IsOptional()
  @IsString()
  protocol?: EdiProtocol;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

/* ------------------------------------------------------------- Interchanges */

export class EdiInterchangeResponseDto {
  id!: string;
  organizationId!: string;
  partnerId!: string;
  partnerName?: string;
  direction!: EdiDirection;
  protocol!: string;
  controlNumber!: string;
  senderId!: string;
  receiverId!: string;
  status!: EdiInterchangeStatus;
  rawPayload?: string | null;
  functionalGroups?: any;
  receivedAt?: Date | null;
  processedAt?: Date | null;
  errorMessage?: string | null;
  ackSent!: boolean;
  createdBy!: string;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(entity: any): EdiInterchangeResponseDto {
    const dto = new EdiInterchangeResponseDto();
    dto.id = entity.id;
    dto.organizationId = entity.organizationId;
    dto.partnerId = entity.partnerId;
    dto.partnerName = entity.partner?.name;
    dto.direction = entity.direction;
    dto.protocol = entity.protocol;
    dto.controlNumber = entity.controlNumber;
    dto.senderId = entity.senderId;
    dto.receiverId = entity.receiverId;
    dto.status = entity.status;
    dto.rawPayload = entity.rawPayload;
    dto.functionalGroups = entity.functionalGroups;
    dto.receivedAt = entity.receivedAt;
    dto.processedAt = entity.processedAt;
    dto.errorMessage = entity.errorMessage;
    dto.ackSent = entity.ackSent;
    dto.createdBy = entity.createdBy;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}

export class ListEdiInterchangesQuery {
  @IsOptional()
  @IsString()
  partnerId?: string;

  @IsOptional()
  @IsString()
  direction?: EdiDirection;

  @IsOptional()
  @IsString()
  status?: EdiInterchangeStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

/* ------------------------------------------------------------- Transactions */

export class EdiTransactionResponseDto {
  id!: string;
  organizationId!: string;
  interchangeId!: string;
  transactionType!: EdiTransactionType;
  transactionControlNumber!: string;
  status!: EdiTransactionStatus;
  parsedData?: any;
  internalDocumentId?: string | null;
  internalDocumentType?: string | null;
  errorMessage?: string | null;
  mappedAt?: Date | null;
  createdAt!: Date;

  static fromEntity(entity: any): EdiTransactionResponseDto {
    const dto = new EdiTransactionResponseDto();
    dto.id = entity.id;
    dto.organizationId = entity.organizationId;
    dto.interchangeId = entity.interchangeId;
    dto.transactionType = entity.transactionType;
    dto.transactionControlNumber = entity.transactionControlNumber;
    dto.status = entity.status;
    dto.parsedData = entity.parsedData;
    dto.internalDocumentId = entity.internalDocumentId;
    dto.internalDocumentType = entity.internalDocumentType;
    dto.errorMessage = entity.errorMessage;
    dto.mappedAt = entity.mappedAt;
    dto.createdAt = entity.createdAt;
    return dto;
  }
}

export class ListEdiTransactionsQuery {
  @IsOptional()
  @IsString()
  interchangeId?: string;

  @IsOptional()
  @IsString()
  transactionType?: EdiTransactionType;

  @IsOptional()
  @IsString()
  status?: EdiTransactionStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

/* ------------------------------------------------------------- Mapping */

export class EdiMappingDto {
  @IsString()
  @IsNotEmpty()
  mappingName!: string;

  @IsIn(DIRECTIONS)
  direction!: EdiDirection;

  @IsString()
  @IsNotEmpty()
  transactionType!: string;

  @IsString()
  sourceProtocol!: string;

  @IsOptional()
  sourceSchema?: Record<string, any>;

  @IsOptional()
  targetSchema?: Record<string, any>;

  @IsArray()
  fieldMappings!: Array<{
    sourceField: string;
    targetField: string;
    transform?: string;
    defaultValue?: string;
    required: boolean;
  }>;

  @IsString()
  @IsOptional()
  description?: string | null;

  @IsEnum(MAPPING_STATUSES)
  @IsOptional()
  status?: EdiMappingStatus;
}

export class EdiMappingResponseDto {
  id!: string;
  organizationId!: string;
  mappingName!: string;
  direction!: string;
  transactionType!: string;
  sourceProtocol!: string;
  sourceSchema?: any;
  targetSchema?: any;
  fieldMappings!: any;
  description?: string | null;
  status!: EdiMappingStatus;
  createdBy!: string;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(entity: any): EdiMappingResponseDto {
    const dto = new EdiMappingResponseDto();
    dto.id = entity.id;
    dto.organizationId = entity.organizationId;
    dto.mappingName = entity.mappingName;
    dto.direction = entity.direction;
    dto.transactionType = entity.transactionType;
    dto.sourceProtocol = entity.sourceProtocol;
    dto.sourceSchema = entity.sourceSchema;
    dto.targetSchema = entity.targetSchema;
    dto.fieldMappings = entity.fieldMappings;
    dto.description = entity.description;
    dto.status = entity.status;
    dto.createdBy = entity.createdBy;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}

export class ListEdiMappingsQuery {
  @IsOptional()
  @IsString()
  direction?: string;

  @IsOptional()
  @IsString()
  transactionType?: string;

  @IsOptional()
  @IsString()
  status?: EdiMappingStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

/* ------------------------------------------------------------- Acknowledgments */

export class EdiAcknowledgmentResponseDto {
  id!: string;
  organizationId!: string;
  interchangeId!: string;
  ackType!: string;
  ackControlNumber!: string;
  status!: EdiAckStatus;
  transactionAcceptedCount!: number;
  transactionRejectedCount!: number;
  errorNotes?: any;
  rawAckPayload?: string | null;
  sentAt?: Date | null;
  createdAt!: Date;

  static fromEntity(entity: any): EdiAcknowledgmentResponseDto {
    const dto = new EdiAcknowledgmentResponseDto();
    dto.id = entity.id;
    dto.organizationId = entity.organizationId;
    dto.interchangeId = entity.interchangeId;
    dto.ackType = entity.ackType;
    dto.ackControlNumber = entity.ackControlNumber;
    dto.status = entity.status;
    dto.transactionAcceptedCount = entity.transactionAcceptedCount;
    dto.transactionRejectedCount = entity.transactionRejectedCount;
    dto.errorNotes = entity.errorNotes;
    dto.rawAckPayload = entity.rawAckPayload;
    dto.sentAt = entity.sentAt;
    dto.createdAt = entity.createdAt;
    return dto;
  }
}

/* ------------------------------------------------------------- Parse / Generate */

export class ParseEdiDto {
  @IsString()
  @IsNotEmpty()
  partnerId!: string;

  @IsEnum(EDI_PROTOCOLS)
  protocol!: EdiProtocol;

  @IsString()
  @IsNotEmpty()
  payload!: string;

  @IsBoolean()
  @IsOptional()
  autoAck?: boolean;
}

export class ParseEdiResultDto {
  interchangeId!: string;
  controlNumber!: string;
  transactionCount!: number;
  status!: string;
}

export class GenerateEdiDto {
  @IsString()
  @IsNotEmpty()
  partnerId!: string;

  @IsEnum(EDI_PROTOCOLS)
  protocol!: EdiProtocol;

  @IsString()
  @IsNotEmpty()
  transactionType!: EdiTransactionType;

  @IsString()
  @IsNotEmpty()
  controlNumber!: string;

  @IsString()
  @IsNotEmpty()
  senderId!: string;

  @IsString()
  @IsNotEmpty()
  receiverId!: string;

  @IsString()
  @IsNotEmpty()
  transactionSet!: string;
}

export class GenerateEdiResultDto {
  interchangeId!: string;
  controlNumber!: string;
  payload!: string;
}

export class SendAckDto {
  @IsString()
  @IsNotEmpty()
  interchangeId!: string;

  @IsString()
  @IsNotEmpty()
  ackType!: '997' | '999' | 'functional';

  @IsEnum(ACK_STATUSES)
  status!: EdiAckStatus;

  @IsOptional()
  errorNotes?: Array<{
    segment: string;
    element: string;
    code: string;
    description: string;
  }>;
}
