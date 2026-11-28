import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { RAGService } from '../rag/rag.service';
import { AuditService } from '../../../audit/audit.service';
import { MessageRole } from '../../entities/llm-conversation.entity';

interface NLQRequest {
  organization_id: string;
  query: string;
  context?: Record<string, any>;
  knowledge_base_ids?: string[];
  max_results?: number;
}

export interface NLQResponse {
  sql: string;
  explanation: string;
  results: any[];
  columns: string[];
  row_count: number;
  execution_time_ms: number;
  confidence: number;
  warnings: string[];
}

interface SchemaInfo {
  tables: TableSchema[];
  relationships: RelationshipSchema[];
}

interface TableSchema {
  name: string;
  description: string;
  columns: ColumnSchema[];
  primary_keys: string[];
  indexes: string[];
}

interface ColumnSchema {
  name: string;
  type: string;
  description: string;
  nullable: boolean;
  is_primary: boolean;
  is_foreign: boolean;
  foreign_table?: string;
  foreign_column?: string;
  sample_values?: any[];
}

interface RelationshipSchema {
  from_table: string;
  from_column: string;
  to_table: string;
  to_column: string;
  type: 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
  description: string;
}

@Injectable()
export class NLQService {
  private readonly logger = new Logger(NLQService.name);
  private schemaCache: Map<string, { data: SchemaInfo; timestamp: number }> = new Map();
  private readonly CACHE_TTL = 3600000; // 1 hour

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly auditService: AuditService,
  ) {}

  async processQuery(request: NLQRequest): Promise<NLQResponse> {
    const startTime = Date.now();
    const { organization_id, query, context = {}, knowledge_base_ids = [], max_results = 100 } = request;

    try {
      // Get schema information
      const schema = await this.getSchemaInfo(organization_id);

      // Generate SQL from natural language
      const sqlResult = await this.generateSQL(query, schema, context, knowledge_base_ids);

      // Validate and sanitize SQL
      const validatedSQL = this.validateAndSanitizeSQL(sqlResult.sql, organization_id);

      // Execute query
      const results = await this.executeQuery(validatedSQL, max_results);

      // Generate explanation
      const explanation = await this.generateExplanation(query, validatedSQL, results, schema);

      const executionTime = Date.now() - startTime;

      await this.auditService.log({
        organization_id,
        action: 'nlq.query',
        resource_type: 'nlq_query',
        metadata: {
          query,
          sql: validatedSQL,
          row_count: results.length,
          execution_time_ms: executionTime,
          confidence: sqlResult.confidence,
        },
      });

      return {
        sql: validatedSQL,
        explanation,
        results,
        columns: results.length > 0 ? Object.keys(results[0]) : [],
        row_count: results.length,
        execution_time_ms: executionTime,
        confidence: sqlResult.confidence,
        warnings: sqlResult.warnings,
      };
    } catch (error) {
      this.logger.error(`NLQ query failed: ${error.message}`, error.stack);
      throw new BadRequestException(`Query processing failed: ${error.message}`);
    }
  }

  private async getSchemaInfo(organizationId: string): Promise<SchemaInfo> {
    const cacheKey = `schema_${organizationId}`;
    const cached = this.schemaCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    // Get tenant-specific tables
    const tables = await this.getTenantTables(organizationId);
    const relationships = await this.getRelationships(organizationId);

    const schema: SchemaInfo = { tables, relationships };

    this.schemaCache.set(cacheKey, { data: schema, timestamp: Date.now() });
    return schema;
  }

  private async getTenantTables(organizationId: string): Promise<TableSchema[]> {
    // Core tables that are tenant-scoped
    const tenantTables = [
      'organizations',
      'users',
      'teams',
      'team_members',
      'company_profiles',
      'company_addresses',
      'company_certifications',
      'company_documents',
      'company_bank_details',
      'products',
      'product_images',
      'product_variants',
      'product_groups',
      'price_tiers',
      'categories',
      'brands',
      'specifications',
      'attributes',
      'attribute_values',
      'supplier_product_links',
      'inquiries',
      'inquiry_replies',
      'quotes',
      'quote_line_items',
      'quote_requests',
      'purchase_orders',
      'order_items',
      'approvals',
      'approval_steps',
      'approval_policies',
      'budgets',
      'cost_centers',
      'bom_items',
      'blueprints',
      'blueprint_items',
      'warehouses',
      'inventory_items',
      'inventory_movements',
      'stock_lots',
      'stock_reservations',
      'stock_transfers',
      'shipments',
      'shipment_items',
      'carriers',
      'shipment_tracking',
      'documents',
      'document_versions',
      'chat_threads',
      'chat_messages',
      'notifications',
      'audit_logs',
      'activity_events',
      'api_keys',
      'subscriptions',
      'subscription_plans',
    ];

    const tables: TableSchema[] = [];

    for (const tableName of tenantTables) {
      try {
        const columns = await this.ds.query(`
          SELECT
            column_name,
            data_type,
            is_nullable,
            column_default,
            character_maximum_length
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position
        `, [tableName]);

        if (columns.length === 0) continue;

        const pkResult = await this.ds.query(`
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
          WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'PRIMARY KEY'
        `, [tableName]);

        const fkResult = await this.ds.query(`
          SELECT
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
          JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
          WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'FOREIGN KEY'
        `, [tableName]);

        const indexResult = await this.ds.query(`
          SELECT indexname
          FROM pg_indexes
          WHERE schemaname = 'public' AND tablename = $1
        `, [tableName]);

        const columnSchemas: ColumnSchema[] = columns.map((col: any) => {
          const fk = fkResult.find((f: any) => f.column_name === col.column_name);
          return {
            name: col.column_name,
            type: col.data_type,
            description: this.getColumnDescription(tableName, col.column_name),
            nullable: col.is_nullable === 'YES',
            is_primary: pkResult.some((p: any) => p.column_name === col.column_name),
            is_foreign: !!fk,
            foreign_table: fk?.foreign_table_name,
            foreign_column: fk?.foreign_column_name,
          };
        });

        tables.push({
          name: tableName,
          description: this.getTableDescription(tableName),
          columns: columnSchemas,
          primary_keys: pkResult.map((p: any) => p.column_name),
          indexes: indexResult.map((i: any) => i.indexname),
        });
      } catch (error) {
        // Table might not exist, skip
      }
    }

    return tables;
  }

  private async getRelationships(organizationId: string): Promise<RelationshipSchema[]> {
    const relationships: RelationshipSchema[] = [
      // Core relationships
      { from_table: 'organizations', from_column: 'id', to_table: 'users', to_column: 'organization_id', type: 'one-to-many', description: 'Users belong to an organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'company_profiles', to_column: 'organization_id', type: 'one-to-one', description: 'Company profile for organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'products', to_column: 'organization_id', type: 'one-to-many', description: 'Products owned by organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'inquiries', to_column: 'organization_id', type: 'one-to-many', description: 'Inquiries from organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'quotes', to_column: 'organization_id', type: 'one-to-many', description: 'Quotes from organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'purchase_orders', to_column: 'organization_id', type: 'one-to-many', description: 'POs from organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'warehouses', to_column: 'organization_id', type: 'one-to-many', description: 'Warehouses of organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'inventory_items', to_column: 'organization_id', type: 'one-to-many', description: 'Inventory items of organization' },
      { from_table: 'organizations', from_column: 'id', to_table: 'shipments', to_column: 'organization_id', type: 'one-to-many', description: 'Shipments of organization' },
      { from_table: 'products', from_column: 'id', to_table: 'product_variants', to_column: 'product_id', type: 'one-to-many', description: 'Product variants' },
      { from_table: 'products', from_column: 'id', to_table: 'price_tiers', to_column: 'product_id', type: 'one-to-many', description: 'Product price tiers' },
      { from_table: 'quotes', from_column: 'id', to_table: 'quote_line_items', to_column: 'quote_id', type: 'one-to-many', description: 'Quote line items' },
      { from_table: 'purchase_orders', from_column: 'id', to_table: 'order_items', to_column: 'purchase_order_id', type: 'one-to-many', description: 'PO line items' },
      { from_table: 'warehouses', from_column: 'id', to_table: 'inventory_items', to_column: 'warehouse_id', type: 'one-to-many', description: 'Inventory items in warehouse' },
      { from_table: 'shipments', from_column: 'id', to_table: 'shipment_items', to_column: 'shipment_id', type: 'one-to-many', description: 'Shipment items' },
    ];

    return relationships;
  }

  private async generateSQL(
    query: string,
    schema: SchemaInfo,
    context: Record<string, any>,
    knowledgeBaseIds: string[],
  ): Promise<{ sql: string; confidence: number; warnings: string[] }> {
    // Build schema context for LLM
    const schemaContext = this.buildSchemaContext(schema);

    // Get relevant knowledge base context if provided
    let kbContext = '';
    if (knowledgeBaseIds.length > 0) {
      const kbResult = await this.ragService.queryWithContext(
        context.organization_id || '',
        query,
        knowledgeBaseIds,
      );
      kbContext = `\n\nRelevant Knowledge Base Context:\n${kbResult.answer}`;
    }

    const systemPrompt = `You are an expert SQL generator for a B2B procurement platform (IndNetGlobal).
Convert natural language queries into PostgreSQL SELECT statements.

DATABASE SCHEMA:
${schemaContext}

RULES:
1. ONLY generate SELECT queries - no INSERT, UPDATE, DELETE, DDL
2. Always filter by organization_id for tenant isolation
3. Use proper JOINs based on relationships
4. Use parameterized queries with $1, $2, etc.
5. Limit results to reasonable amounts (max 1000 rows)
6. Use CTEs for complex queries
7. Handle date ranges properly (use CURRENT_DATE for relative dates)
8. Return only the SQL query in a code block
9. Add comments explaining key parts of the query

TENANT CONTEXT:
- Current organization_id: ${context.organization_id || 'CURRENT_ORG_ID'}
- Current user_id: ${context.user_id || 'CURRENT_USER_ID'}
${kbContext}

OUTPUT FORMAT:
\`\`\`sql
-- Your SQL query here
SELECT ...
FROM ...
WHERE organization_id = $1
...
\`\`\`

CONFIDENCE: 0.0-1.0
WARNINGS: [array of warnings]`;

    const modelConfig = await this.llmService.getDefaultModel(context.organization_id || '', 'chat');
    if (!modelConfig) throw new Error('No default LLM model configured');

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        { role: MessageRole.USER, content: query },
      ],
      temperature: 0.1,
      max_tokens: 2000,
    });

    // Parse response
    const sqlMatch = response.content.match(/```sql\n([\s\S]*?)\n```/);
    const sql = sqlMatch ? sqlMatch[1].trim() : response.content.trim();

    const confidenceMatch = response.content.match(/CONFIDENCE:\s*([\d.]+)/);
    const confidence = confidenceMatch ? parseFloat(confidenceMatch[1]) : 0.8;

    const warningsMatch = response.content.match(/WARNINGS:\s*(\[.*?\])/s);
    const warnings = warningsMatch ? JSON.parse(warningsMatch[1]) : [];

    return { sql, confidence, warnings };
  }

  private buildSchemaContext(schema: SchemaInfo): string {
    let context = '';

    for (const table of schema.tables) {
      context += `\nTABLE: ${table.name}\n`;
      context += `Description: ${table.description}\n`;
      context += `Columns:\n`;
      for (const col of table.columns) {
        let colDesc = `  - ${col.name} (${col.type})${col.nullable ? '' : ' NOT NULL'}`;
        if (col.is_primary) colDesc += ' PRIMARY KEY';
        if (col.is_foreign) colDesc += ` REFERENCES ${col.foreign_table}(${col.foreign_column})`;
        if (col.description) colDesc += ` -- ${col.description}`;
        context += colDesc + '\n';
      }
    }

    if (schema.relationships.length > 0) {
      context += '\nRELATIONSHIPS:\n';
      for (const rel of schema.relationships) {
        context += `  ${rel.from_table}.${rel.from_column} -> ${rel.to_table}.${rel.to_column} (${rel.type}): ${rel.description}\n`;
      }
    }

    return context;
  }

  private validateAndSanitizeSQL(sql: string, organizationId: string): string {
    // Basic validation
    const upperSQL = sql.toUpperCase().trim();

    // Must be SELECT
    if (!upperSQL.startsWith('SELECT') && !upperSQL.startsWith('WITH')) {
      throw new Error('Only SELECT queries are allowed');
    }

    // No dangerous keywords
    const dangerous = ['INSERT', 'UPDATE', 'DELETE', 'DROP', 'CREATE', 'ALTER', 'TRUNCATE', 'GRANT', 'REVOKE', 'COPY'];
    for (const keyword of dangerous) {
      if (upperSQL.includes(keyword)) {
        throw new Error(`Dangerous keyword detected: ${keyword}`);
      }
    }

    // Ensure organization_id filter exists (for tenant tables)
    // This is a simplified check - in production, use a proper SQL parser
    if (!sql.includes('organization_id') && !sql.includes('org_id')) {
      this.logger.warn('Query may not have organization_id filter');
    }

    // Limit results
    if (!upperSQL.includes('LIMIT')) {
      sql += ' LIMIT 1000';
    }

    return sql;
  }

  private async executeQuery(sql: string, maxResults: number): Promise<any[]> {
    try {
      const results = await this.ds.query(sql);
      return results.slice(0, maxResults);
    } catch (error) {
      throw new Error(`Query execution failed: ${error.message}`);
    }
  }

  private async generateExplanation(
    query: string,
    sql: string,
    results: any[],
    schema: SchemaInfo,
  ): Promise<string> {
    const modelConfig = await this.llmService.getDefaultModel('', 'chat');
    if (!modelConfig) return 'Query executed successfully.';

    const prompt = `Explain this SQL query in plain language for a business user:

NATURAL LANGUAGE QUERY: "${query}"

GENERATED SQL:
${sql}

RESULTS: ${results.length} rows returned
${results.length > 0 ? `Sample columns: ${Object.keys(results[0]).join(', ')}` : ''}

Provide a clear, concise explanation of what the query does and what the results represent.`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: 'You are a helpful assistant that explains SQL queries to business users.' },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 500,
    });

    return response.content;
  }

  private getTableDescription(tableName: string): string {
    const descriptions: Record<string, string> = {
      'organizations': 'Tenant root entity - companies and personal workspaces',
      'users': 'User accounts and authentication',
      'teams': 'Workspace groups for role assignment',
      'team_members': 'User-team membership',
      'company_profiles': 'Public company identity and verification',
      'company_addresses': 'Company physical addresses',
      'company_certifications': 'Company certifications and standards',
      'company_documents': 'Company uploaded documents',
      'company_bank_details': 'Company banking information',
      'products': 'Product catalog listings',
      'product_images': 'Product images and media',
      'product_variants': 'Product variants (size, color, etc.)',
      'product_groups': 'Product groupings and bundles',
      'price_tiers': 'Volume-based pricing tiers',
      'categories': 'Product categories hierarchy',
      'brands': 'Product brands',
      'specifications': 'Product technical specifications',
      'attributes': 'Product attribute definitions',
      'attribute_values': 'Product attribute values',
      'supplier_product_links': 'Supplier-product relationships',
      'inquiries': 'Product inquiries and sourcing requests',
      'inquiry_replies': 'Supplier replies to inquiries',
      'quotes': 'Supplier quotes for quote requests',
      'quote_line_items': 'Line items in quotes',
      'quote_requests': 'Requests for quotes (RFQs)',
      'purchase_orders': 'Purchase orders',
      'order_items': 'PO line items',
      'approvals': 'Approval workflows',
      'approval_steps': 'Individual approval steps',
      'approval_policies': 'Approval policy definitions',
      'budgets': 'Budget allocations',
      'cost_centers': 'Cost center definitions',
      'bom_items': 'Bill of materials items',
      'blueprints': 'Product blueprints/BOMs',
      'blueprint_items': 'Blueprint components',
      'warehouses': 'Warehouse locations',
      'inventory_items': 'Inventory stock items',
      'inventory_movements': 'Stock movement history',
      'stock_lots': 'Lot/batch tracking',
      'stock_reservations': 'Stock reservations',
      'stock_transfers': 'Inter-warehouse transfers',
      'shipments': 'Shipment tracking',
      'shipment_items': 'Items in shipments',
      'carriers': 'Shipping carriers',
      'shipment_tracking': 'Tracking events',
      'documents': 'Document vault',
      'document_versions': 'Document version history',
      'chat_threads': 'Chat conversations',
      'chat_messages': 'Chat messages',
      'notifications': 'User notifications',
      'audit_logs': 'Audit trail',
      'activity_events': 'User activity log',
      'api_keys': 'API key management',
      'subscriptions': 'Platform subscriptions',
      'subscription_plans': 'Subscription plan catalog',
    };
    return descriptions[tableName] || `Table: ${tableName}`;
  }

  private getColumnDescription(tableName: string, columnName: string): string {
    const commonDescriptions: Record<string, string> = {
      'id': 'Unique identifier',
      'organization_id': 'Tenant organization ID',
      'created_at': 'Record creation timestamp',
      'updated_at': 'Record last update timestamp',
      'status': 'Current status',
      'name': 'Name/title',
      'description': 'Detailed description',
      'email': 'Email address',
      'phone': 'Phone number',
      'address': 'Physical address',
      'city': 'City',
      'state': 'State/province',
      'country': 'Country code',
      'postal_code': 'Postal/ZIP code',
      'amount': 'Monetary amount',
      'currency': 'Currency code (ISO 4217)',
      'quantity': 'Quantity',
      'unit': 'Unit of measure',
      'price': 'Unit price',
      'total': 'Total amount',
      'date': 'Date',
      'due_date': 'Due date',
      'start_date': 'Start date',
      'end_date': 'End date',
    };
    return commonDescriptions[columnName] || `Column: ${columnName}`;
  }

  // ============================================================
  // Suggested Queries
  // ============================================================

  async getSuggestedQueries(organizationId: string): Promise<Array<{ category: string; queries: string[] }>> {
    return [
      {
        category: 'Procurement',
        queries: [
          'Show all open purchase orders from last month',
          'List quotes that are expiring this week',
          'Find suppliers with the most approved quotes',
          'Show total spend by supplier for Q1',
          'List all RFQs without any quotes',
        ],
      },
      {
        category: 'Inventory',
        queries: [
          'Show items with low stock across all warehouses',
          'List inventory movements for the last 30 days',
          'Find products that have not moved in 90 days',
          'Show stock value by warehouse',
          'List items needing reorder',
        ],
      },
      {
        category: 'Suppliers',
        queries: [
          'Show supplier performance ratings',
          'List suppliers with overdue deliveries',
          'Find suppliers by category and location',
          'Show supplier certification status',
          'Compare supplier quote acceptance rates',
        ],
      },
      {
        category: 'Shipments',
        queries: [
          'Track all in-transit shipments',
          'Show delayed shipments',
          'List shipments by carrier',
          'Show customs clearance status',
          'Find shipments with exceptions',
        ],
      },
      {
        category: 'Financial',
        queries: [
          'Show monthly spend trends',
          'List invoices pending payment',
          'Show budget vs actual by cost center',
          'Find duplicate payments',
          'Show payment terms distribution',
        ],
      },
    ];
  }
}
