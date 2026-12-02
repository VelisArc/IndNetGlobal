import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AUCTION_TYPES } from '../entities/auction.entity';
import type { AuctionType } from '../entities/auction.entity';

export class AuctionItemInputDto {
  @IsString()
  @MaxLength(240)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sku?: string;

  @IsOptional()
  @IsString()
  specification?: string;

  @IsNumber()
  @Min(0.0001)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  target_unit_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floor_unit_price?: number;
}

export class AuctionSettingsDto {
  @IsOptional()
  @IsBoolean()
  anonymous_bids?: boolean;

  @IsOptional()
  @IsBoolean()
  auto_bid_enabled?: boolean;

  @IsOptional()
  @IsIn(['rank', 'flag'])
  rank_display?: 'rank' | 'flag';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  min_bid_decrement_pct?: number;
}

export class CreateAuctionDto {
  @IsString()
  @MaxLength(240)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AUCTION_TYPES as unknown as string[])
  type?: AuctionType;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsDateString()
  starts_at: string;

  @IsDateString()
  ends_at: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  anti_sniping_minutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  max_extensions?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reserve_price?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  payment_terms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  incoterms?: string;

  @IsOptional()
  @IsUUID()
  rfx_id?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AuctionSettingsDto)
  settings?: AuctionSettingsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AuctionItemInputDto)
  items?: AuctionItemInputDto[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  invited_supplier_ids?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  invited_emails?: string[];
}

export class UpdateAuctionDto {
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  starts_at?: string;

  @IsOptional()
  @IsDateString()
  ends_at?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reserve_price?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  payment_terms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  incoterms?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AuctionSettingsDto)
  settings?: AuctionSettingsDto;
}

export class AddItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AuctionItemInputDto)
  items: AuctionItemInputDto[];
}

export class InviteParticipantsDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  supplier_ids?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  emails?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvitedParticipantDto)
  participants?: InvitedParticipantDto[];
}

export class InvitedParticipantDto {
  @IsOptional()
  @IsUUID('4')
  supplier_id?: string;

  @IsOptional()
  @IsUUID('4')
  user_id?: string;

  @IsString()
  @MaxLength(240)
  supplier_name: string;

  @IsString()
  @MaxLength(255)
  contact_email: string;
}

export class SetAutoBidDto {
  @IsNumber()
  @Min(0)
  max_auto_bid: number;
}

export class PlaceBidDto {
  /** Omit for a whole-auction (bundle) bid. */
  @IsOptional()
  @IsUUID('4')
  item_id?: string;

  @IsNumber()
  @Min(0)
  unit_price: number;

  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  quantity?: number;

  @IsOptional()
  @IsString()
  note?: string;
}

export class AwardBidDto {
  @IsUUID('4')
  bid_id: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
