import {
  IsBoolean,
  IsDateString,
  IsDecimal,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export const FREQUENCIES = ['monthly', 'quarterly', 'annual', 'on_demand'];
export const PURPOSES = ['invoice', 'salary', 'vendor', 'utility', 'tax', 'loan', 'dividend', 'other'];
export const PROTOCOLS = ['EBICS', 'SWIFT', 'H2H', 'API', 'MANUAL'];

export class CreatePaymentMandateDto {
  @IsString()
  @IsNotEmpty()
  mandate_code!: string;

  @IsString()
  @IsNotEmpty()
  beneficiary_name!: string;

  @IsString()
  @IsOptional()
  beneficiary_account?: string;

  @IsString()
  @IsOptional()
  beneficiary_bank?: string;

  @IsString()
  @IsOptional()
  beneficiary_bic_swift?: string;

  @IsString()
  @IsOptional()
  beneficiary_iban?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0.01)
  @IsOptional()
  amount?: number;

  @IsIn(FREQUENCIES)
  @IsOptional()
  payment_frequency?: string;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @IsOptional()
  reference_template?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePaymentMandateDto {
  @IsString()
  @IsOptional()
  beneficiary_name?: string;

  @IsString()
  @IsOptional()
  beneficiary_account?: string;

  @IsString()
  @IsOptional()
  beneficiary_bank?: string;

  @IsString()
  @IsOptional()
  beneficiary_bic_swift?: string;

  @IsString()
  @IsOptional()
  beneficiary_iban?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0.01)
  @IsOptional()
  amount?: number;

  @IsIn(FREQUENCIES)
  @IsOptional()
  payment_frequency?: string;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @IsOptional()
  reference_template?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateBankProfileDto {
  @IsString()
  @IsNotEmpty()
  bank_code!: string;

  @IsString()
  @IsNotEmpty()
  bank_name!: string;

  @IsString()
  @IsOptional()
  bic_swift?: string;

  @IsString()
  @IsOptional()
  our_iban?: string;

  @IsIn(PROTOCOLS)
  @IsOptional()
  protocol?: string;

  @IsString()
  @IsOptional()
  endpoint_url?: string;

  @IsString()
  @IsOptional()
  credentials_ref?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateBankProfileDto {
  @IsString()
  @IsOptional()
  bank_name?: string;

  @IsString()
  @IsOptional()
  bic_swift?: string;

  @IsString()
  @IsOptional()
  our_iban?: string;

  @IsIn(PROTOCOLS)
  @IsOptional()
  protocol?: string;

  @IsString()
  @IsOptional()
  endpoint_url?: string;

  @IsString()
  @IsOptional()
  credentials_ref?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreatePaymentRunDto {
  @IsString()
  @IsOptional()
  currency?: string;

  @IsUUID()
  @IsOptional()
  bank_profile_id?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ApproveRunDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ReleaseRunDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ExecuteRunDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class CancelRunDto {
  @IsString()
  @IsOptional()
  reason?: string;
}

export class CreatePaymentDto {
  @IsUUID()
  @IsOptional()
  run_id?: string;

  @IsUUID()
  @IsOptional()
  mandate_id?: string;

  @IsString()
  @IsNotEmpty()
  beneficiary_name!: string;

  @IsString()
  @IsOptional()
  beneficiary_account?: string;

  @IsString()
  @IsOptional()
  beneficiary_bank?: string;

  @IsString()
  @IsOptional()
  beneficiary_bic_swift?: string;

  @IsString()
  @IsOptional()
  beneficiary_iban?: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @IsOptional()
  payment_reference?: string;

  @IsString()
  @IsOptional()
  end_to_end_id?: string;

  @IsDateString()
  @IsOptional()
  mandated_execution_date?: string;

  @IsUUID()
  @IsOptional()
  bank_profile_id?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ConfirmPaymentDto {
  @IsString()
  confirmation_reference!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RejectPaymentDto {
  @IsString()
  @IsNotEmpty()
  rejection_reason!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class GenerateFileDto {
  @IsString()
  @IsOptional()
  file_name?: string;
}

export class TransmitFileDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class AcknowledgeFileDto {
  @IsString()
  @IsNotEmpty()
  acknowledgement_reference!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ListQueryDto {
  @IsOptional()
  status?: string;

  @IsOptional()
  page?: string;

  @IsOptional()
  limit?: string;

  @IsOptional()
  bank_profile_id?: string;

  @IsOptional()
  mandate_id?: string;

  @IsOptional()
  run_id?: string;

  @IsOptional()
  from_date?: string;

  @IsOptional()
  to_date?: string;

  @IsOptional()
  isActive?: string;
}
