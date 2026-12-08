export const appConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'IndNetGlobal',
  appUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://indnet.in',
  apiUrl:
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://api.indnet.in/api/v1'
      : 'http://localhost:3001/api/v1'),
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@indnet.in',
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+91-1800-123-4567',
  companyName: process.env.NEXT_PUBLIC_COMPANY_NAME || 'IndNetGlobal',
  razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
  theme: {
    primaryColor: process.env.NEXT_PUBLIC_PRIMARY_COLOR || '#2563eb',
    borderRadius: process.env.NEXT_PUBLIC_BORDER_RADIUS || '0px',
    animationEnabled: process.env.NEXT_PUBLIC_ANIMATIONS !== 'false',
  },
  features: {
    enable2FA: process.env.NEXT_PUBLIC_ENABLE_2FA !== 'false',
    enableChat: process.env.NEXT_PUBLIC_ENABLE_CHAT !== 'false',
    enableGeoCommerce: process.env.NEXT_PUBLIC_ENABLE_GEO !== 'false',
    enableProcurement: process.env.NEXT_PUBLIC_ENABLE_PROCUREMENT !== 'false',
    enableSupplierNetwork: process.env.NEXT_PUBLIC_ENABLE_SUPPLIER_NETWORK !== 'false',
    enableAnalytics: process.env.NEXT_PUBLIC_ENABLE_ANALYTICS !== 'false',
    enableWallet: process.env.NEXT_PUBLIC_ENABLE_WALLET !== 'false',
    enableLoyalty: process.env.NEXT_PUBLIC_ENABLE_LOYALTY !== 'false',
    enableSustainability: process.env.NEXT_PUBLIC_ENABLE_SUSTAINABILITY !== 'false',
    enableCompliance: process.env.NEXT_PUBLIC_ENABLE_COMPLIANCE !== 'false',
    enableITSM: process.env.NEXT_PUBLIC_ENABLE_ITSM !== 'false',
    /** Finance & planning surfaces: payroll, FP&A and cloud FinOps. */
    enableFinance: process.env.NEXT_PUBLIC_ENABLE_FINANCE !== 'false',
    /** Data product marketplace and governed data commerce. */
    enableDataMarketplace: process.env.NEXT_PUBLIC_ENABLE_DATA_MARKETPLACE !== 'false',
    /** AI security surfaces: red teaming and model assurance. */
    enableAISecurity: process.env.NEXT_PUBLIC_ENABLE_AI_SECURITY !== 'false',
  },
  pagination: {
    defaultPageSize: parseInt(process.env.NEXT_PUBLIC_DEFAULT_PAGE_SIZE || '20'),
    maxPageSize: parseInt(process.env.NEXT_PUBLIC_MAX_PAGE_SIZE || '100'),
  },
};
