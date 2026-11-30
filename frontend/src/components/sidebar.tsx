'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  CheckCircle,
  Clock,
  Crown,
  FolderOpen,
  Inbox,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Users,
  User,
  X,
  ArrowLeftRight,
  AlertCircle,
  Building2,
  Heart,
  CreditCard,
  DollarSign,
  Truck,
  Warehouse,
  Sparkles,
  Users2,
  Network,
  Wallet,
  ListChecks,
  MessageSquareWarning,
  KeyRound,
  Activity,
  Flag,
  Megaphone,
  ShieldAlert,
  Ticket,
  ShieldCheck,
  Star,
  Scale,
  ClipboardCheck,
  ClipboardList,
  Webhook,
  FileSpreadsheet,
  Gavel,
  TrendingUp,
  AlertTriangle,
  Plug,
  Link2,
  Shield,
  Factory,
  ScanBarcode,
  Wrench,
  Lock,
  Smartphone,
  Leaf,
  Tag,
  Database,
  Bot,
  FileSignature,
  GitBranch,
  Target,
  BrainCircuit,
  Workflow,
  Landmark,
  LifeBuoy,
  FileText,
  Radar,
  Boxes,
  Gauge,
  Radio,
  Fingerprint,
  Calculator,
  Gift,
  // New module icons
  Bot as BotIcon,
  Brain,
  Layers,
  Handshake,
  Globe,
  Share2,
  Crown as CrownIcon,
  ClipboardPen,
  BookOpen,
  Users as UsersIcon,
  Zap,
  Shield as ShieldIcon,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from './ui/button';
import { LogoutConfirmModal } from './logout-confirm-modal';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { CompanyProfileGate } from './company-profile-gate';
import { appConfig } from '@/lib/config';
import { canAccessAdminPath, PLATFORM_PANEL_NAMES } from '@/lib/admin-access';
import { useAccountKind } from './account-kind-provider';
import { PERSONAL_NAV_HREFS } from '@/lib/account-access';

const navGroups = [
  {
    label: 'Workspace',
    items: [{ href: '/workspace', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Discover',
    items: [
      { href: '/search', label: 'Find Products', icon: Search },
      { href: '/workspace/geo', label: 'Find Locations', icon: MapPin },
    ],
  },
  {
    label: 'Manage',
    items: [
      { href: '/workspace/products', label: 'Products & BOM', icon: Package },
      { href: '/workspace/plm', label: 'Product Lifecycle (BOM)', icon: GitBranch },
      { href: '/workspace/provenance', label: 'Provenance Ledger', icon: Fingerprint },
      { href: '/workspace/category-management', label: 'Category Management', icon: Layers },
      { href: '/workspace/suppliers', label: 'Supplier Network', icon: Users },
      { href: '/workspace/supplier-lifecycle-management', label: 'Supplier Lifecycle', icon: GitBranch },
      { href: '/workspace/connections', label: 'Ecosystem Connections', icon: ArrowLeftRight },
      { href: '/workspace/customer-portal', label: 'Customer Portal', icon: Users2 },
      { href: '/workspace/collaboration', label: 'Collaboration Spaces', icon: Users2 },
      { href: '/workspace/rebates', label: 'Supplier Rebates', icon: Gift },
      { href: '/workspace/insurance', label: 'Insurance Management', icon: ShieldCheck },
      { href: '/workspace/data-protection', label: 'Data Protection', icon: Lock },
    ],
  },
  {
    label: 'Procure',
    items: [
      { href: '/workspace/quotes', label: 'Quotes', icon: MessageSquare },
      { href: '/workspace/purchases', label: 'My Purchases', icon: ShoppingBag },
      { href: '/workspace/inquiries', label: 'Product Inquiries', icon: Inbox },
      { href: '/workspace/approvals', label: 'Approvals', icon: CheckCircle },
      { href: '/workspace/orders', label: 'Purchase Orders', icon: ShoppingCart },
      { href: '/workspace/sourcing', label: 'e-Sourcing RFx', icon: Gavel },
      { href: '/workspace/requisitions', label: 'Requisitions', icon: ClipboardList },
      { href: '/workspace/sales-orders', label: 'Sales Orders & Returns', icon: TrendingUp },
      { href: '/workspace/order-management', label: 'Order Fulfilment & Credit', icon: ClipboardCheck },
      { href: '/workspace/contracts', label: 'Contracts & Budgets', icon: FileSpreadsheet },
      { href: '/workspace/esignature', label: 'E-Signature', icon: FileSignature },
      { href: '/workspace/p2p', label: 'Procure-to-Pay', icon: FileText },
      { href: '/workspace/po-change-orders', label: 'PO Change Orders', icon: FileSignature },
      { href: '/workspace/agreements', label: 'Agreements & Obligations', icon: FileSignature },
      { href: '/workspace/payments', label: 'Payments', icon: CreditCard },
      { href: '/workspace/ar-collections', label: 'AR Collections', icon: Clock },
      { href: '/workspace/financial-management', label: 'Financial Mgmt', icon: DollarSign },
      { href: '/workspace/cost-allocation', label: 'Cost Allocation', icon: DollarSign },
      { href: '/workspace/sla', label: 'SLA Management', icon: Clock },
      { href: '/workspace/knowledge-base', label: 'Knowledge Base', icon: FileText },
      { href: '/workspace/collaboration', label: 'Collaboration', icon: MessageSquare },
      { href: '/workspace/wallet', label: 'Store Credit Wallet', icon: Wallet },
      { href: '/workspace/disputes', label: 'Order Disputes', icon: Scale },
      { href: '/workspace/gst', label: 'GST & e-Invoicing', icon: FileSpreadsheet },
      { href: '/workspace/fixed-assets', label: 'Fixed Assets & Depreciation', icon: Building2 },
      { href: '/workspace/rfqs', label: 'RFQ Workspace', icon: Gavel },
      { href: '/workspace/customer-data-platform', label: 'Customer Data Platform', icon: Users },
      { href: '/workspace/product-bundles', label: 'Product Bundles & Kits', icon: Package },
      { href: '/workspace/supplier-intelligence', label: 'Supplier Intelligence', icon: Network },
      { href: '/workspace/ai-supplier-risk-intelligence', label: 'AI Supplier Risk Intelligence', icon: ShieldAlert },
      { href: '/workspace/ethical-sourcing', label: 'Ethical Sourcing', icon: ShieldCheck },
      { href: '/workspace/supplier-diversity', label: 'Supplier Diversity', icon: Users },
      { href: '/workspace/procurement-intelligence', label: 'Procurement Intelligence', icon: Radar },
      { href: '/workspace/ai-procurement-intelligence', label: 'AI Procurement Intelligence', icon: BrainCircuit },
      { href: '/workspace/spend-analytics', label: 'Spend Analytics', icon: BarChart3 },
      { href: '/workspace/trade-finance', label: 'Trade Finance', icon: Landmark },
      { href: '/workspace/promotions', label: 'Promotions & Coupons', icon: Tag },
      { href: '/workspace/contracts', label: 'Contract Lifecycle', icon: FileSignature },
      { href: '/workspace/revenue-recognition', label: 'Revenue Recognition', icon: DollarSign },
      { href: '/workspace/itsm', label: 'IT Service Mgmt', icon: AlertCircle },
    ],
  },
  {
    label: 'Operate',
    items: [
      { href: '/workspace/operations', label: 'Operations Center', icon: ListChecks },
      { href: '/workspace/inventory', label: 'Inventory', icon: Warehouse },
      { href: '/workspace/stock-control', label: 'Stock Control', icon: ClipboardCheck },
      { href: '/workspace/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
      { href: '/workspace/risk', label: 'Supplier Risk', icon: AlertTriangle },
      { href: '/workspace/esg', label: 'ESG & Sustainability', icon: Leaf },
      { href: '/workspace/inbound', label: 'Inbound Receiving', icon: Truck },
      { href: '/workspace/quality', label: 'Quality & NCR', icon: ShieldCheck },
      { href: '/workspace/production', label: 'Production Planning', icon: Factory },
      { href: '/workspace/asset-serials', label: 'Serial & Asset Tracking', icon: ScanBarcode },
      { href: '/workspace/barcode-studio', label: 'Barcode Studio', icon: ScanBarcode },
      { href: '/workspace/service', label: 'Warranty & Service Desk', icon: Wrench },
      { href: '/workspace/escrow', label: 'Buyer Protection', icon: Lock },
      { href: '/workspace/shipments', label: 'Shipments', icon: Truck },
      { href: '/workspace/transport', label: 'Transport & Freight', icon: Truck },
      { href: '/workspace/freight', label: 'Freight & Carriers', icon: Truck },
      { href: '/workspace/mes', label: 'MES & Shop Floor', icon: Factory },
      { href: '/workspace/field-service', label: 'Field Service', icon: Wrench },
      { href: '/workspace/supply-chain-digital-twin', label: 'Supply Chain Twin', icon: Boxes },
      { href: '/workspace/sales-operations-planning', label: 'S&OP Planning', icon: Scale },
      { href: '/workspace/units', label: 'Units of Measure', icon: Gauge },
      { href: '/workspace/warehouse-execution', label: 'Warehouse Execution', icon: Warehouse },
      { href: '/workspace/returns', label: 'Returns & RMA', icon: Truck },
      { href: '/workspace/complaints', label: 'Complaints', icon: Ticket },
      { href: '/workspace/inventory-optimization', label: 'Inventory Optimization', icon: Calculator },
      { href: '/workspace/recall-trace', label: 'Recall & Traceability', icon: ShieldAlert },
      { href: '/workspace/vmi', label: 'Vendor-Managed Inventory', icon: Boxes },
      { href: '/workspace/pim', label: 'Product Information', icon: FileText },
      { href: '/workspace/order-collaboration', label: 'Order Collaboration', icon: ClipboardCheck },
      { href: '/workspace/workforce', label: 'Workforce & Payroll', icon: Users },
      { href: '/workspace/customs', label: 'Customs & Trade Compliance', icon: Landmark },
      { href: '/workspace/bom', label: 'Bill of Materials & Assembly', icon: Layers },
      { href: '/workspace/collections', label: 'Collections & Dunning', icon: Landmark },
      { href: '/workspace/kitting', label: 'Kitting & Bundles', icon: Layers },
      { href: '/workspace/records-retention', label: 'Records & Legal Hold', icon: Gavel },
      { href: '/workspace/telemetry', label: 'IoT Telemetry', icon: Radio },
      { href: '/workspace/resilience', label: 'Continuity & Resilience', icon: ShieldCheck },
      { href: '/workspace/pricing', label: 'Price Intelligence', icon: Tag },
      { href: '/workspace/risk-management', label: 'Risk Management', icon: ShieldAlert },
      { href: '/workspace/ehs', label: 'EHS Management', icon: ShieldCheck },
      { href: '/workspace/documents', label: 'Documents', icon: FolderOpen },
      { href: '/workspace/digital-assets', label: 'Digital Assets', icon: FolderOpen },
      { href: '/workspace/fx-management', label: 'FX Management', icon: CreditCard },
      { href: '/workspace/auto-replenishment', label: 'Auto Replenishment', icon: Package },
      { href: '/workspace/workflow-engine', label: 'Workflow Engine', icon: Activity },
      { href: '/workspace/messaging', label: 'WhatsApp & SMS', icon: Smartphone },
      { href: '/workspace/chat', label: 'Messages', icon: MessageSquare },
      { href: '/workspace/generative-ai', label: 'Generative AI', icon: Bot },
      { href: '/workspace/llm-orchestration', label: 'LLM Orchestration', icon: BotIcon },
      { href: '/workspace/generative-contract-intelligence', label: 'Generative Contract Intelligence', icon: Brain },
      { href: '/workspace/business-network', label: 'Business Network', icon: Handshake },
    ],
  },
  {
    label: 'CRM & Sales',
    items: [
      { href: '/workspace/pipeline', label: 'Sales Pipeline', icon: GitBranch },
      { href: '/workspace/crm', label: 'Contacts & Deals', icon: Users2 },
      { href: '/workspace/customer-success', label: 'Customer Success', icon: Users },
    ],
  },
  {
    label: 'Insights',
    items: [
      { href: '/workspace/assistant', label: 'AI Assistant', icon: Sparkles },
      { href: '/workspace/analytics', label: 'Analytics', icon: BarChart3 },
      { href: '/workspace/data-governance', label: 'Data Governance', icon: Database },
      { href: '/workspace/commission', label: 'Sales Commission', icon: Target },
      { href: '/workspace/notifications', label: 'Notifications', icon: Bell },
      { href: '/workspace/push-notifications', label: 'Push Notifications', icon: Bell },
      { href: '/workspace/feature-experiments', label: 'Feature Flags', icon: Flag },
      { href: '/workspace/backup-recovery', label: 'Backup & Recovery', icon: Database },
      { href: '/workspace/trace-errors', label: 'Tracing & Errors', icon: AlertTriangle },
      { href: '/workspace/loyalty', label: 'Loyalty & Rewards', icon: Star },
      { href: '/workspace/business-intelligence', label: 'Business Intelligence', icon: BarChart3 },
      { href: '/workspace/ai-intelligence', label: 'AI Intelligence', icon: BrainCircuit },
      { href: '/workspace/document-intelligence', label: 'Document Intelligence', icon: FileText },
      { href: '/workspace/audit', label: 'Audit Log', icon: Clock },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/workspace/account', label: 'Account Profile', icon: User },
      { href: '/workspace/team', label: 'Team & Activity', icon: Users2 },
      { href: '/workspace/verification', label: 'Company Verification', icon: ShieldCheck },
      { href: '/workspace/reviews', label: 'Customer Reviews', icon: Star },
      { href: '/workspace/subscriptions', label: 'Subscription', icon: Crown },
      { href: '/workspace/settings', label: 'Settings', icon: Settings },
      { href: '/workspace/security-center', label: 'Security Center', icon: Shield },
      { href: '/workspace/favorites', label: 'Saved Products', icon: Heart },
      { href: '/workspace/api-keys', label: 'API Keys', icon: KeyRound },
      { href: '/workspace/webhooks', label: 'Webhooks', icon: Webhook },
      { href: '/workspace/integrations', label: 'Integrations', icon: Plug },
      { href: '/workspace/integration-hub', label: 'Integration Hub', icon: Network },
      { href: '/workspace/integration-connectors', label: 'Integration Connectors', icon: Plug },
      { href: '/workspace/automation', label: 'Automation Rules', icon: Workflow },
      { href: '/workspace/support', label: 'Support Desk', icon: LifeBuoy },
      { href: '/workspace/zero-trust-security', label: 'Zero Trust Security', icon: ShieldCheck },
      { href: '/workspace/portal', label: 'Supplier Portal', icon: Link2 },
      { href: '/workspace/warranty', label: 'Warranty & Field Service', icon: Shield },
    ],
  },
];

const featureFlagMap: Record<string, boolean> = {
  '/workspace/geo': appConfig.features.enableGeoCommerce,
  '/workspace/suppliers': appConfig.features.enableSupplierNetwork,
  '/workspace/quotes': appConfig.features.enableProcurement,
  '/workspace/sourcing': appConfig.features.enableProcurement,
  '/workspace/contracts': appConfig.features.enableProcurement,
  '/workspace/esignature': appConfig.features.enableProcurement,
  '/workspace/p2p': appConfig.features.enableProcurement,
  '/workspace/po-change-orders': appConfig.features.enableProcurement,
  '/workspace/inquiries': appConfig.features.enableProcurement,
  '/workspace/approvals': appConfig.features.enableProcurement,
  '/workspace/orders': appConfig.features.enableProcurement,
  '/workspace/chat': appConfig.features.enableChat,
  '/workspace/analytics': appConfig.features.enableAnalytics,
  '/workspace/assistant': appConfig.features.enableAnalytics,
  '/workspace/forecasting': appConfig.features.enableProcurement,
  '/workspace/trade-finance': appConfig.features.enableProcurement,
  '/workspace/esg': true,
  '/workspace/plm': appConfig.features.enableProcurement,
  '/workspace/provenance': appConfig.features.enableProcurement,
  '/workspace/telemetry': appConfig.features.enableProcurement,
  '/workspace/resilience': appConfig.features.enableProcurement,
  '/workspace/risk': appConfig.features.enableProcurement,
  '/workspace/supplier-diversity': appConfig.features.enableProcurement,
  '/workspace/ai-procurement-intelligence': appConfig.features.enableProcurement,
  '/workspace/integrations': appConfig.features.enableProcurement,
  '/workspace/portal': appConfig.features.enableProcurement,
  '/workspace/warranty': appConfig.features.enableProcurement,
  '/workspace/gst': appConfig.features.enableProcurement,
  '/workspace/transport': appConfig.features.enableProcurement,
  '/workspace/pricing': appConfig.features.enableProcurement,
  '/workspace/wallet': appConfig.features.enableWallet,
  '/workspace/loyalty': appConfig.features.enableLoyalty,
  '/workspace/security-center': true,
  '/workspace/workflow-engine': true,
  '/workspace/digital-assets': true,
  '/workspace/push-notifications': true,
  '/workspace/feature-experiments': true,
  '/workspace/backup-recovery': true,
  '/workspace/trace-errors': true,
  '/workspace/fx-management': true,
  '/workspace/auto-replenishment': true,
  '/workspace/warehouse-execution': appConfig.features.enableProcurement,
  '/workspace/returns': appConfig.features.enableProcurement,
  '/workspace/complaints': appConfig.features.enableProcurement,
  '/workspace/inventory-optimization': appConfig.features.enableProcurement,
  '/workspace/recall-trace': appConfig.features.enableProcurement,
  '/workspace/vmi': appConfig.features.enableProcurement,
  '/workspace/pim': appConfig.features.enableProcurement,
  '/workspace/order-collaboration': appConfig.features.enableProcurement,
  '/workspace/collections': appConfig.features.enableProcurement,
  '/workspace/kitting': appConfig.features.enableProcurement,
  '/workspace/records-retention': appConfig.features.enableProcurement,
  '/workspace/workforce': true,
  '/workspace/customs': true,
  '/workspace/bom': appConfig.features.enableProcurement,
  '/workspace/risk-management': appConfig.features.enableProcurement,
  '/workspace/customer-success': appConfig.features.enableProcurement,
  '/workspace/ehs': appConfig.features.enableProcurement,
  '/workspace/customer-portal': appConfig.features.enableProcurement,
  '/workspace/collaboration': appConfig.features.enableProcurement,
  '/workspace/rebates': appConfig.features.enableProcurement,
  '/workspace/cost-allocation': appConfig.features.enableProcurement,
  '/workspace/insurance': appConfig.features.enableProcurement,
  '/workspace/data-protection': appConfig.features.enableProcurement,
  // New modules
  '/workspace/llm-orchestration': appConfig.features.enableProcurement,
  '/workspace/generative-contract-intelligence': appConfig.features.enableProcurement,
  '/workspace/business-network': appConfig.features.enableProcurement,
  '/workspace/category-management': appConfig.features.enableProcurement,
  '/workspace/supplier-lifecycle-management': appConfig.features.enableProcurement,
};

// The platform console is its own surface. It reuses the workspace sidebar
// styling but lists only administrative modules — never business workspace
// pages.
const adminNavGroups = [
  {
    label: 'Platform',
    items: [
      { href: '/admin', label: 'Overview', icon: LayoutDashboard },
      { href: '/admin/analytics', label: 'Platform Analytics', icon: BarChart3 },
      { href: '/admin/organizations', label: 'Organizations', icon: Building2 },
      { href: '/admin/catalog', label: 'Product Catalog', icon: Package },
      { href: '/admin/users', label: 'Users', icon: Users },
      { href: '/admin/teams', label: 'Team Management', icon: Users2 },
      { href: '/admin/verifications', label: 'Verifications', icon: ShieldCheck },
      { href: '/admin/platform-team', label: 'Platform Team', icon: Crown },
      { href: '/admin/ecosystem', label: 'Ecosystem', icon: Network },
      { href: '/admin/activity', label: 'Activity Ledger', icon: Activity },
      { href: '/admin/payments', label: 'Payments', icon: Wallet },
      { href: '/admin/plans', label: 'Plans', icon: CreditCard },
      { href: '/admin/coverage', label: 'Feature Coverage', icon: ListChecks },
    ],
  },
  {
    label: 'Operations & Comms',
    items: [
      { href: '/admin/broadcasts', label: 'Broadcast Alerts', icon: Megaphone },
      { href: '/admin/feedback', label: 'Feedback & Issues', icon: MessageSquareWarning },
      { href: '/admin/disputes', label: 'Order Disputes', icon: Scale },
      { href: '/admin/chat-moderation', label: 'Chat Moderation', icon: ShieldAlert },
    ],
  },
  {
    label: 'Configuration & System',
    items: [
      { href: '/admin/features', label: 'Feature Flags', icon: Flag },
      { href: '/admin/monitoring', label: 'System Monitoring', icon: Activity },
      { href: '/admin/api-keys', label: 'API Keys', icon: KeyRound },
      { href: '/admin/geo', label: 'Geo Hierarchy', icon: MapPin },
      { href: '/admin/synonyms', label: 'Search Synonyms', icon: Search },
    ],
  },
  {
    label: 'Governance',
    items: [{ href: '/admin/audit', label: 'Audit Log', icon: Clock }],
  },
];

function isItemActive(pathname: string, href: string) {
  const cleanHref = href.split('?')[0];
  const exactOnly = cleanHref === '/workspace' || cleanHref === '/admin';
  return pathname === cleanHref || (!exactOnly && pathname.startsWith(cleanHref));
}

export function Sidebar({ variant = 'workspace' }: { variant?: 'workspace' | 'admin' } = {}) {
  const isAdmin = variant === 'admin';
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  // A personal account only gets the modules it can actually use; the company
  // modules appear once a company profile exists.
  const { isPersonal } = useAccountKind();
  const panelName = PLATFORM_PANEL_NAMES[user?.role || ''] || 'Platform Panel';
  const roleBadge = panelName.replace(/\sPanel$/, '');
  const hasPlatformPanel = Boolean(PLATFORM_PANEL_NAMES[user?.role || '']);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = React.useState(false);

  const navigation = (mobile = false) => {
    const baseGroups = isAdmin ? adminNavGroups : navGroups;
    const switchGroup = isAdmin
      ? { label: 'Switch', items: [{ href: '/workspace', label: 'Business Workspace', icon: ArrowLeftRight }] }
      : hasPlatformPanel
        ? { label: 'Switch', items: [{ href: '/admin', label: panelName, icon: Crown }] }
        : null;
    const groups = [...baseGroups.filter((group) => group.label !== 'Switch'), ...(switchGroup ? [switchGroup] : [])];
    return (
    <nav className={mobile ? 'space-y-4 p-3' : 'flex-1 space-y-5 overflow-y-auto p-3'}>
      {groups.map((group) => {
        const visibleItems = isAdmin
          ? group.items.filter((item) => {
              const role = user?.role;
              if (item.href === '/workspace') return hasPlatformPanel;
              return canAccessAdminPath(role, item.href);
            })
          : group.items.filter(
              (item) =>
                featureFlagMap[item.href] !== false &&
                (!isPersonal || PERSONAL_NAV_HREFS.has(item.href)),
            );
        if (visibleItems.length === 0) return null;
        return (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-slate-400">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {visibleItems.map((item) => {
              const active = isItemActive(pathname, item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => mobile && setMobileOpen(false)}
                  className={`group/item relative flex items-center gap-3 rounded-none px-3 py-2 text-sm transition-all duration-150 ${
                    active
                      ? 'bg-slate-100 border-l-4 border-slate-900 font-bold text-slate-900 pl-[8px]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 border-l-4 border-transparent pl-[8px]'
                  }`}
                >
                  <item.icon className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover/item:scale-105 ${active ? 'text-slate-900' : 'text-slate-400 group-hover/item:text-slate-800'}`} />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        </div>
        );
      })}
    </nav>
    );
  };

  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-50 flex h-12 items-center justify-between border-b border-slate-200 bg-white px-3 lg:hidden">
        <Link href={isAdmin ? '/admin' : '/workspace'} prefetch={false} className="flex items-center gap-2">
          <img src="/brand-logo-256.png" alt="IndNetGlobal" className="h-7 w-7 object-contain" />
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900">IndNetGlobal</span>
            <span className={`inline-flex items-center rounded-none px-1.5 py-px text-[8px] font-black uppercase tracking-wider shrink-0 border ${isAdmin ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-amber-100 border-amber-300 text-amber-700'}`}>{isAdmin ? roleBadge : 'Beta'}</span>
          </div>
        </Link>
        <div className="flex items-center gap-1">
          {!isAdmin && (
            <a href="/search" className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-none animate-fade-in" aria-label="Search">
              <Search className="h-[18px] w-[18px]" />
            </a>
          )}
          <div className="relative flex items-center">
            <button
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              className="flex items-center gap-1.5 p-1.5 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              aria-label="Profile menu"
            >
              <div className={`flex h-7 w-7 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} font-bold text-[10px] border border-slate-200 shadow-sm`}>
                {user?.avatar_url ? (
                  <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span>
                    {user?.first_name?.[0]}{user?.last_name?.[0]}
                  </span>
                )}
              </div>
            </button>

            {profileDropdownOpen && (
              <>
                <div className="fixed inset-0 z-50" onClick={() => setProfileDropdownOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-52 bg-white border border-slate-300 py-1.5 z-[60] shadow-lg animate-fade-in text-left">
                  <div className="px-3.5 py-2 border-b border-slate-200">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user?.first_name} {user?.last_name}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
                  </div>
                  {!isAdmin && (
                  <CompanyProfileGate
                    organizationId={user?.organization_id}
                    onBeforeOpen={() => setProfileDropdownOpen(false)}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-400" /> View Public Profile
                  </CompanyProfileGate>
                  )}
                  {!isAdmin && (
                  <Link
                    href="/workspace/favorites"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Heart className="w-3.5 h-3.5 text-slate-400" /> Favorite Products
                  </Link>
                  )}
                  {!isAdmin && (
                  <Link
                    href="/workspace/settings"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" /> Settings
                  </Link>
                  )}
                  {isAdmin && (
                  <Link
                    href="/workspace"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" /> Business Workspace
                  </Link>
                  )}
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors w-full text-left font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5 text-slate-400" /> Sign Out
                  </button>
                </div>
              </>
            )}
          </div>

          <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-none" aria-label="Toggle menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

      <aside className={`fixed bottom-0 left-0 right-0 z-50 max-h-[85vh] overflow-y-auto border-t border-slate-200 bg-white text-slate-900 transition-transform duration-300 lg:hidden ${mobileOpen ? 'translate-y-0' : 'translate-y-full'}`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} text-xs font-bold border border-slate-200 shadow-sm`}>
              {user?.avatar_url ? (
                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">{user?.first_name} {user?.last_name}</p>
              <p className="text-xs text-slate-500 font-medium">{user?.email}</p>
            </div>
          </div>
          <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        {navigation(true)}
        <div className="border-t border-slate-100 p-3">
          <button onClick={() => setLogoutConfirmOpen(true)} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors rounded-none">
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-[#f8fafc] text-slate-800 lg:flex rounded-none">
        <div className="flex h-18 items-center border-b border-slate-200 px-5 bg-white">
          <Link href={isAdmin ? '/admin' : '/'} className="flex items-center gap-2.5">
            <img src="/brand-logo-256.png" alt="IndNetGlobal" className="h-9 w-9 rounded-none object-contain" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="block text-sm font-extrabold tracking-tight text-slate-900">IndNetGlobal</span>
            <span className={`inline-flex items-center rounded-none px-1.5 py-px text-[8px] font-black uppercase tracking-wider shrink-0 border ${isAdmin ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-amber-100 border-amber-300 text-amber-700'}`}>{isAdmin ? roleBadge : 'Beta'}</span>
              </div>
              <span className="block text-[0.62rem] font-bold uppercase tracking-[0.14em] text-slate-400">{isAdmin ? panelName : isPersonal ? 'Personal Workspace' : 'Business Workspace'}</span>
            </div>
          </Link>
        </div>
        {navigation()}
        <div className="border-t border-slate-200 p-3">
          <div className="mb-2.5 flex items-center gap-2.5 px-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} text-xs font-bold border border-slate-200 shadow-sm`}>
              {user?.avatar_url ? (
                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{user?.first_name} {user?.last_name}</p>
              <p className="truncate text-xs text-slate-500 font-medium">{user?.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="w-full justify-start text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 transition-colors rounded-none font-bold" onClick={() => setLogoutConfirmOpen(true)} leftIcon={<LogOut className="h-4 w-4" />}>
            Sign Out
          </Button>
        </div>
      </aside>

      <LogoutConfirmModal 
        isOpen={logoutConfirmOpen} 
        onClose={() => setLogoutConfirmOpen(false)} 
        onConfirm={logout} 
      />
    </>
  );
}
