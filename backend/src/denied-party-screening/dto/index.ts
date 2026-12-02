import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsDecimal,
  IsDateString,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
  Type,
} from 'class-validator';
import { Type as TransformType } from 'class-transformer';
import {
  ListType,
  ListSource,
  ListStatus,
  PartyType,
  ScreeningType,
  ScreeningStatus,
  MatchStatus,
  MatchConfidence,
} from '../entities';

export class CreateDeniedPartyListDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsEnum(ListType)
  listType: ListType;

  @IsEnum(ListSource)
  source: ListSource;

  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @IsOptional()
  @IsString()
  referenceNumber?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateDeniedPartyListDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ListStatus)
  status?: ListStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DeniedPartyListResponseDto {
  id: string;
  organizationId: string;
  listId: string;
  name: string;
  description: string;
  listType: ListType;
  source: ListSource;
  status: ListStatus;
  sourceUrl?: string;
  referenceNumber?: string;
  entryCount: number;
  lastUpdatedAt?: Date;
  lastSyncAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class ListDeniedPartyListsDto {
  @IsOptional()
  @IsString()
  listType?: ListType;

  @IsOptional()
  @IsString()
  source?: ListSource;

  @IsOptional()
  @IsString()
  status?: ListStatus;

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

export class CreateDeniedPartyEntryDto {
  @IsString()
  name: string;

  @IsEnum(PartyType)
  partyType: PartyType;

  @IsOptional()
  @IsString()
  aliases?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  nationality?: string;

  @IsOptional()
  @IsString()
  idNumber?: string;

  @IsOptional()
  @IsString()
  idType?: string;

  @IsOptional()
  @IsString()
  passportNumber?: string;

  @IsOptional()
  @IsString()
  vesselName?: string;

  @IsOptional()
  @IsString()
  imoNumber?: string;

  @IsOptional()
  @IsString()
  callsign?: string;

  @IsOptional()
  @IsString()
  aircraftTailNumber?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  program?: string;

  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsObject()
  additionalData?: Record<string, any>;

  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @IsOptional()
  @IsDateString()
  effectiveDate?: Date;

  @IsOptional()
  @IsDateString()
  expirationDate?: Date;
}

export class DeniedPartyEntryResponseDto {
  id: string;
  organizationId: string;
  listId: string;
  entryId: string;
  name: string;
  partyType: PartyType;
  aliases?: string;
  address?: string;
  country?: string;
  countryCode?: string;
  idNumber?: string;
  vesselName?: string;
  imoNumber?: string;
  designation?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateScreeningRecordDto {
  @IsEnum(ScreeningType)
  screeningType: ScreeningType;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsObject()
  entityAttributes?: Record<string, any>;

  @IsOptional()
  @IsArray()
  listsScreened?: string[];

  @IsOptional()
  @IsString()
  screeningNotes?: string;
}

export class ScreeningRecordResponseDto {
  id: string;
  organizationId: string;
  screeningId: string;
  screeningType: ScreeningType;
  status: ScreeningStatus;
  entityName: string;
  entityType?: string;
  entityId?: string;
  totalMatches: number;
  truePositives: number;
  falsePositives: number;
  matchScore: number;
  screeningNotes?: string;
  reviewedAt?: Date;
  reviewNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ListScreeningRecordsDto {
  @IsOptional()
  @IsString()
  screeningType?: ScreeningType;

  @IsOptional()
  @IsString()
  status?: ScreeningStatus;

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

export class ScreeningMatchResponseDto {
  id: string;
  screeningRecordId: string;
  matchId: string;
  matchedName: string;
  listName?: string;
  listType?: string;
  confidence: MatchConfidence;
  similarityScore: number;
  matchStatus: MatchStatus;
  matchReason?: string;
  analystDecision?: string;
  analystNotes?: string;
  decidedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class UpdateScreeningMatchDto {
  @IsOptional()
  @IsEnum(MatchStatus)
  matchStatus?: MatchStatus;

  @IsOptional()
  @IsString()
  analystDecision?: string;

  @IsOptional()
  @IsString()
  analystNotes?: string;
}

export class ScreenEntityDto {
  @IsEnum(ScreeningType)
  screeningType: ScreeningType;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsObject()
  entityAttributes?: Record<string, any>;

  @IsOptional()
  @IsArray()
  listsScreened?: string[];
}

export class ScreeningResultDto {
  screeningId: string;
  entityName: string;
  status: ScreeningStatus;
  totalMatches: number;
  truePositives: number;
  falsePositives: number;
  matchScore: number;
  matches: ScreeningMatchResponseDto[];
}

export class DeniedPartyStatsDto {
  totalLists: number;
  activeLists: number;
  totalEntries: number;
  entriesByType: Record<PartyType, number>;
  entriesByCountry: Record<string, number>;
  totalScreenings: number;
  screeningsByType: Record<ScreeningType, number>;
  screeningsByStatus: Record<ScreeningStatus, number>;
  totalMatches: number;
  matchesByStatus: Record<MatchStatus, number>;
  matchesByConfidence: Record<MatchConfidence, number>;
  truePositives: number;
  falsePositives: number;
  pendingReviews: number;
  recentScreenings: ScreeningRecordResponseDto[];
}
