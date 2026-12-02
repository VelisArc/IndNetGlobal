import 'axios';

// Several generated API clients pass the active tenant alongside the request
// config so it can be forwarded by future interceptors. Axios ignores unknown
// keys at runtime, but TypeScript needs the extension declared.
declare module 'axios' {
  interface AxiosRequestConfig {
    organizationId?: string;
  }
}
