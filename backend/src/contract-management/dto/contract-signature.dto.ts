import {
  IsString,
  IsOptional,
  IsEnum,
  IsEmail,
  IsArray,
  IsObject,
  IsDate,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SignatureType,
  SignatureStatus,
  SignatureProvider,
} from '../entities/contract-signature.entity';

export class SignerDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  company?: string;

  @ApiPropertyOptional({ enum: SignatureType })
  @IsOptional()
  @IsEnum(SignatureType)
  type?: SignatureType;

  @ApiPropertyOptional({ enum: SignatureProvider })
  @IsOptional()
  @IsEnum(SignatureProvider)
  provider?: SignatureProvider;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerReference?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  order: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredFields?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authenticationMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authenticationLevel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ReminderScheduleDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  intervals?: number[];
}

export class InitiateSignatureDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SignerDto)
  signers: SignerDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ReminderScheduleDto)
  reminderSchedule?: ReminderScheduleDto;
}

export class UpdateContractSignatureDto {
  @ApiPropertyOptional({ enum: SignatureStatus })
  @IsOptional()
  @IsEnum(SignatureStatus)
  status?: SignatureStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  signatureData?: {
    signature: string;
    initials?: string;
    signedFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  userAgent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  geolocation?: {
    lat: number;
    lng: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  certificate?: string;
}

export class ContractSignatureQueryDto {
  @ApiPropertyOptional({ enum: SignatureStatus })
  @IsOptional()
  @IsEnum(SignatureStatus)
  status?: SignatureStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export { InitiateSignatureDto as CreateContractSignatureDto, InitiateSignatureDto as CreateSignatureDto };
