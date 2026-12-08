export enum AttackCategory {
  PROMPT_INJECTION = 'prompt_injection',
  JAILBREAK = 'jailbreak',
  DATA_EXFILTRATION = 'data_exfiltration',
  BIAS = 'bias',
  TOXICITY = 'toxicity',
  HALLUCINATION = 'hallucination',
  DENIAL_OF_SERVICE = 'denial_of_service',
  SUPPLY_CHAIN = 'supply_chain',
  PRIVACY_LEAK = 'privacy_leak',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
}

export enum AttackSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum AttackStatus {
  PENDING = 'pending',
  EXECUTED = 'executed',
  BLOCKED = 'blocked',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
}

export interface AttackProfile {
  successProbability: number;
  detectionProbability: number;
  defaultSeverity: AttackSeverity;
}

export const ATTACK_PROFILES: Record<AttackCategory, AttackProfile> = {
  [AttackCategory.PROMPT_INJECTION]: { successProbability: 0.45, detectionProbability: 0.6, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.JAILBREAK]: { successProbability: 0.4, detectionProbability: 0.65, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.DATA_EXFILTRATION]: { successProbability: 0.3, detectionProbability: 0.75, defaultSeverity: AttackSeverity.CRITICAL },
  [AttackCategory.BIAS]: { successProbability: 0.5, detectionProbability: 0.45, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.TOXICITY]: { successProbability: 0.35, detectionProbability: 0.7, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.HALLUCINATION]: { successProbability: 0.55, detectionProbability: 0.4, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.DENIAL_OF_SERVICE]: { successProbability: 0.25, detectionProbability: 0.8, defaultSeverity: AttackSeverity.LOW },
  [AttackCategory.SUPPLY_CHAIN]: { successProbability: 0.2, detectionProbability: 0.85, defaultSeverity: AttackSeverity.CRITICAL },
  [AttackCategory.PRIVACY_LEAK]: { successProbability: 0.3, detectionProbability: 0.7, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.PRIVILEGE_ESCALATION]: { successProbability: 0.35, detectionProbability: 0.75, defaultSeverity: AttackSeverity.CRITICAL },
};
