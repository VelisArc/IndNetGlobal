'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Brain,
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
  Building2,
  Heart,
  CreditCard,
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
  ShieldCheck,
  Star,
  Scale,
  ClipboardCheck,
  Plug,
  Cpu,
  FileText,
  Zap,
  Shield,
  Leaf,
  Award,
  Target,
  Wand2,
  Bot,
  Layers,
  TrendingUp,
  FileSignature,
  Fingerprint,
  HardDrive,
  Globe,
  Puzzle,
  ArrowRightLeft,
  Star as StarIcon,
  Server,
  Database,
  Cloud,
  FileCode,
  Download,
  Copy,
  Eye,
  Edit,
  Trash2,
  Play,
  Pause,
  StopCircle,
  RotateCcw,
  Hash,
  Terminal,
  Globe2,
  SlidersHorizontal,
  LineChart,
  PieChart,
  Bug,
  BookOpen,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Wrench,
  Calendar,
  ClipboardList,
  CheckSquare,
  UserCheck,
  Route,
  Gauge,
  DollarSign,
  Link2,
  Mail,
  Bell,
  Lock,
  Unlock,
  Languages,
  GitBranch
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
      { href: '/workspace/suppliers', label: 'Supplier Network', icon: Users },
      { href: '/workspace/srm', label: 'Supplier Relationship Mgmt', icon: Users2 },
      { href: '/workspace/connections', label: 'Ecosystem Connections', icon: ArrowLeftRight },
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
      { href: '/workspace/payments', label: 'Payments', icon: CreditCard },
      { href: '/workspace/disputes', label: 'Order Disputes', icon: Scale },
      { href: '/workspace/advanced-cpq', label: 'Configure & Price', icon: DollarSign },
      { href: '/workspace/contracts', label: 'Contract Management', icon: FileSignature },
    ],
  },
  {
    label: 'Operate',
    items: [
      { href: '/workspace/operations', label: 'Operations Center', icon: ListChecks },
      { href: '/workspace/inventory', label: 'Inventory', icon: Warehouse },
      { href: '/workspace/stock-control', label: 'Stock Control', icon: ClipboardCheck },
      { href: '/workspace/inbound', label: 'Inbound Receiving', icon: Truck },
      { href: '/workspace/shipments', label: 'Shipments', icon: Truck },
      { href: '/workspace/fleet-management', label: 'Fleet Management', icon: Route },
      { href: '/workspace/documents', label: 'Documents', icon: FolderOpen },
      { href: '/workspace/integrations', label: 'Integrations', icon: Plug },
      { href: '/workspace/idp', label: 'Document Processing', icon: FileText },
      { href: '/workspace/notification-hub', label: 'Notification Hub', icon: Bell },
      { href: '/workspace/chat', label: 'Messages', icon: MessageSquare },
    ],
  },
  {
    label: 'Insights',
    items: [
      { href: '/workspace/ai-assistant', label: 'AI Assistant', icon: Brain },
      { href: '/workspace/analytics', label: 'Analytics', icon: BarChart3 },
      { href: '/workspace/advanced-analytics', label: 'Advanced Analytics', icon: TrendingUp },
      { href: '/workspace/esg', label: 'ESG & Sustainability', icon: Leaf },
      { href: '/workspace/audit', label: 'Audit Log', icon: Clock },
    ],
  },
  {
    label: 'AI & Automation',
    items: [
      { href: '/workspace/ai-workflows', label: 'Workflow Builder', icon: Wand2 },
      { href: '/workspace/ai-agents', label: 'AI Agents', icon: Bot },
      { href: '/workspace/workflow-orchestration', label: 'Workflow Orchestration', icon: GitBranch },
    ],
  },
  {
    label: 'Governance & Security',
    items: [
      { href: '/workspace/ai-governance', label: 'AI Governance', icon: Brain },
      { href: '/workspace/zero-trust', label: 'Zero Trust Security', icon: Shield },
      { href: '/workspace/compliance-risk', label: 'Compliance & Risk', icon: ShieldAlert },
      { href: '/workspace/trade-compliance', label: 'Trade Compliance', icon: Globe },
    ],
  },
  {
    label: 'Finance & Supply Chain',
    items: [
      { href: '/workspace/supply-chain-finance', label: 'Supply Chain Finance', icon: CreditCard },
      { href: '/workspace/financial', label: 'Financial Management', icon: Wallet },
      { href: '/workspace/industry-verticals', label: 'Industry Verticals', icon: Building2 },
    ],
  },
  {
    label: 'Integration Ecosystem',
    items: [
      { href: '/workspace/integration-marketplace', label: 'Integration Marketplace', icon: Puzzle },
      { href: '/workspace/api-management', label: 'API Management', icon: Globe },
    ],
  },
  {
    label: 'Process Intelligence',
    items: [
      { href: '/workspace/process-mining', label: 'Process Mining', icon: GitBranch },
      { href: '/workspace/event-streaming', label: 'Event Streaming', icon: Zap },
    ],
  },
  {
    label: 'Localization',
    items: [
      { href: '/workspace/localization', label: 'Localization Platform', icon: Languages },
    ],
  },
  {
    label: 'Multi-Tenancy',
    items: [
      { href: '/workspace/multi-tenancy', label: 'Multi-Tenancy', icon: Building2 },
    ],
  },
  {
    label: 'Field Service',
    items: [
      { href: '/workspace/field-service', label: 'Field Service', icon: Wrench },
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
      { href: '/workspace/api-keys', label: 'API Keys', icon: KeyRound },
    ],
  },
];

const featureFlagMap: Record<string, boolean> = {
  '/workspace/geo': appConfig.features.enableGeoCommerce,
  '/workspace/suppliers': appConfig.features.enableSupplierNetwork,
  '/workspace/srm': appConfig.features.enableSupplierNetwork,
  '/workspace/quotes': appConfig.features.enableProcurement,
  '/workspace/inquiries': appConfig.features.enableProcurement,
  '/workspace/approvals': appConfig.features.enableProcurement,
  '/workspace/orders': appConfig.features.enableProcurement,
  '/workspace/advanced-cpq': appConfig.features.enableProcurement,
  '/workspace/contracts': appConfig.features.enableProcurement,
  '/workspace/fleet-management': appConfig.features.enableAnalytics,
  '/workspace/notification-hub': appConfig.features.enableAnalytics,
  '/workspace/trade-compliance': appConfig.features.enableAnalytics,
  '/workspace/workflow-orchestration': appConfig.features.enableAnalytics,
  '/workspace/chat': appConfig.features.enableChat,
  '/workspace/analytics': appConfig.features.enableAnalytics,
  '/workspace/ai-assistant': appConfig.features.enableAnalytics,
  '/workspace/advanced-analytics': appConfig.features.enableAnalytics,
  '/workspace/esg': appConfig.features.enableAnalytics,
  '/workspace/integrations': appConfig.features.enableAnalytics,
  '/workspace/idp': appConfig.features.enableAnalytics,
  '/workspace/ai-workflows': appConfig.features.enableAnalytics,
  '/workspace/ai-agents': appConfig.features.enableAnalytics,
  '/workspace/ai-governance': appConfig.features.enableAnalytics,
  '/workspace/zero-trust': appConfig.features.enableAnalytics,
  '/workspace/compliance-risk': appConfig.features.enableAnalytics,
  '/workspace/supply-chain-finance': appConfig.features.enableAnalytics,
  '/workspace/financial': appConfig.features.enableAnalytics,
  '/workspace/industry-verticals': appConfig.features.enableAnalytics,
  '/workspace/integration-marketplace': appConfig.features.enableAnalytics,
  '/workspace/api-management': appConfig.features.enableAnalytics,
  '/workspace/process-mining': appConfig.features.enableAnalytics,
  '/workspace/event-streaming': appConfig.features.enableAnalytics,
  '/workspace/localization': appConfig.features.enableAnalytics,
  '/workspace/multi-tenancy': appConfig.features.enableAnalytics,
  '/workspace/field-service': appConfig.features.enableAnalytics,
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
      { href: '/admin/ai-governance', label: 'AI Governance', icon: Brain },
      { href: '/admin/zero-trust', label: 'Zero Trust Security', icon: Shield },
      { href: '/admin/supply-chain-finance', label: 'Supply Chain Finance', icon: CreditCard },
      { href: '/admin/industry-verticals', label: 'Industry Verticals', icon: Building2 },
      { href: '/admin/integration-marketplace', label: 'Integration Marketplace', icon: Puzzle },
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
