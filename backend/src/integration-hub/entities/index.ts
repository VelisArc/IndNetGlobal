// Core Integration aggregate + its internal sync/mapping entities
export {
  Integration,
  IntegrationHub,
  IntegrationType,
  IntegrationProvider,
  IntegrationSync,
  IntegrationMapping,
} from './integration.entity';
// Hub child entities (dedicated, rich implementations)
export * from './integration-connection.entity';
export * from './integration-flow.entity';
export * from './integration-execution.entity';
export * from './integration-template.entity';
export * from './integration-log.entity';
export * from './integration-webhook.entity';