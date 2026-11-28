'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Shield, Monitor, Globe, Key, User, AlertTriangle,
  RefreshCw, Eye, Edit, Trash2, Download, CheckCircle,
  XCircle, Clock, Zap, Lock, Unlock, FileText,
  BarChart, Network, Fingerprint, HardDrive,
  Wifi, Cpu, Database, Server, ShieldCheck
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
  assessedAt: string;
}

interface MaturityAssessment {
  id: string;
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

export default function ZeroTrustPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('devices');
  const [devices, setDevices] = useState<Device[]>([]);
  const [networkPolicies, setNetworkPolicies] = useState<NetworkPolicy[]>([]);
  const [accessPolicies, setAccessPolicies] = useState<AccessPolicy[]>([]);
  const [authSessions, setAuthSessions] = useState<AuthSession[]>([]);
  const [threats, setThreats] = useState<ThreatDetection[]>([]);
  const [classifications, setClassifications] = useState<DataClassification[]>([]);
  const [dlpIncidents, setDlpIncidents] = useState<DLPIncident[]>([]);
  const [posture, setPosture] = useState<SecurityPosture[]>([]);
  const [maturity, setMaturity] = useState<MaturityAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<'device' | 'network_policy' | 'access_policy' | 'classification' | 'assess_posture'>('device');
  const [editingItem, setEditingItem] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);

  const fetchDevices = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/devices?${params}`);
      setDevices(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch devices');
    }
  }, [searchQuery, statusFilter]);

  const fetchNetworkPolicies = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/network-policies?${params}`);
      setNetworkPolicies(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch network policies');
    }
  }, [searchQuery]);

  const fetchAccessPolicies = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/access-policies?${params}`);
      setAccessPolicies(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch access policies');
    }
  }, [searchQuery]);

  const fetchAuthSessions = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/auth/sessions?${params}`);
      setAuthSessions(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch auth sessions');
    }
  }, [searchQuery]);

  const fetchThreats = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/threats?${params}`);
      setThreats(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch threats');
    }
  }, [searchQuery, statusFilter]);

  const fetchClassifications = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/data-classifications?${params}`);
      setClassifications(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch classifications');
    }
  }, [searchQuery]);

  const fetchDLPIncidents = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/dlp/incidents?${params}`);
      setDlpIncidents(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch DLP incidents');
    }
  }, [searchQuery]);

  const fetchPosture = useCallback(async () => {
    try {
      const response = await api.get(`${API_BASE}/posture/assess`);
      setPosture(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch security posture');
    }
  }, []);

  const fetchMaturity = useCallback(async () => {
    try {
      const response = await api.get(`${API_BASE}/maturity`);
      setMaturity(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch maturity assessment');
    }
  }, []);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let endpoint = '';
      let successMsg = '';
      if (modalType === 'device') {
        endpoint = editingItem ? `${API_BASE}/devices/${editingItem.id}` : `${API_BASE}/devices`;
        successMsg = editingItem ? 'Device updated' : 'Device enrolled';
      } else if (modalType === 'network_policy') {
        endpoint = editingItem ? `${API_BASE}/network-policies/${editingItem.id}` : `${API_BASE}/network-policies`;
        successMsg = editingItem ? 'Network policy updated' : 'Network policy created';
      } else if (modalType === 'access_policy') {
        endpoint = editingItem ? `${API_BASE}/access-policies/${editingItem.id}` : `${API_BASE}/access-policies`;
        successMsg = editingItem ? 'Access policy updated' : 'Access policy created';
      } else if (modalType === 'classification') {
        endpoint = editingItem ? `${API_BASE}/data-classifications/${editingItem.id}` : `${API_BASE}/data-classifications`;
        successMsg = editingItem ? 'Classification updated' : 'Classification created';
      } else if (modalType === 'assess_posture') {
        endpoint = `${API_BASE}/posture/assess`;
        successMsg = 'Security posture assessed';
        await api.post(endpoint, formData);
        toast.success(successMsg);
        fetchPosture();
        setShowModal(false);
        setFormData({});
        return;
      }

      if (editingItem) {
        await api.patch(endpoint, formData);
      } else {
        await api.post(endpoint, formData);
      }
      toast.success(successMsg);
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      if (modalType === 'device') fetchDevices();
      else if (modalType === 'network_policy') fetchNetworkPolicies();
      else if (modalType === 'access_policy') fetchAccessPolicies();
      else if (modalType === 'classification') fetchClassifications();
    } catch (error) {
      toast.error('Failed to save');
    }
  };

  const handleDeviceAction = async (device: Device, action: string) => {
    try {
      await api.post(`${API_BASE}/devices/${device.id}/${action}`);
      toast.success(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      fetchDevices();
    } catch (error) {
      toast.error(`Failed to ${action}`);
    }
  };

  const handleThreatAction = async (threat: ThreatDetection, action: string) => {
    try {
      await api.post(`${API_BASE}/threats/${threat.id}/${action}`);
      toast.success(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      fetchThreats();
    } catch (error) {
      toast.error(`Failed to ${action}`);
    }
  };

  const handleRunDriftDetection = async (modelId: string) => {
    try {
      await api.post(`${API_BASE}/drift/detect`, { modelId });
      toast.success('Drift detection started');
      fetchThreats();
    } catch (error) {
      toast.error('Failed to start drift detection');
    }
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setFormData({ ...item });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    try {
      let endpoint = '';
      if (modalType === 'device') endpoint = `${API_BASE}/devices/${id}`;
      else if (modalType === 'network_policy') endpoint = `${API_BASE}/network-policies/${id}`;
      else if (modalType === 'access_policy') endpoint = `${API_BASE}/access-policies/${id}`;
      else if (modalType === 'classification') endpoint = `${API_BASE}/data-classifications/${id}`;
      await api.delete(endpoint);
      toast.success('Deleted successfully');
      if (modalType === 'device') fetchDevices();
      else if (modalType === 'network_policy') fetchNetworkPolicies();
      else if (modalType === 'access_policy') fetchAccessPolicies();
      else if (modalType === 'classification') fetchClassifications();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const deviceColumns: ColumnDef<Device>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Device ID', accessorKey: 'deviceId' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type')}</Badge> },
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/zero-trust/devices/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'active' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleDeviceAction(row.original, 'assess-trust')}>Assess</Button>
            <Button variant="outline" size="sm" onClick={() => handleDeviceAction(row.original, 'quarantine')}>Quarantine</Button>
          </>
        )}
        {row.getValue('status') === 'quarantined' && (
          <Button variant="outline" size="sm" onClick={() => handleDeviceAction(row.original, 'block')}>Block</Button>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const networkPolicyColumns: ColumnDef<NetworkPolicy>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Zone', accessorKey: 'zone', cell: ({ row }) => <Badge variant="outline">{row.getValue('zone')}</Badge> },
    { header: 'Priority', accessorKey: 'priority' },
    { header: 'Action', accessorKey: 'action', cell: ({ row }) => <Badge variant="outline">{row.getValue('action')}</Badge> },
    { header: 'Source IPs', accessorKey: 'sourceIpRanges', cell: ({ row }) => row.getValue('sourceIpRanges')?.join(', ') || 'Any' },
    { header: 'Dest IPs', accessorKey: 'destinationIpRanges', cell: ({ row }) => row.getValue('destinationIpRanges')?.join(', ') || 'Any' },
    { header: 'Protocols', accessorKey: 'protocols', cell: ({ row }) => row.getValue('protocols')?.join(', ') || 'Any' },
    { header: 'Ports', accessorKey: 'ports', cell: ({ row }) => row.getValue('ports')?.join(', ') || 'Any' },
    { header: 'Enabled', accessorKey: 'enabled', cell: ({ row }) => row.getValue('enabled') ? <CheckCircle className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const accessPolicyColumns: ColumnDef<AccessPolicy>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Effect', accessorKey: 'effect', cell: ({ row }) => <Badge variant={row.getValue('effect') === 'permit' ? 'success' : 'destructive'}>{row.getValue('effect')}</Badge> },
    { header: 'Priority', accessorKey: 'priority' },
    { header: 'Subject Attrs', accessorKey: 'subjectAttributes', cell: ({ row }) => Object.keys(row.getValue('subjectAttributes') || {}).join(', ') || '-' },
    { header: 'Resource Attrs', accessorKey: 'resourceAttributes', cell: ({ row }) => Object.keys(row.getValue('resourceAttributes') || {}).join(', ') || '-' },
    { header: 'Action Attrs', accessorKey: 'actionAttributes', cell: ({ row }) => Object.keys(row.getValue('actionAttributes') || {}).join(', ') || '-' },
    { header: 'Conditions', accessorKey: 'conditions', cell: ({ row }) => row.getValue('conditions')?.length || 0 },
    { header: 'Enabled', accessorKey: 'enabled', cell: ({ row }) => row.getValue('enabled') ? <CheckCircle className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const authSessionColumns: ColumnDef<AuthSession>[] = [
    { header: 'User', accessorKey: 'userName' },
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
    { header: 'MITRE', accessorKey: 'mitre', cell: ({ row }) => `${row.getValue('mitreTactic')}: ${row.getValue('mitreTechnique')}` },
    { header: 'Level', accessorKey: 'threatLevel', cell: ({ row }) => <StatusBadge status={row.getValue('threatLevel')} type="threat" /> },
    { header: 'Type', accessorKey: 'detectionType', cell: ({ row }) => <Badge variant="outline">{row.getValue('detectionType')}</Badge> },
    { header: 'Source IP', accessorKey: 'sourceIp' },
    { header: 'Dest IP', accessorKey: 'destinationIp' },
    { header: 'User', accessorKey: 'userId' },
    { header: 'Device', accessorKey: 'deviceId' },
    { header: 'Description', accessorKey: 'description' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="threat" /> },
    { header: 'Detected', accessorKey: 'detectedAt', cell: ({ row }) => formatDate(row.getValue('detectedAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/zero-trust/threats/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'new' && (
          <Button variant="outline" size="sm" onClick={() => handleThreatAction(row.original, 'acknowledge')}>Acknowledge</Button>
        )}
        {['new', 'investigating', 'acknowledged'].includes(row.getValue('status')) && (
          <Button variant="outline" size="sm" onClick={() => handleThreatAction(row.original, 'resolve')}>Resolve</Button>
        )}
      </div>
    )},
  ];

  const classificationColumns: ColumnDef<DataClassification>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Level', accessorKey: 'level', cell: ({ row }) => <Badge variant="outline">{row.getValue('level').replace('_', ' ')}</Badge> },
    { header: 'Description', accessorKey: 'description', cell: ({ row }) => row.getValue('description')?.substring(0, 60) + '...' },
    { header: 'Encryption', accessorKey: 'encryptionRequired', cell: ({ row }) => row.getValue('encryptionRequired') ? <ShieldCheck className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
    { header: 'Retention', accessorKey: 'retentionPeriod' },
    { header: 'Handling', accessorKey: 'handlingRequirements', cell: ({ row }) => row.getValue('handlingRequirements')?.join(', ') || '-' },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const dlpColumns: ColumnDef<DLPIncident>[] = [
    { header: 'Classification', accessorKey: 'classificationName' },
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

  const renderFormFields = () => {
    switch (modalType) {
      case 'device':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Device ID *</Label><Input value={formData.deviceId || ''} onChange={(e) => setFormData({...formData, deviceId: e.target.value})} required /></div>
            <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
            <div><Label>Type *</Label><Select value={formData.type || ''} onValueChange={(v) => setFormData({...formData, type: v})} required><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{DEVICE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Platform *</Label><Input value={formData.platform || ''} onChange={(e) => setFormData({...formData, platform: e.target.value})} required /></div>
            <div><Label>Platform Version</Label><Input value={formData.platformVersion || ''} onChange={(e) => setFormData({...formData, platformVersion: e.target.value})} /></div>
            <div><Label>Hardware Fingerprint *</Label><Input value={formData.hardwareFingerprint || ''} onChange={(e) => setFormData({...formData, hardwareFingerprint: e.target.value})} required /></div>
            <div><Label>Assigned User ID *</Label><Input value={formData.assignedUserId || ''} onChange={(e) => setFormData({...formData, assignedUserId: e.target.value})} required /></div>
            <div><Label>Assigned User Name *</Label><Input value={formData.assignedUserName || ''} onChange={(e) => setFormData({...formData, assignedUserName: e.target.value})} required /></div>
          </div>
        );
      case 'network_policy':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Zone *</Label><Select value={formData.zone || ''} onValueChange={(v) => setFormData({...formData, zone: v})} required><SelectTrigger><SelectValue placeholder="Select zone" /></SelectTrigger><SelectContent>{ZONES.map(z => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Priority *</Label><Input type="number" value={formData.priority || 100} onChange={(e) => setFormData({...formData, priority: parseInt(e.target.value)})} required /></div>
              <div><Label>Action *</Label><Select value={formData.action || ''} onValueChange={(v) => setFormData({...formData, action: v})} required><SelectTrigger><SelectValue placeholder="Select action" /></SelectTrigger><SelectContent>{POLICY_ACTIONS.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={2} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Source IP Ranges (comma-separated)</Label><Input value={(formData.sourceIpRanges as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, sourceIpRanges: e.target.value.split(',').map(s => s.trim())})} placeholder="10.0.0.0/8, 192.168.1.0/24" /></div>
              <div><Label>Destination IP Ranges (comma-separated)</Label><Input value={(formData.destinationIpRanges as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, destinationIpRanges: e.target.value.split(',').map(s => s.trim())})} placeholder="10.0.0.0/8" /></div>
              <div><Label>Protocols (comma-separated)</Label><Input value={(formData.protocols as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, protocols: e.target.value.split(',').map(s => s.trim())})} placeholder="tcp, udp, icmp" /></div>
              <div><Label>Ports (comma-separated)</Label><Input value={(formData.ports as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, ports: e.target.value.split(',').map(s => s.trim())})} placeholder="80, 443, 8080" /></div>
            </div>
            <div><Label>Enabled</Label><Select value={formData.enabled !== false ? 'true' : 'false'} onValueChange={(v) => setFormData({...formData, enabled: v === 'true'})}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent><SelectItem value="true">Yes</SelectItem><SelectItem value="false">No</SelectItem></SelectContent></Select></div>
          </div>
        );
      case 'access_policy':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Effect *</Label><Select value={formData.effect || ''} onValueChange={(v) => setFormData({...formData, effect: v})} required><SelectTrigger><SelectValue placeholder="Select effect" /></SelectTrigger><SelectContent>{ACCESS_EFFECTS.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Priority *</Label><Input type="number" value={formData.priority || 100} onChange={(e) => setFormData({...formData, priority: parseInt(e.target.value)})} required /></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={2} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Subject Attributes (JSON)</Label><Textarea value={JSON.stringify(formData.subjectAttributes || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, subjectAttributes: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"department": ["engineering"], "role": ["admin"]}' /></div>
              <div><Label>Resource Attributes (JSON)</Label><Textarea value={JSON.stringify(formData.resourceAttributes || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, resourceAttributes: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"type": ["database"], "sensitivity": ["high"]}' /></div>
              <div><Label>Action Attributes (JSON)</Label><Textarea value={JSON.stringify(formData.actionAttributes || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, actionAttributes: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"action": ["read", "write"]}' /></div>
            </div>
            <div><Label>Conditions (one per line: attribute operator value)</Label><Textarea value={(formData.conditions as any[])?.map((c: any) => `${c.attribute} ${c.operator} ${c.value}`).join('\n') || ''} onChange={(e) => { const lines = e.target.value.split('\n').filter(l => l.trim()); setFormData({...formData, conditions: lines.map(l => { const [attribute, operator, ...rest] = l.split(' '); return { attribute, operator, value: rest.join(' ') }; }) }); }} rows={4} /></div>
            <div><Label>Obligations (comma-separated)</Label><Input value={(formData.obligations as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, obligations: e.target.value.split(',').map(s => s.trim())})} /></div>
            <div><Label>Enabled</Label><Select value={formData.enabled !== false ? 'true' : 'false'} onValueChange={(v) => setFormData({...formData, enabled: v === 'true'})}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent><SelectItem value="true">Yes</SelectItem><SelectItem value="false">No</SelectItem></SelectContent></Select></div>
          </div>
        );
      case 'classification':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Level *</Label><Select value={formData.level || ''} onValueChange={(v) => setFormData({...formData, level: v})} required><SelectTrigger><SelectValue placeholder="Select level" /></SelectTrigger><SelectContent>{CLASSIFICATION_LEVELS.map(l => <SelectItem key={l} value={l}>{l.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Handling Requirements (comma-separated)</Label><Input value={(formData.handlingRequirements as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, handlingRequirements: e.target.value.split(',').map(s => s.trim())})} /></div>
              <div><Label>Retention Period</Label><Input value={formData.retentionPeriod || ''} onChange={(e) => setFormData({...formData, retentionPeriod: e.target.value})} placeholder="7 years" /></div>
              <div><Label>Access Requirements (comma-separated)</Label><Input value={(formData.accessRequirements as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, accessRequirements: e.target.value.split(',').map(s => s.trim())})} /></div>
              <div><Label>Encryption Required</Label><Select value={formData.encryptionRequired ? 'true' : 'false'} onValueChange={(v) => setFormData({...formData, encryptionRequired: v === 'true'})}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent><SelectItem value="true">Yes</SelectItem><SelectItem value="false">No</SelectItem></SelectContent></Select></div>
            </div>
          </div>
        );
      case 'assess_posture':
        return (
          <div className="space-y-4">
            <div><Label>Organization ID (optional, defaults to current)</Label><Input value={formData.organizationId || ''} onChange={(e) => setFormData({...formData, organizationId: e.target.value})} /></div>
            <p className="text-sm text-gray-600">This will run a comprehensive security posture assessment across all 8 categories.</p>
          </div>
        );
    }
  };

  const getModalTitle = () => {
    const titles = {
      device: editingItem ? 'Edit Device' : 'Enroll Device',
      network_policy: editingItem ? 'Edit Network Policy' : 'Create Network Policy',
      access_policy: editingItem ? 'Edit Access Policy' : 'Create Access Policy',
      classification: editingItem ? 'Edit Classification' : 'Create Classification',
      assess_posture: 'Assess Security Posture',
    };
    return titles[modalType];
  };

  const getCreateButton = () => {
    const labels = {
      device: 'Enroll Device',
      network_policy: 'New Network Policy',
      access_policy: 'New Access Policy',
      classification: 'New Classification',
      assess_posture: 'Assess Posture',
    };
    return (
      <Button onClick={() => { setEditingItem(null); setFormData({}); setShowModal(true); }}>
        <Plus className="w-4 h-4 mr-2" /> {labels[modalType]}
      </Button>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Zero Trust Security</h1>
          <p className="text-gray-600">Device trust, network segmentation, adaptive access, and threat detection</p>
        </div>
        {getCreateButton()}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setModalType(v as any); setSearchQuery(''); setStatusFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-9">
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
              <Button variant="outline" onClick={fetchDevices}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={deviceColumns} data={devices} />}
          </div>
        </TabsContent>

        <TabsContent value="network_policies">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search policies..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchNetworkPolicies}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={networkPolicyColumns} data={networkPolicies} />}
          </div>
        </TabsContent>

        <TabsContent value="access_policies">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search policies..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchAccessPolicies}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={accessPolicyColumns} data={accessPolicies} />}
          </div>
        </TabsContent>

        <TabsContent value="auth_sessions">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search sessions..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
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
              <Button variant="outline" onClick={fetchThreats}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={threatColumns} data={threats} />}
          </div>
        </TabsContent>

        <TabsContent value="classifications">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search classifications..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchClassifications}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={classificationColumns} data={classifications} />}
          </div>
        </TabsContent>

        <TabsContent value="dlp">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search DLP incidents..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchDLPIncidents}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={dlpColumns} data={dlpIncidents} />}
          </div>
        </TabsContent>

        <TabsContent value="posture">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Button onClick={fetchPosture}><RefreshCw className="w-4 h-4 mr-2" /> Refresh Assessment</Button>
              <Button variant="outline" onClick={() => { setModalType('assess_posture'); setFormData({}); setShowModal(true); }}>Run New Assessment</Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={postureColumns} data={posture} />}
            {maturity && (
              <Card className="mt-6">
                <CardHeader><CardTitle>ZTA Maturity Assessment</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="text-4xl font-bold text-blue-600">Level {maturity.level}</div>
                    <div>
                      <p className="text-lg font-medium">{maturity.levelName}</p>
                      <p className="text-sm text-gray-600">Investment: {maturity.investmentTracking.currency} {maturity.investmentTracking.actual.toLocaleString()} / {maturity.investmentTracking.planned.toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="font-medium mb-2">Gaps</h4>
                      <ul className="space-y-1 text-sm">
                        {maturity.gaps.map((g, i) => <li key={i} className="text-gray-600">{g.category}: {g.description} ({g.priority})</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">Roadmap</h4>
                      <ul className="space-y-1 text-sm">
                        {maturity.roadmap.map((r, i) => <li key={i} className="text-gray-600">{r.phase}: {r.actions.join(', ')} ({r.timeline})</li>)}
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="maturity">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Button variant="outline" onClick={fetchMaturity}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {maturity ? (
              <Card>
                <CardHeader><CardTitle>ZTA Maturity Model</CardTitle></CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="text-6xl font-bold text-blue-600">Level {maturity.level}</div>
                    <div>
                      <p className="text-2xl font-medium">{maturity.levelName}</p>
                      <p className="text-gray-600">Investment: {maturity.investmentTracking.currency} {maturity.investmentTracking.actual.toLocaleString()} / {maturity.investmentTracking.planned.toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-medium mb-3">Category Scores</h4>
                      <ul className="space-y-2">
                        {Object.entries(maturity.scores).map(([cat, score]) => (
                          <li key={cat} className="flex justify-between">
                            <span>{cat.charAt(0).toUpperCase() + cat.slice(1)}</span>
                            <span className="font-medium">{score}%</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-medium mb-3">Identified Gaps</h4>
                      <ul className="space-y-2 text-sm">
                        {maturity.gaps.map((g, i) => (
                          <li key={i} className="p-2 bg-gray-50 rounded">
                            <strong>{g.category}</strong>: {g.description} <span className="text-red-600">({g.priority})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="col-span-2">
                      <h4 className="font-medium mb-3">Roadmap</h4>
                      <ul className="space-y-3">
                        {maturity.roadmap.map((r, i) => (
                          <li key={i} className="p-3 bg-blue-50 rounded">
                            <strong>{r.phase}</strong> ({r.timeline}) - Investment: {maturity.investmentTracking.currency} {r.investment.toLocaleString()}
                            <ul className="mt-1 ml-4 list-disc text-sm">
                              {r.actions.map((a, j) => <li key={j}>{a}</li>)}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="flex justify-center py-12">Loading maturity assessment...</div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Modal open={showModal} onOpenChange={setShowModal} title={getModalTitle()}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {renderFormFields()}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editingItem ? 'Update' : modalType === 'assess_posture' ? 'Assess' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
