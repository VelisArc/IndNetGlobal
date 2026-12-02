import type { ZodType } from './zod';

export function zodResolver<T extends ZodType<any>>(schema: T) {
  return async (values: any) => {
    const res = schema.safeParse(values);
    if (res.success) {
      return { values: res.data, errors: {} };
    }
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of res.error.issues) {
      const key = issue.path.join('.') || 'root';
      if (!errors[key]) {
        errors[key] = { type: 'validation', message: issue.message };
      }
    }
    return { values: {}, errors };
  };
}
