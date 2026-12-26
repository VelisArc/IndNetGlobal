/** Escalation keeps an approval open for a subsequent decision. */
export function isOpenApproval(status: string): boolean {
  return status === 'pending' || status === 'escalated';
}
