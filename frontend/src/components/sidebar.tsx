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
  TreePine,
  Droplets,
  Diamond,
  Monitor,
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
  Microscope,
  Zap,
  Shield as ShieldIcon,
  Store,
  ShoppingBasket,
  Code,
  Mail,
  Microchip,
  Users as ChannelPartnerIcon,
  Banknote,
  Briefcase,
  UserCheck,
  UserMinus,
  UserPlus,
  CheckCircle2,
  CreditCard as PosIcon,
  Clock as TimeTrackingIcon,
  Plane as Airplane,
  BarChart2,
  Users as AgentIcon,
  GitBranch as WorkflowIcon,
  PlayCircle,
  BarChart2 as AnalyticsIcon,
  Edit3,
  MessageSquare as CommentIcon,
  Mail as InviteIcon,
  UserCheck as ParticipantIcon,
  Wifi,
  WifiOff,
  Scale as ScaleIcon,
  Factory as FactoryIcon,
  Building as BuildingIcon,
  Users as UsersRiskIcon,
} from '@/components/icons/lucide-fallback';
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
      { href: '/workspace/supplier-collaboration-network', label: 'Supplier Collaboration Network', icon: Handshake },
      { href: '/workspace/supplier-lifecycle-management', label: 'Supplier Lifecycle', icon: GitBranch },
      { href: '/workspace/mdm', label: 'Master Data Management', icon: Database },
      { href: '/workspace/vendor-portal', label: 'Vendor Portal', icon: Building2 },
      { href: '/workspace/connections', label: 'Ecosystem Connections', icon: ArrowLeftRight },
      { href: '/workspace/customer-portal', label: 'Customer Portal', icon: Users2 },
      { href: '/workspace/collaboration', label: 'Collaboration Spaces', icon: Users2 },
      { href: '/workspace/clm', label: 'CLM Contracts', icon: FileSignature },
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
      { href: '/workspace/budgets', label: 'Budgets & Spend', icon: Calculator },
      { href: '/workspace/e-invoicing', label: 'E-Invoicing', icon: FileText },
      { href: '/workspace/esignature', label: 'E-Signature', icon: FileSignature },
      { href: '/workspace/p2p', label: 'Procure-to-Pay', icon: FileText },
      { href: '/workspace/po-change-orders', label: 'PO Change Orders', icon: FileSignature },
      { href: '/workspace/agreements', label: 'Agreements & Obligations', icon: FileSignature },
      { href: '/workspace/payments', label: 'Payments', icon: CreditCard },
      { href: '/workspace/pcard', label: 'Procurement Cards', icon: CreditCard },
      { href: '/workspace/dynamic-discounting', label: 'Dynamic Discounting', icon: DollarSign },
      { href: '/workspace/ar-collections', label: 'AR Collections', icon: Clock },
      { href: '/workspace/financial-management', label: 'Financial Mgmt', icon: DollarSign },
      { href: '/workspace/point-of-sale', label: 'Point of Sale', icon: PosIcon },
      { href: '/workspace/control-tower', label: 'Supply Chain Control Tower', icon: Radar },
      { href: '/workspace/cost-allocation', label: 'Cost Allocation', icon: DollarSign },
      { href: '/workspace/procurement-savings', label: 'Procurement Savings', icon: TrendingUp },
      { href: '/workspace/sla', label: 'SLA Management', icon: Clock },
      { href: '/workspace/knowledge-base', label: 'Knowledge Base', icon: FileText },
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
      { href: '/workspace/channel-partner', label: 'Channel Partners', icon: ChannelPartnerIcon },
      { href: '/workspace/procurement-intelligence', label: 'Procurement Intelligence', icon: Radar },
      { href: '/workspace/ai-procurement-intelligence', label: 'AI Procurement Intelligence', icon: BrainCircuit },
      { href: '/workspace/autonomous-procurement', label: 'Autonomous Procurement', icon: Factory },
      { href: '/workspace/spend-analytics', label: 'Spend Analytics', icon: BarChart3 },
      { href: '/workspace/advanced-spend-intelligence', label: 'Advanced Spend Intelligence', icon: ShieldCheck },
      { href: '/workspace/procurement-performance', label: 'Procurement Performance', icon: Gauge },
      { href: '/workspace/trade-finance', label: 'Trade Finance', icon: Landmark },
      { href: '/workspace/supply-chain-finance', label: 'Supply Chain Finance', icon: Landmark },
      { href: '/workspace/cash-pooling', label: 'Cash Pooling & Liquidity', icon: CreditCard },
      { href: '/workspace/fx-hedging', label: 'FX Hedging & Exposure', icon: ShieldCheck },
      { href: '/workspace/bank-payment-hub', label: 'Bank Payment Hub', icon: CreditCard },
      { href: '/workspace/edi-gateway', label: 'EDI Gateway', icon: Share2 },
      { href: '/workspace/mft', label: 'Managed File Transfer', icon: Plug },
      { href: '/workspace/promotions', label: 'Promotions & Coupons', icon: Tag },
      { href: '/workspace/marketplace-advanced', label: 'Auctions & Group Buys', icon: Gavel },
      { href: '/workspace/advanced-contract-intelligence', label: 'Contract Intelligence', icon: Brain },
      { href: '/workspace/contract-intelligence-platform', label: 'Contract Intelligence Platform', icon: FileSignature },
      { href: '/workspace/revenue-recognition', label: 'Revenue Recognition', icon: DollarSign },
      { href: '/workspace/revenue-forecasting', label: 'Revenue Forecasting', icon: TrendingUp },
      { href: '/workspace/cash-flow-forecasting', label: 'Cash Flow Forecasting', icon: TrendingUp },
      { href: '/workspace/automated-reconciliation', label: 'Automated Reconciliation', icon: ClipboardCheck },
      { href: '/workspace/working-capital', label: 'Working Capital', icon: CreditCard },
      { href: '/workspace/treasury-payment-factory', label: 'Treasury Payment Factory', icon: Landmark },
      { href: '/workspace/grants', label: 'Grants Management', icon: Landmark },
      { href: '/workspace/catalog', label: 'Product Catalog', icon: Package },
      { href: '/workspace/dynamic-pricing-engine', label: 'Dynamic Pricing Engine', icon: Tag },
      { href: '/workspace/contract-clause-intelligence', label: 'Contract Clause Intelligence', icon: FileSignature },
      { href: '/workspace/contract-renewal', label: 'Contract Renewals', icon: FileSignature },
      { href: '/workspace/supplier-development', label: 'Supplier Development', icon: Handshake },
      { href: '/workspace/supplier-risk-intelligence', label: 'Supplier Risk Intelligence', icon: ShieldAlert },
      { href: '/workspace/itsm', label: 'IT Service Mgmt', icon: AlertCircle },
      { href: '/workspace/obligation-register', label: 'Obligation Register', icon: ClipboardList },
      { href: '/workspace/benefits-realization', label: 'Benefits Realization', icon: Target },
      { href: '/workspace/data-contracts', label: 'Data Contracts', icon: FileSpreadsheet },
      { href: '/workspace/decision-register', label: 'Decision Register', icon: CheckCircle2 },
      { href: '/workspace/policy-as-code', label: 'Policy as Code', icon: ShieldCheck },
      { href: '/workspace/ai-finops', label: 'AI FinOps & Metering', icon: TrendingUp },
    ],
  },
  {
    label: 'Operate',
    items: [
      { href: '/workspace/operations', label: 'Operations Center', icon: ListChecks },
      { href: '/workspace/inventory', label: 'Inventory', icon: Warehouse },
      { href: '/workspace/stock-control', label: 'Stock Control', icon: ClipboardCheck },
      { href: '/workspace/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
      { href: '/workspace/predictive-supply-chain', label: 'Predictive Supply Chain', icon: TrendingUp },
      { href: '/workspace/predictive-analytics', label: 'Predictive Analytics', icon: Brain },
      { href: '/workspace/risk', label: 'Supplier Risk', icon: AlertTriangle },
      { href: '/workspace/third-party-risk', label: 'Third Party Risk Mgmt', icon: ShieldAlert },
      { href: '/workspace/business-continuity', label: 'Business Continuity', icon: LifeBuoy },
      { href: '/workspace/change-management', label: 'Change Management', icon: GitBranch },
      { href: '/workspace/status-page', label: 'Status Page', icon: Monitor },
      { href: '/workspace/esg', label: 'ESG & Sustainability', icon: Leaf },
      { href: '/workspace/sustainability', label: 'Sustainability & Carbon', icon: Leaf },
      { href: '/workspace/carbon-science-targets', label: 'Carbon Science Targets', icon: Leaf },
      { href: '/workspace/facilities', label: 'Facilities Management', icon: Building2 },
      { href: '/workspace/circular-economy', label: 'Circular Economy', icon: Leaf },
      { href: '/workspace/inbound', label: 'Inbound Receiving', icon: Truck },
      { href: '/workspace/quality', label: 'Quality & NCR', icon: ShieldCheck },
      { href: '/workspace/advanced-quality', label: 'Advanced Quality', icon: ShieldCheck },
      { href: '/workspace/supplier-corrective-action', label: 'Supplier Corrective Action', icon: ClipboardCheck },
      { href: '/workspace/spc', label: 'SPC & Process Capability', icon: Activity },
      { href: '/workspace/calibration', label: 'Calibration & Metrology', icon: Gauge },
      { href: '/workspace/production', label: 'Production Planning', icon: Factory },
      { href: '/workspace/quality-operations-center', label: 'Quality Operations Center', icon: ShieldCheck },
      { href: '/workspace/asset-serials', label: 'Serial & Asset Tracking', icon: ScanBarcode },
      { href: '/workspace/barcode-studio', label: 'Barcode Studio', icon: ScanBarcode },
      { href: '/workspace/service', label: 'Warranty & Service Desk', icon: Wrench },
      { href: '/workspace/escrow', label: 'Buyer Protection', icon: Lock },
      { href: '/workspace/blockchain-escrow-payments', label: 'Blockchain Escrow Payments', icon: FileSignature },
      { href: '/workspace/shipments', label: 'Shipments', icon: Truck },
      { href: '/workspace/transport', label: 'Transport & Freight', icon: Truck },
      { href: '/workspace/freight', label: 'Freight & Carriers', icon: Truck },
      { href: '/workspace/yard-dock', label: 'Yard & Dock Scheduling', icon: Warehouse },
      { href: '/workspace/freight-claims', label: 'Freight Claims', icon: Scale },
      { href: '/workspace/ip-portfolio', label: 'IP Portfolio', icon: Briefcase },
      { href: '/workspace/freight-audit', label: 'Freight Audit', icon: Scale },
      { href: '/workspace/document-generation', label: 'Document Generation', icon: FileText },
      { href: '/workspace/mes', label: 'MES & Shop Floor', icon: Factory },
      { href: '/workspace/field-service', label: 'Field Service', icon: Wrench },
      { href: '/workspace/supply-chain-digital-twin', label: 'Supply Chain Twin', icon: Boxes },
      { href: '/workspace/sales-operations-planning', label: 'S&OP Planning', icon: Scale },
      { href: '/workspace/sop', label: 'S&OP Console', icon: Scale },
      { href: '/workspace/units', label: 'Units of Measure', icon: Gauge },
      { href: '/workspace/warehouse-execution', label: 'Warehouse Execution', icon: Warehouse },
      { href: '/workspace/returns', label: 'Returns & RMA', icon: Truck },
      { href: '/workspace/rma-lifecycle', label: 'RMA & Reverse Logistics', icon: ClipboardList },
      { href: '/workspace/complaints', label: 'Complaints', icon: Ticket },
      { href: '/workspace/inventory-optimization', label: 'Inventory Optimization', icon: Calculator },
      { href: '/workspace/recall-trace', label: 'Recall & Traceability', icon: ShieldAlert },
      { href: '/workspace/vmi', label: 'Vendor-Managed Inventory', icon: Boxes },
      { href: '/workspace/pim', label: 'Product Information', icon: FileText },
      { href: '/workspace/packaging-compliance', label: 'Packaging Compliance', icon: Package },
      { href: '/workspace/order-collaboration', label: 'Order Collaboration', icon: ClipboardCheck },
      { href: '/workspace/workforce', label: 'Workforce & Payroll', icon: Users },
      { href: '/workspace/time-tracking', label: 'Time Tracking', icon: TimeTrackingIcon },
      { href: '/workspace/travel', label: 'Travel & Expense', icon: Airplane },
      { href: '/workspace/training', label: 'Learning & Certification', icon: BookOpen },
      { href: '/workspace/leases', label: 'Lease Accounting', icon: Landmark },
      { href: '/workspace/accounts-payable', label: 'Accounts Payable', icon: Landmark },
      { href: '/workspace/recruitment', label: 'Recruitment & ATS', icon: Briefcase },
      { href: '/workspace/employee-onboarding', label: 'Onboarding & Offboarding', icon: UserPlus },
      { href: '/workspace/performance-management', label: 'Performance Management', icon: Target },
      { href: '/workspace/compensation-benefits', label: 'Compensation & Benefits', icon: DollarSign },
      { href: '/workspace/recruiting', label: 'Talent Acquisition', icon: Users },
      { href: '/workspace/lims', label: 'Laboratory (LIMS)', icon: Microscope },
      { href: '/workspace/customs', label: 'Customs & Trade Compliance', icon: Landmark },
      { href: '/workspace/ftz-drawback', label: 'FTZ & Duty Drawback', icon: Landmark },
      { href: '/workspace/prm', label: 'Channel Partners', icon: Handshake },
      { href: '/workspace/atp', label: 'Available-to-Promise', icon: BarChart2 },
      { href: '/workspace/bom', label: 'Bill of Materials & Assembly', icon: Layers },
      { href: '/workspace/collections', label: 'Collections & Dunning', icon: Landmark },
      { href: '/workspace/kitting', label: 'Kitting & Bundles', icon: Layers },
      { href: '/workspace/records-retention', label: 'Records & Legal Hold', icon: Gavel },
      { href: '/workspace/credit-management', label: 'Credit Control', icon: CreditCard },
      { href: '/workspace/campaigns', label: 'Campaign Automation', icon: Megaphone },
      { href: '/workspace/lot-traceability', label: 'Lot & Serial Traceability', icon: Boxes },
      { href: '/workspace/usage-billing', label: 'Usage Metering & Billing', icon: Gauge },
      { href: '/workspace/consolidation', label: 'Financial Consolidation', icon: Calculator },
      { href: '/workspace/financial-close', label: 'Financial Close', icon: Calculator },
      { href: '/workspace/bank-reconciliation', label: 'Bank Reconciliation', icon: Landmark },
      { href: '/workspace/general-ledger', label: 'General Ledger', icon: Banknote },
      { href: '/workspace/intercompany-billing', label: 'Intercompany Billing', icon: Landmark },
      { href: '/workspace/punchout', label: 'Punchout & e-Procurement', icon: ShoppingBasket },
      { href: '/workspace/telemetry', label: 'IoT Telemetry', icon: Radio },
      { href: '/workspace/iot-monitoring', label: 'IoT Monitoring', icon: Radio },
      { href: '/workspace/resilience', label: 'Continuity & Resilience', icon: ShieldCheck },
      { href: '/workspace/incident-management', label: 'Incident Management', icon: Gauge },
      { href: '/workspace/reliability', label: 'Reliability Engineering', icon: Gauge },
      { href: '/workspace/slo-reliability-platform', label: 'SLO Reliability Platform', icon: Activity },
      { href: '/workspace/ai-agent-marketplace', label: 'AI Agent Marketplace', icon: Store },
      { href: '/workspace/iot-edge', label: 'IoT Edge Platform', icon: Radio },
      { href: '/workspace/communication-hub', label: 'Communication Hub', icon: Inbox },
      { href: '/workspace/integration-connectors', label: 'Integration Connectors', icon: Plug },
      { href: '/workspace/digital-assets', label: 'Digital Assets', icon: FolderOpen },
      { href: '/workspace/auto-replenishment', label: 'Auto Replenishment', icon: Package },
      { href: '/workspace/ai-agent-swarm', label: 'AI Agent Swarm', icon: Network },
      { href: '/workspace/pricing', label: 'Price Intelligence', icon: Tag },
      { href: '/workspace/risk-management', label: 'Risk Management', icon: ShieldAlert },
      { href: '/workspace/risk-radar', label: 'Risk Radar', icon: Radar },
      { href: '/workspace/trade-compliance', label: 'Trade Compliance', icon: ScaleIcon },
      { href: '/workspace/mrp-planning', label: 'MRP Planning', icon: FactoryIcon },
      { href: '/workspace/predictive-risk-intelligence', label: 'Predictive Risk Intelligence', icon: ShieldAlert },
      { href: '/workspace/ehs', label: 'EHS Management', icon: ShieldCheck },
      { href: '/workspace/industrial-hygiene', label: 'Industrial Hygiene', icon: Activity },
      { href: '/workspace/permit-to-work', label: 'Permit to Work', icon: ClipboardCheck },
      { href: '/workspace/hazmat', label: 'Hazardous Materials', icon: AlertTriangle },
      { href: '/workspace/epod', label: 'ePOD Delivery', icon: Truck },
      { href: '/workspace/consignment-inventory', label: 'Consignment Inventory', icon: Boxes },
      { href: '/workspace/documents', label: 'Documents', icon: FolderOpen },
      { href: '/workspace/fx-management', label: 'FX Management', icon: CreditCard },
      { href: '/workspace/procurement-policy', label: 'Procurement Policy', icon: Shield },
      { href: '/workspace/cpm-advanced-planning', label: 'CPM Advanced Planning', icon: Factory },
      { href: '/workspace/advanced-planning', label: 'Advanced Planning', icon: Factory },
      { href: '/workspace/control-tower', label: 'Supply Chain Control Tower', icon: Radar },
      { href: '/workspace/analytics-dashboard', label: 'CT Analytics', icon: BarChart3 },
      { href: '/workspace/supply-chain-mapping', label: 'Supply Chain Mapping', icon: GitBranch },
      { href: '/workspace/supply-chain-orchestration', label: 'Supply Chain Orchestration', icon: Workflow },
      { href: '/workspace/digital-twin', label: 'Digital Twin Engine', icon: Boxes },
      { href: '/workspace/warehouse-automation', label: 'Warehouse Automation', icon: Warehouse },
      { href: '/workspace/operations-command-center', label: 'Operations Command Center', icon: Gauge },
      { href: '/workspace/assets', label: 'Enterprise Assets', icon: Building2 },
      { href: '/workspace/fleet-management', label: 'Fleet Management', icon: Truck },
      { href: '/workspace/energy-management', label: 'Energy Management', icon: Zap },
      { href: '/workspace/carbon', label: 'Carbon Emissions', icon: Leaf },
      { href: '/workspace/carbon-accounting', label: 'Carbon Accounting', icon: Leaf },
      { href: '/workspace/cbam', label: 'CBAM Compliance', icon: Leaf },
      { href: '/workspace/cbam-compliance', label: 'CBAM Compliance (Advanced)', icon: Leaf },
      { href: '/workspace/product-carbon-footprint', label: 'Product Carbon Footprint', icon: Leaf },
      { href: '/workspace/biodiversity-impact', label: 'Biodiversity Impact', icon: TreePine },
      { href: '/workspace/nature-risk', label: 'Nature Risk (TNFD)', icon: Globe },
      { href: '/workspace/water-stewardship', label: 'Water Stewardship', icon: Droplets },
      { href: '/workspace/digital-product-passport', label: 'Digital Product Passport', icon: FileText },
      { href: '/workspace/conflict-mineral-due-diligence', label: 'Conflict Mineral DD', icon: ShieldAlert },
      { href: '/workspace/conflict-minerals', label: 'Conflict Minerals (3TG)', icon: Diamond },
      { href: '/workspace/edi', label: 'EDI Exchange', icon: Share2 },
      { href: '/workspace/eib', label: 'Integration Bus (EIB)', icon: Share2 },
      { href: '/workspace/process-mining', label: 'Process Mining', icon: Activity },
      { href: '/workspace/performance', label: 'OKR & Performance', icon: Target },
      { href: '/workspace/workflow-engine', label: 'Workflow Engine', icon: Activity },
      { href: '/workspace/messaging', label: 'WhatsApp & SMS', icon: Smartphone },
      { href: '/workspace/chat', label: 'Messages', icon: MessageSquare },
      { href: '/workspace/generative-ai', label: 'Generative AI', icon: Bot },
      { href: '/workspace/llm-orchestration', label: 'LLM Orchestration', icon: BotIcon },
      { href: '/workspace/generative-contract-intelligence', label: 'Generative Contract Intelligence', icon: Brain },
      { href: '/workspace/business-network', label: 'Business Network', icon: Handshake },
      { href: '/workspace/ai-negotiation', label: 'AI Procurement Negotiation', icon: Scale },
      { href: '/workspace/analytics-engine', label: 'Analytics Engine', icon: BarChart3 },
      { href: '/workspace/ai-agent-orchestration', label: 'AI Agent Orchestration', icon: Bot },
      { href: '/workspace/ai-multi-agent-orchestration', label: 'AI Multi-Agent Orchestration', icon: WorkflowIcon },
      { href: '/workspace/realtime-collaboration', label: 'Realtime Collaboration', icon: Edit3 },
      { href: '/workspace/integration-marketplace', label: 'Integration Marketplace', icon: Store },
      { href: '/workspace/siem', label: 'Security Operations (SIEM)', icon: ShieldAlert },
      { href: '/workspace/vulnerability-management', label: 'Vulnerability Management', icon: ShieldAlert },
      { href: '/workspace/white-label', label: 'White-Label Platform', icon: Globe },
      { href: '/workspace/third-party-risk-management', label: 'Third Party Risk (TPRM)', icon: ShieldCheck },
      { href: '/workspace/business-continuity-management', label: 'Business Continuity (BCM)', icon: LifeBuoy },
      { href: '/workspace/payroll-management', label: 'Payroll Management', icon: Wallet },
      { href: '/workspace/fpna', label: 'FP&A Planning', icon: Calculator },
      { href: '/workspace/data-product-marketplace', label: 'Data Product Marketplace', icon: Store },
      { href: '/workspace/ai-red-teaming', label: 'AI Red Teaming', icon: ShieldAlert },
      { href: '/workspace/cloud-finops', label: 'Cloud FinOps', icon: Gauge },
    ],
  },
  {
    label: 'CRM & Sales',
    items: [
      { href: '/workspace/pipeline', label: 'Sales Pipeline', icon: GitBranch },
      { href: '/workspace/crm', label: 'Contacts & Deals', icon: Users2 },
      { href: '/workspace/customer-success', label: 'Customer Success', icon: Users },
      { href: '/workspace/customer-360-view', label: 'Customer 360 View', icon: Users },
      { href: '/workspace/customer-health-scoring', label: 'Customer Health Scoring', icon: Heart },
      { href: '/workspace/federated-learning', label: 'Federated Learning', icon: BrainCircuit },
      { href: '/workspace/data-lineage', label: 'Data Lineage', icon: Database },
      { href: '/workspace/smart-contract-management', label: 'Smart Contracts', icon: FileSignature },
      { href: '/workspace/blockchain-smart-contracts', label: 'Blockchain Smart Contracts', icon: FileSignature },
      { href: '/workspace/iot-edge-computing', label: 'IoT Edge Computing', icon: Microchip },
      { href: '/workspace/prm', label: 'Partner Relationship Mgmt', icon: Handshake },
    ],
  },
  {
    label: 'Insights',
    items: [
      { href: '/workspace/assistant', label: 'AI Assistant', icon: Sparkles },
      { href: '/workspace/analytics', label: 'Analytics', icon: BarChart3 },
      { href: '/workspace/advanced-reporting', label: 'Advanced Reporting', icon: BarChart3 },
      { href: '/workspace/data-governance', label: 'Data Governance', icon: Database },
      { href: '/workspace/commission', label: 'Sales Commission', icon: Target },
      { href: '/workspace/notifications', label: 'Notifications', icon: Bell },
      { href: '/workspace/push-notifications', label: 'Push Notifications', icon: Bell },
      { href: '/workspace/feature-experiments', label: 'Feature Flags', icon: Flag },
      { href: '/workspace/backup-recovery', label: 'Backup & Recovery', icon: Database },
      { href: '/workspace/trace-errors', label: 'Tracing & Errors', icon: AlertTriangle },
      { href: '/workspace/loyalty', label: 'Loyalty & Rewards', icon: Star },
      { href: '/workspace/business-intelligence', label: 'Business Intelligence', icon: BarChart3 },
      { href: '/workspace/ml-analytics', label: 'ML Analytics', icon: BrainCircuit },
      { href: '/workspace/ai-intelligence', label: 'AI Intelligence', icon: BrainCircuit },
      { href: '/workspace/intelligence-hub', label: 'Intelligence Hub', icon: BrainCircuit },
      { href: '/workspace/predictive-intelligence', label: 'Predictive Intelligence', icon: TrendingUp },
      { href: '/workspace/ai-decision-intelligence', label: 'AI Decision Intelligence', icon: BrainCircuit },
      { href: '/workspace/analytics-dashboard', label: 'Advanced Analytics Dashboard', icon: BarChart3 },
      { href: '/workspace/risk-radar', label: 'Unified Risk Radar', icon: Radar },
      { href: '/workspace/cross-module-intelligence', label: 'Cross-Module Intelligence', icon: BrainCircuit },
      { href: '/workspace/supply-chain-scenario-planner', label: 'Supply Chain Scenario Planner', icon: Gauge },
      { href: '/workspace/feature-targeting', label: 'Feature Targeting', icon: Target },
      { href: '/workspace/ml-feature-store', label: 'ML Feature Store', icon: Database },
      { href: '/workspace/mlops-platform', label: 'MLOps Platform', icon: BrainCircuit },
      { href: '/workspace/ml-model-drift-detection', label: 'ML Model Drift Detection', icon: Activity },
      { href: '/workspace/ai-anomaly-detection', label: 'AI Anomaly Detection', icon: AlertTriangle },
      { href: '/workspace/ai-agent-marketplace', label: 'AI Agent Marketplace', icon: Store },
      { href: '/workspace/document-intelligence', label: 'Document Intelligence', icon: FileText },
      { href: '/workspace/audit', label: 'Audit Log', icon: Clock },
      { href: '/workspace/activity', label: 'Activity Feed', icon: Activity },
      { href: '/workspace/event-store', label: 'Event Store', icon: Activity },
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
      { href: '/workspace/advanced-iam', label: 'Advanced IAM & JIT', icon: Lock },
      { href: '/workspace/compliance', label: 'Compliance Suite', icon: ShieldCheck },
      { href: '/workspace/denied-party-screening', label: 'Denied Party Screening', icon: ShieldAlert },
      { href: '/workspace/einvoicing-compliance-engine', label: 'E-Invoicing Compliance', icon: FileSpreadsheet },
      { href: '/workspace/blockchain-smart-contract-audit', label: 'Smart Contract Audit', icon: FileSignature },
      { href: '/workspace/favorites', label: 'Saved Products', icon: Heart },
      { href: '/workspace/data-import', label: 'Data Import & Validation', icon: FileSpreadsheet },
      { href: '/workspace/api-keys', label: 'API Keys', icon: KeyRound },
      { href: '/workspace/api-gateway-advanced', label: 'API Gateway', icon: Network },
      { href: '/workspace/api-governance', label: 'API Governance', icon: ShieldCheck },
      { href: '/workspace/api-developer-portal', label: 'API Developer Portal', icon: Code },
      { href: '/workspace/sdk-generation', label: 'SDK Generation', icon: Code },
      { href: '/workspace/webhook-reliability', label: 'Webhook Reliability', icon: Mail },
      { href: '/workspace/developer-platform', label: 'Developer Platform', icon: Plug },
      { href: '/workspace/developer-experience', label: 'Developer Experience', icon: Globe },
      { href: '/workspace/webhooks', label: 'Webhooks', icon: Webhook },
      { href: '/workspace/idempotency', label: 'Idempotency Ledger', icon: ShieldCheck },
      { href: '/workspace/feature-flagging', label: 'Feature Flagging', icon: Flag },
      { href: '/workspace/experimentation-platform', label: 'Experimentation', icon: Flag },
      { href: '/workspace/i18n-localization', label: 'Localization (i18n)', icon: Globe },
      { href: '/workspace/integrations', label: 'Integrations', icon: Plug },
      { href: '/workspace/integration-hub', label: 'Integration Hub', icon: Network },
      { href: '/workspace/integration-connectors', label: 'Integration Connectors', icon: Plug },
      { href: '/workspace/smart-integration-hub', label: 'Smart Integration Hub', icon: Network },
      { href: '/workspace/enterprise-integration-bus', label: 'Enterprise Integration Bus', icon: Share2 },
      { href: '/workspace/operational-cockpit', label: 'Operational Cockpit', icon: Gauge },
      { href: '/workspace/business-rules', label: 'Business Rules Engine', icon: Workflow },
      { href: '/workspace/report-builder', label: 'Report Builder', icon: FileSpreadsheet },
      { href: '/workspace/automation', label: 'Automation Rules', icon: Workflow },
      { href: '/workspace/support', label: 'Support Desk', icon: LifeBuoy },
      { href: '/workspace/zero-trust-security', label: 'Zero Trust Security', icon: ShieldCheck },
      { href: '/workspace/post-quantum-crypto', label: 'Post-Quantum Crypto', icon: KeyRound },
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
  '/workspace/third-party-risk': appConfig.features.enableProcurement,
  '/workspace/third-party-risk-management': appConfig.features.enableProcurement,
  '/workspace/business-continuity': appConfig.features.enableProcurement,
  '/workspace/business-continuity-management': appConfig.features.enableCompliance,
  '/workspace/change-management': appConfig.features.enableITSM,
  '/workspace/status-page': appConfig.features.enableITSM,
  '/workspace/cbam-compliance': appConfig.features.enableCompliance,
  '/workspace/product-carbon-footprint': appConfig.features.enableSustainability,
  '/workspace/biodiversity-impact': appConfig.features.enableSustainability,
  '/workspace/nature-risk': appConfig.features.enableSustainability,
  '/workspace/water-stewardship': appConfig.features.enableSustainability,
  '/workspace/conflict-minerals': appConfig.features.enableCompliance,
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
  '/workspace/spc': true,
  '/workspace/workflow-engine': true,
  '/workspace/digital-assets': true,
  '/workspace/push-notifications': true,
  '/workspace/feature-experiments': true,
  '/workspace/backup-recovery': true,
  '/workspace/trace-errors': true,
  '/workspace/fx-management': true,
  '/workspace/data-import': true,
  '/workspace/procurement-policy': appConfig.features.enableProcurement,
  '/workspace/auto-replenishment': true,
  '/workspace/warehouse-execution': appConfig.features.enableProcurement,
  '/workspace/returns': appConfig.features.enableProcurement,
  '/workspace/rma-lifecycle': appConfig.features.enableProcurement,
  '/workspace/pcard': appConfig.features.enableProcurement,
  '/workspace/dynamic-discounting': appConfig.features.enableProcurement,
  '/workspace/complaints': appConfig.features.enableProcurement,
  '/workspace/inventory-optimization': appConfig.features.enableProcurement,
  '/workspace/recall-trace': appConfig.features.enableProcurement,
  '/workspace/vmi': appConfig.features.enableProcurement,
  '/workspace/pim': appConfig.features.enableProcurement,
  '/workspace/order-collaboration': appConfig.features.enableProcurement,
  '/workspace/collections': appConfig.features.enableProcurement,
  '/workspace/kitting': appConfig.features.enableProcurement,
  '/workspace/records-retention': appConfig.features.enableProcurement,
  '/workspace/credit-management': appConfig.features.enableProcurement,
  '/workspace/campaigns': appConfig.features.enableProcurement,
  '/workspace/lot-traceability': appConfig.features.enableProcurement,
  '/workspace/usage-billing': appConfig.features.enableProcurement,
  '/workspace/consolidation': appConfig.features.enableProcurement,
  '/workspace/financial-close': appConfig.features.enableProcurement,
  '/workspace/workforce': true,
  '/workspace/payroll-management': appConfig.features.enableFinance,
  '/workspace/fpna': appConfig.features.enableFinance,
  '/workspace/cloud-finops': appConfig.features.enableFinance,
  '/workspace/data-product-marketplace': appConfig.features.enableDataMarketplace,
  '/workspace/ai-red-teaming': appConfig.features.enableAISecurity,
  '/workspace/time-tracking': true,
  '/workspace/travel': true,
  '/workspace/training': true,
  '/workspace/leases': appConfig.features.enableProcurement,
  '/workspace/accounts-payable': appConfig.features.enableProcurement,
  '/workspace/employee-onboarding': true,
  '/workspace/performance-management': true,
  '/workspace/compensation-benefits': true,
  '/workspace/recruiting': true,
  '/workspace/lims': true,
  '/workspace/customs': true,
  '/workspace/prm': appConfig.features.enableProcurement,
  '/workspace/atp': appConfig.features.enableProcurement,
  '/workspace/bom': appConfig.features.enableProcurement,
  '/workspace/risk-management': appConfig.features.enableProcurement,
  '/workspace/customer-success': appConfig.features.enableProcurement,
  '/workspace/ehs': appConfig.features.enableProcurement,
  '/workspace/ai-negotiation': appConfig.features.enableProcurement,
  '/workspace/customer-portal': appConfig.features.enableProcurement,
  '/workspace/analytics-engine': appConfig.features.enableAnalytics,
  '/workspace/advanced-reporting': appConfig.features.enableAnalytics,
  '/workspace/ai-agent-orchestration': true,
  '/workspace/ai-multi-agent-orchestration': true,
  '/workspace/realtime-collaboration': true,
  '/workspace/feature-targeting': true,
  '/workspace/integration-marketplace': true,
  '/workspace/siem': true,
  '/workspace/white-label': true,
  '/workspace/collaboration': appConfig.features.enableProcurement,
  '/workspace/rebates': appConfig.features.enableProcurement,
  '/workspace/cost-allocation': appConfig.features.enableProcurement,
  '/workspace/procurement-savings': appConfig.features.enableProcurement,
  '/workspace/channel-partner': appConfig.features.enableProcurement,
  '/workspace/point-of-sale': appConfig.features.enableProcurement,
  '/workspace/insurance': appConfig.features.enableProcurement,
  '/workspace/data-protection': appConfig.features.enableProcurement,
  // New modules
  '/workspace/llm-orchestration': appConfig.features.enableProcurement,
  '/workspace/generative-contract-intelligence': appConfig.features.enableProcurement,
  '/workspace/business-network': appConfig.features.enableProcurement,
  '/workspace/category-management': appConfig.features.enableProcurement,
  '/workspace/supplier-lifecycle-management': appConfig.features.enableProcurement,
  '/workspace/mdm': appConfig.features.enableProcurement,
  '/workspace/supply-chain-finance': appConfig.features.enableProcurement,
  '/workspace/procurement-performance': appConfig.features.enableProcurement,
  '/workspace/ai-agent-marketplace': appConfig.features.enableProcurement,
  '/workspace/reliability': true,
  '/workspace/slo-reliability-platform': true,
  '/workspace/calibration': true,
  '/workspace/mrp-planning': appConfig.features.enableProcurement,
  '/workspace/iot-edge': true,
  '/workspace/communication-hub': true,
  '/workspace/ai-decision-intelligence': true,
  '/workspace/intelligence-hub': true,
  '/workspace/predictive-intelligence': true,
  '/workspace/risk-radar': true,
  '/workspace/intercompany-billing': true,
  '/workspace/punchout': true,
  '/workspace/edi-gateway': true,
  '/workspace/mft': true,
  '/workspace/general-ledger': true,
  '/workspace/vulnerability-management': true,
  '/workspace/performance': true,
  '/workspace/customer-health-scoring': appConfig.features.enableProcurement,
  '/workspace/federated-learning': appConfig.features.enableProcurement,
  '/workspace/data-lineage': appConfig.features.enableProcurement,
  '/workspace/smart-contract-management': appConfig.features.enableProcurement,
  '/workspace/iot-edge-computing': appConfig.features.enableProcurement,
  '/workspace/ip-portfolio': true,
  '/workspace/freight-audit': true,
  '/workspace/document-generation': true,
  '/workspace/quality-operations-center': true,
  '/workspace/analytics-dashboard': true,
  // Control Tower & Supply Chain Intelligence
  '/workspace/control-tower': true,
  '/workspace/supply-chain-mapping': true,
  '/workspace/supply-chain-orchestration': true,
  '/workspace/carbon-science-targets': true,
  '/workspace/enterprise-integration-bus': true,
  '/workspace/blockchain-escrow-payments': true,
  '/workspace/hazmat': true,
  '/workspace/epod': true,
  '/workspace/consignment-inventory': true,
  '/workspace/cross-module-intelligence': true,
  '/workspace/supply-chain-scenario-planner': true,
  '/workspace/advanced-spend-intelligence': true,
  '/workspace/autonomous-procurement': true,
  '/workspace/predictive-risk-intelligence': true,
  '/workspace/contract-intelligence-platform': true,
  '/workspace/supplier-collaboration-network': true,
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
