/**
 * Governed master-data domains.
 *
 * A domain describes which table is cleaned, which fields are governed and
 * which fields identify a record when matching duplicates. Keeping this as data
 * (rather than code branches) lets the assessment engine stay generic and lets
 * a new domain be added by appending one descriptor.
 */

export type DomainKey = 'product' | 'supplier' | 'contact';

export interface GovernedField {
  key: string;
  label: string;
  /** Comparison weight when matching duplicates. */
  match_weight: number;
  /** How the field participates in similarity scoring. */
  match_kind?: 'text' | 'contact' | 'code';
  /** Rules this field ships with unless the tenant overrides them. */
  default_rules?: Array<{
    dimension: 'completeness' | 'validity' | 'consistency' | 'uniqueness';
    severity: 'low' | 'medium' | 'high' | 'critical';
    weight: number;
    pattern?: string;
    description: string;
  }>;
}

export interface DomainDescriptor {
  domain: DomainKey;
  label: string;
  description: string;
  /** Human label for a record, used in the duplicate card. */
  record_label: string;
  fields: GovernedField[];
}

const EMAIL_PATTERN = '^[^\\s@]+@[^\\s@]+\\.[a-z]{2,}$';
const PHONE_PATTERN = '^\\+?[0-9][0-9\\s-]{7,19}$';
const SKU_PATTERN = '^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$';
const COUNTRY_PATTERN = '^[A-Z]{2}$';

export const GOVERNANCE_DOMAINS: readonly DomainDescriptor[] = [
  {
    domain: 'product',
    label: 'Products & catalogue',
    description:
      'Catalogue master data: commercial attributes that must be present and well formed before a listing can be quoted.',
    record_label: 'product',
    fields: [
      {
        key: 'name',
        label: 'Product name',
        match_weight: 6,
      },
      {
        key: 'sku',
        label: 'SKU / part number',
        match_weight: 10,
        match_kind: 'code',
        default_rules: [
          {
            dimension: 'completeness',
            severity: 'critical',
            weight: 10,
            description: 'Every product must carry a SKU so orders and inventory can reference it.',
          },
          { dimension: 'validity', severity: 'high', weight: 6, pattern: SKU_PATTERN, description: 'SKU must be 2-64 characters.' },
          { dimension: 'uniqueness', severity: 'critical', weight: 10, description: 'SKUs must be unique inside an organisation.' },
        ],
      },
      {
        key: 'category_id',
        label: 'Category',
        match_weight: 3,
        default_rules: [
          { dimension: 'completeness', severity: 'high', weight: 6, description: 'Categorisation drives search and discovery.' },
        ],
      },
      {
        key: 'hs_code',
        label: 'HS code',
        match_weight: 5,
        match_kind: 'code',
        default_rules: [
          {
            dimension: 'completeness',
            severity: 'medium',
            weight: 4,
            description: 'HS classification is required for export quotations and duty estimation.',
          },
          { dimension: 'validity', severity: 'medium', weight: 4, pattern: '^[0-9]{6,10}$', description: 'HS codes are 6-10 digits.' },
        ],
      },
      {
        key: 'origin_country',
        label: 'Country of origin',
        match_weight: 4,
        default_rules: [
          { dimension: 'completeness', severity: 'medium', weight: 3, description: 'Origin is mandatory for cross-border trade.' },
          { dimension: 'consistency', severity: 'low', weight: 3, pattern: COUNTRY_PATTERN, description: 'Use an ISO-3166 alpha-2 country code.' },
        ],
      },
      {
        key: 'base_price',
        label: 'List price',
        match_weight: 2,
        default_rules: [
          { dimension: 'completeness', severity: 'critical', weight: 8, description: 'A catalogue product without a price cannot be quoted.' },
          { dimension: 'validity', severity: 'high', weight: 5, pattern: '^[0-9]+(\\.[0-9]{1,2})?$', description: 'Price must be a non-negative decimal.' },
        ],
      },
      {
        key: 'moq_unit',
        label: 'MOQ unit',
        match_weight: 1,
        default_rules: [
          { dimension: 'consistency', severity: 'low', weight: 2, description: 'State the unit for the minimum order quantity.' },
        ],
      },
    ],
  },
  {
    domain: 'supplier',
    label: 'Supplier profiles',
    description:
      'Vendor master data that drives verification, sourcing eligibility and settlement.',
    record_label: 'supplier',
    fields: [
      { key: 'company_name', label: 'Company name', match_weight: 8 },
      {
        key: 'city',
        label: 'City',
        match_weight: 3,
        default_rules: [{ dimension: 'completeness', severity: 'medium', weight: 3, description: 'Location drives logistics and tax treatment.' }],
      },
      {
        key: 'country',
        label: 'Country',
        match_weight: 4,
        default_rules: [
          { dimension: 'completeness', severity: 'high', weight: 5, description: 'Country determines trade-compliance requirements.' },
          { dimension: 'consistency', severity: 'low', weight: 2, description: 'Use a consistent ISO country name.' },
        ],
      },
      {
        key: 'company_website',
        label: 'Website',
        match_weight: 6,
        match_kind: 'code',
        default_rules: [
          { dimension: 'completeness', severity: 'medium', weight: 3, description: 'A reachable website is expected for a verified supplier.' },
          { dimension: 'validity', severity: 'low', weight: 3, pattern: '^(https?:)?//', description: 'Website must be a URL.' },
        ],
      },
      {
        key: 'description',
        label: 'Profile description',
        match_weight: 4,
        default_rules: [
          { dimension: 'completeness', severity: 'high', weight: 6, description: 'Buyers evaluate suppliers from the capability description.' },
          { dimension: 'consistency', severity: 'low', weight: 2, description: 'Avoid placeholder text such as "n/a" or a single character.' },
        ],
      },
      {
        key: 'verification_status',
        label: 'Verification status',
        match_weight: 2,
        default_rules: [
          { dimension: 'consistency', severity: 'medium', weight: 4, description: 'Verification state must be recorded before the supplier is sourced from.' },
        ],
      },
    ],
  },
  {
    domain: 'contact',
    label: 'CRM contacts',
    description:
      'Contact master data used by sales, procurement negotiations and dispute resolution.',
    record_label: 'contact',
    fields: [
      { key: 'name', label: 'Contact name', match_weight: 8 },
      {
        key: 'email',
        label: 'Email',
        match_weight: 10,
        match_kind: 'code',
        default_rules: [
          { dimension: 'completeness', severity: 'high', weight: 6, description: 'An e-mail address is required to send quotations.' },
          { dimension: 'validity', severity: 'high', weight: 6, pattern: EMAIL_PATTERN, description: 'Email must be well formed.' },
          { dimension: 'uniqueness', severity: 'critical', weight: 10, description: 'A contact e-mail must map to exactly one contact record.' },
        ],
      },
      {
        key: 'phone',
        label: 'Phone',
        match_weight: 6,
        match_kind: 'contact',
        default_rules: [
          { dimension: 'completeness', severity: 'medium', weight: 4, description: 'At least one reachable channel per contact.' },
          { dimension: 'validity', severity: 'medium', weight: 4, pattern: PHONE_PATTERN, description: 'Phone must look like a dialable number.' },
        ],
      },
      {
        key: 'company_name',
        label: 'Company',
        match_weight: 5,
        default_rules: [
          { dimension: 'completeness', severity: 'medium', weight: 4, description: 'Knowing the employer is required for account attribution.' },
        ],
      },
      {
        key: 'designation',
        label: 'Designation',
        match_weight: 2,
        default_rules: [
          { dimension: 'completeness', severity: 'low', weight: 2, description: 'Designation helps route negotiations to the right person.' },
        ],
      },
    ],
  },
];

const DOMAIN_BY_KEY = new Map(GOVERNANCE_DOMAINS.map((domain) => [domain.domain, domain]));

export function isDomainKey(value: unknown): value is DomainKey {
  return typeof value === 'string' && DOMAIN_BY_KEY.has(value as DomainKey);
}

export function requireDomain(value: unknown): DomainDescriptor {
  if (typeof value !== 'string') {
    throw new Error(`Unknown governance domain "${String(value)}"`);
  }
  const domain = DOMAIN_BY_KEY.get(value as DomainKey);
  if (!domain) {
    throw new Error(`Unknown governance domain "${value}"`);
  }
  return domain;
}