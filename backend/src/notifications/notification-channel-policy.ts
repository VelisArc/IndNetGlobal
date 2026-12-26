/** Types surfaced in workspace notification settings. */
const WORKSPACE_EMAIL_TYPES = new Set([
  'rfq_received', 'quote_received', 'approval_required', 'po_created', 'inquiry_received',
  'po_received', 'marketplace_order', 'operations_task_assigned',
  'saved_search_alert',
]);

export function workspaceNotificationChannels(preferences: Record<string, any> | null | undefined, type: string) {
  const prefs = preferences?.notifications || {};
  const perType = prefs.per_type && typeof prefs.per_type === 'object' ? prefs.per_type[type] : undefined;
  return {
    inApp: prefs.in_app_enabled !== false && perType?.in_app !== false,
    email: prefs.email_enabled === true && WORKSPACE_EMAIL_TYPES.has(type) &&
      (type === 'saved_search_alert' ? perType?.email === true : perType?.email !== false),
  };
}
