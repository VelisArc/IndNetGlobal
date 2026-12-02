import {
  SagaStepDefinition,
  SagaRetryPolicy,
} from './saga-orchestration-enums';

/**
 * Registry of reusable saga definitions. Definitions are registered at bootstrap
 * (or dynamically) and describe the ordered, compensatable steps of a
 * cross-module business transaction. The engine looks up a definition by key
 * and materialises step executions from it.
 */
export class SagaDefinitionRegistry {
  private definitions = new Map<string, any>();

  register(definition: any): void {
    if (!definition.key) throw new Error('Saga definition must have a key');
    if (!definition.steps || !Array.isArray(definition.steps)) {
      throw new Error(`Saga definition ${definition.key} must have steps`);
    }
    this.definitions.set(definition.key, {
      ...definition,
      version: definition.version ?? 1,
      auto_compensate_on_failure: definition.auto_compensate_on_failure ?? true,
    });
  }

  get(key: string): any | undefined {
    return this.definitions.get(key);
  }

  has(key: string): boolean {
    return this.definitions.has(key);
  }

  list(): any[] {
    return Array.from(this.definitions.values());
  }

  unregister(key: string): boolean {
    return this.definitions.delete(key);
  }

  clear(): void {
    this.definitions.clear();
  }

  size(): number {
    return this.definitions.size;
  }

  /** Build default cross-module saga definitions bundled with the engine. */
  loadDefaultDefinitions(): void {
    this.register({
      key: 'procurement-pay',
      name: 'Procure-to-Pay',
      description:
        'Purchase order -> goods receipt -> invoice -> 3-way match -> payment.',
      version: 1,
      auto_compensate_on_failure: true,
      default_timeout_seconds: 86400,
      steps: [
        {
          stepName: 'create-purchase-order',
          displayName: 'Create Purchase Order',
          actionModule: 'procurement',
          actionEndpoint: '/api/v1/private/purchase-orders',
          actionMethod: 'POST',
          timeoutSeconds: 300,
          maxRetries: 3,
          retryBackoffSeconds: 5,
          idempotencyKeyPath: 'po_id',
        },
        {
          stepName: 'goods-receipt',
          displayName: 'Goods Receipt',
          actionModule: 'inventory',
          actionEndpoint: '/api/v1/private/goods-receipts',
          actionMethod: 'POST',
          dependsOn: ['create-purchase-order'],
          timeoutSeconds: 600,
          maxRetries: 3,
          compensationModule: 'inventory',
          compensationEndpoint: '/api/v1/private/goods-receipts/:id/reverse',
          compensationMethod: 'POST',
        },
        {
          stepName: 'receive-invoice',
          displayName: 'Receive Supplier Invoice',
          actionModule: 'accounts-payable',
          actionEndpoint: '/api/v1/private/invoices',
          actionMethod: 'POST',
          dependsOn: ['goods-receipt'],
          timeoutSeconds: 300,
          maxRetries: 2,
        },
        {
          stepName: 'three-way-match',
          displayName: 'Three-Way Match (PO, Receipt, Invoice)',
          actionModule: 'automated-three-way-match',
          actionEndpoint: '/api/v1/private/match',
          actionMethod: 'POST',
          dependsOn: ['receive-invoice'],
          timeoutSeconds: 300,
          maxRetries: 2,
          compensationModule: 'accounts-payable',
          compensationEndpoint: '/api/v1/private/invoices/:id/void',
          compensationMethod: 'POST',
        },
        {
          stepName: 'execute-payment',
          displayName: 'Execute Payment',
          actionModule: 'payment',
          actionEndpoint: '/api/v1/private/payments',
          actionMethod: 'POST',
          dependsOn: ['three-way-match'],
          timeoutSeconds: 600,
          maxRetries: 3,
          retryBackoffSeconds: 10,
          compensationModule: 'payment',
          compensationEndpoint: '/api/v1/private/payments/:id/reverse',
          compensationMethod: 'POST',
        },
      ],
    });

    this.register({
      key: 'supplier-onboard',
      name: 'Supplier Onboarding',
      description:
        'Supplier registration -> qualification -> contract -> enablement.',
      version: 1,
      auto_compensate_on_failure: true,
      steps: [
        {
          stepName: 'register-supplier',
          displayName: 'Register Supplier',
          actionModule: 'supplier-portal',
          actionEndpoint: '/api/v1/private/suppliers',
          actionMethod: 'POST',
          timeoutSeconds: 300,
          maxRetries: 2,
        },
        {
          stepName: 'qualify-supplier',
          displayName: 'Supplier Qualification & Risk Check',
          actionModule: 'supplier-risk-intelligence',
          actionEndpoint: '/api/v1/private/qualify',
          actionMethod: 'POST',
          dependsOn: ['register-supplier'],
          timeoutSeconds: 600,
          maxRetries: 2,
        },
        {
          stepName: 'create-contract',
          displayName: 'Create Framework Contract',
          actionModule: 'contracts',
          actionEndpoint: '/api/v1/private/contracts',
          actionMethod: 'POST',
          dependsOn: ['qualify-supplier'],
          timeoutSeconds: 600,
          maxRetries: 2,
          compensationModule: 'contracts',
          compensationEndpoint: '/api/v1/private/contracts/:id/void',
          compensationMethod: 'POST',
        },
        {
          stepName: 'enable-supplier',
          displayName: 'Enable Supplier for Purchasing',
          actionModule: 'supplier-lifecycle-management',
          actionEndpoint: '/api/v1/private/suppliers/:id/enable',
          actionMethod: 'POST',
          dependsOn: ['create-contract'],
          timeoutSeconds: 300,
          maxRetries: 2,
          compensationModule: 'supplier-lifecycle-management',
          compensationEndpoint: '/api/v1/private/suppliers/:id/disable',
          compensationMethod: 'POST',
        },
      ],
    });

    this.register({
      key: 'order-fulfill',
      name: 'Order Fulfillment',
      description:
        'Sales order -> inventory reservation -> pick -> pack -> ship -> invoice.',
      version: 1,
      auto_compensate_on_failure: true,
      steps: [
        {
          stepName: 'reserve-inventory',
          displayName: 'Reserve Inventory',
          actionModule: 'inventory',
          actionEndpoint: '/api/v1/private/reservations',
          actionMethod: 'POST',
          timeoutSeconds: 300,
          maxRetries: 3,
        },
        {
          stepName: 'pick',
          displayName: 'Pick Items',
          actionModule: 'warehouse-execution',
          actionEndpoint: '/api/v1/private/picks',
          actionMethod: 'POST',
          dependsOn: ['reserve-inventory'],
          timeoutSeconds: 900,
          maxRetries: 2,
        },
        {
          stepName: 'pack',
          displayName: 'Pack Shipment',
          actionModule: 'warehouse-execution',
          actionEndpoint: '/api/v1/private/packs',
          actionMethod: 'POST',
          dependsOn: ['pick'],
          timeoutSeconds: 600,
          maxRetries: 2,
        },
        {
          stepName: 'ship',
          displayName: 'Ship to Customer',
          actionModule: 'shipment',
          actionEndpoint: '/api/v1/private/shipments',
          actionMethod: 'POST',
          dependsOn: ['pack'],
          timeoutSeconds: 900,
          maxRetries: 2,
          compensationModule: 'shipment',
          compensationEndpoint: '/api/v1/private/shipments/:id/cancel',
          compensationMethod: 'POST',
        },
        {
          stepName: 'invoice-customer',
          displayName: 'Invoice Customer',
          actionModule: 'ar-collections',
          actionEndpoint: '/api/v1/private/invoices',
          actionMethod: 'POST',
          dependsOn: ['ship'],
          timeoutSeconds: 300,
          maxRetries: 2,
        },
      ],
    });

    this.register({
      key: 'return-refund',
      name: 'Return & Refund',
      description:
        'Return request -> goods receive -> inspect -> refund -> close.',
      version: 1,
      auto_compensate_on_failure: true,
      steps: [
        {
          stepName: 'authorize-return',
          displayName: 'Authorize Return',
          actionModule: 'returns',
          actionEndpoint: '/api/v1/private/returns',
          actionMethod: 'POST',
          timeoutSeconds: 300,
          maxRetries: 2,
        },
        {
          stepName: 'receive-goods',
          displayName: 'Receive Returned Goods',
          actionModule: 'inbound',
          actionEndpoint: '/api/v1/private/receipts',
          actionMethod: 'POST',
          dependsOn: ['authorize-return'],
          timeoutSeconds: 600,
          maxRetries: 2,
        },
        {
          stepName: 'inspect-goods',
          displayName: 'Inspect Returned Goods',
          actionModule: 'quality',
          actionEndpoint: '/api/v1/private/inspections',
          actionMethod: 'POST',
          dependsOn: ['receive-goods'],
          timeoutSeconds: 600,
          maxRetries: 2,
        },
        {
          stepName: 'issue-refund',
          displayName: 'Issue Refund',
          actionModule: 'payment',
          actionEndpoint: '/api/v1/private/refunds',
          actionMethod: 'POST',
          dependsOn: ['inspect-goods'],
          timeoutSeconds: 600,
          maxRetries: 3,
          compensationModule: 'payment',
          compensationEndpoint: '/api/v1/private/refunds/:id/reverse',
          compensationMethod: 'POST',
        },
      ],
    });
  }
}

export const defaultSagaDefinitions = new SagaDefinitionRegistry();
