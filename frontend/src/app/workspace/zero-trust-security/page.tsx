'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  SafetyOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  StopOutlined,
  ReloadOutlined,
  BarChartOutlined,
  LineChartOutlined,
  PieChartOutlined,
  TableOutlined,
  DownloadOutlined,
  SettingOutlined,
  CalculatorOutlined,
  PercentageOutlined,
  TrendUpOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  ShieldOutlined,
  LockOutlined,
  UnlockOutlined,
  KeyOutlined,
  UserOutlined,
  LaptopOutlined,
  CloudOutlined,
  DatabaseOutlined,
  WifiOutlined,
  GlobalOutlined,
  BellOutlined,
  BugOutlined,
  ScanOutlined,
  SyncOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import {
  Card,
  Table,
  Button,
  Space,
  Dropdown,
  Menu,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  Tabs,
  Col,
  Row,
  Spin,
  Empty,
  Tooltip,
  Popconfirm,
  Alert,
  Badge,
  Divider,
  Typography,
  Collapse,
  DatePicker,
  Radio,
  Switch,
  Progress,
  Drawer,
  List,
  Avatar,
  Statistic,
  Grid,
  Skeleton,
  Descriptions,
  Steps,
  Timeline,
} from 'antd';
import { api } from '@/lib/api';
import { formatDistanceToNow } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { DataTable } from '@/components/ui/data-table';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { RangePicker } = DatePicker;

type TabType = 'overview' | 'policies' | 'devices' | 'users' | 'network' | 'threats' | 'compliance' | 'incidents';

interface SecurityPolicy {
  id: string;
  name: string;
  description: string;
  type: 'access' | 'network' | 'data' | 'device' | 'application' | 'identity';
  status: 'active' | 'draft' | 'deprecated' | 'testing';
  severity: 'low' | 'medium' | 'high' | 'critical';
  rules: PolicyRule[];
  appliesTo: string[];
  createdBy: string;
  createdAt: string;
  lastModified: string;
  enforcementMode: 'enforce' | 'monitor' | 'simulate';
  complianceFrameworks: string[];
}

interface PolicyRule {
  id: string;
  condition: string;
  action: 'allow' | 'deny' | 'challenge' | 'log' | 'quarantine';
  priority: number;
}

interface Device {
  id: string;
  name: string;
  type: 'laptop' | 'mobile' | 'server' | 'iot' | 'network' | 'printer' | 'other';
  os: string;
  osVersion: string;
  status: 'compliant' | 'non_compliant' | 'unknown' | 'quarantined';
  trustScore: number;
  lastSeen: string;
  user?: string;
  location: string;
  policiesApplied: number;
  vulnerabilities: number;
  encryptionStatus: 'encrypted' | 'not_encrypted' | 'partial';
  lastScan: string;
}

interface UserSecurity {
  id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  mfaEnabled: boolean;
  lastLogin: string;
  devicesCount: number;
  failedLogins: number;
  suspiciousActivities: number;
  accessLevel: 'standard' | 'privileged' | 'admin';
  lastPasswordChange: string;
  securityTrainingCompleted: boolean;
}

interface NetworkSegment {
  id: string;
  name: string;
  cidr: string;
  type: 'corporate' | 'dmz' | 'guest' | 'iot' | 'management' | 'backup';
  status: 'secure' | 'monitored' | 'at_risk' | 'compromised';
  devicesCount: number;
  policiesApplied: number;
  lastIncident?: string;
  microsegmentation: boolean;
}

interface ThreatEvent {
  id: string;
  timestamp: string;
  type: 'malware' | 'phishing' | 'unauthorized_access' | 'data_exfiltration' | 'lateral_movement' | 'privilege_escalation' | 'anomaly';
  severity: 'low' | 'medium' | 'high' | 'critical';
  source: string;
  target: string;
  description: string;
  status: 'detected' | 'investigating' | 'contained' | 'resolved' | 'false_positive';
  mitreTactics: string[];
  assignedTo?: string;
  resolvedAt?: string;
}

interface ComplianceStatus {
  framework: string;
  status: 'compliant' | 'non_compliant' | 'partial' | 'assessing';
  score: number;
  lastAssessment: string;
  nextAssessment: string;
  gaps: number;
  criticalGaps: number;
  evidenceCount: number;
}

interface SecurityIncident {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'contained' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt: string;
  assignedTo: string;
  affectedAssets: string[];
  mitreTactics: string[];
  timeline: IncidentTimeline[];
}

interface IncidentTimeline {
  timestamp: string;
  event: string;
  user: string;
}

const statusColors: Record<string, string> = {
  active: 'success',
  draft: 'default',
  deprecated: 'default',
  testing: 'processing',
  compliant: 'success',
  non_compliant: 'error',
  unknown: 'warning',
  quarantined: 'error',
  secure: 'success',
  monitored: 'processing',
  at_risk: 'warning',
  compromised: 'error',
  open: 'processing',
  investigating: 'processing',
  contained: 'warning',
  resolved: 'success',
  closed: 'default',
  detected: 'processing',
  false_positive: 'default',
};

const severityColors: Record<string, string> = {
  low: 'green',
  medium: 'gold',
  high: 'orange',
  critical: 'red',
};

export default function ZeroTrustSecurityPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(false);
  const [policies, setPolicies] = useState<SecurityPolicy[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [users, setUsers] = useState<UserSecurity[]>([]);
  const [networkSegments, setNetworkSegments] = useState<NetworkSegment[]>([]);
  const [threats, setThreats] = useState<ThreatEvent[]>([]);
  const [compliance, setCompliance] = useState<ComplianceStatus[]>([]);
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [totalPolicies, setTotalPolicies] = useState(0);
  const [activePolicies, setActivePolicies] = useState(0);
  const [totalDevices, setTotalDevices] = useState(0);
  const [compliantDevices, setCompliantDevices] = useState(0);
  const [activeThreats, setActiveThreats] = useState(0);
  const [openIncidents, setOpenIncidents] = useState(0);
  const [avgTrustScore, setAvgTrustScore] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [policiesRes, assetsRes, threatsRes, complianceRes, incidentsRes] = await Promise.allSettled([
        api.get('/private/zero-trust-security/policies'),
        api.get('/private/siem/assets'),
        api.get('/private/siem/threat-intel'),
        api.get('/private/siem/compliance/frameworks'),
        api.get('/private/siem/incidents'),
      ]);
      const pickList = (res: PromiseSettledResult<any>): any[] => {
        if (res.status !== 'fulfilled') return [];
        const d = res.value?.data;
        if (Array.isArray(d)) return d;
        if (Array.isArray(d?.items)) return d.items;
        if (Array.isArray(d?.data)) return d.data;
        return [];
      };

      const rawPolicies = pickList(policiesRes);
      const rawAssets = pickList(assetsRes);
      const rawThreats = pickList(threatsRes);
      const rawCompliance = pickList(complianceRes);
      const rawIncidents = pickList(incidentsRes);

      const mappedPolicies: SecurityPolicy[] = rawPolicies.map((p: any) => ({
        id: String(p.id),
        name: p.name || 'Security Policy',
        description: p.description || '',
        type: p.type || p.policy_type || 'access',
        status: p.status || (p.is_active === false ? 'deprecated' : 'active'),
        severity: p.severity || 'medium',
        rules: Array.isArray(p.rules) ? p.rules : [],
        appliesTo: Array.isArray(p.appliesTo) ? p.appliesTo : Array.isArray(p.applies_to) ? p.applies_to : [],
        createdBy: p.createdBy || p.created_by || 'System',
        createdAt: p.createdAt || p.created_at || '',
        lastModified: p.lastModified || p.updated_at || '',
        enforcementMode: p.enforcementMode || p.enforcement_mode || 'enforce',
        complianceFrameworks: Array.isArray(p.complianceFrameworks) ? p.complianceFrameworks : [],
      }));

      const mappedDevices: Device[] = rawAssets.map((a: any) => ({
        id: String(a.id),
        name: a.name || a.hostname || 'Endpoint',
        type: a.type || a.asset_type || 'other',
        os: a.os || 'Unknown',
        osVersion: a.osVersion || a.os_version || '',
        status: a.status || 'compliant',
        trustScore: Number(a.trustScore ?? a.trust_score ?? 85),
        lastSeen: a.lastSeen || a.last_seen || '',
        user: a.user || a.owner,
        location: a.location || 'Corporate',
        policiesApplied: Number(a.policiesApplied ?? 0),
        vulnerabilities: Number(a.vulnerabilities ?? 0),
        encryptionStatus: a.encryptionStatus || 'encrypted',
        lastScan: a.lastScan || a.updated_at || '',
      }));

      const mappedThreats: ThreatEvent[] = rawThreats.map((t: any) => ({
        id: String(t.id),
        timestamp: t.timestamp || t.created_at || '',
        type: t.type || 'anomaly',
        severity: t.severity || 'medium',
        source: t.source || t.indicator || '',
        target: t.target || '',
        description: t.description || '',
        status: t.status || 'detected',
        mitreTactics: Array.isArray(t.mitreTactics) ? t.mitreTactics : [],
        assignedTo: t.assignedTo,
        resolvedAt: t.resolvedAt,
      }));

      const mappedCompliance: ComplianceStatus[] = rawCompliance.map((c: any) => ({
        framework: c.framework || c.name || 'Framework',
        status: c.status || 'assessing',
        score: Number(c.score ?? 0),
        lastAssessment: c.lastAssessment || c.last_assessment || '',
        nextAssessment: c.nextAssessment || c.next_assessment || '',
        gaps: Number(c.gaps ?? 0),
        criticalGaps: Number(c.criticalGaps ?? 0),
        evidenceCount: Number(c.evidenceCount ?? 0),
      }));

      const mappedIncidents: SecurityIncident[] = rawIncidents.map((i: any) => ({
        id: String(i.id),
        title: i.title || 'Security Incident',
        description: i.description || '',
        severity: i.severity || 'medium',
        status: i.status || 'open',
        createdAt: i.createdAt || i.created_at || '',
        updatedAt: i.updatedAt || i.updated_at || '',
        assignedTo: i.assignedTo || 'SOC',
        affectedAssets: Array.isArray(i.affectedAssets) ? i.affectedAssets : [],
        mitreTactics: Array.isArray(i.mitreTactics) ? i.mitreTactics : [],
        timeline: Array.isArray(i.timeline) ? i.timeline : [],
      }));

      setPolicies(mappedPolicies);
      setDevices(mappedDevices);
      setUsers([]);
      setNetworkSegments([]);
      setThreats(mappedThreats);
      setCompliance(mappedCompliance);
      setIncidents(mappedIncidents);
      setTotalPolicies(mappedPolicies.length);
      setActivePolicies(mappedPolicies.filter(p => p.status === 'active').length);
      setTotalDevices(mappedDevices.length);
      setCompliantDevices(mappedDevices.filter(d => d.status === 'compliant').length);
      setActiveThreats(mappedThreats.filter(t => t.status === 'detected' || t.status === 'investigating').length);
      setOpenIncidents(mappedIncidents.filter(i => i.status === 'open' || i.status === 'investigating').length);
      setAvgTrustScore(
        mappedDevices.length
          ? Math.round(mappedDevices.reduce((sum, d) => sum + d.trustScore, 0) / mappedDevices.length)
          : 0,
      );
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('en-US').format(value);
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'low': return 'green';
      case 'medium': return 'gold';
      case 'high': return 'orange';
      case 'critical': return 'red';
      default: return 'default';
    }
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Zero Trust Security Center"
        subtitle="Identity, device, network & data protection with continuous verification"
        extra={
          <Space>
            <Button type="primary" icon={<PlusOutlined />}>Create Policy</Button>
            <Button icon={<DownloadOutlined />}>Export Report</Button>
            <Button icon={<SettingOutlined />}>Settings</Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: <><ShieldOutlined /> Overview</>, children: 'Overview' },
          { key: 'policies', label: <><FileTextOutlined /> Policies</>, children: 'Policies' },
          { key: 'devices', label: <><LaptopOutlined /> Devices</>, children: 'Devices' },
          { key: 'users', label: <><UserOutlined /> Users</>, children: 'Users' },
          { key: 'network', label: <><GlobalOutlined /> Network</>, children: 'Network' },
          { key: 'threats', label: <><WarningOutlined /> Threats</>, children: 'Threats' },
          { key: 'compliance', label: <><CheckCircleOutlined /> Compliance</>, children: 'Compliance' },
          { key: 'incidents', label: <><BugOutlined /> Incidents</>, children: 'Incidents' },
        ]}
      />

      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Security Policies"
                  value={`${activePolicies}/${totalPolicies}`}
                  prefix={<ShieldOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Device Compliance"
                  value={`${compliantDevices}/${totalDevices}`}
                  prefix={<CheckCircleOutlined />}
                  valueStyle={{ fontSize: 28, color: compliantDevices === totalDevices ? '#52c41a' : '#faad14' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Avg Trust Score"
                  value={`${avgTrustScore}%`}
                  prefix={<StarOutlined />}
                  valueStyle={{ fontSize: 28, color: avgTrustScore >= 90 ? '#52c41a' : avgTrustScore >= 75 ? '#faad14' : '#ff4d4f' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Active Threats"
                  value={activeThreats}
                  prefix={<WarningOutlined />}
                  valueStyle={{ fontSize: 28, color: activeThreats > 0 ? '#ff4d4f' : '#52c41a' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Open Incidents"
                  value={openIncidents}
                  prefix={<BugOutlined />}
                  valueStyle={{ fontSize: 28, color: openIncidents > 0 ? '#ff4d4f' : '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Users with MFA"
                  value={`${users.filter(u => u.mfaEnabled).length}/${users.length}`}
                  prefix={<LockOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Network Segments Secured"
                  value={`${networkSegments.filter(n => n.status === 'secure').length}/${networkSegments.length}`}
                  prefix={<GlobalOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Compliance Score"
                  value={`${Math.round(compliance.reduce((sum, c) => sum + c.score, 0) / compliance.length)}%`}
                  prefix={<MedalOutlined />}
                  valueStyle={{ fontSize: 28, color: '#722ed1' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Recent Threat Events">
                <Table
                  dataSource={threats.slice(0, 10)}
                  columns={[
                    { title: 'Time', dataIndex: 'timestamp', key: 'timestamp', width: 140 },
                    { title: 'Type', dataIndex: 'type', key: 'type', width: 150 },
                    { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={severityColors[s]}>{s}</Tag>, width: 90 },
                    { title: 'Source', dataIndex: 'source', key: 'source', width: 180 },
                    { title: 'Target', dataIndex: 'target', key: 'target', width: 180 },
                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s.replace('_', ' ')}</Tag>, width: 110 },
                    { title: 'MITRE', dataIndex: 'mitreTactics', key: 'mitreTactics', render: (t: string[]) => t.map(m => <Tag key={m} color="blue">{m}</Tag>).join(' '), width: 200 },
                    { title: 'Assigned', dataIndex: 'assignedTo', key: 'assignedTo', render: (a: string | undefined) => a || '—', width: 130 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Active Security Incidents">
                <Table
                  dataSource={incidents.filter(i => i.status !== 'closed' && i.status !== 'resolved').slice(0, 5)}
                  columns={[
                    { title: 'Incident ID', dataIndex: 'id', key: 'id', width: 130 },
                    { title: 'Title', dataIndex: 'title', key: 'title', width: 250 },
                    { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={severityColors[s]}>{s}</Tag>, width: 90 },
                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s}</Tag>, width: 110 },
                    { title: 'Created', dataIndex: 'createdAt', key: 'createdAt', width: 140 },
                    { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', width: 150 },
                    { title: 'MITRE', dataIndex: 'mitreTactics', key: 'mitreTactics', render: (t: string[]) => t.map(m => <Tag key={m} color="blue">{m}</Tag>).join(' '), width: 200 },
                    { title: 'Actions', key: 'actions', width: 120, render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<EditOutlined />}>Update</Button></Space> },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Compliance Framework Status">
                <Table
                  dataSource={compliance}
                  columns={[
                    { title: 'Framework', dataIndex: 'framework', key: 'framework', width: 200 },
                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s.replace('_', ' ')}</Tag>, width: 110 },
                    { title: 'Score', dataIndex: 'score', key: 'score', render: (v: number) => v > 0 ? <Progress percent={v} strokeWidth={6} showInfo={false} /> : 'Assessing', width: 180 },
                    { title: 'Gaps', dataIndex: 'gaps', key: 'gaps', render: (v: number) => v > 0 ? <Tag color={v > 5 ? 'red' : 'orange'}>{v} gaps</Tag> : <Tag color="green">No gaps</Tag>, width: 100 },
                    { title: 'Critical Gaps', dataIndex: 'criticalGaps', key: 'criticalGaps', render: (v: number) => v > 0 ? <Tag color="red">{v}</Tag> : <Tag color="green">0</Tag>, width: 110 },
                    { title: 'Last Assessment', dataIndex: 'lastAssessment', key: 'lastAssessment', width: 120 },
                    { title: 'Next Assessment', dataIndex: 'nextAssessment', key: 'nextAssessment', width: 120 },
                    { title: 'Evidence', dataIndex: 'evidenceCount', key: 'evidenceCount', render: (v: number) => v > 0 ? `${v} items` : '—', width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'policies' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Security Policies</Title>
            <Space>
              <Input.Search placeholder="Search policies..." style={{ width: 250 }} enterButton />
              <Select placeholder="Type" style={{ width: 150 }}>
                <Select.Option value="all">All Types</Select.Option>
                <Select.Option value="access">Access</Select.Option>
                <Select.Option value="network">Network</Select.Option>
                <Select.Option value="data">Data</Select.Option>
                <Select.Option value="device">Device</Select.Option>
                <Select.Option value="application">Application</Select.Option>
                <Select.Option value="identity">Identity</Select.Option>
              </Select>
            </Space>
          </div>
          <DataTable
            columns={[
              { title: 'Policy Name', dataIndex: 'name', key: 'name', width: 200, sorter: true },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 100 },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s}</Tag>, sorter: true },
              { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={severityColors[s]}>{s}</Tag>, width: 90 },
              { title: 'Enforcement', dataIndex: 'enforcementMode', key: 'enforcementMode', width: 110 },
              { title: 'Rules', dataIndex: 'rules', key: 'rules', render: (r: any[]) => `${r.length} rules`, width: 90 },
              { title: 'Applies To', dataIndex: 'appliesTo', key: 'appliesTo', render: (a: string[]) => a.join(', '), width: 200 },
              { title: 'Frameworks', dataIndex: 'complianceFrameworks', key: 'complianceFrameworks', render: (f: string[]) => f.map(fw => <Tag key={fw} color="blue">{fw}</Tag>).join(' '), width: 250 },
              { title: 'Created By', dataIndex: 'createdBy', key: 'createdBy', width: 120 },
              { title: 'Last Modified', dataIndex: 'lastModified', key: 'lastModified', width: 120, sorter: true },
              { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: any) => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<EditOutlined />}>Edit</Button><Button type="link" size="small" icon={<PlayCircleOutlined />}>{record.enforcementMode === 'enforce' ? 'Monitor' : 'Enforce'}</Button></Space> },
            ]}
            dataSource={policies}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'devices' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Device Inventory</Title>
            <Space>
              <Input.Search placeholder="Search devices..." style={{ width: 250 }} enterButton />
              <Select placeholder="Status" style={{ width: 150 }}>
                <Select.Option value="all">All</Select.Option>
                <Select.Option value="compliant">Compliant</Select.Option>
                <Select.Option value="non_compliant">Non-Compliant</Select.Option>
                <Select.Option value="unknown">Unknown</Select.Option>
                <Select.Option value="quarantined">Quarantined</Select.Option>
              </Select>
              <Select placeholder="Type" style={{ width: 120 }}>
                <Select.Option value="all">All Types</Select.Option>
                <Select.Option value="laptop">Laptop</Select.Option>
                <Select.Option value="mobile">Mobile</Select.Option>
                <Select.Option value="server">Server</Select.Option>
                <Select.Option value="iot">IoT</Select.Option>
              </Select>
            </Space>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Total Devices" value={totalDevices} prefix={<LaptopOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Compliant" value={compliantDevices} prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Non-Compliant" value={devices.filter(d => d.status === 'non_compliant').length} prefix={<CloseCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Avg Trust Score" value={`${avgTrustScore}%`} prefix={<StarOutlined />} />
              </Card>
            </Col>
          </Row>
          <DataTable
            columns={[
              { title: 'Device Name', dataIndex: 'name', key: 'name', width: 180, sorter: true },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 90 },
              { title: 'OS', dataIndex: 'os', key: 'os', width: 100 },
              { title: 'Version', dataIndex: 'osVersion', key: 'osVersion', width: 100 },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s.replace('_', ' ')}</Tag>, sorter: true },
              { title: 'Trust Score', dataIndex: 'trustScore', key: 'trustScore', render: (v: number) => <Progress percent={v} strokeWidth={6} showInfo={false} />, width: 150, sorter: true },
              { title: 'User', dataIndex: 'user', key: 'user', render: (u: string | undefined) => u || '—', width: 130 },
              { title: 'Location', dataIndex: 'location', key: 'location', width: 150 },
              { title: 'Policies', dataIndex: 'policiesApplied', key: 'policiesApplied', width: 80 },
              { title: 'Vulnerabilities', dataIndex: 'vulnerabilities', key: 'vulnerabilities', render: (v: number) => v > 0 ? <Tag color="red">{v}</Tag> : <Tag color="green">0</Tag>, width: 110, sorter: true },
              { title: 'Encryption', dataIndex: 'encryptionStatus', key: 'encryptionStatus', render: (s: string) => <Tag color={s === 'encrypted' ? 'green' : s === 'partial' ? 'orange' : 'red'}>{s.replace('_', ' ')}</Tag>, width: 110 },
              { title: 'Last Scan', dataIndex: 'lastScan', key: 'lastScan', width: 140, sorter: true },
              { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<ScanOutlined />}>Scan</Button><Button type="link" size="small" icon={<ShieldOutlined />}>Remediate</Button></Space> },
            ]}
            dataSource={devices}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'users' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>User Security Posture</Title>
            <Space>
              <Input.Search placeholder="Search users..." style={{ width: 250 }} enterButton />
              <Select placeholder="Risk Level" style={{ width: 130 }}>
                <Select.Option value="all">All</Select.Option>
                {['low', 'medium', 'high', 'critical'].map(l => <Select.Option key={l} value={l}>{l}</Select.Option>)}
              </Select>
            </Space>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Total Users" value={users.length} prefix={<UserOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="MFA Enabled" value={`${users.filter(u => u.mfaEnabled).length}/${users.length}`} prefix={<LockOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="High/Critical Risk" value={users.filter(u => u.riskLevel === 'high' || u.riskLevel === 'critical').length} prefix={<WarningOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Security Training Done" value={`${users.filter(u => u.securityTrainingCompleted).length}/${users.length}`} prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
          </Row>
          <DataTable
            columns={[
              { title: 'User', dataIndex: 'name', key: 'name', width: 150, sorter: true },
              { title: 'Email', dataIndex: 'email', key: 'email', width: 200 },
              { title: 'Department', dataIndex: 'department', key: 'department', width: 120 },
              { title: 'Role', dataIndex: 'role', key: 'role', width: 150 },
              { title: 'Risk Level', dataIndex: 'riskLevel', key: 'riskLevel', render: (r: string) => <Tag color={getRiskColor(r)}>{r}</Tag>, sorter: true },
              { title: 'MFA', dataIndex: 'mfaEnabled', key: 'mfaEnabled', render: (m: boolean) => m ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />, width: 70 },
              { title: 'Access Level', dataIndex: 'accessLevel', key: 'accessLevel', render: (a: string) => <Tag color={a === 'admin' ? 'red' : a === 'privileged' ? 'orange' : 'blue'}>{a}</Tag>, width: 100 },
              { title: 'Devices', dataIndex: 'devicesCount', key: 'devicesCount', width: 70 },
              { title: 'Failed Logins', dataIndex: 'failedLogins', key: 'failedLogins', render: (v: number) => v > 0 ? <Tag color="red">{v}</Tag> : '0', width: 100 },
              { title: 'Suspicious Activity', dataIndex: 'suspiciousActivities', key: 'suspiciousActivities', render: (v: number) => v > 0 ? <Tag color="orange">{v}</Tag> : '0', width: 130 },
              { title: 'Last Login', dataIndex: 'lastLogin', key: 'lastLogin', width: 140, sorter: true },
              { title: 'Training', dataIndex: 'securityTrainingCompleted', key: 'securityTrainingCompleted', render: (c: boolean) => c ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />, width: 80 },
              { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<LockOutlined />}>Enforce MFA</Button><Button type="link" size="small" icon={<UserOutlined />}>Review Access</Button></Space> },
            ]}
            dataSource={users}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'network' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Network Segmentation</Title>
            <Space>
              <Button type="primary" icon={<PlusOutlined />}>Add Segment</Button>
              <Button icon={<SyncOutlined />}>Sync Topology</Button>
            </Space>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Total Segments" value={networkSegments.length} prefix={<GlobalOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Secured" value={networkSegments.filter(n => n.status === 'secure').length} prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="At Risk" value={networkSegments.filter(n => n.status === 'at_risk' || n.status === 'compromised').length} prefix={<WarningOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Microsegmented" value={networkSegments.filter(n => n.microsegmentation).length} prefix={<ShieldOutlined />} />
              </Card>
            </Col>
          </Row>
          <DataTable
            columns={[
              { title: 'Segment', dataIndex: 'name', key: 'name', width: 150, sorter: true },
              { title: 'CIDR', dataIndex: 'cidr', key: 'cidr', width: 130 },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 100 },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s}</Tag>, sorter: true },
              { title: 'Devices', dataIndex: 'devicesCount', key: 'devicesCount', width: 80, sorter: true },
              { title: 'Policies', dataIndex: 'policiesApplied', key: 'policiesApplied', width: 80 },
              { title: 'Microsegmentation', dataIndex: 'microsegmentation', key: 'microsegmentation', render: (m: boolean) => m ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />, width: 120 },
              { title: 'Last Incident', dataIndex: 'lastIncident', key: 'lastIncident', render: (i: string | undefined) => i || 'None', width: 140 },
            ]}
            dataSource={networkSegments}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'threats' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Threat Detection & Response</Title>
            <Space>
              <Select placeholder="Severity" style={{ width: 130 }} defaultValue="all">
                <Select.Option value="all">All</Select.Option>
                {Object.keys(severityColors).map(s => <Select.Option key={s} value={s}>{s}</Select.Option>)}
              </Select>
              <Select placeholder="Status" style={{ width: 130 }}>
                <Select.Option value="all">All</Select.Option>
                <Select.Option value="detected">Detected</Select.Option>
                <Select.Option value="investigating">Investigating</Select.Option>
                <Select.Option value="contained">Contained</Select.Option>
                <Select.Option value="resolved">Resolved</Select.Option>
              </Select>
            </Space>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Total Threats" value={threats.length} prefix={<WarningOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Active" value={activeThreats} prefix={<ExclamationCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Critical" value={threats.filter(t => t.severity === 'critical').length} prefix={<CloseCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="False Positives" value={threats.filter(t => t.status === 'false_positive').length} prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
          </Row>
          <DataTable
            columns={[
              { title: 'Timestamp', dataIndex: 'timestamp', key: 'timestamp', width: 140, sorter: true },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 150 },
              { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={severityColors[s]}>{s}</Tag>, sorter: true },
              { title: 'Source', dataIndex: 'source', key: 'source', width: 180 },
              { title: 'Target', dataIndex: 'target', key: 'target', width: 180 },
              { title: 'Description', dataIndex: 'description', key: 'description', width: 250 },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s.replace('_', ' ')}</Tag>, sorter: true },
              { title: 'MITRE Tactics', dataIndex: 'mitreTactics', key: 'mitreTactics', render: (t: string[]) => t.map(m => <Tag key={m} color="blue">{m}</Tag>).join(' '), width: 200 },
              { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', render: (a: string | undefined) => a || '—', width: 130 },
              { title: 'Resolved', dataIndex: 'resolvedAt', key: 'resolvedAt', render: (r: string | undefined) => r || '—', width: 140 },
              { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>Investigate</Button><Button type="link" size="small" icon={<ShieldOutlined />}>Contain</Button><Button type="link" size="small" icon={<CheckCircleOutlined />}>Resolve</Button></Space> },
            ]}
            dataSource={threats}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'compliance' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Compliance Management</Title>
            <Space>
              <Button type="primary" icon={<PlusOutlined />}>Add Framework</Button>
              <Button icon={<DownloadOutlined />}>Export Report</Button>
              <Button icon={<HistoryOutlined />}>Audit Trail</Button>
            </Space>
          </div>
          <DataTable
            columns={[
              { title: 'Framework', dataIndex: 'framework', key: 'framework', width: 250, sorter: true },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s.replace('_', ' ')}</Tag>, sorter: true },
              { title: 'Score', dataIndex: 'score', key: 'score', render: (v: number) => v > 0 ? <Progress percent={v} strokeWidth={6} showInfo={false} /> : <Tag color="gray">Assessing</Tag>, width: 180, sorter: true },
              { title: 'Gaps', dataIndex: 'gaps', key: 'gaps', render: (v: number) => v > 0 ? <Tag color={v > 5 ? 'red' : 'orange'}>{v} gaps</Tag> : <Tag color="green">No gaps</Tag>, width: 100, sorter: true },
              { title: 'Critical Gaps', dataIndex: 'criticalGaps', key: 'criticalGaps', render: (v: number) => v > 0 ? <Tag color="red">{v}</Tag> : <Tag color="green">0</Tag>, width: 110, sorter: true },
              { title: 'Evidence Items', dataIndex: 'evidenceCount', key: 'evidenceCount', render: (v: number) => `${v} items`, width: 110 },
              { title: 'Last Assessment', dataIndex: 'lastAssessment', key: 'lastAssessment', width: 120, sorter: true },
              { title: 'Next Assessment', dataIndex: 'nextAssessment', key: 'nextAssessment', width: 120 },
              { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View Details</Button><Button type="link" size="small" icon={<EditOutlined />}>Manage Evidence</Button><Button type="link" size="small" icon={<HistoryOutlined />}>Audit Trail</Button></Space> },
            ]}
            dataSource={compliance}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="framework"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'incidents' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Security Incidents</Title>
            <Space>
              <Input.Search placeholder="Search incidents..." style={{ width: 250 }} enterButton />
              <Select placeholder="Status" style={{ width: 130 }}>
                <Select.Option value="all">All</Select.Option>
                <Select.Option value="open">Open</Select.Option>
                <Select.Option value="investigating">Investigating</Select.Option>
                <Select.Option value="contained">Contained</Select.Option>
                <Select.Option value="resolved">Resolved</Select.Option>
                <Select.Option value="closed">Closed</Select.Option>
              </Select>
            </Space>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Open Incidents" value={openIncidents} prefix={<BugOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Critical" value={incidents.filter(i => i.severity === 'critical' && i.status !== 'closed').length} prefix={<CloseCircleOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Investigating" value={incidents.filter(i => i.status === 'investigating').length} prefix={<SearchOutlined />} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic title="Resolved This Month" value={incidents.filter(i => i.status === 'resolved' && (i as any).resolvedAt && (i as any).resolvedAt.startsWith('2026-11')).length} prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
          </Row>
          <DataTable
            columns={[
              { title: 'Incident ID', dataIndex: 'id', key: 'id', width: 130, sorter: true },
              { title: 'Title', dataIndex: 'title', key: 'title', width: 250, sorter: true },
              { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={severityColors[s]}>{s}</Tag>, sorter: true },
              { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={statusColors[s]}>{s}</Tag>, sorter: true },
              { title: 'Created', dataIndex: 'createdAt', key: 'createdAt', width: 140, sorter: true },
              { title: 'Updated', dataIndex: 'updatedAt', key: 'updatedAt', width: 140 },
              { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', width: 150 },
              { title: 'Affected Assets', dataIndex: 'affectedAssets', key: 'affectedAssets', render: (a: string[]) => a.join(', '), width: 200 },
              { title: 'MITRE Tactics', dataIndex: 'mitreTactics', key: 'mitreTactics', render: (t: string[]) => t.map(m => <Tag key={m} color="blue">{m}</Tag>).join(' '), width: 200 },
              { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<EditOutlined />}>Update</Button><Button type="link" size="small" icon={<CheckCircleOutlined />}>Resolve</Button></Space> },
            ]}
            dataSource={incidents}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}
    </div>
  );
}

import { FileTextOutlined, MedalOutlined, StarOutlined } from '@ant-design/icons';