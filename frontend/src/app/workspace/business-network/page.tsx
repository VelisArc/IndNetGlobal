'use client';

import React, { useState, useEffect } from 'react';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
  Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Table, TableHeader, TableHead, TableRow, TableCell, TableBody,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Alert, AlertDescription, Dialog, DialogTrigger, DialogContent,
  DialogHeader, DialogTitle, DialogDescription, Textarea, Label,
  Separator, ScrollArea, Tooltip, TooltipProvider, TooltipTrigger, TooltipContent,
  Avatar, AvatarFallback, AvatarImage, Progress, ToggleGroup, ToggleGroupItem,
  Popover, PopoverTrigger, PopoverContent, Checkbox, Switch,
} from '@/components/ui';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Users,
  Building2,
  Handshake,
  Package,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  Plus,
  Gavel,
  Play,
  Pause,
  Square as Stop,
  RefreshCw,
  Trash2,
  Edit,
  Eye,
  Copy,
  Download,
  Upload,
  BarChart,
  DollarSign,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader2,
  Sparkles,
  Network,
  Layers,
  Terminal,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Menu,
  X,
  Save,
  Send,
  MessageSquare,
  Code,
  Globe,
  Lock,
  Unlock,
  Key,
  Shield,
  UserPlus,
  Mail,
  Bell,
  Star,
  Award,
  MapPin,
  Truck,
  CreditCard,
  FileText,
  ClipboardCheck,
  AlertCircle,
  RefreshCw as RefreshIcon,
  History,
  Layers as LayersIcon,
  Target,
  Zap,
  Building,
  Factory,
  Store,
  Landmark,
  Ship,
  Plane,
} from '@/components/icons/lucide-fallback';

const BusinessNetworkPage = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeType, setSelectedNodeType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedConnectionType, setSelectedConnectionType] = useState('all');

  // Mock data
  const mockNetworkStats = {
    totalConnections: 47,
    activeConnections: 42,
    pendingConnections: 5,
    groupBuysOrganized: 3,
    groupBuysParticipated: 8,
    totalProcurementVolume: 12500000,
    totalSalesVolume: 8700000,
    reputationScore: 87.5,
    reviewCount: 23,
    avgRating: 4.6,
    networkReach: 234,
  };

  const mockNodes = [
    { id: '1', displayName: 'TechCorp Inc.', nodeType: 'buyer', industry: 'Technology', region: 'North America', country: 'US', reputationScore: 92, status: 'active', isPublic: true, capabilities: ['Cloud', 'AI/ML', 'DevOps'], certifications: ['ISO27001', 'SOC2'] },
    { id: '2', displayName: 'GlobalLogistics Ltd.', nodeType: 'logistics_provider', industry: 'Logistics', region: 'Europe', country: 'DE', reputationScore: 88, status: 'active', isPublic: true, capabilities: ['Air Freight', 'Sea Freight', 'Warehousing'], certifications: ['ISO9001', 'AEO'] },
    { id: '3', displayName: 'MetalWorks International', nodeType: 'supplier', industry: 'Manufacturing', region: 'Asia Pacific', country: 'CN', reputationScore: 76, status: 'verified', isPublic: true, capabilities: ['Steel', 'Aluminum', 'CNC Machining'], certifications: ['ISO9001', 'ISO14001'] },
    { id: '4', displayName: 'FinanceFirst Bank', nodeType: 'financial_institution', industry: 'Financial Services', region: 'North America', country: 'US', reputationScore: 95, status: 'active', isPublic: true, capabilities: ['Trade Finance', 'Factoring', 'Letters of Credit'], certifications: ['PCI DSS', 'SOX'] },
    { id: '5', displayName: 'CloudScale Ltd.', nodeType: 'supplier', industry: 'Technology', region: 'Europe', country: 'UK', reputationScore: 84, status: 'active', isPublic: true, capabilities: ['Cloud Migration', 'Kubernetes', 'Serverless'], certifications: ['ISO27001', 'AWS Partner'] },
    { id: '6', displayName: 'DataFlow Systems', nodeType: 'supplier', industry: 'Technology', region: 'North America', country: 'CA', reputationScore: 81, status: 'active', isPublic: true, capabilities: ['Data Engineering', 'Analytics', 'ML Ops'], certifications: ['SOC2', 'GDPR'] },
    { id: '7', displayName: 'OfficeMax Pro', nodeType: 'supplier', industry: 'Retail', region: 'North America', country: 'US', reputationScore: 79, status: 'verified', isPublic: true, capabilities: ['Office Supplies', 'Furniture', 'Print Services'], certifications: ['FSC', 'ISO9001'] },
    { id: '8', displayName: 'InsureAll Partners', nodeType: 'insurance_provider', industry: 'Insurance', region: 'Europe', country: 'FR', reputationScore: 89, status: 'active', isPublic: true, capabilities: ['Cargo Insurance', 'Liability', 'Cyber Insurance'], certifications: ['Solvency II', 'Lloyd\'s'] },
  ];

  const mockConnections = [
    { id: '1', sourceNode: 'TechCorp Inc.', targetNode: 'GlobalLogistics Ltd.', connectionType: 'logistics_partner', status: 'active', startedAt: '2026-01-15', terms: { paymentTerms: 'Net 30', exclusivity: false } },
    { id: '2', sourceNode: 'TechCorp Inc.', targetNode: 'MetalWorks International', connectionType: 'direct_trade', status: 'active', startedAt: '2026-02-20', terms: { paymentTerms: 'Net 45', volumeCommitments: [{ minQty: 100, maxQty: 1000, unitPrice: 50 }] } },
    { id: '3', sourceNode: 'TechCorp Inc.', targetNode: 'FinanceFirst Bank', connectionType: 'financial_partner', status: 'active', startedAt: '2026-03-10', terms: { paymentTerms: 'Net 30', pricingModel: 'dynamic_discounting' } },
    { id: '4', sourceNode: 'TechCorp Inc.', targetNode: 'CloudScale Ltd.', connectionType: 'preferred_supplier', status: 'active', startedAt: '2026-04-05', terms: { paymentTerms: 'Net 30', serviceLevels: [{ metric: 'uptime', target: '99.9%', penalty: '5%' }] } },
    { id: '5', sourceNode: 'TechCorp Inc.', targetNode: 'DataFlow Systems', connectionType: 'strategic_partner', status: 'pending', startedAt: null, terms: { paymentTerms: 'Net 30' } },
  ];

  const mockGroupBuys = [
    { id: '1', title: 'Bulk Steel Procurement Q1 2027', category: 'Raw Materials', status: 'open', targetQuantity: 5000, quantityUnit: 'tons', estimatedUnitPrice: 850, currency: 'USD', deadline: '2026-12-15', participants: 4, committedQuantity: 3200, organizer: 'TechCorp Inc.' },
    { id: '2', title: 'Cloud Infrastructure Group Buy', category: 'Technology', status: 'committed', targetQuantity: 10000, quantityUnit: 'vCPU-hours', estimatedUnitPrice: 0.05, currency: 'USD', deadline: '2026-11-30', participants: 6, committedQuantity: 12000, organizer: 'TechCorp Inc.', supplier: 'CloudScale Ltd.', finalUnitPrice: 0.042 },
    { id: '3', title: 'Office Supplies Annual Contract', category: 'Office', status: 'forming', targetQuantity: 100, quantityUnit: 'units', estimatedUnitPrice: 2500, currency: 'USD', deadline: '2027-01-31', participants: 2, committedQuantity: 50, organizer: 'TechCorp Inc.' },
    { id: '4', title: 'Logistics Services Consortium', category: 'Logistics', status: 'delivered', targetQuantity: 200, quantityUnit: 'shipments', estimatedUnitPrice: 1500, currency: 'USD', deadline: '2026-10-15', participants: 3, committedQuantity: 200, organizer: 'TechCorp Inc.', supplier: 'GlobalLogistics Ltd.', finalUnitPrice: 1350 },
  ];

  const mockDiscoveryRequests = [
    { id: '1', title: 'Seeking AI/ML Model Training Partners', intent: 'sourcing', category: 'Technology', status: 'open', budgetMin: 100000, budgetMax: 500000, currency: 'USD', preferredRegion: 'North America', matchesCount: 12, responsesCount: 5, createdAt: '2026-11-20' },
    { id: '2', title: 'Looking for Sustainable Packaging Suppliers', intent: 'sourcing', category: 'Manufacturing', status: 'matched', budgetMin: 50000, budgetMax: 200000, currency: 'USD', preferredRegion: 'Europe', matchesCount: 8, responsesCount: 3, createdAt: '2026-11-15' },
    { id: '3', title: 'Strategic Partnership for Market Expansion', intent: 'partnership', category: 'Business Development', status: 'in_progress', budgetMin: 1000000, budgetMax: 5000000, currency: 'USD', preferredRegion: 'Asia Pacific', matchesCount: 5, responsesCount: 2, createdAt: '2026-11-10' },
  ];

  const mockInvitations = [
    { id: '1', fromNode: 'GlobalLogistics Ltd.', invitationType: 'connection', subject: 'Logistics Partnership Proposal', status: 'pending', expiresAt: '2026-12-15', createdAt: '2026-11-22' },
    { id: '2', fromNode: 'InsureAll Partners', invitationType: 'group_buying', subject: 'Group Buy: Cargo Insurance', status: 'pending', expiresAt: '2026-12-01', createdAt: '2026-11-20' },
    { id: '3', fromNode: 'FinanceFirst Bank', invitationType: 'connection', subject: 'Trade Finance Facility Offer', status: 'accepted', expiresAt: '2026-11-25', createdAt: '2026-11-18' },
  ];

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      active: 'default',
      verified: 'default',
      pending_verification: 'secondary',
      open: 'default',
      committed: 'secondary',
      ordered: 'secondary',
      delivered: 'default',
      completed: 'default',
      cancelled: 'destructive',
      forming: 'outline',
      pending: 'outline',
      matched: 'secondary',
      in_progress: 'secondary',
      closed: 'destructive',
      accepted: 'default',
      declined: 'destructive',
      expired: 'destructive',
    };
    return variants[status] || 'outline';
  };

  const getNodeTypeIcon = (type: string) => {
    const icons: Record<string, React.ReactNode> = {
      buyer: <Building2 className="w-4 h-4" />,
      supplier: <Factory className="w-4 h-4" />,
      logistics_provider: <Truck className="w-4 h-4" />,
      financial_institution: <Landmark className="w-4 h-4" />,
      insurance_provider: <Shield className="w-4 h-4" />,
      regulatory_body: <Gavel className="w-4 h-4" />,
      certification_body: <Award className="w-4 h-4" />,
      marketplace: <Store className="w-4 h-4" />,
      consortium: <Users className="w-4 h-4" />,
      platform: <Globe className="w-4 h-4" />,
    };
    return icons[type] || <Building className="w-4 h-4" />;
  };

  const getConnectionTypeIcon = (type: string) => {
    const icons: Record<string, React.ReactNode> = {
      direct_trade: <Handshake className="w-4 h-4" />,
      group_buying: <Users className="w-4 h-4" />,
      consortium: <Building className="w-4 h-4" />,
      preferred_supplier: <Star className="w-4 h-4" />,
      strategic_partner: <Zap className="w-4 h-4" />,
      logistics_partner: <Truck className="w-4 h-4" />,
      financial_partner: <CreditCard className="w-4 h-4" />,
      data_sharing: <Database className="w-4 h-4" />,
      referral: <Share2 className="w-4 h-4" />,
    };
    return icons[type] || <Handshake className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Business Network</h1>
          <p className="text-muted-foreground mt-1">
            Connect, collaborate, and transact with verified business partners globally
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><UserPlus className="w-4 h-4 mr-2" />Invite Partner</Button>
          <Button variant="outline" size="sm"><Target className="w-4 h-4 mr-2" />Create Group Buy</Button>
          <Button variant="outline" size="sm"><Search className="w-4 h-4 mr-2" />Discovery Request</Button>
          <Button><Plus className="w-4 h-4 mr-2" />New Connection</Button>
        </div>
      </div>

      {/* Network Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Connections</CardTitle>
            <Network className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockNetworkStats.totalConnections}</div>
            <p className="text-xs text-muted-foreground">{mockNetworkStats.activeConnections} active • {mockNetworkStats.pendingConnections} pending</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Group Buys</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockNetworkStats.groupBuysOrganized + mockNetworkStats.groupBuysParticipated}</div>
            <p className="text-xs text-muted-foreground">{mockNetworkStats.groupBuysOrganized} organized • {mockNetworkStats.groupBuysParticipated} participated</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Procurement Volume</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(mockNetworkStats.totalProcurementVolume / 1000000).toFixed(1)}M</div>
            <p className="text-xs text-muted-foreground">Sales: ${(mockNetworkStats.totalSalesVolume / 1000000).toFixed(1)}M</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Reputation</CardTitle>
            <Star className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockNetworkStats.reputationScore}</div>
            <p className="text-xs text-muted-foreground">{mockNetworkStats.avgRating}/5.0 • {mockNetworkStats.reviewCount} reviews</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Network Reach</CardTitle>
            <Globe className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockNetworkStats.networkReach}</div>
            <p className="text-xs text-muted-foreground">2nd degree connections</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-8">
          <TabsTrigger value="dashboard"><BarChart className="w-4 h-4 mr-2" />Dashboard</TabsTrigger>
          <TabsTrigger value="discover"><Search className="w-4 h-4 mr-2" />Discover</TabsTrigger>
          <TabsTrigger value="connections"><Handshake className="w-4 h-4 mr-2" />Connections</TabsTrigger>
          <TabsTrigger value="group-buying"><Package className="w-4 h-4 mr-2" />Group Buying</TabsTrigger>
          <TabsTrigger value="discovery"><Target className="w-4 h-4 mr-2" />Discovery</TabsTrigger>
          <TabsTrigger value="invitations"><Mail className="w-4 h-4 mr-2" />Invitations</TabsTrigger>
          <TabsTrigger value="reviews"><Star className="w-4 h-4 mr-2" />Reviews</TabsTrigger>
          <TabsTrigger value="analytics"><BarChart className="w-4 h-4 mr-2" />Analytics</TabsTrigger>
        </TabsList>

        {/* Dashboard Tab */}
        <TabsContent value="dashboard" className="space-y-4 mt-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Recent Connections */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Recent Connections
                  <Button variant="ghost" size="sm"><ChevronRight className="w-4 h-4" /></Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockConnections.slice(0, 3).map((conn) => (
                    <div key={conn.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                          {getConnectionTypeIcon(conn.connectionType)}
                        </div>
                        <div>
                          <p className="font-medium text-sm">{conn.targetNode}</p>
                          <p className="text-xs text-muted-foreground">{conn.connectionType.replace('_', ' ')}</p>
                        </div>
                      </div>
                      <Badge variant={getStatusBadge(conn.status)} className="text-xs">{conn.status}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Active Group Buys */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Active Group Buys
                  <Button variant="ghost" size="sm"><ChevronRight className="w-4 h-4" /></Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockGroupBuys.filter(gb => gb.status !== 'completed' && gb.status !== 'cancelled').slice(0, 3).map((gb) => (
                    <div key={gb.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{gb.title}</p>
                        <p className="text-xs text-muted-foreground">{gb.participants} participants • {gb.committedQuantity}/{gb.targetQuantity} {gb.quantityUnit}</p>
                      </div>
                      <Badge variant={getStatusBadge(gb.status)} className="text-xs">{gb.status}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Pending Invitations */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Pending Invitations
                  <Button variant="ghost" size="sm"><ChevronRight className="w-4 h-4" /></Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockInvitations.filter(i => i.status === 'pending').slice(0, 3).map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{inv.fromNode}</p>
                        <p className="text-xs text-muted-foreground">{inv.subject}</p>
                      </div>
                      <Badge variant="outline" className="text-xs">Expires {format(new Date(inv.expiresAt), 'MMM d')}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Discovery Matches */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Discovery Matches
                  <Button variant="ghost" size="sm"><ChevronRight className="w-4 h-4" /></Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockDiscoveryRequests.slice(0, 3).map((dr) => (
                    <div key={dr.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{dr.title}</p>
                        <p className="text-xs text-muted-foreground">{dr.matchesCount} matches • {dr.responsesCount} responses</p>
                      </div>
                      <Badge variant={getStatusBadge(dr.status)} className="text-xs">{dr.status}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Network Growth */}
            <Card>
              <CardHeader>
                <CardTitle>Network Growth (30 Days)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {[
                    { metric: 'New Connections', value: '+12', trend: 'up' },
                    { metric: 'Group Buys Joined', value: '+3', trend: 'up' },
                    { metric: 'Discovery Requests', value: '+5', trend: 'up' },
                    { metric: 'Reviews Received', value: '+2', trend: 'up' },
                    { metric: 'Procurement Volume', value: '+$2.3M', trend: 'up' },
                    { metric: 'Reputation Score', value: '+1.2', trend: 'up' },
                  ].map((item) => (
                    <div key={item.metric} className="flex items-center justify-between">
                      <span className="text-sm">{item.metric}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-green-600">{item.value}</span>
                        <span className="text-xs text-green-600">{item.trend === 'up' ? '↑' : '↓'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Top Partners */}
            <Card>
              <CardHeader>
                <CardTitle>Top Partners by Volume</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {[
                    { name: 'MetalWorks International', volume: '$5.2M', type: 'supplier' },
                    { name: 'CloudScale Ltd.', volume: '$3.1M', type: 'supplier' },
                    { name: 'GlobalLogistics Ltd.', volume: '$2.8M', type: 'logistics' },
                    { name: 'FinanceFirst Bank', volume: '$1.5M', type: 'financial' },
                    { name: 'DataFlow Systems', volume: '$980K', type: 'supplier' },
                  ].map((partner, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                          {getNodeTypeIcon(partner.type)}
                        </div>
                        <span className="font-medium text-sm">{partner.name}</span>
                      </div>
                      <span className="font-bold">{partner.volume}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Discover Tab */}
        <TabsContent value="discover" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-4">
            <Input placeholder="Search partners..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-64" />
            <Select value={selectedNodeType} onValueChange={setSelectedNodeType} className="w-48">
              <SelectTrigger><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="buyer">Buyer</SelectItem>
                <SelectItem value="supplier">Supplier</SelectItem>
                <SelectItem value="logistics_provider">Logistics Provider</SelectItem>
                <SelectItem value="financial_institution">Financial Institution</SelectItem>
                <SelectItem value="insurance_provider">Insurance Provider</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedStatus} onValueChange={setSelectedStatus} className="w-48">
              <SelectTrigger><SelectValue placeholder="All Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="verified">Verified</SelectItem>
                <SelectItem value="pending_verification">Pending Verification</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {mockNodes
              .filter(n => {
                if (searchQuery && !n.displayName.toLowerCase().includes(searchQuery.toLowerCase()) && !n.industry.toLowerCase().includes(searchQuery.toLowerCase())) return false;
                if (selectedNodeType !== 'all' && n.nodeType !== selectedNodeType) return false;
                if (selectedStatus !== 'all' && n.status !== selectedStatus) return false;
                return true;
              })
              .map((node) => (
                <Card key={node.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          {getNodeTypeIcon(node.nodeType)}
                        </div>
                        <div>
                          <CardTitle className="text-lg">{node.displayName}</CardTitle>
                          <CardDescription>{node.industry} • {node.region}</CardDescription>
                        </div>
                      </div>
                      <Badge variant={getStatusBadge(node.status)}>{node.status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2 text-sm">
                      <MapPin className="w-4 h-4 text-muted-foreground" />
                      <span>{(node as any).city || node.region}, {node.country}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                      <span className="font-bold">{node.reputationScore}</span>
                      <span className="text-xs text-muted-foreground">/100</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {node.capabilities.slice(0, 3).map((cap) => (
                        <Badge key={cap} variant="outline" className="text-xs">{cap}</Badge>
                      ))}
                      {node.capabilities.length > 3 && <Badge variant="outline" className="text-xs">+{node.capabilities.length - 3} more</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {node.certifications.map((cert) => (
                        <Badge key={cert} variant="secondary" className="text-xs">{cert}</Badge>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" size="sm" className="flex-1"><Handshake className="w-4 h-4 mr-1" />Connect</Button>
                      <Button variant="ghost" size="sm" className="flex-1"><MessageSquare className="w-4 h-4 mr-1" />Message</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </TabsContent>

        {/* Connections Tab */}
        <TabsContent value="connections" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-4">
            <Input placeholder="Search connections..." className="w-64" />
            <Select value={selectedConnectionType} onValueChange={setSelectedConnectionType} className="w-56">
              <SelectTrigger><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="direct_trade">Direct Trade</SelectItem>
                <SelectItem value="group_buying">Group Buying</SelectItem>
                <SelectItem value="preferred_supplier">Preferred Supplier</SelectItem>
                <SelectItem value="strategic_partner">Strategic Partner</SelectItem>
                <SelectItem value="logistics_partner">Logistics Partner</SelectItem>
                <SelectItem value="financial_partner">Financial Partner</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Terms</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockConnections
                    .filter(c => selectedConnectionType === 'all' || c.connectionType === selectedConnectionType)
                    .map((conn) => (
                      <TableRow key={conn.id}>
                        <TableCell className="font-medium">{conn.targetNode}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getConnectionTypeIcon(conn.connectionType)}
                            <Badge variant="outline">{conn.connectionType.replace('_', ' ')}</Badge>
                          </div>
                        </TableCell>
                        <TableCell><Badge variant={getStatusBadge(conn.status)}>{conn.status}</Badge></TableCell>
                        <TableCell>{conn.startedAt || 'Pending'}</TableCell>
                        <TableCell className="text-sm">
                          {conn.terms.paymentTerms}
                          {conn.terms.exclusivity && <span className="ml-2 text-xs text-amber-600">Exclusive</span>}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon"><MessageSquare className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon"><FileText className="w-4 h-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Group Buying Tab */}
        <TabsContent value="group-buying" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search group buys..." className="w-64" />
            <Button><Package className="w-4 h-4 mr-2" />Create Group Buy</Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Committed</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Organizer</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockGroupBuys.map((gb) => (
                    <TableRow key={gb.id}>
                      <TableCell className="font-medium">{gb.title}</TableCell>
                      <TableCell><Badge variant="outline">{gb.category}</Badge></TableCell>
                      <TableCell><Badge variant={getStatusBadge(gb.status)}>{gb.status}</Badge></TableCell>
                      <TableCell>{gb.targetQuantity.toLocaleString()} {gb.quantityUnit}</TableCell>
                      <TableCell>
                        <div className="w-32">
                          <Progress value={(gb.committedQuantity / gb.targetQuantity) * 100} className="h-2" />
                          <span className="text-xs">{((gb.committedQuantity / gb.targetQuantity) * 100).toFixed(0)}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {gb.finalUnitPrice 
                          ? `${gb.currency} ${gb.finalUnitPrice}/${gb.quantityUnit}` 
                          : `${gb.currency} ${gb.estimatedUnitPrice}/${gb.quantityUnit} (est.)`}
                      </TableCell>
                      <TableCell>{gb.deadline}</TableCell>
                      <TableCell>{gb.organizer}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                          {gb.status === 'open' && <Button variant="ghost" size="icon" className="text-green-500"><UserPlus className="w-4 h-4" /></Button>}
                          {gb.status === 'committed' && gb.supplier && <Badge variant="secondary">Awarded: {gb.supplier}</Badge>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Discovery Tab */}
        <TabsContent value="discovery" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search discovery requests..." className="w-64" />
            <Button><Target className="w-4 h-4 mr-2" />Create Request</Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Intent</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Budget</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Matches</TableHead>
                    <TableHead>Responses</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockDiscoveryRequests.map((dr) => (
                    <TableRow key={dr.id}>
                      <TableCell className="font-medium">{dr.title}</TableCell>
                      <TableCell><Badge variant="outline">{dr.intent}</Badge></TableCell>
                      <TableCell>{dr.category}</TableCell>
                      <TableCell>
                        {dr.budgetMin && dr.budgetMax 
                          ? `${dr.currency} ${dr.budgetMin.toLocaleString()} - ${dr.budgetMax.toLocaleString()}`
                          : dr.budgetMax 
                            ? `Up to ${dr.currency} ${dr.budgetMax.toLocaleString()}`
                            : 'Not specified'}
                      </TableCell>
                      <TableCell>{dr.preferredRegion}</TableCell>
                      <TableCell><Badge variant={getStatusBadge(dr.status)}>{dr.status}</Badge></TableCell>
                      <TableCell>{dr.matchesCount}</TableCell>
                      <TableCell>{dr.responsesCount}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                        {dr.status === 'open' && <Button variant="ghost" size="icon"><MessageSquare className="w-4 h-4" /></Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Invitations Tab */}
        <TabsContent value="invitations" className="space-y-4 mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>From</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockInvitations.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-medium">{inv.fromNode}</TableCell>
                      <TableCell><Badge variant="outline">{inv.invitationType.replace('_', ' ')}</Badge></TableCell>
                      <TableCell>{inv.subject}</TableCell>
                      <TableCell><Badge variant={getStatusBadge(inv.status)}>{inv.status}</Badge></TableCell>
                      <TableCell>{format(new Date(inv.expiresAt), 'MMM d, yyyy')}</TableCell>
                      <TableCell>{format(new Date(inv.createdAt), 'MMM d, yyyy')}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {inv.status === 'pending' && (
                            <>
                              <Button variant="ghost" size="icon" className="text-green-500"><CheckCircle className="w-4 h-4" /></Button>
                              <Button variant="ghost" size="icon" className="text-red-500"><XCircle className="w-4 h-4" /></Button>
                            </>
                          )}
                          <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Reviews Tab */}
        <TabsContent value="reviews" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Received Reviews</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { reviewer: 'GlobalLogistics Ltd.', rating: 4.8, title: 'Excellent Partnership', comment: 'Smooth operations, clear communication, timely payments. Highly recommended.', date: '2026-11-20', verified: true },
                  { reviewer: 'MetalWorks International', rating: 4.5, title: 'Reliable Buyer', comment: 'Consistent orders, fair negotiations, professional team.', date: '2026-11-15', verified: true },
                  { reviewer: 'CloudScale Ltd.', rating: 5.0, title: 'Outstanding Collaboration', comment: 'Best client we\'ve worked with. Clear requirements, quick decisions.', date: '2026-11-10', verified: true },
                ].map((review, i) => (
                  <div key={i} className="p-4 border rounded-lg">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <Building2 className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="font-bold">{review.reviewer}</p>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center">
                              {[1,2,3,4,5].map(star => (
                                <Star key={star} className={`w-4 h-4 ${star <= Math.floor(review.rating) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
                              ))}
                            </div>
                            <span className="font-bold">{review.rating}/5.0</span>
                            {review.verified && <Badge variant="secondary" className="text-xs">Verified</Badge>}
                          </div>
                        </div>
                      </div>
                      <span className="text-sm text-muted-foreground">{review.date}</span>
                    </div>
                    <p className="font-medium mt-2">{review.title}</p>
                    <p className="text-muted-foreground mt-1">{review.comment}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4 mt-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Connection Growth</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">+12 this month</div>
                <p className="text-xs text-muted-foreground">47 total connections</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Group Buy Savings</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">$487K saved</div>
                <p className="text-xs text-muted-foreground">18% avg discount</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Discovery Success</CardTitle>
                <Target className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">73% match rate</div>
                <p className="text-xs text-muted-foreground">25 matches from 34 requests</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">4.2 hours</div>
                <p className="text-xs text-muted-foreground">Connection invitations</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Connections by Type</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { type: 'Direct Trade', count: 18, volume: '$8.2M' },
                    { type: 'Preferred Supplier', count: 12, volume: '$5.1M' },
                    { type: 'Logistics Partner', count: 6, volume: '$2.3M' },
                    { type: 'Financial Partner', count: 4, volume: '$1.8M' },
                    { type: 'Strategic Partner', count: 3, volume: '$3.5M' },
                    { type: 'Group Buying', count: 4, volume: '$1.2M' },
                  ].map((item) => (
                    <div key={item.type} className="flex items-center justify-between">
                      <span className="font-medium">{item.type}</span>
                      <div className="text-right">
                        <div className="font-bold">{item.count} connections</div>
                        <div className="text-xs text-muted-foreground">{item.volume} volume</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Partner Geography</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { region: 'North America', partners: 18, volume: '$12.4M' },
                    { region: 'Europe', partners: 12, volume: '$6.8M' },
                    { region: 'Asia Pacific', partners: 9, volume: '$4.2M' },
                    { region: 'Latin America', partners: 4, volume: '$1.1M' },
                    { region: 'Middle East', partners: 3, volume: '$890K' },
                    { region: 'Africa', partners: 1, volume: '$230K' },
                  ].map((item) => (
                    <div key={item.region} className="flex items-center justify-between">
                      <span className="font-medium">{item.region}</span>
                      <div className="text-right">
                        <div className="font-bold">{item.partners} partners</div>
                        <div className="text-xs text-muted-foreground">{item.volume} volume</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Add missing imports
import { TrendingUp, Share2, Database } from '@/components/icons/lucide-fallback';

export default BusinessNetworkPage;