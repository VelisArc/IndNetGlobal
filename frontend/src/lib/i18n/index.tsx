'use client';

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';

export type SupportedLocale = 'en' | 'hi' | 'ta' | 'te' | 'bn' | 'mr' | 'gu' | 'kn' | 'ml' | 'pa' | 'or' | 'as';

export interface LocaleConfig {
  code: SupportedLocale;
  name: string;
  nativeName: string;
  rtl: boolean;
  dateFormat: string;
  numberFormat: Intl.NumberFormatOptions;
  currency: string;
  flag: string;
}

export const LOCALE_CONFIGS: Record<SupportedLocale, LocaleConfig> = {
  en: { code: 'en', name: 'English', nativeName: 'English', rtl: false, dateFormat: 'MMM dd, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  hi: { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  ta: { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  te: { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  bn: { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  mr: { code: 'mr', name: 'Marathi', nativeName: 'मराठी', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  gu: { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  kn: { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  ml: { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  pa: { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  or: { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
  as: { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', rtl: false, dateFormat: 'dd MMM, yyyy', numberFormat: { style: 'decimal' }, currency: 'INR', flag: '🇮🇳' },
};

export type TranslationKey =
  // Common
  | 'common.save' | 'common.cancel' | 'common.delete' | 'common.edit' | 'common.view' | 'common.create' | 'common.update'
  | 'common.search' | 'common.filter' | 'common.sort' | 'common.export' | 'common.import' | 'common.print' | 'common.refresh'
  | 'common.loading' | 'common.error' | 'common.success' | 'common.confirm' | 'common.yes' | 'common.no' | 'common.ok' | 'common.close'
  | 'common.next' | 'common.previous' | 'common.first' | 'common.last' | 'common.page' | 'common.of' | 'common.showing' | 'common.results'
  | 'common.name' | 'common.code' | 'common.description' | 'common.status' | 'common.type' | 'common.date' | 'common.amount' | 'common.quantity'
  | 'common.actions' | 'common.details' | 'common.summary' | 'common.total' | 'common.subtotal' | 'common.tax' | 'common.discount'
  // Navigation
  | 'nav.dashboard' | 'nav.workspace' | 'nav.marketplace' | 'nav.procurement' | 'nav.inventory' | 'nav.shipments' | 'nav.financial'
  | 'nav.analytics' | 'nav.ai_assistant' | 'nav.settings' | 'nav.profile' | 'nav.notifications' | 'nav.chat' | 'nav.documents'
  | 'nav.suppliers' | 'nav.products' | 'nav.orders' | 'nav.invoices' | 'nav.payments' | 'nav.budgets' | 'nav.accounts'
  // Auth
  | 'auth.login' | 'auth.logout' | 'auth.register' | 'auth.forgot_password' | 'auth.reset_password' | 'auth.verify_email' | 'auth.verify_otp'
  | 'auth.email' | 'auth.password' | 'auth.remember_me' | 'auth.sign_in' | 'auth.sign_up' | 'auth.welcome_back' | 'auth.new_account'
  // Workspace
  | 'workspace.overview' | 'workspace.team' | 'workspace.settings' | 'workspace.api_keys' | 'workspace.subscriptions' | 'workspace.integrations'
  | 'workspace.verification' | 'workspace.operations' | 'workspace.stock_control' | 'workspace.inbound' | 'workspace.srm'
  // Procurement
  | 'procurement.rfqs' | 'procurement.quotes' | 'procurement.purchase_orders' | 'procurement.approvals' | 'procurement.blueprints'
  | 'procurement.bom' | 'procurement.sourcing' | 'procurement.suppliers' | 'procurement.catalog'
  // Inventory
  | 'inventory.items' | 'inventory.warehouses' | 'inventory.movements' | 'inventory.lots' | 'inventory.reservations' | 'inventory.transfers'
  | 'inventory.stock_take' | 'inventory.replenishment' | 'inventory.valuation'
  // Financial
  | 'financial.invoices' | 'financial.payments' | 'financial.journal' | 'financial.budgets' | 'financial.accounts' | 'financial.bank'
  | 'financial.tax' | 'financial.reports' | 'financial.reconciliation' | 'financial.aging'
  // Analytics
  | 'analytics.overview' | 'analytics.forecasting' | 'analytics.anomalies' | 'analytics.cohorts' | 'analytics.segments'
  | 'analytics.attribution' | 'analytics.optimization' | 'analytics.demand' | 'analytics.pricing' | 'analytics.risk'
  // AI
  | 'ai.chat' | 'ai.predictive' | 'ai.cost_optimization' | 'ai.documents' | 'ai.agents' | 'ai.workflows'
  | 'ai.forecasting' | 'ai.price_trends' | 'ai.supplier_risk' | 'ai.inventory_opt' | 'ai.spend_analysis'
  // Notifications
  | 'notifications.all' | 'notifications.unread' | 'notifications.mark_read' | 'notifications.mark_all_read' | 'notifications.settings'
  // Settings
  | 'settings.general' | 'settings.account' | 'settings.security' | 'settings.notifications' | 'settings.appearance' | 'settings.language'
  | 'settings.currency' | 'settings.timezone' | 'settings.date_format' | 'settings.number_format'
  // Status
  | 'status.active' | 'status.inactive' | 'status.pending' | 'status.approved' | 'status.rejected' | 'status.draft' | 'status.completed'
  | 'status.failed' | 'status.cancelled' | 'status.overdue' | 'status.paid' | 'status.processing' | 'status.shipped' | 'status.delivered'
  // Units
  | 'unit.piece' | 'unit.kg' | 'unit.meter' | 'unit.liter' | 'unit.box' | 'unit.pack' | 'unit.set' | 'unit.roll' | 'unit.bag' | 'unit.ton'
  // Time
  | 'time.today' | 'time.yesterday' | 'time.this_week' | 'time.last_week' | 'time.this_month' | 'time.last_month' | 'time.this_year' | 'time.last_year'
  | 'time.custom_range' | 'time.last_7_days' | 'time.last_30_days' | 'time.last_90_days' | 'time.last_365_days';

type TranslationMap = Record<TranslationKey, string>;

const translations: Record<SupportedLocale, TranslationMap> = {
  en: {
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.delete': 'Delete',
    'common.edit': 'Edit',
    'common.view': 'View',
    'common.create': 'Create',
    'common.update': 'Update',
    'common.search': 'Search',
    'common.filter': 'Filter',
    'common.sort': 'Sort',
    'common.export': 'Export',
    'common.import': 'Import',
    'common.print': 'Print',
    'common.refresh': 'Refresh',
    'common.loading': 'Loading...',
    'common.error': 'Error',
    'common.success': 'Success',
    'common.confirm': 'Confirm',
    'common.yes': 'Yes',
    'common.no': 'No',
    'common.ok': 'OK',
    'common.close': 'Close',
    'common.next': 'Next',
    'common.previous': 'Previous',
    'common.first': 'First',
    'common.last': 'Last',
    'common.page': 'Page',
    'common.of': 'of',
    'common.showing': 'Showing',
    'common.results': 'results',
    'common.name': 'Name',
    'common.code': 'Code',
    'common.description': 'Description',
    'common.status': 'Status',
    'common.type': 'Type',
    'common.date': 'Date',
    'common.amount': 'Amount',
    'common.quantity': 'Quantity',
    'common.actions': 'Actions',
    'common.details': 'Details',
    'common.summary': 'Summary',
    'common.total': 'Total',
    'common.subtotal': 'Subtotal',
    'common.tax': 'Tax',
    'common.discount': 'Discount',
    'nav.dashboard': 'Dashboard',
    'nav.workspace': 'Workspace',
    'nav.marketplace': 'Marketplace',
    'nav.procurement': 'Procurement',
    'nav.inventory': 'Inventory',
    'nav.shipments': 'Shipments',
    'nav.financial': 'Financial',
    'nav.analytics': 'Analytics',
    'nav.ai_assistant': 'AI Assistant',
    'nav.settings': 'Settings',
    'nav.profile': 'Profile',
    'nav.notifications': 'Notifications',
    'nav.chat': 'Chat',
    'nav.documents': 'Documents',
    'nav.suppliers': 'Suppliers',
    'nav.products': 'Products',
    'nav.orders': 'Orders',
    'nav.invoices': 'Invoices',
    'nav.payments': 'Payments',
    'nav.budgets': 'Budgets',
    'nav.accounts': 'Accounts',
    'auth.login': 'Login',
    'auth.logout': 'Logout',
    'auth.register': 'Register',
    'auth.forgot_password': 'Forgot Password',
    'auth.reset_password': 'Reset Password',
    'auth.verify_email': 'Verify Email',
    'auth.verify_otp': 'Verify OTP',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.remember_me': 'Remember me',
    'auth.sign_in': 'Sign In',
    'auth.sign_up': 'Sign Up',
    'auth.welcome_back': 'Welcome back',
    'auth.new_account': 'Create new account',
    'workspace.overview': 'Overview',
    'workspace.team': 'Team',
    'workspace.settings': 'Settings',
    'workspace.api_keys': 'API Keys',
    'workspace.subscriptions': 'Subscriptions',
    'workspace.integrations': 'Integrations',
    'workspace.verification': 'Verification',
    'workspace.operations': 'Operations',
    'workspace.stock_control': 'Stock Control',
    'workspace.inbound': 'Inbound',
    'workspace.srm': 'SRM',
    'procurement.rfqs': 'RFQs',
    'procurement.quotes': 'Quotes',
    'procurement.purchase_orders': 'Purchase Orders',
    'procurement.approvals': 'Approvals',
    'procurement.blueprints': 'Blueprints',
    'procurement.bom': 'BOM',
    'procurement.sourcing': 'Sourcing',
    'procurement.suppliers': 'Suppliers',
    'procurement.catalog': 'Catalog',
    'inventory.items': 'Items',
    'inventory.warehouses': 'Warehouses',
    'inventory.movements': 'Movements',
    'inventory.lots': 'Lots',
    'inventory.reservations': 'Reservations',
    'inventory.transfers': 'Transfers',
    'inventory.stock_take': 'Stock Take',
    'inventory.replenishment': 'Replenishment',
    'inventory.valuation': 'Valuation',
    'financial.invoices': 'Invoices',
    'financial.payments': 'Payments',
    'financial.journal': 'Journal Entries',
    'financial.budgets': 'Budgets',
    'financial.accounts': 'Chart of Accounts',
    'financial.bank': 'Bank Accounts',
    'financial.tax': 'Tax Rates',
    'financial.reports': 'Reports',
    'financial.reconciliation': 'Reconciliation',
    'financial.aging': 'Aging Report',
    'analytics.overview': 'Overview',
    'analytics.forecasting': 'Forecasting',
    'analytics.anomalies': 'Anomalies',
    'analytics.cohorts': 'Cohorts',
    'analytics.segments': 'Segments',
    'analytics.attribution': 'Attribution',
    'analytics.optimization': 'Optimization',
    'analytics.demand': 'Demand Forecasting',
    'analytics.pricing': 'Price Trends',
    'analytics.risk': 'Supplier Risk',
    'ai.chat': 'AI Chat',
    'ai.predictive': 'Predictive Analytics',
    'ai.cost_optimization': 'Cost Optimization',
    'ai.documents': 'Document Intelligence',
    'ai.agents': 'AI Agents',
    'ai.workflows': 'Workflow Builder',
    'ai.forecasting': 'Demand Forecasting',
    'ai.price_trends': 'Price Trends',
    'ai.supplier_risk': 'Supplier Risk',
    'ai.inventory_opt': 'Inventory Optimization',
    'ai.spend_analysis': 'Spend Analysis',
    'notifications.all': 'All',
    'notifications.unread': 'Unread',
    'notifications.mark_read': 'Mark as read',
    'notifications.mark_all_read': 'Mark all as read',
    'notifications.settings': 'Settings',
    'settings.general': 'General',
    'settings.account': 'Account',
    'settings.security': 'Security',
    'settings.notifications': 'Notifications',
    'settings.appearance': 'Appearance',
    'settings.language': 'Language',
    'settings.currency': 'Currency',
    'settings.timezone': 'Timezone',
    'settings.date_format': 'Date Format',
    'settings.number_format': 'Number Format',
    'status.active': 'Active',
    'status.inactive': 'Inactive',
    'status.pending': 'Pending',
    'status.approved': 'Approved',
    'status.rejected': 'Rejected',
    'status.draft': 'Draft',
    'status.completed': 'Completed',
    'status.failed': 'Failed',
    'status.cancelled': 'Cancelled',
    'status.overdue': 'Overdue',
    'status.paid': 'Paid',
    'status.processing': 'Processing',
    'status.shipped': 'Shipped',
    'status.delivered': 'Delivered',
    'unit.piece': 'PCS',
    'unit.kg': 'KG',
    'unit.meter': 'M',
    'unit.liter': 'L',
    'unit.box': 'BOX',
    'unit.pack': 'PACK',
    'unit.set': 'SET',
    'unit.roll': 'ROLL',
    'unit.bag': 'BAG',
    'unit.ton': 'TON',
    'time.today': 'Today',
    'time.yesterday': 'Yesterday',
    'time.this_week': 'This Week',
    'time.last_week': 'Last Week',
    'time.this_month': 'This Month',
    'time.last_month': 'Last Month',
    'time.this_year': 'This Year',
    'time.last_year': 'Last Year',
    'time.custom_range': 'Custom Range',
    'time.last_7_days': 'Last 7 Days',
    'time.last_30_days': 'Last 30 Days',
    'time.last_90_days': 'Last 90 Days',
    'time.last_365_days': 'Last 365 Days',
  },
  hi: {
    'common.save': 'सेव करें',
    'common.cancel': 'रद्द करें',
    'common.delete': 'हटाएं',
    'common.edit': 'संपादित करें',
    'common.view': 'देखें',
    'common.create': 'बनाएं',
    'common.update': 'अपडेट करें',
    'common.search': 'खोजें',
    'common.filter': 'फिल्टर',
    'common.sort': 'क्रमबद्ध करें',
    'common.export': 'निर्यात करें',
    'common.import': 'आयात करें',
    'common.print': 'प्रिंट करें',
    'common.refresh': 'रिफ्रेश करें',
    'common.loading': 'लोड हो रहा है...',
    'common.error': 'त्रुटि',
    'common.success': 'सफलता',
    'common.confirm': 'पुष्टि करें',
    'common.yes': 'हाँ',
    'common.no': 'नहीं',
    'common.ok': 'ठीक है',
    'common.close': 'बंद करें',
    'common.next': 'अगला',
    'common.previous': 'पिछला',
    'common.first': 'पहला',
    'common.last': 'आखिरी',
    'common.page': 'पृष्ठ',
    'common.of': 'का',
    'common.showing': 'दिखा रहे हैं',
    'common.results': 'परिणाम',
    'common.name': 'नाम',
    'common.code': 'कोड',
    'common.description': 'विवरण',
    'common.status': 'स्थिति',
    'common.type': 'प्रकार',
    'common.date': 'तारीख',
    'common.amount': 'राशि',
    'common.quantity': 'मात्रा',
    'common.actions': 'कार्य',
    'common.details': 'विवरण',
    'common.summary': 'सारांश',
    'common.total': 'कुल',
    'common.subtotal': 'उप-कुल',
    'common.tax': 'कर',
    'common.discount': 'छूट',
    'nav.dashboard': 'डैशबोर्ड',
    'nav.workspace': 'वर्कस्पेस',
    'nav.marketplace': 'मार्केटप्लेस',
    'nav.procurement': 'खरीद',
    'nav.inventory': 'इन्वेंटरी',
    'nav.shipments': 'शिपमेंट',
    'nav.financial': 'वित्तीय',
    'nav.analytics': 'एनालिटिक्स',
    'nav.ai_assistant': 'AI सहायक',
    'nav.settings': 'सेटिंग्स',
    'nav.profile': 'प्रोफाइल',
    'nav.notifications': 'सूचनाएं',
    'nav.chat': 'चैट',
    'nav.documents': 'दस्तावेज़',
    'nav.suppliers': 'आपूर्तिकर्ता',
    'nav.products': 'उत्पाद',
    'nav.orders': 'ऑर्डर',
    'nav.invoices': 'चालान',
    'nav.payments': 'भुगतान',
    'nav.budgets': 'बजट',
    'nav.accounts': 'खाते',
    'auth.login': 'लॉगिन',
    'auth.logout': 'लॉगआउट',
    'auth.register': 'पंजीकरण',
    'auth.forgot_password': 'पासवर्ड भूल गए',
    'auth.reset_password': 'पासवर्ड रीसेट करें',
    'auth.verify_email': 'ईमेल सत्यापित करें',
    'auth.verify_otp': 'OTP सत्यापित करें',
    'auth.email': 'ईमेल',
    'auth.password': 'पासवर्ड',
    'auth.remember_me': 'मुझे याद रखें',
    'auth.sign_in': 'साइन इन करें',
    'auth.sign_up': 'साइन अप करें',
    'auth.welcome_back': 'वापसी पर स्वागत है',
    'auth.new_account': 'नया खाता बनाएं',
    'workspace.overview': 'अवलोकन',
    'workspace.team': 'टीम',
    'workspace.settings': 'सेटिंग्स',
    'workspace.api_keys': 'API कुंजियाँ',
    'workspace.subscriptions': 'सदस्यताएँ',
    'workspace.integrations': 'एकीकरण',
    'workspace.verification': 'सत्यापन',
    'workspace.operations': 'संचालन',
    'workspace.stock_control': 'स्टॉक नियंत्रण',
    'workspace.inbound': 'इनबाउंड',
    'workspace.srm': 'SRM',
    'procurement.rfqs': 'RFQ',
    'procurement.quotes': 'उद्धरण',
    'procurement.purchase_orders': 'खरीद ऑर्डर',
    'procurement.approvals': 'अनुमोदन',
    'procurement.blueprints': 'ब्लूप्रिंट',
    'procurement.bom': 'BOM',
    'procurement.sourcing': 'सोर्सिंग',
    'procurement.suppliers': 'आपूर्तिकर्ता',
    'procurement.catalog': 'कैटलॉग',
    'inventory.items': 'आइटम',
    'inventory.warehouses': 'गोदाम',
    'inventory.movements': 'हलचल',
    'inventory.lots': 'लॉट',
    'inventory.reservations': 'आरक्षण',
    'inventory.transfers': 'स्थानांतरण',
    'inventory.stock_take': 'स्टॉक टेक',
    'inventory.replenishment': 'पुनःपूर्ति',
    'inventory.valuation': 'मूल्यांकन',
    'financial.invoices': 'चालान',
    'financial.payments': 'भुगतान',
    'financial.journal': 'जर्नल एंट्री',
    'financial.budgets': 'बजट',
    'financial.accounts': 'खातों का चार्ट',
    'financial.bank': 'बैंक खाते',
    'financial.tax': 'कर दरें',
    'financial.reports': 'रिपोर्ट',
    'financial.reconciliation': 'मेल-मिलाप',
    'financial.aging': 'एजिंग रिपोर्ट',
    'analytics.overview': 'अवलोकन',
    'analytics.forecasting': 'पूर्वानुमान',
    'analytics.anomalies': 'विसंगतियाँ',
    'analytics.cohorts': 'कोहोर्ट',
    'analytics.segments': 'सेगमेंट',
    'analytics.attribution': 'एट्रिब्यूशन',
    'analytics.optimization': 'अनुकूलन',
    'analytics.demand': 'मांग पूर्वानुमान',
    'analytics.pricing': 'मूल्य रुझान',
    'analytics.risk': 'आपूर्तिकर्ता जोखिम',
    'ai.chat': 'AI चैट',
    'ai.predictive': 'भविष्यवाणी विश्लेषण',
    'ai.cost_optimization': 'लागत अनुकूलन',
    'ai.documents': 'दस्तावेज़ बुद्धिमत्ता',
    'ai.agents': 'AI एजेंट',
    'ai.workflows': 'वर्कफ्लो बिल्डर',
    'ai.forecasting': 'मांग पूर्वानुमान',
    'ai.price_trends': 'मूल्य रुझान',
    'ai.supplier_risk': 'आपूर्तिकर्ता जोखिम',
    'ai.inventory_opt': 'इन्वेंटरी अनुकूलन',
    'ai.spend_analysis': 'खर्च विश्लेषण',
    'notifications.all': 'सभी',
    'notifications.unread': 'अपठित',
    'notifications.mark_read': 'पठित के रूप में चिह्नित करें',
    'notifications.mark_all_read': 'सभी को पठित चिह्नित करें',
    'notifications.settings': 'सेटिंग्स',
    'settings.general': 'सामान्य',
    'settings.account': 'खाता',
    'settings.security': 'सुरक्षा',
    'settings.notifications': 'सूचनाएं',
    'settings.appearance': 'दिखावट',
    'settings.language': 'भाषा',
    'settings.currency': 'मुद्रा',
    'settings.timezone': 'समय क्षेत्र',
    'settings.date_format': 'दिनांक प्रारूप',
    'settings.number_format': 'संख्या प्रारूप',
    'status.active': 'सक्रिय',
    'status.inactive': 'निष्क्रिय',
    'status.pending': 'लंबित',
    'status.approved': 'अनुमोदित',
    'status.rejected': 'अस्वीकृत',
    'status.draft': 'मसौदा',
    'status.completed': 'पूर्ण',
    'status.failed': 'विफल',
    'status.cancelled': 'रद्द',
    'status.overdue': 'विलंबित',
    'status.paid': 'भुगतान किया गया',
    'status.processing': 'प्रसंस्करण',
    'status.shipped': 'भेजा गया',
    'status.delivered': 'डिलीवर किया गया',
    'unit.piece': 'पीसी',
    'unit.kg': 'किग्रा',
    'unit.meter': 'मी',
    'unit.liter': 'ली',
    'unit.box': 'बॉक्स',
    'unit.pack': 'पैक',
    'unit.set': 'सेट',
    'unit.roll': 'रोल',
    'unit.bag': 'बैग',
    'unit.ton': 'टन',
    'time.today': 'आज',
    'time.yesterday': 'कल',
    'time.this_week': 'इस सप्ताह',
    'time.last_week': 'पिछला सप्ताह',
    'time.this_month': 'इस महीने',
    'time.last_month': 'पिछला महीना',
    'time.this_year': 'इस वर्ष',
    'time.last_year': 'पिछला वर्ष',
    'time.custom_range': 'कस्टम रेंज',
    'time.last_7_days': 'पिछले 7 दिन',
    'time.last_30_days': 'पिछले 30 दिन',
    'time.last_90_days': 'पिछले 90 दिन',
    'time.last_365_days': 'पिछले 365 दिन',
  },
  // Add more locales as needed - these are minimal for demo
  ta: {}, te: {}, bn: {}, mr: {}, gu: {}, kn: {}, ml: {}, pa: {}, or: {}, as: {},
} as Record<SupportedLocale, TranslationMap>;

function getTranslation(locale: SupportedLocale, key: TranslationKey): string {
  const localeTranslations = translations[locale] || translations.en;
  return localeTranslations[key] || translations.en[key] || key;
}

interface I18nContextType {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: (key: TranslationKey) => string;
  formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (value: number, currency?: string) => string;
  isRTL: boolean;
  localeConfig: LocaleConfig;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export function I18nProvider({ children, defaultLocale = 'en' }: { children: ReactNode; defaultLocale?: SupportedLocale }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(defaultLocale);

  useEffect(() => {
    const saved = localStorage.getItem('indnetglobal-locale') as SupportedLocale | null;
    if (saved && LOCALE_CONFIGS[saved]) {
      setLocaleState(saved);
    }
  }, []);

  const setLocale = useCallback((newLocale: SupportedLocale) => {
    setLocaleState(newLocale);
    localStorage.setItem('indnetglobal-locale', newLocale);
    document.documentElement.lang = newLocale;
    document.documentElement.dir = LOCALE_CONFIGS[newLocale].rtl ? 'rtl' : 'ltr';
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = LOCALE_CONFIGS[locale].rtl ? 'rtl' : 'ltr';
  }, [locale]);

  const t = useCallback((key: TranslationKey) => getTranslation(locale, key), [locale]);

  const formatDate = useCallback((date: Date | string, options?: Intl.DateTimeFormatOptions) => {
    const d = typeof date === 'string' ? new Date(date) : date;
    const dateOptions: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      ...options,
    };
    return d.toLocaleDateString(locale, dateOptions);
  }, [locale]);

  const formatNumber = useCallback((value: number, options?: Intl.NumberFormatOptions) => {
    const config = LOCALE_CONFIGS[locale];
    return new Intl.NumberFormat(locale, { ...config.numberFormat, ...options }).format(value);
  }, [locale]);

  const formatCurrency = useCallback((value: number, currency?: string) => {
    const config = LOCALE_CONFIGS[locale];
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || config.currency }).format(value);
  }, [locale]);

  return (
    <I18nContext.Provider value={{
      locale,
      setLocale,
      t,
      formatDate,
      formatNumber,
      formatCurrency,
      isRTL: LOCALE_CONFIGS[locale].rtl,
      localeConfig: LOCALE_CONFIGS[locale],
    }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

export function useTranslation() {
  const { t } = useI18n();
  return { t };
}
