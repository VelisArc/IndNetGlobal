import { AuditStatus, AuditType } from '../entities';

export interface ContractAuditQueryDto {
  page?: number;
  limit?: number;
  status?: AuditStatus;
  audit_type?: AuditType;
  contract_id?: string;
  auditor?: string;
  search?: string;
}
