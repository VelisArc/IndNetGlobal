import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RazorpayCheckoutDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  plan_id?: string;

  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  interval?: 'monthly' | 'yearly';
}

export class PayUCheckoutDto extends RazorpayCheckoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customer_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  customer_phone?: string;

  // Accepted for compatibility; production callback policy overrides them.
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  surl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  furl?: string;
}
