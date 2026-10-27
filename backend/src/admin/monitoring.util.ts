export type IntegrationStatus =
  | 'healthy'
  | 'unavailable'
  | 'configured'
  | 'not_configured'
  | 'enabled'
  | 'disabled';

/** Configuration, feature toggles, and live reachability are separate states. */
export function resolveIntegrationStatus(
  id: string,
  isConfigured: boolean,
  databaseStatus: string,
  manualPaymentsEnabled: boolean,
): IntegrationStatus {
  if (id === 'backend') return 'healthy';
  if (id === 'database') {
    return databaseStatus === 'healthy' ? 'healthy' : 'unavailable';
  }
  if (id === 'manual_payments') {
    return manualPaymentsEnabled ? 'enabled' : 'disabled';
  }
  return isConfigured ? 'configured' : 'not_configured';
}
