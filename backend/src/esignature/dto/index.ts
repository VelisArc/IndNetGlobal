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
} from 'class-validator';
import { Type, plainToInstance } from 'class-transformer';
import type {
  SignatureType,
  SignatureVerificationLevel,
  SignatureRequestStatus,
} from '../entities/signature-request.entity';

const SIGNATURE_TYPES: SignatureType[] = [
  'click-to-sign',
  'drawn',
  'typed',
  'uploaded',
  'biometric',
  'certificate',
];

const VERIFICATION_LEVELS: SignatureVerificationLevel[] = [
  'none',
  'email',
  'sms',
  'id',
  'certificate',
];

export class SignerDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsIn(SIGNATURE_TYPES)
  type!: SignatureType;

  @IsString()
  @IsIn(VERIFICATION_LEVELS)
  verificationLevel!: SignatureVerificationLevel;
}

export class FieldDto {
  @IsString()
  id!: string;

  @IsNumber()
  page!: number;

  @IsNumber()
  x!: number;

  @IsNumber()
  y!: number;

  @IsNumber()
  width!: number;

  @IsNumber()
  height!: number;

  @IsString()
  type!: 'signature' | 'initial' | 'date' | 'text' | 'checkbox';

  @IsString()
  signerId!: string;

  @IsBoolean()
  required!: boolean;

  @IsString()
  @IsOptional()
  value?: string;
}

export class CreateSignatureRequestDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsUrl()
  documentUrl!: string;

  @IsString()
  @IsOptional()
  documentHash?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SignerDto)
  signers!: SignerDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldDto)
  fields!: FieldDto[];

  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @IsBoolean()
  @IsOptional()
  reminderEnabled?: boolean;

  @IsNumber()
  @Min(1)
  @Max(720)
  @IsOptional()
  reminderIntervalHours?: number;
}

export class SignDocumentDto {
  @IsString()
  @IsNotEmpty()
  signatureData!: string;

  @IsString()
  @IsIn(SIGNATURE_TYPES)
  type!: SignatureType;

  @IsString()
  @IsIn(VERIFICATION_LEVELS)
  @IsOptional()
  verificationLevel?: SignatureVerificationLevel;

  @IsString()
  @IsOptional()
  ipAddress?: string;

  @IsString()
  @IsOptional()
  userAgent?: string;

  @IsString()
  @IsOptional()
  certificateId?: string;
}

export class SignatureResponseDto {
  id!: string;
  status!: SignatureRequestStatus;
  title!: string;
  documentUrl!: string;
  signers!: any[];
  createdAt!: Date;
  completedAt?: Date | null;

  static fromEntity(entity: any): SignatureResponseDto {
    const dto = new SignatureResponseDto();
    dto.id = entity.id;
    dto.status = entity.status;
    dto.title = entity.title;
    dto.documentUrl = entity.documentUrl;
    dto.signers = entity.signers || [];
    dto.createdAt = entity.createdAt;
    dto.completedAt = entity.completedAt;
    return dto;
  }
}
