export type CapabilityMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type CapabilityRoute = readonly [CapabilityMethod, string, 'conditional'?];

// The owner console's workflows, including actions and linked dossiers.
// Paths use the same versionless form as the frontend API client.
export const OWNER_CAPABILITIES: ReadonlyArray<{
  path: string;
  label: string;
  area: string;
  routes: readonly CapabilityRoute[];
}> = [
  { path: '/admin', label: 'Overview', area: 'Platform', routes: [
    ['GET', '/private/admin/overview'], ['GET', '/private/admin/action-center'],
  ] },
  { path: '/admin/analytics', label: 'Platform analytics', area: 'Platform', routes: [['GET', '/private/admin/analytics/platform']] },
  { path: '/admin/organizations', label: 'Organizations', area: 'Governance', routes: [
    ['GET', '/private/admin/organizations'], ['GET', '/private/admin/organizations/:id/dossier'],
    ['PATCH', '/private/admin/organizations/:id'], ['POST', '/private/admin/organizations/:id/subscription-override'],
  ] },
  { path: '/admin/users', label: 'Users', area: 'Governance', routes: [
    ['GET', '/private/admin/users'], ['GET', '/private/admin/users/deletion-requests'],
    ['GET', '/private/admin/users/:id/dossier'],
    ['PATCH', '/private/admin/users/:id'], ['POST', '/private/admin/users/:id/restore'],
    ['DELETE', '/private/admin/users/:id/sessions/:sessionId'],
  ] },
  { path: '/admin/teams', label: 'Customer teams', area: 'Governance', routes: [
    ['GET', '/private/admin/teams'], ['PATCH', '/private/admin/teams/:id'],
    ['GET', '/private/admin/teams/:id/invitations'], ['POST', '/private/admin/teams/:id/invitations'],
    ['DELETE', '/private/admin/teams/:id/invitations/:invitationId'],
  ] },
  { path: '/admin/platform-team', label: 'Platform team', area: 'Governance', routes: [
    ['GET', '/private/admin/platform-team'], ['POST', '/private/admin/platform-team/invitations'],
    ['PATCH', '/private/admin/platform-team/:id'], ['DELETE', '/private/admin/platform-team/invitations/:invitationId'],
  ] },
  { path: '/admin/verifications', label: 'Verifications', area: 'Trust and safety', routes: [
    ['GET', '/verifications'], ['GET', '/verifications/:id'], ['POST', '/verifications/:id/review'],
  ] },
  { path: '/admin/catalog', label: 'Product catalog', area: 'Commerce', routes: [
    ['GET', '/private/admin/catalog/products'], ['PATCH', '/private/admin/catalog/products/:id'],
  ] },
  { path: '/admin/ecosystem', label: 'Ecosystem', area: 'Commerce', routes: [
    ['GET', '/private/admin/connections'], ['GET', '/private/admin/connections/:id'],
    ['PATCH', '/private/admin/connections/:id'], ['POST', '/private/admin/connections/bulk-status'],
    ['DELETE', '/private/admin/connections/:id'],
  ] },
  { path: '/admin/payments', label: 'Payments', area: 'Finance', routes: [
    ['GET', '/private/admin/payments'], ['POST', '/private/admin/payments/:id/refund'],
    ['GET', '/private/admin/payments/:id/gateway-refunds'],
    ['POST', '/private/admin/payments/:id/gateway-refunds/:refundId/reconcile'],
    ['GET', '/private/payment/gateway/refund-reviews', 'conditional'],
    ['POST', '/private/payment/gateway/refund-reviews/:id/review', 'conditional'],
  ] },
  { path: '/admin/plans', label: 'Subscription plans', area: 'Finance', routes: [
    ['GET', '/admin/plans'], ['GET', '/plans'], ['POST', '/admin/plans'],
    ['PUT', '/admin/plans/:id'], ['POST', '/admin/plans/:id/delete'],
    ['POST', '/admin/dunning/run'], ['POST', '/admin/trials/expire'],
  ] },
  { path: '/admin/disputes', label: 'Order disputes', area: 'Commerce', routes: [
    ['GET', '/private/admin/disputes'], ['GET', '/private/admin/disputes/:id'],
    ['PATCH', '/private/admin/disputes/:id'], ['POST', '/private/admin/disputes/:id/settlement/review'],
  ] },
  { path: '/admin/broadcasts', label: 'Broadcasts', area: 'Operations', routes: [
    ['GET', '/private/admin/organizations'],
    ['GET', '/private/admin/broadcasts'], ['GET', '/private/admin/broadcasts/audience-count'],
    ['GET', '/private/admin/broadcasts/recipients'], ['POST', '/private/admin/broadcasts'],
  ] },
  { path: '/admin/feedback', label: 'Feedback and issues', area: 'Operations', routes: [
    ['GET', '/private/admin/feedback'], ['GET', '/private/admin/feedback/:id/history'],
    ['GET', '/private/admin/feedback/:id/attachments/:index'], ['PATCH', '/private/admin/feedback/:id'],
    ['POST', '/private/admin/feedback/:id/replies'],
  ] },
  { path: '/admin/chat-moderation', label: 'Chat moderation', area: 'Trust and safety', routes: [
    ['GET', '/private/admin/chat-reports'], ['PATCH', '/private/admin/chat-reports/:id'],
  ] },
  { path: '/admin/geo', label: 'Geo hierarchy', area: 'Configuration', routes: [
    ['GET', '/geo/hierarchy'], ['POST', '/geo/entities'], ['PUT', '/geo/entities/:id'], ['DELETE', '/geo/entities/:id'],
  ] },
  { path: '/admin/synonyms', label: 'Search synonyms', area: 'Configuration', routes: [
    ['GET', '/private/admin/synonyms'], ['POST', '/private/admin/synonyms'], ['DELETE', '/private/admin/synonyms/:id'],
  ] },
  { path: '/admin/features', label: 'Feature flags', area: 'Configuration', routes: [
    ['GET', '/private/admin/feature-flags'], ['PATCH', '/private/admin/feature-flags/:key'], ['POST', '/private/admin/feature-flags/reset'],
  ] },
  { path: '/admin/monitoring', label: 'System monitoring', area: 'System', routes: [
    ['GET', '/private/admin/monitoring'], ['GET', '/private/admin/monitoring/abuse-summary'],
    ['GET', '/private/admin/notifications/delivery-history'],
  ] },
  { path: '/admin/api-keys', label: 'Platform API keys', area: 'System', routes: [
    ['GET', '/private/admin/api-keys'], ['GET', '/private/admin/api-keys/templates'],
    ['POST', '/private/admin/api-keys'], ['PATCH', '/private/admin/api-keys/:id'],
    ['POST', '/private/admin/api-keys/:id/enable'], ['POST', '/private/admin/api-keys/:id/rotate'],
    ['DELETE', '/private/admin/api-keys/:id'],
  ] },
  { path: '/admin/audit', label: 'Audit log', area: 'Governance', routes: [['GET', '/private/admin/audit-logs']] },
  { path: '/admin/activity', label: 'Activity ledger', area: 'Governance', routes: [
    ['GET', '/private/admin/organizations'],
    ['GET', '/private/admin/activity'], ['GET', '/private/admin/activity/members'],
  ] },
  { path: '/admin/coverage', label: 'API coverage', area: 'System', routes: [['GET', '/private/admin/capabilities']] },
];
