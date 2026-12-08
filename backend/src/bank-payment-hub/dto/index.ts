import {
  IsArray,
  IsBoolean,
  IsDate,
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
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const BANK_ACCOUNT_TYPES = [
  'operating',
  'savings',
  'deposit',
  'foreign_currency',
] as const;
export const BANK_ACCOUNT_STATUSES = ['active', 'frozen', 'closed', 'pending'] as const;
export const CONNECTION_STATUSES = ['connected', 'disconnected', 'error', 'pending'] as const;
export const PAYMENT_FILE_STATUSES = [
  'draft',
  'generated',
  'sent',
  'acknowledged',
  'rejected',
] as const;
export const PAYMENT_INSTRUCTION_STATUSES = [
  'draft',
  'approved',
  'in_payment',
  'executed',
  'failed',
  'reversed',
] as const;
export const STATEMENT_STATUSES = ['open', 'reconciled', 'closed'] as const;
export const RECONCILIATION_STATUSES = ['matched', 'partial', 'unmatched'] as const;
export const DEBIT_CREDIT = ['DBIT', 'CRDT'] as const;

export class CreateBankAccountDto {
  @IsString()
  @IsNotEmpty()
  bankName!: string;

  @IsString()
  @IsNotEmpty()
  accountNumber!: string;

  @IsString()
  @IsOptional()
  iban?: string;

  @IsString()
  @IsOptional()
  swiftBic?: string;

  @IsString()
  @IsOptional()
  routingNumber?: string;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsIn(BANK_ACCOUNT_TYPES)
  @IsOptional()
  accountType?: BankAccountType;

  @IsIn(BANK_ACCOUNT_STATUSES)
  @IsOptional()
  status?: BankAccountStatus;

  @IsNumber()
  @Min(0)
  @IsOptional()
  currentBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  availableBalance?: number;

  @IsBoolean()
  @IsOptional()
  defaultAccount?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export type BankAccountType = (typeof BANK_ACCOUNT_TYPES)[number];
export type BankAccountStatus = (typeof BANK_ACCOUNT_STATUSES)[number];

export class UpdateBankAccountDto {
  @IsString()
  @IsOptional()
  bankName?: string;

  @IsString()
  @IsOptional()
  accountNumber?: string;

  @IsString()
  @IsOptional()
  iban?: string;

  @IsString()
  @IsOptional()
  swiftBic?: string;

  @IsString()
  @IsOptional()
  routingNumber?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsIn(BANK_ACCOUNT_TYPES)
  @IsOptional()
  accountType?: BankAccountType;

  @IsIn(BANK_ACCOUNT_STATUSES)
  @IsOptional()
  status?: BankAccountStatus;

  @IsNumber()
  @Min(0)
  @IsOptional()
  currentBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  availableBalance?: number;

  @IsBoolean()
  @IsOptional()
  defaultAccount?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateBankConnectionDto {
  @IsUUID()
  bankAccountId!: string;

  @IsIn(CONNECTION_STATUSES)
  @IsOptional()
  channel?: 'ebics' | 'host_to_host' | 'api' | 'file' | 'swift';

  @IsString()
  @IsNotEmpty()
  endpointUrl!: string;

  @IsString()
  @IsOptional()
  subscriberId?: string;

  @IsString()
  @IsOptional()
  operatorId?: string;

  @IsString()
  @IsOptional()
  partnerId?: string;

  @IsString()
  @IsOptional()
  credentialsRef?: string;

  @IsIn(CONNECTION_STATUSES)
  @IsOptional()
  status?: ConnectionStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export class UpdateBankConnectionDto {
  @IsString()
  @IsOptional()
  endpointUrl?: string;

  @IsString()
  @IsOptional()
  subscriberId?: string;

  @IsString()
  @IsOptional()
  operatorId?: string;

  @IsString()
  @IsOptional()
  partnerId?: string;

  @IsString()
  @IsOptional()
  credentialsRef?: string;

  @IsIn(CONNECTION_STATUSES)
  @IsOptional()
  status?: ConnectionStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreatePaymentFileDto {
  @IsUUID()
  bankAccountId!: string;

  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePaymentInstructionDto)
  payments!: CreatePaymentInstructionDto[];
}

export class CreatePaymentInstructionDto {
  @IsString()
  @IsNotEmpty()
  paymentReference!: string;

  @IsString()
  @IsNotEmpty()
  beneficiaryName!: string;

  @IsString()
  @IsNotEmpty()
  beneficiaryAccount!: string;

  @IsString()
  @IsOptional()
  beneficiaryIban?: string;

  @IsString()
  @IsOptional()
  beneficiarySwift?: string;

  @IsString()
  @IsOptional()
  beneficiaryBank?: string;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsDate()
  valueDate!: Date;

  @IsString()
  @IsOptional()
  instructionType?: string;

  @IsString()
  @IsOptional()
  remittanceInfo?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePaymentFileDto {
  @IsString()
  @IsOptional()
  fileName?: string;

  @IsIn(PAYMENT_FILE_STATUSES)
  @IsOptional()
  status?: PaymentFileStatus;

  @IsString()
  @IsOptional()
  bankReference?: string;

  @IsString()
  @IsOptional()
  errorMessage?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class GeneratePaymentFileDto {
  @IsUUID()
  bankAccountId!: string;

  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @IsArray()
  @IsUUID('4', { each: true })
  paymentInstructionIds!: string[];

  @IsString()
  @IsOptional()
  currency?: string;
}

export class SendPaymentFileDto {
  @IsString()
  @IsOptional()
  bankReference?: string;
}

export class CreateBankStatementDto {
  @IsUUID()
  bankAccountId!: string;

  @IsString()
  @IsNotEmpty()
  statementNumber!: string;

  @IsDate()
  statementDate!: Date;

  @IsNumber()
  openingBalance!: number;

  @IsNumber()
  closingBalance!: number;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsString()
  @IsOptional()
  fileContent?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateStatementTransactionDto {
  @IsUUID()
  statementId!: string;

  @IsString()
  @IsNotEmpty()
  bankReference!: string;

  @IsDate()
  transactionDate!: Date;

  @IsDate()
  valueDate!: Date;

  @IsIn(DEBIT_CREDIT)
  debitCredit!: 'DBIT' | 'CRDT';

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsString()
  @IsOptional()
  counterpartyName?: string;

  @IsString()
  @IsOptional()
  counterpartyAccount?: string;

  @IsString()
  @IsOptional()
  bankTransactionCode?: string;

  @IsString()
  @IsOptional()
  remittanceInfo?: string;

  @IsNumber()
  balanceAfter!: number;
}

export class AutoReconcileDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  amountTolerance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDateDiffDays?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  minScore?: number;
}

export class ManualReconcileDto {
  @IsUUID()
  statementTransactionId!: string;

  @IsUUID()
  paymentInstructionId!: string;

  @IsNumber()
  @Min(0.01)
  amountMatched!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ListBankAccountsDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @IsOptional()
  page?: number;

  @IsNumber()
  @IsOptional()
  limit?: number;
}

export class ListPaymentsDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  bankAccountId?: string;

  @IsNumber()
  @IsOptional()
  page?: number;

  @IsNumber()
  @IsOptional()
  limit?: number;
}

export type PaymentFileStatus = (typeof PAYMENT_FILE_STATUSES)[number];
export type PaymentInstructionStatus = (typeof PAYMENT_INSTRUCTION_STATUSES)[number];
export type StatementStatus = (typeof STATEMENT_STATUSES)[number];
export type ReconciliationStatus = (typeof RECONCILIATION_STATUSES)[number];
