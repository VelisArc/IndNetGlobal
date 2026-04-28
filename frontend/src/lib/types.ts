export type OrgType =
  | "Buyer"
  | "Supplier"
  | "Manufacturer"
  | "Distributor"
  | "Importer"
  | "Exporter"
  | "Service Provider"
  | "Logistics"
  | "Warehouse"
  | "Land Broker"
  | string;

export interface Team {
  id: string;
  name: string;
}

export interface Organization {
  id: string;
  name: string;
  type: OrgType;
  tax_id?: string;
  users?: Array<{ id: string; name: string; email: string; role: string }>;
  teams?: Team[];
}

export interface Category {
  id: string;
  name: string;
  hierarchy?: string;
  children?: Category[];
}

export interface Product {
  id: string;
  name: string;
  base_price: number | string;
  moq: number;
  lead_time_days: number;
  org_id?: string;
  category_id?: string;
  organization?: Organization;
  category?: Category;
}

export interface BomItem {
  id: string;
  org_id: string;
  project_name: string;
  component_name: string;
  component_category: string;
  quantity: number;
  estimated_cost: number | string;
  primary_supplier: string;
  backup_supplier?: string;
  lead_time_days: number;
  moq: number;
  status: string;
  reliability_score?: number | string;
}

export interface Quote {
  id: string;
  rfq_id: string;
  supplier_org_id: string;
  unit_price: number | string;
  total_price: number | string;
  quantity: number;
  currency: string;
  lead_time_days: number;
  moq: number;
  validity: string;
  status: string;
  notes?: string;
  supplier_organization?: Organization;
}

export interface RfqRequest {
  id: string;
  buyer_org_id: string;
  supplier_org_id?: string;
  title: string;
  product_name: string;
  category: string;
  quantity: number;
  unit: string;
  status: string;
  deadline: string;
  description?: string;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  status: string;
  total_amount: number | string;
  currency: string;
  expected_delivery: string;
  buyer_organization?: Organization;
  supplier_organization?: Organization;
}

export interface Conversation {
  id: string;
  title: string;
  type: string;
  participants: string[];
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  message_type: string;
  created_at?: string;
}

export interface DocumentRecord {
  id: string;
  org_id: string;
  name: string;
  doc_type: string;
  status: string;
  version?: number;
  uploaded_by?: string;
}

export interface GeoListing {
  id: string;
  title: string;
  listing_type: string;
  country: string;
  state: string;
  district: string;
  city: string;
  pin_code: string;
  area_sqft: number;
  price: number;
  price_unit: string;
  usage_type: string;
  zoning?: string;
  availability: string;
  owner_name?: string;
  latitude?: number;
  longitude?: number;
  is_verified?: boolean;
}

export interface AuditLog {
  id: string;
  user_id: string;
  org_id?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: string;
  created_at?: string;
}
