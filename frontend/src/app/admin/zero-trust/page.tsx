'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Shield, Monitor, Globe, Key, User, AlertTriangle,
  RefreshCw, Eye, Edit, Trash2, Download, CheckCircle,
  XCircle, Clock, Zap, Lock, Unlock, FileText,
  BarChart, Network, Fingerprint, HardDrive,
  Wifi, Cpu, Database, Server, ShieldCheck,
  TrendingUp, Building2, Users
} from 'lucide-react';

const API_BASE = '/private/zero-trust';

interface Device {
  id: string;
  deviceId: string;
  name: string;
  type: 'laptop' | 'mobile' | 'tablet' | 'server' | 'iot' | 'other';
  platform: string;
  platformVersion: string;
  hardwareFingerprint: string;
  enrolledAt: string;
  lastSeenAt: string;
  trustScore: number;
  trustLevel: 'high' | 'medium' | 'low' | 'critical';
  status: 'enrolled' | 'active' | 'quarantined' | 'blocked' | 'retired';
  complianceChecks: {
    managed: boolean;
    encrypted: boolean;
    endpointProtection: boolean;
    compliance: boolean;
    certificates: boolean;
    firewall: boolean;
    autoUpdates: boolean;
  };
  riskFactors: string[];
  assignedUserId: string;
  assignedUserName: string;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
}

interface NetworkPolicy {
  id: string;
  name: string;
  description: string;
  zone: 'public' | 'dmz' | 'internal' | 'restricted' | 'critical';
  priority: number;
  action: 'allow' | 'deny' | 'challenge' | 'quarantine' | 'log' | 'alert';
  sourceIpRanges: string[];
  destinationIpRanges: string[];
  protocols: string[];
  ports: string[];
  enabled: boolean;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
}

interface AccessPolicy {
  id: string;
  name: string;
  description: string;
  subjectAttributes: Record<string, string[]>;
  resourceAttributes: Record<string, string[]>;
  actionAttributes: Record<string, string[]>;
  conditions: Array<{ attribute: string; operator: string; value: string }>;
  obligations: string[];
  priority: number;
  effect: 'permit' | 'deny';
  enabled: boolean;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthSession {
  id: string;
  userId: string;
  userName: string;
  deviceId: string;
  deviceName: string;
  ipAddress: string;
  location: string;
  riskScore: number;
  mfaMethod: 'none' | 'totp' | 'sms' | 'email' | 'push' | 'hardware_key' | 'biometric';
  status: 'active' | 'expired' | 'revoked' | 'suspicious';
  organizationId: string;
  organizationName: string;
  createdAt: string;
  expiresAt: string;
  lastActivityAt: string;
}

interface ThreatDetection {
  id: string;
  ruleId: string;
  ruleName: string;
  mitreTactic: string;
  mitreTechnique: string;
  threatLevel: 'info' | 'low' | 'medium' | 'high' | 'critical';
  detectionType: 'behavioral' | 'anomaly' | 'signature';
  sourceIp: string;
  destinationIp: string;
  userId?: string;
  deviceId?: string;
  organizationId: string;
  organizationName: string;
  description: string;
  evidence: Record<string, unknown>;
  status: 'new' | 'investigating' | 'acknowledged' | 'resolved' | 'false_positive';
  assignedTo?: string;
  detectedAt: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
}

interface DataClassification {
  id: string;
  name: string;
  description: string;
  level: 'public' | 'internal' | 'confidential' | 'restricted' | 'top_secret';
  handlingRequirements: string[];
  retentionPeriod: string;
  accessRequirements: string[];
  encryptionRequired: boolean;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
}

interface DLPIncident {
  id: string;
  classificationId: string;
  classificationName: string;
  ruleId: string;
  ruleName: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  source: string;
  destination: string;
  matchedContent: string;
  actionTaken: 'blocked' | 'quarantined' | 'logged' | 'alerted' | 'encrypted';
  status: 'new' | 'investigating' | 'resolved' | 'false_positive';
  organizationId: string;
  organizationName: string;
  assignedTo?: string;
  detectedAt: string;
  resolvedAt?: string;
}

interface SecurityPosture {
  id: string;
  category: 'identity' | 'device' | 'network' | 'application' | 'data' | 'infrastructure' | 'operations' | 'governance';
  score: number;
  maxScore: number;
  findings: Array<{ id: string; title: string; severity: string; description: string; remediation: string }>;
  recommendations: string[];
  industryBenchmark: number;
  organizationId: string;
  organizationName: string;
  assessedAt: string;
}

interface MaturityAssessment {
  id: string;
  organizationId: string;
  organizationName: string;
  level: 1 | 2 | 3 | 4 | 5;
  levelName: 'initial' | 'developing' | 'defined' | 'managed' | 'optimizing';
  scores: Record<string, number>;
  gaps: Array<{ category: string; description: string; priority: string }>;
  roadmap: Array<{ phase: string; actions: string[]; timeline: string; investment: number }>;
  investmentTracking: { planned: number; actual: number; currency: string };
  assessedAt: string;
}

const DEVICE_TYPES = ['laptop', 'mobile', 'tablet', 'server', 'iot', 'other'];
const DEVICE_STATUSES = ['enrolled', 'active', 'quarantined', 'blocked', 'retired'];
const TRUST_LEVELS = ['high', 'medium', 'low', 'critical'];
const ZONES = ['public', 'dmz', 'internal', 'restricted', 'critical'];
const POLICY_ACTIONS = ['allow', 'deny', 'challenge', 'quarantine', 'log', 'alert'];
const ACCESS_EFFECTS = ['permit', 'deny'];
const MFA_METHODS = ['none', 'totp', 'sms', 'email', 'push', 'hardware_key', 'biometric'];
const SESSION_STATUSES = ['active', 'expired', 'revoked', 'suspicious'];
const THREAT_LEVELS = ['info', 'low', 'medium', 'high', 'critical'];
const DETECTION_TYPES = ['behavioral', 'anomaly', 'signature'];
const THREAT_STATUSES = ['new', 'investigating', 'acknowledged', 'resolved', 'false_positive'];
const CLASSIFICATION_LEVELS = ['public', 'internal', 'confidential', 'restricted', 'top_secret'];
const DLP_ACTIONS = ['blocked', 'quarantined', 'logged', 'alerted', 'encrypted'];
const DLP_STATUSES = ['new', 'investigating', 'resolved', 'false_positive'];
const POSTURE_CATEGORIES = ['identity', 'device', 'network', 'application', 'data', 'infrastructure', 'operations', 'governance'];
const MATURITY_LEVELS = [
  { value: 1, name: 'Initial' },
  { value: 2, name: 'Developing' },
  { value: 3, name: 'Defined' },
  { value: 4, name: 'Managed' },
  { value: 5, name: 'Optimizing' },
];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy HH:mm');
}

function StatusBadge({ status, type }: { status: string; type: 'device' | 'policy' | 'session' | 'threat' | 'dlp' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    enrolled: { bg: 'bg-blue-100 text-blue-700', text: 'Enrolled', icon: <CheckCircle className="w-3 h-3" /> },
    active: { bg: 'bg-green-100 text-green-700', text: 'Active', icon: <CheckCircle className="w-3 h-3" /> },
    quarantined: { bg: 'bg-yellow-100 text-yellow-700', text: 'Quarantined', icon: <AlertTriangle className="w-3 h-3" /> },
    blocked: { bg: 'bg-red-100 text-red-700', text: 'Blocked', icon: <XCircle className="w-3 h-3" /> },
    retired: { bg: 'bg-gray-100 text-gray-500', text: 'Retired', icon: <Lock className="w-3 h-3" /> },
    high: { bg: 'bg-green-100 text-green-700', text: 'High', icon: <ShieldCheck className="w-3 h-3" /> },
    medium: { bg: 'bg-yellow-100 text-yellow-700', text: 'Medium', icon: <AlertTriangle className="w-3 h-3" /> },
    low: { bg: 'bg-orange-100 text-orange-700', text: 'Low', icon: <AlertTriangle className="w-3 h-3" /> },
    critical: { bg: 'bg-red-100 text-red-700', text: 'Critical', icon: <XCircle className="w-3 h-3" /> },
    new: { bg: 'bg-red-100 text-red-700', text: 'New', icon: <AlertTriangle className="w-3 h-3" /> },
    investigating: { bg: 'bg-blue-100 text-blue-700', text: 'Investigating', icon: <Clock className="w-3 h-3" /> },
    acknowledged: { bg: 'bg-yellow-100 text-yellow-700', text: 'Acknowledged', icon: <Clock className="w-3 h-3" /> },
    resolved: { bg: 'bg-green-100 text-green-700', text: 'Resolved', icon: <CheckCircle className="w-3 h-3" /> },
    false_positive: { bg: 'bg-gray-100 text-gray-500', text: 'False Positive', icon: <XCircle className="w-3 h-3" /> },
    expired: { bg: 'bg-gray-100 text-gray-500', text: 'Expired', icon: <Clock className="w-3 h-3" /> },
    revoked: { bg: 'bg-red-100 text-red-700', text: 'Revoked', icon: <XCircle className="w-3 h-3" /> },
    suspicious: { bg: 'bg-orange-100 text-orange-700', text: 'Suspicious', icon: <AlertTriangle className="w-3 h-3" /> },
    logged: { bg: 'bg-blue-100 text-blue-700', text: 'Logged', icon: <FileText className="w-3 h-3" /> },
    alerted: { bg: 'bg-yellow-100 text-yellow-700', text: 'Alerted', icon: <AlertTriangle className="w-3 h-3" /> },
    encrypted: { bg: 'bg-green-100 text-green-700', text: 'Encrypted', icon: <Lock className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function AdminZeroTrustPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [devices, setDevices] = useState<Device[]>([]);
  const [networkPolicies, setNetworkPolicies] = useState<NetworkPolicy[]>([]);
  const [accessPolicies, setAccessPolicies] = useState<AccessPolicy[]>([]);
  const [authSessions, setAuthSessions] = useState<AuthSession[]>([]);
  const [threats, setThreats] = useState<ThreatDetection[]>([]);
  const [classifications, setClassifications] = useState<DataClassification[]>([]);
  const [dlpIncidents, setDlpIncidents] = useState<DLPIncident[]>([]);
  const [posture, setPosture] = useState<SecurityPosture[]>([]);
  const [maturity, setMaturity] = useState<MaturityAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');

  const fetchDevices = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/devices?${params}`);
      setDevices(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch devices');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchNetworkPolicies = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/network-policies?${params}`);
      setNetworkPolicies(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch network policies');
    }
  }, [searchQuery, orgFilter]);

  const fetchAccessPolicies = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/access-policies?${params}`);
      setAccessPolicies(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch access policies');
    }
  }, [searchQuery, orgFilter]);

  const fetchAuthSessions = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/auth/sessions?${params}`);
      setAuthSessions(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch auth sessions');
    }
  }, [searchQuery, orgFilter]);

  const fetchThreats = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/threats?${params}`);
      setThreats(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch threats');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchClassifications = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/data-classifications?${params}`);
      setClassifications(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch classifications');
    }
  }, [searchQuery, orgFilter]);

  const fetchDLPIncidents = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/dlp/incidents?${params}`);
      setDlpIncidents(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch DLP incidents');
    }
  }, [searchQuery, orgFilter]);

  const fetchPosture = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (orgFilter) params.append('organizationId', orgFilter);
      const response = await api.get(`${API_BASE}/posture/assess?${params}`);
      setPosture(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch security posture');
    }
  }, [orgFilter]);

  const fetchMaturity = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/maturity?${params}`);
      setMaturity(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch maturity assessments');
    }
  }, [orgFilter]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchDevices(),
        fetchNetworkPolicies(),
        fetchAccessPolicies(),
        fetchAuthSessions(),
        fetchThreats(),
        fetchClassifications(),
        fetchDLPIncidents(),
        fetchPosture(),
        fetchMaturity(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchDevices, fetchNetworkPolicies, fetchAccessPolicies, fetchAuthSessions, fetchThreats, fetchClassifications, fetchDLPIncidents, fetchPosture, fetchMaturity]);

  const deviceColumns: ColumnDef<Device>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Device ID', accessorKey: 'deviceId' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type')}</Badge> },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Platform', accessorKey: 'platform', cell: ({ row }) => `${row.getValue('platform')} ${row.getValue('platformVersion')}` },
    { header: 'User', accessorKey: 'assignedUserName' },
    { header: 'Trust Score', accessorKey: 'trustScore', cell: ({ row }) => {
      const score = row.getValue('trustScore');
      const color = score >= 80 ? 'text-green-600' : score >= 60 ? 'text-yellow-600' : score >= 40 ? 'text-orange-600' : 'text-red-600';
      return <span className={color}><strong>{score}</strong>/100</span>;
    }},
    { header: 'Trust Level', accessorKey: 'trustLevel', cell: ({ row }) => <StatusBadge status={row.getValue('trustLevel')} type="device" /> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="device" /> },
    { header: 'Compliance', accessorKey: 'compliance', cell: ({ row }) => {
      const checks = row.getValue('complianceChecks');
      const passed = Object.values(checks).filter(Boolean).length;
      const total = Object.keys(checks).length;
      return <span className="text-sm">{passed}/{total}</span>;
    }},
    { header: 'Last Seen', accessorKey: 'lastSeenAt', cell: ({ row }) => formatDate(row.getValue('lastSeenAt')) },
  ];

  const networkPolicyColumns: ColumnDef<NetworkPolicy>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Zone', accessorKey: 'zone', cell: ({ row }) => <Badge variant="outline">{row.getValue('zone')}</Badge> },
    { header: 'Priority', accessorKey: 'priority' },
    { header: 'Action', accessorKey: 'action', cell: ({ row }) => <Badge variant="outline">{row.getValue('action')}</Badge> },
    { header: 'Source IPs', accessorKey: 'sourceIpRanges', cell: ({ row }) => row.getValue('sourceIpRanges')?.join(', ') || 'Any' },
    { header: 'Dest IPs', accessorKey: 'destinationIpRanges', cell: ({ row }) => row.getValue('destinationIpRanges')?.join(', ') || 'Any' },
    { header: 'Protocols', accessorKey: 'protocols', cell: ({ row }) => row.getValue('protocols')?.join(', ') || 'Any' },
    { header: 'Ports', accessorKey: 'ports', cell: ({ row }) => row.getValue('ports')?.join(', ') || 'Any' },
    { header: 'Enabled', accessorKey: 'enabled', cell: ({ row }) => row.getValue('enabled') ? <CheckCircle className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
  ];

  const accessPolicyColumns: ColumnDef<AccessPolicy>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Effect', accessorKey: 'effect', cell: ({ row }) => <Badge variant={row.getValue('effect') === 'permit' ? 'success' : 'destructive'}>{row.getValue('effect')}</Badge> },
    { header: 'Priority', accessorKey: 'priority' },
    { header: 'Subject Attrs', accessorKey: 'subjectAttributes', cell: ({ row }) => Object.keys(row.getValue('subjectAttributes') || {}).join(', ') || '-' },
    { header: 'Resource Attrs', accessorKey: 'resourceAttributes', cell: ({ row }) => Object.keys(row.getValue('resourceAttributes') || {}).join(', ') || '-' },
    { header: 'Action Attrs', accessorKey: 'actionAttributes', cell: ({ row }) => Object.keys(row.getValue('actionAttributes') || {}).join(', ') || '-' },
    { header: 'Conditions', accessorKey: 'conditions', cell: ({ row }) => row.getValue('conditions')?.length || 0 },
    { header: 'Enabled', accessorKey: 'enabled', cell: ({ row }) => row.getValue('enabled') ? <CheckCircle className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
  ];

  const authSessionColumns: ColumnDef<AuthSession>[] = [
    { header: 'User', accessorKey: 'userName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Device', accessorKey: 'deviceName' },
    { header: 'IP', accessorKey: 'ipAddress' },
    { header: 'Location', accessorKey: 'location' },
    { header: 'Risk Score', accessorKey: 'riskScore', cell: ({ row }) => {
      const score = row.getValue('riskScore');
      const color = score >= 70 ? 'text-red-600' : score >= 40 ? 'text-yellow-600' : 'text-green-600';
      return <span className={color}><strong>{score}</strong></span>;
    }},
    { header: 'MFA', accessorKey: 'mfaMethod', cell: ({ row }) => <Badge variant="outline">{row.getValue('mfaMethod').replace('_', ' ')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="session" /> },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Expires', accessorKey: 'expiresAt', cell: ({ row }) => formatDate(row.getValue('expiresAt')) },
    { header: 'Last Activity', accessorKey: 'lastActivityAt', cell: ({ row }) => formatDate(row.getValue('lastActivityAt')) },
  ];

  const threatColumns: ColumnDef<ThreatDetection>[] = [
    { header: 'Rule', accessorKey: 'ruleName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'MITRE', accessorKey: 'mitre', cell: ({ row }) => `${row.getValue('mitreTactic')}: ${row.getValue('mitreTechnique')}` },
    { header: 'Level', accessorKey: 'threatLevel', cell: ({ row }) => <StatusBadge status={row.getValue('threatLevel')} type="threat" /> },
    { header: 'Type', accessorKey: 'detectionType', cell: ({ row }) => <Badge variant="outline">{row.getValue('detectionType')}</Badge> },
    { header: 'Source IP', accessorKey: 'sourceIp' },
    { header: 'Dest IP', accessorKey: 'destinationIp' },
    { header: 'Description', accessorKey: 'description' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="threat" /> },
    { header: 'Detected', accessorKey: 'detectedAt', cell: ({ row }) => formatDate(row.getValue('detectedAt')) },
  ];

  const classificationColumns: ColumnDef<DataClassification>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Level', accessorKey: 'level', cell: ({ row }) => <Badge variant="outline">{row.getValue('level').replace('_', ' ')}</Badge> },
    { header: 'Description', accessorKey: 'description', cell: ({ row }) => row.getValue('description')?.substring(0, 60) + '...' },
    { header: 'Encryption', accessorKey: 'encryptionRequired', cell: ({ row }) => row.getValue('encryptionRequired') ? <ShieldCheck className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
    { header: 'Retention', accessorKey: 'retentionPeriod' },
    { header: 'Handling', accessorKey: 'handlingRequirements', cell: ({ row }) => row.getValue('handlingRequirements')?.join(', ') || '-' },
  ];

  const dlpColumns: ColumnDef<DLPIncident>[] = [
    { header: 'Classification', accessorKey: 'classificationName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Rule', accessorKey: 'ruleName' },
    { header: 'Severity', accessorKey: 'severity', cell: ({ row }) => <StatusBadge status={row.getValue('severity')} type="dlp" /> },
    { header: 'Source', accessorKey: 'source' },
    { header: 'Destination', accessorKey: 'destination' },
    { header: 'Matched', accessorKey: 'matchedContent', cell: ({ row }) => row.getValue('matchedContent')?.substring(0, 40) + '...' },
    { header: 'Action', accessorKey: 'actionTaken', cell: ({ row }) => <Badge variant="outline">{row.getValue('actionTaken')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="dlp" /> },
    { header: 'Detected', accessorKey: 'detectedAt', cell: ({ row }) => formatDate(row.getValue('detectedAt')) },
  ];

  const postureColumns: ColumnDef<SecurityPosture>[] = [
    { header: 'Category', accessorKey: 'category', cell: ({ row }) => row.getValue('category').charAt(0).toUpperCase() + row.getValue('category').slice(1) },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Score', accessorKey: 'score', cell: ({ row }) => {
      const score = row.getValue('score');
      const max = row.getValue('maxScore');
      const pct = Math.round((score / max) * 100);
      const color = pct >= 80 ? 'text-green-600' : pct >= 60 ? 'text-yellow-600' : pct >= 40 ? 'text-orange-600' : 'text-red-600';
      return <span className={color}><strong>{score}</strong>/{max} ({pct}%)</span>;
    }},
    { header: 'Benchmark', accessorKey: 'industryBenchmark', cell: ({ row }) => `${row.getValue('industryBenchmark')}%` },
    { header: 'Findings', accessorKey: 'findings', cell: ({ row }) => row.getValue('findings')?.length || 0 },
    { header: 'Recommendations', accessorKey: 'recommendations', cell: ({ row }) => row.getValue('recommendations')?.length || 0 },
    { header: 'Assessed', accessorKey: 'assessedAt', cell: ({ row }) => formatDate(row.getValue('assessedAt')) },
  ];

  const maturityColumns: ColumnDef<MaturityAssessment>[] = [
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Level', accessorKey: 'level', cell: ({ row }) => `Level ${row.getValue('level')}: ${row.getValue('levelName')}` },
    { header: 'Identity', accessorKey: 'scores.identity', cell: ({ row }) => `${row.getValue('scores.identity') || 0}%` },
    { header: 'Device', accessorKey: 'scores.device', cell: ({ row }) => `${row.getValue('scores.device') || 0}%` },
    { header: 'Network', accessorKey: 'scores.network', cell: ({ row }) => `${row.getValue('scores.network') || 0}%` },
    { header: 'Application', accessorKey: 'scores.application', cell: ({ row }) => `${row.getValue('scores.application') || 0}%` },
    { header: 'Data', accessorKey: 'scores.data', cell: ({ row }) => `${row.getValue('scores.data') || 0}%` },
    { header: 'Infrastructure', accessorKey: 'scores.infrastructure', cell: ({ row }) => `${row.getValue('scores.infrastructure') || 0}%` },
    { header: 'Operations', accessorKey: 'scores.operations', cell: ({ row }) => `${row.getValue('scores.operations') || 0}%` },
    { header: 'Governance', accessorKey: 'scores.governance', cell: ({ row }) => `${row.getValue('scores.governance') || 0}%` },
    { header: 'Investment', accessorKey: 'investmentTracking', cell: ({ row }) => {
      const inv = row.getValue('investmentTracking');
      return `${inv.currency} ${inv.actual.toLocaleString()} / ${inv.planned.toLocaleString()}`;
    }},
    { header: 'Assessed', accessorKey: 'assessedAt', cell: ({ row }) => formatDate(row.getValue('assessedAt')) },
  ];

  const getOverviewStats = () => {
    const totalDevices = devices.length;
    const activeDevices = devices.filter(d => d.status === 'active').length;
    const quarantinedDevices = devices.filter(d => d.status === 'quarantined').length;
    const blockedDevices = devices.filter(d => d.status === 'blocked').length;
    const avgTrustScore = devices.length > 0 ? Math.round(devices.reduce((a, b) => a + b.trustScore, 0) / devices.length) : 0;
    const activeThreats = threats.filter(t => t.status === 'new' || t.status === 'investigating' || t.status === 'acknowledged').length;
    const criticalThreats = threats.filter(t => t.threatLevel === 'critical' && (t.status === 'new' || t.status === 'investigating')).length;
    const activeSessions = authSessions.filter(s => s.status === 'active').length;
    const highRiskSessions = authSessions.filter(s => s.riskScore >= 70 && s.status === 'active').length;
    const dlpOpen = dlpIncidents.filter(i => i.status === 'new' || i.status === 'investigating').length;
    const orgsWithMaturity = maturity.length;
    const avgMaturityLevel = maturity.length > 0 ? (maturity.reduce((a, b) => a + b.level, 0) / maturity.length).toFixed(1) : '0';

    return {
      totalDevices,
      activeDevices,
      quarantinedDevices,
      blockedDevices,
      avgTrustScore,
      activeThreats,
      criticalThreats,
      activeSessions,
      highRiskSessions,
      dlpOpen,
      orgsWithMaturity,
      avgMaturityLevel,
    };
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Zero Trust Security (Admin)</h1>
          <p className="text-gray-600">Platform-wide device trust, network segmentation, adaptive access, and threat detection</p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {(() => {
            const stats = getOverviewStats();
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Devices</CardTitle>
                    <Monitor className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalDevices}</div>
                    <p className="text-xs text-muted-foreground">{stats.activeDevices} active, {stats.quarantinedDevices} quarantined, {stats.blockedDevices} blocked</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Avg Trust Score</CardTitle>
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.avgTrustScore}/100</div>
                    <p className="text-xs text-muted-foreground">Across all devices</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Active Threats</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">{stats.activeThreats}</div>
                    <p className="text-xs text-muted-foreground">{stats.criticalThreats} critical</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Active Sessions</CardTitle>
                    <Key className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.activeSessions}</div>
                    <p className="text-xs text-muted-foreground">{stats.highRiskSessions} high risk</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Open DLP Incidents</CardTitle>
                    <HardDrive className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.dlpOpen}</div>
                    <p className="text-xs text-muted-foreground">Requires investigation</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Avg Maturity</CardTitle>
                    <TrendingUp className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">Level {stats.avgMaturityLevel}</div>
                    <p className="text-xs text-muted-foreground">{stats.orgsWithMaturity} orgs assessed</p>
                  </CardContent>
                </Card>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Devices by Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {DEVICE_STATUSES.map(status => {
                    const count = devices.filter(d => d.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      enrolled: { bg: 'bg-blue-100 text-blue-700', text: 'Enrolled' },
                      active: { bg: 'bg-green-100 text-green-700', text: 'Active' },
                      quarantined: { bg: 'bg-yellow-100 text-yellow-700', text: 'Quarantined' },
                      blocked: { bg: 'bg-red-100 text-red-700', text: 'Blocked' },
                      retired: { bg: 'bg-gray-100 text-gray-500', text: 'Retired' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Devices by Trust Level</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {TRUST_LEVELS.map(level => {
                    const count = devices.filter(d => d.trustLevel === level).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      high: { bg: 'bg-green-100 text-green-700', text: 'High' },
                      medium: { bg: 'bg-yellow-100 text-yellow-700', text: 'Medium' },
                      low: { bg: 'bg-orange-100 text-orange-700', text: 'Low' },
                      critical: { bg: 'bg-red-100 text-red-700', text: 'Critical' },
                    };
                    const config = configs[level];
                    return (
                      <div key={level} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Threats by Severity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {['critical', 'high', 'medium', 'low', 'info'].map(severity => {
                    const count = threats.filter(t => t.threatLevel === severity).length;
                    const colors: Record<string, string> = { info: 'bg-blue-100 text-blue-700', low: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', high: 'bg-orange-100 text-orange-700', critical: 'bg-red-100 text-red-700' };
                    return (
                      <div key={severity} className="flex items-center justify-between">
                        <Badge className={`${colors[severity]} gap-1`} variant="outline">{severity}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Maturity Levels Distribution</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {MATURITY_LEVELS.map(ml => {
                    const count = maturity.filter(m => m.level === ml.value).length;
                    return (
                      <div key={ml.value} className="flex items-center justify-between">
                        <span>Level {ml.value}: {ml.name}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Security Posture (Latest Assessment)</CardTitle></CardHeader>
            <CardContent>
              <DataTable columns={postureColumns} data={posture.slice(0, 10)} />
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSearchQuery(''); setStatusFilter(''); setOrgFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-10">
          <TabsTrigger value="overview"><TrendingUp className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="devices"><Monitor className="w-4 h-4 mr-2" /> Devices</TabsTrigger>
          <TabsTrigger value="network_policies"><Network className="w-4 h-4 mr-2" /> Network Policies</TabsTrigger>
          <TabsTrigger value="access_policies"><Shield className="w-4 h-4 mr-2" /> Access Policies</TabsTrigger>
          <TabsTrigger value="auth_sessions"><Key className="w-4 h-4 mr-2" /> Auth Sessions</TabsTrigger>
          <TabsTrigger value="threats"><AlertTriangle className="w-4 h-4 mr-2" /> Threats</TabsTrigger>
          <TabsTrigger value="classifications"><FileText className="w-4 h-4 mr-2" /> Classifications</TabsTrigger>
          <TabsTrigger value="dlp"><HardDrive className="w-4 h-4 mr-2" /> DLP Incidents</TabsTrigger>
          <TabsTrigger value="posture"><BarChart className="w-4 h-4 mr-2" /> Posture</TabsTrigger>
          <TabsTrigger value="maturity"><ShieldCheck className="w-4 h-4 mr-2" /> Maturity</TabsTrigger>
        </TabsList>

        <TabsContent value="devices">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search devices..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {DEVICE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchDevices}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={deviceColumns} data={devices} />}
          </div>
        </TabsContent>

        <TabsContent value="network_policies">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search policies..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchNetworkPolicies}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={networkPolicyColumns} data={networkPolicies} />}
          </div>
        </TabsContent>

        <TabsContent value="access_policies">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search policies..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchAccessPolicies}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={accessPolicyColumns} data={accessPolicies} />}
          </div>
        </TabsContent>

        <TabsContent value="auth_sessions">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search sessions..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchAuthSessions}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={authSessionColumns} data={authSessions} />}
          </div>
        </TabsContent>

        <TabsContent value="threats">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search threats..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {THREAT_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchThreats}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={threatColumns} data={threats} />}
          </div>
        </TabsContent>

        <TabsContent value="classifications">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search classifications..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchClassifications}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={classificationColumns} data={classifications} />}
          </div>
        </TabsContent>

        <TabsContent value="dlp">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search DLP incidents..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchDLPIncidents}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={dlpColumns} data={dlpIncidents} />}
          </div>
        </TabsContent>

        <TabsContent value="posture">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchPosture}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={postureColumns} data={posture} />}
          </div>
        </TabsContent>

        <TabsContent value="maturity">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchMaturity}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={maturityColumns} data={maturity} />}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
