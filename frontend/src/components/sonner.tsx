'use client';

import { toast } from 'sonner';

type SonnerArgs = Parameters<typeof toast>[0];

export const sonner = {
  success: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.success(message, data),
  error: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.error(message, data),
  warning: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.warning(message, data),
  info: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.info(message, data),
  message: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast(message, data),
  loading: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.loading(message, data),
  dismiss: (id?: string | number) => toast.dismiss(id),
  promise: toast.promise,
  custom: toast.custom,
};

export default sonner;
