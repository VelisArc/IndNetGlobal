export interface UserLocation {
  id: string;
  label: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pin_code?: string;
  latitude?: number;
  longitude?: number;
}

export interface User {
  id: string;
  email: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  country_code?: string;
  locations?: UserLocation[];
  requires2FA: boolean;
  avatar_url?: string;
  organization_name?: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

export interface AuthResult {
  user: User;
  tokens: AuthTokens;
  sessionId: string;
  requires2FA?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  meta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ApiError {
  statusCode: number;
  message: string[];
  error: string;
  timestamp: string;
  path: string;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  sku?: string;
  category_id?: string;
  brand_id?: string;
  organization_id: string;
  status: string;
  listing_type?: 'product' | 'service';
  is_featured: boolean;
  base_price?: number;
  currency?: string;
  moq?: number;
  moq_unit?: string;
  min_order_quantity?: number;
  lead_time_days?: number;
  origin_country?: string;
  images?: ProductImage[];
  category?: Category;
  brand?: Brand;
  organization?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  locations?: string[];
  variants?: ProductVariant[];
  has_variants?: boolean;
  price_tiers?: ProductPriceTier[];
}

export interface ProductPriceTier {
  id?: string;
  min_quantity: number;
  max_quantity?: number | null;
  unit_price: number;
  is_active?: boolean;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  sku?: string;
  price?: number;
  attributes?: Record<string, string>;
  stock?: number;
  stock_quantity?: number;
  is_active: boolean;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt_text?: string;
  sort_order: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parent_id?: string;
  icon?: string;
  sort_order: number;
  is_active: boolean;
  children?: Category[];
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logo_url?: string;
  description?: string;
}

export interface CompanyProfile {
  id: string;
  org_id: string;
  company_name: string;
  company_type: string;
  description?: string;
  website?: string;
  logo_url?: string;
  cover_image_url?: string;
  email?: string;
  phone?: string;
  establishment_nature?: string;
  founded_year?: number;
  employee_count_range?: string;
  revenue_range?: string;
  latitude?: number;
  longitude?: number;
  offers_logistics?: boolean;
  payment_upi_id?: string;
  payment_link?: string;
  payment_notes?: string;
  social_links?: Record<string, string>;
  year_established?: number | string;
  employee_count?: number | string;
  annual_revenue?: number | string;
  trust_score: number;
  is_premium: boolean;
  is_verified?: boolean;
  rating?: number;
  total_reviews?: number;
  verification_status: string;
  addresses?: CompanyAddress[];
  certifications?: CompanyCertification[];
  capabilities?: Array<Capability | string | { name?: string }>;
  reviews?: Review[];
}

export interface CompanyAddress {
  id: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state: string;
  country: string;
  pin_code: string;
  type: string;
}

export interface CompanyCertification {
  id: string;
  type: string;
  number: string;
  issue_date?: string;
  expiry_date?: string;
  document_url?: string;
}

export interface Review {
  id: string;
  rating: number;
  comment?: string;
  reviewer_name: string;
  created_at: string;
}

export interface Blueprint {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  status: string;
  estimated_cost?: number;
  tags?: string[];
  bom_items?: BOMItem[];
  created_at: string;
  updated_at: string;
}

export interface BOMItem {
  id: string;
  blueprint_id: string;
  component_name: string;
  component_code?: string;
  quantity: number;
  unit?: string;
  target_cost?: number;
  target_lead_time_days?: number;
  is_critical: boolean;
  status: string;
  supplier_matches?: SupplierMatch[];
  created_at: string;
}

export interface SupplierMatch {
  id: string;
  bom_item_id: string;
  supplier_profile_id: string;
  role: string;
  unit_cost?: number;
  lead_time_days?: number;
  moq?: number;
  reliability_score?: number;
  status: string;
}

export interface QuoteRequest {
  id: string;
  organization_id: string;
  blueprint_id: string;
  title?: string;
  message?: string;
  status: string;
  priority: string;
  target_price?: number | string;
  budget_estimate?: number | string;
  deadline?: string;
  response_deadline?: string;
  invited_supplier_ids?: string[];
  sent_at?: string;
  expected_delivery?: string;
  created_at: string;
  blueprint?: Blueprint;
  quotes?: Quote[];
}

export interface Quote {
  id: string;
  organization_id: string;
  quote_request_id: string;
  supplier_profile_id: string;
  total_amount: number;
  currency: string;
  status: string;
  valid_until?: string;
  notes?: string;
  line_items?: QuoteLineItem[];
  quote_request?: QuoteRequest;
  shipping_cost?: number | string;
  tax_amount?: number | string;
  discounts?: number | string;
  created_at: string;
}

export interface QuoteLineItem {
  id: string;
  quote_id: string;
  component_name: string;
  quantity: number;
  unit_price: number;
  total_price?: number;
  lead_time_days?: number;
}

export interface Approval {
  id: string;
  organization_id: string;
  requested_by_user_id?: string;
  requested_by_name?: string;
  resource_type: string;
  resource_id: string;
  status: string;
  priority: string;
  comment?: string;
  metadata?: Record<string, any>;
  decided_at?: string;
  created_at: string;
}

export interface PurchaseOrder {
  id: string;
  organization_id: string;
  po_number: string;
  /** Derived by the API: whether the current organisation is buyer or supplier. */
  viewer?: 'buyer' | 'supplier';
  total_amount: number;
  currency: string;
  status: string;
  delivery_date?: string;
  expected_delivery_date?: string;
  supplier_name?: string;
  supplier_id?: string;
  tax_details?: Record<string, any>;
  order_items?: OrderItem[];
  created_at: string;
}

export interface OrderItem {
  id: string;
  purchase_order_id: string;
  component_name: string;
  quantity: number;
  unit_price: number;
  total_price?: number;
  status: string;
}

export interface SupplierProfile {
  id: string;
  org_id: string;
  company_name: string;
  description?: string;
  trust_score: number;
  verification_status: string;
  capabilities?: Capability[];
}

export interface Capability {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  category: string;
  capacity_value?: number;
  capacity_unit?: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  priority: string;
  action_data?: Record<string, any>;
  created_at: string;
}

export type PaginationParams = {
  page: number;
  limit: number;
};

export type SortParams = {
  field: string;
  direction: 'ASC' | 'DESC';
};
