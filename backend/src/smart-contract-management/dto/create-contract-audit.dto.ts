import { AuditType } from '../entities/contract-audit.entity';

export interface CreateContractAuditDto {
  contract_id: string;
  audit_type: AuditType;
  auditor?: string;
  summary?: string;
  findings?: Array<{
    finding_id: string;
    title: string;
    description: string;
    severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
    location: string;
    recommendation: string;
    status: 'open' | 'fixed' | 'acknowledged' | 'false_positive';
  }>;
  report_url?: string;
  metadata?: Record<string, unknown>;
}
