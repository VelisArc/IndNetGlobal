import { Injectable, Logger } from '@nestjs/common';
import { ErpIntegration, ErpType } from '../entities/erp-integration.entity';

export interface ErpApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
}

export interface ErpProduct {
  id: string;
  sku: string;
  name: string;
  description?: string;
  category?: string;
  uom?: string;
  price?: number;
  cost?: number;
  weight?: number;
  dimensions?: { length: number; width: number; height: number; unit: string };
  attributes?: Record<string, any>;
  status?: 'active' | 'inactive' | 'discontinued';
  createdAt?: string;
  updatedAt?: string;
}

export interface ErpCustomer {
  id: string;
  code: string;
  name: string;
  email?: string;
  phone?: string;
  address?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  billingAddress?: any;
  shippingAddress?: any;
  paymentTerms?: string;
  creditLimit?: number;
  currency?: string;
  taxId?: string;
  status?: 'active' | 'inactive' | 'blocked';
  createdAt?: string;
  updatedAt?: string;
}

export interface ErpSalesOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  orderDate: string;
  deliveryDate?: string;
  status: string;
  lines: Array<{
    lineNumber: number;
    productId: string;
    productSku: string;
    productName: string;
    quantity: number;
    uom: string;
    unitPrice: number;
    discount?: number;
    taxCode?: string;
    lineTotal: number;
  }>;
  totalAmount: number;
  currency: string;
  paymentTerms?: string;
  shippingAddress?: any;
  billingAddress?: any;
  createdAt?: string;
  updatedAt?: string;
}

export interface ErpPurchaseOrder {
  id: string;
  orderNumber: string;
  vendorId: string;
  vendorName: string;
  orderDate: string;
  expectedDate?: string;
  status: string;
  lines: Array<{
    lineNumber: number;
    productId: string;
    productSku: string;
    productName: string;
    quantity: number;
    uom: string;
    unitPrice: number;
    discount?: number;
    taxCode?: string;
    lineTotal: number;
  }>;
  totalAmount: number;
  currency: string;
  paymentTerms?: string;
  deliveryAddress?: any;
  createdAt?: string;
  updatedAt?: string;
}

export interface ErpInvoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string;
  status: string;
  lines: Array<{
    lineNumber: number;
    productId?: string;
    description: string;
    quantity: number;
    uom: string;
    unitPrice: number;
    discount?: number;
    taxCode?: string;
    taxRate?: number;
    lineTotal: number;
  }>;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  paymentTerms?: string;
  createdAt?: string;
  updatedAt?: string;
}

@Injectable()
export class ErpConnectorService {
  private readonly logger = new Logger(ErpConnectorService.name);

  private readonly erpEndpoints: Record<ErpType, Record<string, string>> = {
    [ErpType.SAP]: {
      products: '/api/odata/v4/Product',
      customers: '/api/odata/v4/Customer',
      salesOrders: '/api/odata/v4/SalesOrder',
      purchaseOrders: '/api/odata/v4/PurchaseOrder',
      invoices: '/api/odata/v4/Invoice',
      payments: '/api/odata/v4/Payment',
      inventory: '/api/odata/v4/Inventory',
    },
    [ErpType.ORACLE]: {
      products: '/fscmRestApi/resources/11.13.18.05/items',
      customers: '/fscmRestApi/resources/11.13.18.05/accounts',
      salesOrders: '/fscmRestApi/resources/11.13.18.05/salesOrders',
      purchaseOrders: '/fscmRestApi/resources/11.13.18.05/purchaseOrders',
      invoices: '/fscmRestApi/resources/11.13.18.05/invoices',
      payments: '/fscmRestApi/resources/11.13.18.05/payments',
      inventory: '/fscmRestApi/resources/11.13.18.05/inventoryBalances',
    },
    [ErpType.MICROSOFT_DYNAMICS]: {
      products: '/api/data/v9.2/products',
      customers: '/api/data/v9.2/accounts',
      salesOrders: '/api/data/v9.2/salesorders',
      purchaseOrders: '/api/data/v9.2/purchaseorders',
      invoices: '/api/data/v9.2/invoices',
      payments: '/api/data/v9.2/payments',
      inventory: '/api/data/v9.2/inventory',
    },
    [ErpType.NETSUITE]: {
      products: '/services/rest/record/v1/inventoryItem',
      customers: '/services/rest/record/v1/customer',
      salesOrders: '/services/rest/record/v1/salesOrder',
      purchaseOrders: '/services/rest/record/v1/purchaseOrder',
      invoices: '/services/rest/record/v1/invoice',
      payments: '/services/rest/record/v1/customerPayment',
      inventory: '/services/rest/record/v1/inventoryBalance',
    },
    [ErpType.SAGE]: {
      products: '/products',
      customers: '/contacts',
      salesOrders: '/sales_orders',
      purchaseOrders: '/purchase_orders',
      invoices: '/sales_invoices',
      payments: '/payments',
      inventory: '/stock',
    },
    [ErpType.QUICKBOOKS]: {
      products: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20Item',
      customers: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20Customer',
      salesOrders: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20SalesOrder',
      purchaseOrders: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20PurchaseOrder',
      invoices: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20Invoice',
      payments: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20Payment',
      inventory: '/v3/company/{realmId}/query?query=SELECT%20*%20FROM%20Item',
    },
    [ErpType.XERO]: {
      products: '/api.xro/2.0/Items',
      customers: '/api.xro/2.0/Contacts',
      salesOrders: '/api.xro/2.0/Invoices',
      purchaseOrders: '/api.xro/2.0/PurchaseOrders',
      invoices: '/api.xro/2.0/Invoices',
      payments: '/api.xro/2.0/Payments',
      inventory: '/api.xro/2.0/Items',
    },
    [ErpType.ODOO]: {
      products: '/api/product.template',
      customers: '/api/res.partner',
      salesOrders: '/api/sale.order',
      purchaseOrders: '/api/purchase.order',
      invoices: '/api/account.move',
      payments: '/api/account.payment',
      inventory: '/api/stock.quant',
    },
    [ErpType.CUSTOM]: {
      products: '/api/products',
      customers: '/api/customers',
      salesOrders: '/api/sales-orders',
      purchaseOrders: '/api/purchase-orders',
      invoices: '/api/invoices',
      payments: '/api/payments',
      inventory: '/api/inventory',
    },
  };

  async getProducts(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<ErpProduct[]>> {
    return this.makeRequest<ErpProduct[]>(integration, 'products', 'GET', params);
  }

  async getProduct(
    integration: ErpIntegration,
    productId: string
  ): Promise<ErpApiResponse<ErpProduct>> {
    return this.makeRequest<ErpProduct>(integration, 'products', 'GET', undefined, productId);
  }

  async createProduct(
    integration: ErpIntegration,
    product: Partial<ErpProduct>
  ): Promise<ErpApiResponse<ErpProduct>> {
    return this.makeRequest<ErpProduct>(integration, 'products', 'POST', product);
  }

  async updateProduct(
    integration: ErpIntegration,
    productId: string,
    product: Partial<ErpProduct>
  ): Promise<ErpApiResponse<ErpProduct>> {
    return this.makeRequest<ErpProduct>(integration, 'products', 'PATCH', product, productId);
  }

  async getCustomers(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<ErpCustomer[]>> {
    return this.makeRequest<ErpCustomer[]>(integration, 'customers', 'GET', params);
  }

  async getCustomer(
    integration: ErpIntegration,
    customerId: string
  ): Promise<ErpApiResponse<ErpCustomer>> {
    return this.makeRequest<ErpCustomer>(integration, 'customers', 'GET', undefined, customerId);
  }

  async createCustomer(
    integration: ErpIntegration,
    customer: Partial<ErpCustomer>
  ): Promise<ErpApiResponse<ErpCustomer>> {
    return this.makeRequest<ErpCustomer>(integration, 'customers', 'POST', customer);
  }

  async getSalesOrders(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<ErpSalesOrder[]>> {
    return this.makeRequest<ErpSalesOrder[]>(integration, 'salesOrders', 'GET', params);
  }

  async getSalesOrder(
    integration: ErpIntegration,
    orderId: string
  ): Promise<ErpApiResponse<ErpSalesOrder>> {
    return this.makeRequest<ErpSalesOrder>(integration, 'salesOrders', 'GET', undefined, orderId);
  }

  async createSalesOrder(
    integration: ErpIntegration,
    order: Partial<ErpSalesOrder>
  ): Promise<ErpApiResponse<ErpSalesOrder>> {
    return this.makeRequest<ErpSalesOrder>(integration, 'salesOrders', 'POST', order);
  }

  async getPurchaseOrders(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<ErpPurchaseOrder[]>> {
    return this.makeRequest<ErpPurchaseOrder[]>(integration, 'purchaseOrders', 'GET', params);
  }

  async getInvoices(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<ErpInvoice[]>> {
    return this.makeRequest<ErpInvoice[]>(integration, 'invoices', 'GET', params);
  }

  async getInventory(
    integration: ErpIntegration,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<any[]>> {
    return this.makeRequest<any[]>(integration, 'inventory', 'GET', params);
  }

  private async makeRequest<T>(
    integration: ErpIntegration,
    entity: string,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body?: any,
    id?: string
  ): Promise<ErpApiResponse<T>> {
    const endpoints = this.erpEndpoints[integration.erp_type] || this.erpEndpoints[ErpType.CUSTOM];
    const baseEndpoint = endpoints[entity] || `/api/${entity}`;

    let url = `${integration.base_url}${baseEndpoint}`.replace(/\/+$/, '');
    if (id) {
      url = `${url}/${id}`.replace(/\/+$/, '');
    }

    // Add query parameters for GET requests
    if (method === 'GET' && body) {
      const params = new URLSearchParams();
      if (body.page) params.append('page', body.page.toString());
      if (body.limit) params.append('limit', body.limit.toString());
      if (body.filter) {
        for (const [key, value] of Object.entries(body.filter)) {
          params.append(key, String(value));
        }
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }
    }

    const headers = this.buildHeaders(integration);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(integration.connection_config?.timeout || 30000),
      });

      const responseData = await response.json().catch(() => ({}));

      if (response.ok) {
        return {
          success: true,
          data: responseData,
          pagination: this.extractPagination(response, responseData),
        };
      } else {
        return {
          success: false,
          error: responseData.message || responseData.error || `HTTP ${response.status}`,
        };
      }
    } catch (error) {
      this.logger.error(`ERP request failed: ${error.message}`);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  private buildHeaders(integration: ErpIntegration): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'IndNetGlobal-ERP-Connector/1.0',
    };

    const authConfig = integration.auth_config;
    switch (authConfig.type) {
      case 'oauth2':
        // Would need to implement OAuth2 token management
        if (authConfig.client_id && authConfig.client_secret) {
          // headers['Authorization'] = `Bearer ${accessToken}`;
        }
        break;
      case 'basic':
        if (authConfig.username && authConfig.password) {
          headers['Authorization'] = `Basic ${Buffer.from(`${authConfig.username}:${authConfig.password}`).toString('base64')}`;
        }
        break;
      case 'api_key':
        if (authConfig.api_key) {
          headers['X-API-Key'] = authConfig.api_key;
        }
        break;
      case 'custom':
        if (authConfig.custom_headers) {
          Object.assign(headers, authConfig.custom_headers);
        }
        break;
    }

    return headers;
  }

  private extractPagination(response: Response, data: any): ErpApiResponse<any>['pagination'] {
    // Extract pagination from response headers or body
    const total = parseInt(response.headers.get('x-total-count') || '0', 10);
    const linkHeader = response.headers.get('link');
    // Parse link header for next page
    return {
      page: 1,
      limit: 100,
      total,
      hasMore: total > 100,
    };
  }

  // Batch operations
  async batchCreateProducts(
    integration: ErpIntegration,
    products: Partial<ErpProduct>[]
  ): Promise<ErpApiResponse<ErpProduct[]>[]> {
    const results = [];
    const batchSize = integration.connection_config?.batch_size || 50;

    for (let i = 0; i < products.length; i += batchSize) {
      const batch = products.slice(i, i + batchSize);
      // Many ERPs support batch create
      const result = await this.makeRequest<ErpProduct[]>(integration, 'products/batch', 'POST', { items: batch });
      results.push(result);

      // Rate limiting
      if (integration.connection_config?.rate_limit) {
        await this.delay(integration.connection_config.rate_limit.window_ms / integration.connection_config.rate_limit.requests);
      }
    }

    return results;
  }

  async batchUpdateProducts(
    integration: ErpIntegration,
    updates: Array<{ id: string; data: Partial<ErpProduct> }>
  ): Promise<ErpApiResponse<ErpProduct[]>[]> {
    const results = [];
    const batchSize = integration.connection_config?.batch_size || 50;

    for (let i = 0; i < updates.length; i += batchSize) {
      const batch = updates.slice(i, i + batchSize);
      const result = await this.makeRequest<ErpProduct[]>(integration, 'products/batch', 'PATCH', { items: batch });
      results.push(result);

      if (integration.connection_config?.rate_limit) {
        await this.delay(integration.connection_config.rate_limit.window_ms / integration.connection_config.rate_limit.requests);
      }
    }

    return results;
  }

  // Sync helpers
  async getChangedEntities(
    integration: ErpIntegration,
    entity: string,
    since: Date,
    params?: { page?: number; limit?: number; filter?: Record<string, any> }
  ): Promise<ErpApiResponse<any[]>> {
    const filter = {
      ...params?.filter,
      lastModifiedDate: { gte: since.toISOString() },
    };
    return this.makeRequest(integration, entity, 'GET', { ...params, filter });
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ERP-specific transformations
  transformProductToPlatform(erpProduct: ErpProduct, erpType: ErpType): any {
    const base = {
      external_id: erpProduct.id,
      sku: erpProduct.sku,
      name: erpProduct.name,
      description: erpProduct.description,
      category: erpProduct.category,
      uom: erpProduct.uom || 'EA',
      list_price: erpProduct.price || 0,
      cost_price: erpProduct.cost || 0,
      weight: erpProduct.weight,
      dimensions: erpProduct.dimensions,
      attributes: erpProduct.attributes,
      status: erpProduct.status === 'active' ? 'published' : 'draft',
    };

    // ERP-specific transformations
    switch (erpType) {
      case ErpType.SAP:
        return { ...base, sap_material_number: erpProduct.sku };
      case ErpType.ORACLE:
        return { ...base, oracle_item_id: erpProduct.id };
      case ErpType.MICROSOFT_DYNAMICS:
        return { ...base, dynamics_product_id: erpProduct.id };
      case ErpType.NETSUITE:
        return { ...base, netsuite_internal_id: erpProduct.id };
      default:
        return base;
    }
  }

  transformCustomerToPlatform(erpCustomer: ErpCustomer, erpType: ErpType): any {
    return {
      external_id: erpCustomer.id,
      code: erpCustomer.code,
      name: erpCustomer.name,
      email: erpCustomer.email,
      phone: erpCustomer.phone,
      address: erpCustomer.address,
      billing_address: erpCustomer.billingAddress,
      shipping_address: erpCustomer.shippingAddress,
      payment_terms: erpCustomer.paymentTerms,
      credit_limit: erpCustomer.creditLimit,
      currency: erpCustomer.currency,
      tax_id: erpCustomer.taxId,
      status: erpCustomer.status === 'active' ? 'active' : 'inactive',
    };
  }

  transformSalesOrderToPlatform(erpOrder: ErpSalesOrder, erpType: ErpType): any {
    return {
      external_id: erpOrder.id,
      order_number: erpOrder.orderNumber,
      customer_external_id: erpOrder.customerId,
      order_date: erpOrder.orderDate,
      delivery_date: erpOrder.deliveryDate,
      status: this.mapOrderStatus(erpOrder.status),
      lines: erpOrder.lines.map(line => ({
        product_external_id: line.productId,
        product_sku: line.productSku,
        product_name: line.productName,
        quantity: line.quantity,
        uom: line.uom,
        unit_price: line.unitPrice,
        discount: line.discount || 0,
        tax_code: line.taxCode,
        line_total: line.lineTotal,
      })),
      total_amount: erpOrder.totalAmount,
      currency: erpOrder.currency,
      payment_terms: erpOrder.paymentTerms,
      shipping_address: erpOrder.shippingAddress,
      billing_address: erpOrder.billingAddress,
    };
  }

  private mapOrderStatus(erpStatus: string): string {
    const statusMap: Record<string, string> = {
      'open': 'pending',
      'confirmed': 'confirmed',
      'processing': 'processing',
      'shipped': 'shipped',
      'delivered': 'delivered',
      'completed': 'completed',
      'cancelled': 'cancelled',
      'on_hold': 'on_hold',
    };
    return statusMap[erpStatus.toLowerCase()] || erpStatus;
  }
}
