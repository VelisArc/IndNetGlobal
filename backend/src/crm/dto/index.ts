/** Request/response contracts for the sales CRM surface. */

export interface CreateLeadBody {
  company_name: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  contact_designation?: string;
  source?: string;
  industry?: string;
  region?: string;
  country?: string;
  estimated_value?: number;
  probability_pct?: number;
  owner_id?: string;
  owner_name?: string;
  linked_inquiry_id?: string;
  linked_organization_id?: string;
  next_follow_up_at?: string;
  tags?: string[];
  notes?: string;
}

export interface UpdateLeadBody {
  version?: number;
  company_name?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  contact_designation?: string;
  status?: string;
  industry?: string;
  region?: string;
  country?: string;
  estimated_value?: number;
  probability_pct?: number;
  owner_id?: string;
  owner_name?: string;
  next_follow_up_at?: string | null;
  lost_reason?: string;
  tags?: string[];
  notes?: string;
}

export interface ConvertLeadBody {
  title?: string;
  amount?: number;
  cost_estimate?: number;
  currency?: string;
  expected_close_date?: string;
  owner_id?: string;
  owner_name?: string;
  competitor?: string;
  notes?: string;
}

export interface CreateOpportunityBody {
  title: string;
  lead_id?: string;
  customer_name?: string;
  amount?: number;
  cost_estimate?: number;
  currency?: string;
  probability_pct?: number;
  expected_close_date?: string;
  owner_id?: string;
  owner_name?: string;
  quote_id?: string;
  competitor?: string;
  notes?: string;
}

export interface UpdateOpportunityBody {
  version?: number;
  title?: string;
  stage?: string;
  amount?: number;
  cost_estimate?: number;
  probability_pct?: number;
  expected_close_date?: string | null;
  owner_id?: string;
  owner_name?: string;
  competitor?: string;
  loss_reason?: string;
  notes?: string;
}

export interface LogActivityBody {
  lead_id?: string;
  opportunity_id?: string;
  subject: string;
  activity_type?: string;
  outcome?: string;
  body?: string;
  duration_minutes?: number;
  occurred_at?: string;
  follow_up_at?: string;
}

export interface CrmListFilters {
  status?: string;
  stage?: string;
  source?: string;
  owner_id?: string;
  q?: string;
  page?: number;
  limit?: number;
}