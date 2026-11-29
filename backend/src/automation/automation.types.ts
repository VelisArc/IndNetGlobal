/**
 * Shared actor shape for the automation engine.
 *
 * Deliberately local: the engine also executes work on behalf of the platform
 * (synthetic actors for engine-generated operations tasks), so it cannot reuse
 * the authenticated user request type directly.
 */
export interface AutomationsServiceActor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}