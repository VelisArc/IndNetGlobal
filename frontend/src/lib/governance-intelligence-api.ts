import { api } from './api';

/* ============================================================
   Obligation Register API
   ============================================================ */

export type ObligationSource =
  | 'contract' | 'regulatory' | 'policy' | 'grant' | 'internal' | 'customer' | 'supplier';
export type ObligationStatus =
  | 'draft' | 'active' | 'in_progress' | 'blocked' | 'completed' | 'waived' | 'breached' | 'archived';
export type ObligationPriority = 'critical' | 'high' | 'medium' | 'low';

export interface Obligation {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  source_type: ObligationSource;
  source_reference: string | null;
  obligor: string | null;
  obligee: string | null;
  owner_user_id: string | null;
  owner_team: string | null;
  priority: ObligationPriority;
  status: ObligationStatus;
  recurrence: string;
  start_date: string | null;
  due_date: string | null;
  next_due_date: string | null;
  reminder_days: number;
  auto_escalate: boolean;
  risk_score: number;
  breach_count: number;
  escalation_level: number;
  created_by: string | null;
  completed_at: string | null;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ObligationDetail extends Obligation {
  evidence_records: ObligationEvidence[];
  escalation_records: ObligationEscalation[];
  timeline: ObligationEvent[];
  days_until_due: number | null;
}

export interface ObligationEvidence {
  id: string;
  obligation_id: string;
  title: string;
  evidence_type: string;
  reference: string | null;
  notes: string | null;
  verification_status: 'pending' | 'verified' | 'rejected';
  submitted_by: string | null;
  submitted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface ObligationEscalation {
  id: string;
  obligation_id: string;
  level: number;
  escalated_to: string | null;
  reason: string | null;
  status: 'open' | 'acknowledged' | 'resolved';
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_at: string | null;
  escalated_at: string;
  created_at: string;
}

export interface ObligationEvent {
  id: string;
  obligation_id: string;
  event_type: string;
  actor_user_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export type CreateObligationInput = Partial<Omit<Obligation, 'source_type' | 'priority'>> & {
  title: string;
  source_type?: ObligationSource | string;
  priority?: ObligationPriority | string;
};

export type ListResponse<T> = { items: T[]; total: number; page: number; limit: number; totalPages?: number };

export const obligationApi = {
  list(params?: {
    status?: string;
    source_type?: string;
    priority?: string;
    owner_user_id?: string;
    overdue?: boolean;
    due_before?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ListResponse<Obligation>>('/private/obligation-register/obligations', { params });
  },
  get(id: string) {
    return api.get<ObligationDetail>(`/private/obligation-register/obligations/${id}`);
  },
  create(body: CreateObligationInput) {
    return api.post<Obligation>('/private/obligation-register/obligations', body);
  },
  update(id: string, body: Partial<Obligation>) {
    return api.post<Obligation>(`/private/obligation-register/obligations/${id}`, body);
  },
  changeStatus(id: string, status: ObligationStatus, reason?: string) {
    return api.post<Obligation>(`/private/obligation-register/obligations/${id}/status`, {
      status,
      reason,
    });
  },
  archive(id: string) {
    return api.post<Obligation>(`/private/obligation-register/obligations/${id}/archive`);
  },
  upcoming(days?: number) {
    return api.get<Obligation[]>('/private/obligation-register/obligations/upcoming', {
      params: { days },
    });
  },
  summary() {
    return api.get<Record<string, any>>('/private/obligation-register/summary');
  },
  aging() {
    return api.get<Record<string, any>>('/private/obligation-register/aging');
  },
  scan() {
    return api.post<Record<string, any>>('/private/obligation-register/scan');
  },
  scanAll() {
    return api.post<Record<string, any>>('/private/obligation-register/scan-all');
  },
  listEvidence(id: string) {
    return api.get<ObligationEvidence[]>(`/private/obligation-register/obligations/${id}/evidence`);
  },
  addEvidence(id: string, body: Record<string, unknown>) {
    return api.post<ObligationEvidence>(`/private/obligation-register/obligations/${id}/evidence`, body);
  },
  verifyEvidence(id: string, evidenceId: string, decision: 'verified' | 'rejected', notes?: string) {
    return api.post<ObligationEvidence>(
      `/private/obligation-register/obligations/${id}/evidence/${evidenceId}/verify`,
      { decision, notes },
    );
  },
  listEscalations(id: string) {
    return api.get<ObligationEscalation[]>(`/private/obligation-register/obligations/${id}/escalations`);
  },
  escalate(id: string, body?: Record<string, unknown>) {
    return api.post<ObligationEscalation>(`/private/obligation-register/obligations/${id}/escalate`, body);
  },
  respondToEscalation(id: string, escalationId: string, status: string) {
    return api.post<ObligationEscalation>(
      `/private/obligation-register/obligations/${id}/escalations/${escalationId}/respond`,
      { status },
    );
  },
  timeline(id: string) {
    return api.get<ObligationEvent[]>(`/private/obligation-register/obligations/${id}/timeline`);
  },
};

/* ============================================================
   Benefits Realization API
   ============================================================ */

export type BenefitCategory =
  | 'cost_reduction' | 'revenue_growth' | 'risk_avoidance'
  | 'efficiency' | 'working_capital' | 'strategic';
export type BenefitStatus =
  | 'planned' | 'active' | 'on_hold' | 'realized' | 'at_risk' | 'cancelled' | 'archived';

export interface BenefitInitiative {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  category: BenefitCategory;
  status: BenefitStatus;
  owner_user_id: string | null;
  sponsor_user_id: string | null;
  portfolio: string | null;
  value_categories: string[];
  start_date: string | null;
  target_date: string | null;
  baseline_value: number;
  target_value: number;
  current_value: number;
  realized_value: number;
  realization_percentage: number;
  realization_target_percentage: number;
  currency: string;
  measurement_unit: string;
  measurement_cadence: string;
  investment_case_ref: string | null;
  tags: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BenefitMeasurement {
  id: string;
  initiative_id: string;
  period: string;
  period_start: string | null;
  period_end: string | null;
  period_value: number;
  cumulative_value: number;
  variant_value: number;
  realization_percentage: number;
  avoided_cost: number;
  investment: number;
  confidence: 'low' | 'medium' | 'high';
  evidence_reference: string | null;
  notes: string | null;
  recorded_by: string | null;
  measured_at: string | null;
  created_at: string;
}

export interface BenefitMilestone {
  id: string;
  initiative_id: string;
  name: string;
  deliverable: string | null;
  target_date: string | null;
  status: string;
  owner_user_id: string | null;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface BenefitInitiativeDetail extends BenefitInitiative {
  measurement_records: BenefitMeasurement[];
  milestone_records: BenefitMilestone[];
  forecast: Record<string, unknown>;
}

export type CreateInitiativeInput = Partial<BenefitInitiative> & { name: string };

export const benefitsApi = {
  list(params?: {
    status?: string;
    category?: string;
    owner_user_id?: string;
    portfolio?: string;
    at_risk_only?: boolean;
    page?: number;
    limit?: number;
  }) {
    return api.get<ListResponse<BenefitInitiative>>('/private/benefits-realization/initiatives', {
      params,
    });
  },
  get(id: string) {
    return api.get<BenefitInitiativeDetail>(`/private/benefits-realization/initiatives/${id}`);
  },
  create(body: CreateInitiativeInput) {
    return api.post<BenefitInitiative>('/private/benefits-realization/initiatives', body);
  },
  update(id: string, body: Partial<BenefitInitiative>) {
    return api.post<BenefitInitiative>(`/private/benefits-realization/initiatives/${id}`, body);
  },
  archive(id: string) {
    return api.post<BenefitInitiative>(`/private/benefits-realization/initiatives/${id}/archive`);
  },
  recordMeasurement(id: string, body: Record<string, unknown>) {
    return api.post<BenefitMeasurement>(
      `/private/benefits-realization/initiatives/${id}/measurements`,
      body,
    );
  },
  listMilestones(id: string) {
    return api.get<BenefitMilestone[]>(`/private/benefits-realization/initiatives/${id}/milestones`);
  },
  addMilestone(id: string, body: Record<string, unknown>) {
    return api.post<BenefitMilestone>(`/private/benefits-realization/initiatives/${id}/milestones`, body);
  },
  updateMilestone(id: string, milestoneId: string, body: Record<string, unknown>) {
    return api.post<BenefitMilestone>(
      `/private/benefits-realization/initiatives/${id}/milestones/${milestoneId}`,
      body,
    );
  },
  listAtRisk() {
    return api.get<Record<string, any>>('/private/benefits-realization/initiatives/at-risk');
  },
  summary() {
    return api.get<Record<string, any>>('/private/benefits-realization/summary');
  },
};

/* ============================================================
   Data Contracts API
   ============================================================ */

export type ContractStatus = 'draft' | 'published' | 'deprecated' | 'archived';
export type CompatibilityMode = 'none' | 'backward' | 'forward' | 'full';
export type SchemaFormat = 'json_schema' | 'avro' | 'protobuf';
export type ViolationSeverity = 'info' | 'warning' | 'critical';

export interface FieldSpec {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  nullable?: boolean;
  format?: string;
  deprecated?: boolean;
  enum?: unknown[];
}

export interface DataContract {
  id: string;
  organization_id: string;
  name: string;
  domain: string;
  owner_team: string;
  description: string | null;
  status: ContractStatus;
  current_version: string;
  schema_format: SchemaFormat;
  compatibility_mode: CompatibilityMode;
  partition_key: string | null;
  freshness_sla_minutes: number | null;
  volume_sla_rows_per_day: number | null;
  tags: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DataContractVersion {
  id: string;
  contract_id: string;
  version: string;
  schema_definition: Record<string, unknown>;
  fields: FieldSpec[];
  breaking_changes: Record<string, unknown>[];
  changelog: string[];
  published_by: string | null;
  published_at: string | null;
  created_at: string;
}

export interface ContractSubscription {
  id: string;
  contract_id: string;
  consumer: string;
  purpose: string | null;
  min_version: string;
  status: 'active' | 'paused' | 'revoked';
  contact: string | null;
  created_at: string;
}

export interface ContractViolation {
  id: string;
  contract_id: string;
  version: string | null;
  violation_type: string;
  severity: ViolationSeverity;
  status: string;
  field_path: string | null;
  details: string | null;
  evidence: Record<string, unknown>;
  observed_at: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface DataContractDetail extends DataContract {
  version_records: DataContractVersion[];
  subscription_records: ContractSubscription[];
  violation_records: ContractViolation[];
  active_subscribers: number;
  open_violations: number;
  health: string;
}

export type CreateDataContractInput = Partial<DataContract> & {
  name: string;
  domain: string;
  owner_team: string;
};

export const dataContractsApi = {
  list(params?: {
    status?: string;
    domain?: string;
    owner_team?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ListResponse<DataContract>>('/private/data-contracts/contracts', { params });
  },
  get(id: string) {
    return api.get<DataContractDetail>(`/private/data-contracts/contracts/${id}`);
  },
  create(body: CreateDataContractInput) {
    return api.post<DataContract>('/private/data-contracts/contracts', body);
  },
  update(id: string, body: Partial<DataContract>) {
    return api.post<DataContract>(`/private/data-contracts/contracts/${id}`, body);
  },
  listVersions(id: string) {
    return api.get<DataContractVersion[]>(`/private/data-contracts/contracts/${id}/versions`);
  },
  getVersion(id: string, version: string) {
    return api.get<DataContractVersion>(`/private/data-contracts/contracts/${id}/versions/${version}`);
  },
  publishVersion(id: string, body: Record<string, unknown>) {
    return api.post<Record<string, any>>(`/private/data-contracts/contracts/${id}/versions`, body);
  },
  compare(id: string, fromVersion: string, toVersion: string) {
    return api.get<Record<string, any>>(
      `/private/data-contracts/contracts/${id}/versions/${fromVersion}/compare/${toVersion}`,
    );
  },
  impact(id: string, version: string) {
    return api.get<Record<string, any>>(
      `/private/data-contracts/contracts/${id}/versions/${version}/impact`,
    );
  },
  subscribe(id: string, body: Record<string, unknown>) {
    return api.post<ContractSubscription>(`/private/data-contracts/contracts/${id}/subscriptions`, body);
  },
  subscriptionStatus(id: string, subscriptionId: string, status: string) {
    return api.post<ContractSubscription>(
      `/private/data-contracts/contracts/${id}/subscriptions/${subscriptionId}/status`,
      { status },
    );
  },
  validate(id: string, body: Record<string, unknown>) {
    return api.post<Record<string, any>>(`/private/data-contracts/contracts/${id}/validate`, body);
  },
  freshnessCheck(id: string, body?: { last_updated_at?: string }) {
    return api.post<Record<string, any>>(`/private/data-contracts/contracts/${id}/freshness-check`, body);
  },
  listViolations(id: string, status?: string) {
    return api.get<ContractViolation[]>(`/private/data-contracts/contracts/${id}/violations`, {
      params: { status },
    });
  },
  resolveViolation(id: string, violationId: string, status: string) {
    return api.post<ContractViolation>(
      `/private/data-contracts/contracts/${id}/violations/${violationId}/resolve`,
      { status },
    );
  },
  summary() {
    return api.get<Record<string, any>>('/private/data-contracts/summary');
  },
};

/* ============================================================
   Decision Register API
   ============================================================ */

export type DecisionStatus =
  | 'proposed' | 'under_review' | 'approved' | 'rejected' | 'superseded' | 'archived';
export type DecisionCategory =
  | 'strategic' | 'technical' | 'financial' | 'operational' | 'product' | 'compliance';
export type DecisionReviewOutcome = 'approve' | 'reject' | 'request_changes' | 'abstain';

export interface DecisionRecord {
  id: string;
  organization_id: string;
  reference: string | null;
  title: string;
  question: string | null;
  context: string | null;
  decision: string | null;
  rationale: string | null;
  consequences: string | null;
  status: DecisionStatus;
  category: DecisionCategory;
  impact: 'low' | 'medium' | 'high' | 'critical';
  owner_user_id: string | null;
  decision_date: string | null;
  review_due_date: string | null;
  outcome: string | null;
  outcome_score: number;
  superseded_by: string | null;
  stakeholders: string[];
  linked_records: string[];
  tags: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecisionOption {
  id: string;
  decision_id: string;
  title: string;
  description: string | null;
  pros: string | null;
  cons: string | null;
  benefit_score: number;
  cost_score: number;
  risk_score: number;
  score: number;
  selected: boolean;
  created_at: string;
}

export interface DecisionReview {
  id: string;
  decision_id: string;
  option_id: string | null;
  reviewer_user_id: string | null;
  outcome: DecisionReviewOutcome;
  comments: string | null;
  created_at: string;
}

export interface DecisionDetail extends DecisionRecord {
  options: DecisionOption[];
  review_records: DecisionReview[];
  ranked_options: DecisionOption[];
  review_tally: Record<string, number>;
}

export type CreateDecisionInput = Partial<DecisionRecord> & { title: string };

export const decisionApi = {
  list(params?: {
    status?: string;
    category?: string;
    impact?: string;
    owner_user_id?: string;
    needs_review?: boolean;
    page?: number;
    limit?: number;
  }) {
    return api.get<ListResponse<DecisionRecord>>('/private/decision-register/decisions', {
      params,
    });
  },
  get(id: string) {
    return api.get<DecisionDetail>(`/private/decision-register/decisions/${id}`);
  },
  create(body: CreateDecisionInput) {
    return api.post<DecisionRecord>('/private/decision-register/decisions', body);
  },
  update(id: string, body: Partial<DecisionRecord>) {
    return api.post<DecisionRecord>(`/private/decision-register/decisions/${id}`, body);
  },
  changeStatus(id: string, status: DecisionStatus, reason?: string) {
    return api.post<DecisionRecord>(`/private/decision-register/decisions/${id}/status`, {
      status,
      reason,
    });
  },
  supersede(id: string, body: { title: string; decision?: string; rationale?: string }) {
    return api.post<Record<string, any>>(`/private/decision-register/decisions/${id}/supersede`, body);
  },
  archive(id: string) {
    return api.post<DecisionRecord>(`/private/decision-register/decisions/${id}/archive`);
  },
  recordOutcome(id: string, body: { outcome?: string; outcome_score?: number }) {
    return api.post<DecisionRecord>(`/private/decision-register/decisions/${id}/outcome`, body);
  },
  link(id: string, decisionId: string) {
    return api.post<DecisionRecord>(`/private/decision-register/decisions/${id}/link`, {
      decision_id: decisionId,
    });
  },
  addOption(id: string, body: Record<string, unknown>) {
    return api.post<DecisionOption>(`/private/decision-register/decisions/${id}/options`, body);
  },
  updateOption(id: string, optionId: string, body: Record<string, unknown>) {
    return api.post<DecisionOption>(
      `/private/decision-register/decisions/${id}/options/${optionId}`,
      body,
    );
  },
  selectOption(id: string, optionId: string) {
    return api.post<DecisionDetail>(
      `/private/decision-register/decisions/${id}/options/${optionId}/select`,
    );
  },
  addReview(id: string, body: Record<string, unknown>) {
    return api.post<DecisionReview>(`/private/decision-register/decisions/${id}/reviews`, body);
  },
  dueForReview() {
    return api.get<DecisionRecord[]>('/private/decision-register/decisions/due-for-review');
  },
  summary() {
    return api.get<Record<string, any>>('/private/decision-register/summary');
  },
};

/* ============================================================
   Policy as Code API
   ============================================================ */

export type PolicyStatus = 'draft' | 'active' | 'deprecated' | 'archived';
export type PolicyEnforcement = 'enforce' | 'audit' | 'warn';
export type PolicyEffect = 'allow' | 'deny' | 'warn';
export type PolicyDecision = 'allow' | 'deny' | 'warn';
export type ExceptionStatus = 'pending' | 'active' | 'expired' | 'revoked';

export interface PolicyDefinition {
  id: string;
  organization_id: string;
  key: string;
  name: string;
  description: string | null;
  status: PolicyStatus;
  enforcement: PolicyEnforcement;
  default_decision: PolicyDecision;
  priority: number;
  subject_type: string;
  version: string;
  tags: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyRule {
  id: string;
  policy_id: string;
  name: string;
  field: string;
  operator: string;
  value: unknown;
  effect: PolicyEffect;
  priority: number;
  enabled: boolean;
  explanation: string | null;
  version: string;
  created_at: string;
}

export interface PolicyException {
  id: string;
  policy_id: string;
  subject_type: string;
  subject_id: string | null;
  reason: string | null;
  rule_ids: string[];
  status: ExceptionStatus;
  valid_from: string | null;
  valid_until: string | null;
  requested_by: string | null;
  granted_by: string | null;
  created_at: string;
}

export interface PolicyEvaluation {
  id: string;
  policy_id: string;
  subject_type: string;
  subject_id: string | null;
  input: Record<string, unknown>;
  decision: PolicyDecision;
  decided_by: string | null;
  matched_rules: string[];
  rule_results: Record<string, unknown>[];
  exception_id: string | null;
  simulated: boolean;
  evaluation_ms: number;
  evaluated_by: string | null;
  created_at: string;
}

export interface PolicyDetail extends PolicyDefinition {
  rule_records: PolicyRule[];
  exception_records: PolicyException[];
  active_rules: number;
}

export type CreatePolicyInput = Partial<PolicyDefinition> & {
  key: string;
  name: string;
  subject_type: string;
};

export const policyApi = {
  list(params?: {
    status?: string;
    subject_type?: string;
    enforcement?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ListResponse<PolicyDefinition>>('/private/policy-as-code/policies', {
      params,
    });
  },
  get(id: string) {
    return api.get<PolicyDetail>(`/private/policy-as-code/policies/${id}`);
  },
  create(body: CreatePolicyInput) {
    return api.post<PolicyDefinition>('/private/policy-as-code/policies', body);
  },
  update(id: string, body: Partial<PolicyDefinition>) {
    return api.post<PolicyDefinition>(`/private/policy-as-code/policies/${id}`, body);
  },
  publish(id: string) {
    return api.post<PolicyDefinition>(`/private/policy-as-code/policies/${id}/publish`);
  },
  addRule(id: string, body: Record<string, unknown>) {
    return api.post<PolicyRule>(`/private/policy-as-code/policies/${id}/rules`, body);
  },
  updateRule(id: string, ruleId: string, body: Record<string, unknown>) {
    return api.post<PolicyRule>(`/private/policy-as-code/policies/${id}/rules/${ruleId}`, body);
  },
  deleteRule(id: string, ruleId: string) {
    return api.delete(`/private/policy-as-code/policies/${id}/rules/${ruleId}`);
  },
  evaluate(body: Record<string, unknown>) {
    return api.post<Record<string, any>>('/private/policy-as-code/evaluate', body);
  },
  simulate(body: Record<string, unknown>) {
    return api.post<Record<string, any>>('/private/policy-as-code/simulate', body);
  },
  requestException(body: Record<string, unknown>) {
    return api.post<PolicyException>('/private/policy-as-code/exceptions', body);
  },
  grantException(exceptionId: string, days: number) {
    return api.post<PolicyException>(
      `/private/policy-as-code/exceptions/${exceptionId}/grant`,
      { days },
    );
  },
  revokeException(exceptionId: string, reason?: string) {
    return api.post<PolicyException>(
      `/private/policy-as-code/exceptions/${exceptionId}/revoke`,
      { reason },
    );
  },
  listEvaluations(params?: { policy_id?: string; decision?: string; page?: number; limit?: number }) {
    return api.get<ListResponse<PolicyEvaluation>>('/private/policy-as-code/evaluations', {
      params,
    });
  },
  summary() {
    return api.get<Record<string, any>>('/private/policy-as-code/policies/summary');
  },
};

/* ============================================================
   AI FinOps API
   ============================================================ */

export type AiBudgetPeriod = 'daily' | 'weekly' | 'monthly';
export type AiBudgetScope = 'organization' | 'team' | 'project' | 'model';

export interface AiUsageRecord {
  id: string;
  provider: string;
  model: string;
  usage_type: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_micro_usd: string;
  latency_ms: number;
  status: string;
  feature: string | null;
  requester_user_id: string | null;
  trace_id: string | null;
  recorded_at: string;
  created_at: string;
}

export interface AiBudget {
  id: string;
  name: string;
  scope_type: AiBudgetScope;
  scope_value: string;
  period: AiBudgetPeriod;
  limit_usd: number;
  alert_threshold_pct: number;
  current_spend_usd: number;
  status: string;
  period_started_at: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiCostAlert {
  id: string;
  budget_id: string | null;
  alert_type: string;
  severity: 'info' | 'warning' | 'critical';
  observed_spend_usd: number;
  budget_limit_usd: number | null;
  message: string | null;
  status: 'open' | 'acknowledged' | 'resolved';
  created_at: string;
}

export type CreateBudgetInput = Partial<AiBudget> & { name: string; limit_usd: number };

export const aiFinopsApi = {
  dashboard() {
    return api.get<Record<string, any>>('/private/ai-finops/dashboard');
  },
  pricing() {
    return api.get<Record<string, any>>('/private/ai-finops/pricing');
  },
  usageSummary(days?: number) {
    return api.get<Record<string, any>>('/private/ai-finops/usage/summary', {
      params: { days },
    });
  },
  listUsage(params?: {
    model?: string;
    provider?: string;
    feature?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<{ records: AiUsageRecord[]; total: number; spend_usd: number }>(
      '/private/ai-finops/usage',
      { params },
    );
  },
  recordUsage(body: Record<string, unknown>) {
    return api.post<Record<string, any>>('/private/ai-finops/usage', body);
  },
  forecast() {
    return api.get<Record<string, any>>('/private/ai-finops/forecast');
  },
  anomalies(days?: number, sigma?: number) {
    return api.get<Record<string, any>>('/private/ai-finops/anomalies', {
      params: { days, sigma },
    });
  },
  recommendations() {
    return api.get<Record<string, any>>('/private/ai-finops/recommendations');
  },
  listBudgets(params?: { status?: string; scope_type?: string }) {
    return api.get<AiBudget[]>('/private/ai-finops/budgets', { params });
  },
  createBudget(body: CreateBudgetInput) {
    return api.post<AiBudget>('/private/ai-finops/budgets', body);
  },
  getBudget(id: string) {
    return api.get<Record<string, any>>(`/private/ai-finops/budgets/${id}`);
  },
  evaluateBudgets() {
    return api.post<Record<string, any>>('/private/ai-finops/budgets/evaluate');
  },
  listAlerts(params?: { status?: string; severity?: string }) {
    return api.get<AiCostAlert[]>('/private/ai-finops/alerts', { params });
  },
  updateAlertStatus(id: string, status: string) {
    return api.post<AiCostAlert>(`/private/ai-finops/alerts/${id}/status`, { status });
  },
};