export type WorkflowEntry = {
  id: string;
  actor_name: string;
  message: string;
  kind: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};
