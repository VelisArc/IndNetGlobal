import { apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

type Pending = { id: string; expires: number; promise?: Promise<unknown> };
const pending = new Map<string, Pending>();

function requestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
    hex.slice(16, 20), hex.slice(20)].join('-');
}

/** Keep the same request ID after an uncertain response while the form is open. */
export async function submitInquiry<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  const now = Date.now();
  for (const [key, value] of pending) if (value.expires < now && !value.promise) pending.delete(key);
  const user = useAuthStore.getState().user;
  const key = JSON.stringify([user?.id || '', payload]);
  let entry = pending.get(key);
  if (!entry) {
    if (pending.size >= 50) {
      const oldest = [...pending].find(([, item]) => !item.promise);
      if (oldest) pending.delete(oldest[0]);
    }
    entry = { id: requestId(), expires: now + 15 * 60 * 1000 };
    pending.set(key, entry);
  }
  if (!entry.promise) {
    entry.promise = apiPost<T>('/inquiries', { ...payload, client_request_id: entry.id });
  }
  try {
    const result = await entry.promise as T;
    if (pending.get(key) === entry) pending.delete(key);
    return result;
  } catch (error) {
    entry.promise = undefined;
    throw error;
  }
}
