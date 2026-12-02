import { apiGet, apiPost, apiPatch } from './api';

const BASE = '/private/financial-close';

export interface ClosePeriod {
  id: string;
  organization_id: string;
  fiscal_year: number;
  period: string;
  start_date: string;
  end_date: string;
  status: 'open' | 'closing' | 'closed' | 'locked';
  closed_at?: string | null;
  closed_by?: string | null;
}

export interface CloseTask {
  id: string;
  period_id: string;
  name: string;
  category: string;
  status: 'pending' | 'in_progress' | 'done' | 'blocked';
  assignee_id?: string | null;
  due_date?: string | null;
  completed_at?: string | null;
  evidence?: string | null;
}

export interface CloseSignoff {
  id: string;
  role: string;
  signed_by: string;
  signed_at: string;
  notes?: string | null;
}

export interface CloseLock {
  id: string;
  module: string;
  locked: boolean;
  locked_by?: string | null;
  locked_at?: string | null;
}

export interface Dashboard {
  periods: { total: number; open: number; closing: number; closed: number; locked: number };
  tasks: { total: number; done: number; pending: number };
  signoffs: number;
  current_period: { id: string; period: string; status: string } | null;
}

export interface Checklist {
  task_completion: number;
  total_tasks: number;
  done_tasks: number;
  pending_tasks: number;
  ready_to_close: boolean;
  signoffs: CloseSignoff[];
  signed_roles: string[];
  locks: CloseLock[];
}

export async function fcListPeriods(orgId: string, params?: { status?: string; page?: number; limit?: number }) {
  const response = await apiGet<{ items: ClosePeriod[]; total: number; page: number; limit: number }>(
    `${BASE}/periods`,
    { orgId, ...params },
  );
  return response;
}

export async function fcCreatePeriod(orgId: string, data: {
  fiscalYear: number; period: string; startDate: string; endDate: string;
  status?: 'open' | 'closing' | 'closed' | 'locked';
}) {
  const response = await apiPost<ClosePeriod>(
    `${BASE}/periods?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function fcGetPeriod(orgId: string, id: string) {
  const response = await apiGet<ClosePeriod & { tasks: CloseTask[]; signoffs: CloseSignoff[]; locks: CloseLock[] }>(
    `${BASE}/periods/${id}`,
    { orgId },
  );
  return response;
}

export async function fcClosePeriod(orgId: string, id: string) {
  const response = await apiPost<ClosePeriod>(
    `${BASE}/periods/${id}/close?orgId=${encodeURIComponent(orgId)}`, {});
  return response;
}

export async function fcReopenPeriod(orgId: string, id: string) {
  const response = await apiPost<ClosePeriod>(
    `${BASE}/periods/${id}/reopen?orgId=${encodeURIComponent(orgId)}`, {});
  return response;
}

export async function fcListTasks(orgId: string, periodId: string) {
  const response = await apiGet<CloseTask[]>(
    `${BASE}/periods/${periodId}/tasks`, { orgId });
  return response;
}

export async function fcCreateTask(orgId: string, periodId: string, data: {
  name: string; category: string; status?: string; assigneeId?: string; dueDate?: string; evidence?: string;
}) {
  const response = await apiPost<CloseTask>(
    `${BASE}/periods/${periodId}/tasks?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function fcCompleteTask(orgId: string, periodId: string, taskId: string, data: {
  status?: 'pending' | 'in_progress' | 'done' | 'blocked'; evidence?: string;
}) {
  const response = await apiPatch<CloseTask>(
    `${BASE}/periods/${periodId}/tasks/${taskId}?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function fcListSignoffs(orgId: string, periodId: string) {
  const response = await apiGet<CloseSignoff[]>(
    `${BASE}/periods/${periodId}/signoffs`, { orgId });
  return response;
}

export async function fcSignoff(orgId: string, periodId: string, data: { role: string; notes?: string }) {
  const response = await apiPost<CloseSignoff>(
    `${BASE}/periods/${periodId}/signoffs?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function fcListLocks(orgId: string, periodId: string) {
  const response = await apiGet<CloseLock[]>(
    `${BASE}/periods/${periodId}/locks`, { orgId });
  return response;
}

export async function fcSetLock(orgId: string, periodId: string, data: { module: string; locked?: boolean }) {
  const response = await apiPost<CloseLock>(
    `${BASE}/periods/${periodId}/locks?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function fcChecklist(orgId: string, periodId: string) {
  const response = await apiGet<Checklist>(
    `${BASE}/periods/${periodId}/checklist`, { orgId });
  return response;
}

export async function fcDashboard(orgId: string) {
  const response = await apiGet<Dashboard>(`${BASE}/dashboard`, { orgId });
  return response;
}
