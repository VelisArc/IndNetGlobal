export type TaskStatus = 'pending' | 'in_progress' | 'done' | 'blocked';

export interface CloseTaskRow {
  status: TaskStatus;
}

/** Share of tasks done, as a whole percentage. */
export function taskCompletion(tasks: CloseTaskRow[]): number {
  const total = tasks.length;
  if (!total) return 0;
  const done = tasks.filter((t) => t.status === 'done').length;
  return Math.round((done / total) * 100);
}

/** Whether the period is ready to close: at least one task, all done. */
export function readyToClose(tasks: CloseTaskRow[]): boolean {
  return tasks.length > 0 && tasks.every((t) => t.status === 'done');
}

export interface ChecklistResult {
  taskCompletion: number;
  totalTasks: number;
  doneTasks: number;
  pendingTasks: number;
  readyToClose: boolean;
}

export function buildChecklist(tasks: CloseTaskRow[]): ChecklistResult {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  return {
    taskCompletion: taskCompletion(tasks),
    totalTasks: total,
    doneTasks: done,
    pendingTasks: total - done,
    readyToClose: readyToClose(tasks),
  };
}
