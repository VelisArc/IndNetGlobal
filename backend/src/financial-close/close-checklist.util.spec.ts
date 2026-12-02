import { buildChecklist, readyToClose, taskCompletion } from './close-checklist.util';

describe('close-checklist.util', () => {
  describe('taskCompletion', () => {
    it('returns 0 for empty task list', () => {
      expect(taskCompletion([])).toBe(0);
    });

    it('returns percentage rounded', () => {
      expect(taskCompletion([{ status: 'done' }, { status: 'pending' }, { status: 'done' }])).toBe(67);
      expect(taskCompletion([{ status: 'done' }, { status: 'done' }])).toBe(100);
      expect(taskCompletion([{ status: 'pending' }])).toBe(0);
    });
  });

  describe('readyToClose', () => {
    it('is false for empty list', () => {
      expect(readyToClose([])).toBe(false);
    });

    it('is true only when all tasks are done', () => {
      expect(readyToClose([{ status: 'done' }, { status: 'done' }])).toBe(true);
      expect(readyToClose([{ status: 'done' }, { status: 'blocked' }])).toBe(false);
      expect(readyToClose([{ status: 'in_progress' }])).toBe(false);
    });
  });

  describe('buildChecklist', () => {
    it('computes all fields', () => {
      const tasks = [{ status: 'done' }, { status: 'done' }, { status: 'pending' }];
      const result = buildChecklist(tasks);
      expect(result.totalTasks).toBe(3);
      expect(result.doneTasks).toBe(2);
      expect(result.pendingTasks).toBe(1);
      expect(result.taskCompletion).toBe(67);
      expect(result.readyToClose).toBe(false);
    });
  });
});
