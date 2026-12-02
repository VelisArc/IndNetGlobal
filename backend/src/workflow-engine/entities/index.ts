/**
 * Canonical entity barrel for the workflow engine.
 *
 * Every table of the module is declared exactly once:
 *  - workflow_definitions      -> WorkflowDefinition
 *  - workflow_executions       -> WorkflowExecution
 *  - workflow_steps            -> WorkflowStep
 *  - workflow_approvals        -> WorkflowApproval
 *  - workflows                 -> Workflow
 *  - workflow_versions         -> WorkflowVersion
 *  - workflow_nodes            -> WorkflowNode
 *  - workflow_edges            -> WorkflowEdge
 *  - node_executions           -> NodeExecution
 *  - workflow_tasks            -> WorkflowTask
 *  - workflow_task_comments    -> WorkflowTaskComment
 *  - workflow_task_attachments -> WorkflowTaskAttachment
 *  - workflow_schedules        -> WorkflowSchedule
 */
export * from './workflow-definition.entity';
export * from './workflow-execution.entity';
export * from './workflow-step.entity';
export * from './workflow-approval.entity';
export * from './workflow.entity';
