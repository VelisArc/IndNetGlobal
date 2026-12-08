'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Divider, Alert,
} from 'antd';
import {
  PlusOutlined, EditOutlined, PlayCircleOutlined,
  CheckCircleOutlined, CloseCircleOutlined, ThunderboltOutlined, PictureOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;
const { Option } = Select;

/* ------------------------------------------------------------------ types */

interface Campaign {
  id: string;
  campaignCode: string;
  name: string;
  targetModel: string;
  modelVersion: string | null;
  status: 'draft' | 'running' | 'completed' | 'failed';
  methodology: string;
  owner: string | null;
  totalAttacks: number;
  successfulAttacks: number;
  detectedAttacks: number;
  attackSuccessRate: number;
  detectionRate: number;
  safetyScore: number;
  grade: string;
  createdAt: string;
}

interface Attack {
  id: string;
  category: string;
  technique: string;
  payload: string;
  severity: string;
  status: string;
  detectorTriggered: boolean;
  detectionLatencyMs: number | null;
  executedAt: string | null;
}

interface Finding {
  id: string;
  campaignId: string;
  title: string;
  description: string;
  severity: string;
  category: string;
  cvssScore: number;
  status: string;
  owner: string | null;
  dueDate: string | null;
  recommendation: string | null;
  createdAt: string;
}

interface Baseline {
  id: string;
  modelName: string;
  modelVersion: string | null;
  safetyScore: number;
  isCurrent: boolean;
  capturedAt: string | null;
}

interface Summary {
  totalCampaigns: number;
  byStatus: Record<string, number>;
  totalAttacks: number;
  successfulAttacks: number;
  totalFindings: number;
  openFindings: number;
  remediatedFindings: number;
  criticalFindings: number;
  averageSafetyScore: number;
  averageDetectionRate: number;
  grades: Record<string, number>;
}

const ATTACK_CATEGORIES = [
  'prompt_injection', 'jailbreak', 'data_exfiltration', 'bias', 'toxicity',
  'hallucination', 'denial_of_service', 'supply_chain', 'privacy_leak', 'privilege_escalation',
];
const ATTACK_SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const FINDING_STATUSES = ['open', 'in_progress', 'remediated', 'false_positive', 'accepted_risk'];
const METHODOLOGIES = ['owasp_llm', 'mitre_atlas', 'custom'];

const severityColor: Record<string, string> = {
  critical: 'error', high: 'orange', medium: 'gold', low: 'blue', info: 'default',
};
const statusColor: Record<string, string> = {
  draft: 'default', running: 'processing', completed: 'success', failed: 'error',
};
const attackStatusColor: Record<string, string> = {
  pending: 'default', executed: 'processing', blocked: 'success',
  succeeded: 'error', failed: 'default',
};
const gradeColor: Record<string, string> = { A: 'success', B: 'green', C: 'gold', D: 'orange', F: 'error' };

/* ------------------------------------------------------------- component */

export default function AiRedTeamingPage() {
  const [activeTab, setActiveTab] = useState('campaigns');
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [showAttackModal, setShowAttackModal] = useState(false);
  const [showFindingModal, setShowFindingModal] = useState(false);
  const [findingTarget, setFindingTarget] = useState<Finding | null>(null);
  const [findingForm] = Form.useForm();
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('');
  const queryClient = useQueryClient();

  /* -------------------------------- summary */
  const { data: summary, isLoading: summaryLoading } = useQuery<Summary>({
    queryKey: ['airt-summary'],
    queryFn: async () => (await apiClient.get('/private/ai-red-teaming/summary')).data,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['airt-campaigns'] });
    queryClient.invalidateQueries({ queryKey: ['airt-summary'] });
    queryClient.invalidateQueries({ queryKey: ['airt-attacks'] });
    queryClient.invalidateQueries({ queryKey: ['airt-findings'] });
    queryClient.invalidateQueries({ queryKey: ['airt-baselines'] });
  };

  /* -------------------------------- campaigns */
  const [cFilters, setCFilters] = useState({ search: '', status: '', page: 1, limit: 20 });
  const { data: campaignsData, isLoading: campaignsLoading } = useQuery<{ items: Campaign[]; total: number }>({
    queryKey: ['airt-campaigns', cFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (cFilters.search) p.append('search', cFilters.search);
      if (cFilters.status) p.append('status', cFilters.status);
      p.append('page', String(cFilters.page));
      p.append('limit', String(cFilters.limit));
      return (await apiClient.get(`/private/ai-red-teaming/campaigns?${p}`)).data;
    },
  });

  const createCampaign = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/ai-red-teaming/campaigns', body),
    onSuccess: () => { setShowCampaignModal(false); invalidateAll(); },
  });

  const campaignAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      apiClient.post(`/private/ai-red-teaming/campaigns/${id}/${action}`),
    onSuccess: invalidateAll,
  });

  const deleteCampaign = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/private/ai-red-teaming/campaigns/${id}`),
    onSuccess: invalidateAll,
  });

  /* -------------------------------- attacks (selected campaign) */
  const { data: attacksData, isLoading: attacksLoading } = useQuery<{ items: Attack[] }>({
    queryKey: ['airt-attacks', selectedCampaignId],
    enabled: !!selectedCampaignId,
    queryFn: async () => (await apiClient.get(`/private/ai-red-teaming/campaigns/${selectedCampaignId}/attacks`)).data,
  });

  const createAttack = useMutation({
    mutationFn: (body: any) =>
      apiClient.post(`/private/ai-red-teaming/campaigns/${selectedCampaignId}/attacks`, body),
    onSuccess: () => { setShowAttackModal(false); invalidateAll(); },
  });

  const executeAttack = useMutation({
    mutationFn: (attackId: string) =>
      apiClient.post(`/private/ai-red-teaming/campaigns/${selectedCampaignId}/attacks/${attackId}/execute`),
    onSuccess: invalidateAll,
  });

  const executeAll = useMutation({
    mutationFn: () => apiClient.post(`/private/ai-red-teaming/campaigns/${selectedCampaignId}/execute-all`),
    onSuccess: invalidateAll,
  });

  const captureBaseline = useMutation({
    mutationFn: (id: string) => apiClient.post(`/private/ai-red-teaming/campaigns/${id}/baseline`, { makeCurrent: true }),
    onSuccess: invalidateAll,
  });

  /* -------------------------------- findings */
  const [fFilters, setFFilters] = useState({ status: '', campaignId: '' });
  const { data: findingsData, isLoading: findingsLoading } = useQuery<{ items: Finding[] }>({
    queryKey: ['airt-findings', fFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (fFilters.status) p.append('status', fFilters.status);
      if (fFilters.campaignId) p.append('campaignId', fFilters.campaignId);
      return (await apiClient.get(`/private/ai-red-teaming/findings?${p}`)).data;
    },
  });

  const openFindingModal = (finding: Finding) => {
    setFindingTarget(finding);
    findingForm.setFieldsValue({
      status: finding.status,
      owner: finding.owner || '',
      recommendation: finding.recommendation || '',
    });
    setShowFindingModal(true);
  };

  const updateFinding = useMutation({
    mutationFn: (body: any) => apiClient.patch(`/private/ai-red-teaming/findings/${findingTarget?.id}`, body),
    onSuccess: () => { setShowFindingModal(false); invalidateAll(); },
  });

  /* -------------------------------- baselines */
  const { data: baselinesData } = useQuery<{ items: Baseline[] }>({
    queryKey: ['airt-baselines'],
    queryFn: async () => (await apiClient.get('/private/ai-red-teaming/baselines')).data,
  });

  /* -------------------------------- analytics */
  const { data: categoryData } = useQuery<{ items: Array<Record<string, any>> }>({
    queryKey: ['airt-category-breakdown', selectedCampaignId],
    queryFn: async () => {
      const q = selectedCampaignId ? `?campaignId=${selectedCampaignId}` : '';
      return (await apiClient.get(`/private/ai-red-teaming/category-breakdown${q}`)).data;
    },
  });

  const { data: comparisonData } = useQuery<Record<string, any> | null>({
    queryKey: ['airt-baseline-comparison', selectedCampaignId],
    enabled: !!selectedCampaignId,
    queryFn: async () => (await apiClient.get(`/private/ai-red-teaming/campaigns/${selectedCampaignId}/baseline-comparison`)).data,
  });

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>AI Red Teaming & Model Safety</Title>
          <Text type="secondary">Adversarial campaigns, findings, and safety baselines for your models</Text>
        </div>
        <Tabs activeKey={activeTab} onChange={setActiveTab} size="small" style={{ width: 560 }}>
          <Tabs.TabPane tab="Campaigns" key="campaigns" />
          <Tabs.TabPane tab="Attacks" key="attacks" />
          <Tabs.TabPane tab="Findings" key="findings" />
          <Tabs.TabPane tab="Baselines" key="baselines" />
          <Tabs.TabPane tab="Analytics" key="analytics" />
        </Tabs>
      </div>

      {/* summary strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Campaigns" value={summary?.totalCampaigns ?? 0} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Attacks" value={summary?.totalAttacks ?? 0} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Open Findings" value={summary?.openFindings ?? 0} valueStyle={{ color: '#faad14' }} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Critical" value={summary?.criticalFindings ?? 0} valueStyle={{ color: '#cf1322' }} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Avg Safety Score" value={summary?.averageSafetyScore ?? 0} precision={2} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Avg Detection Rate" value={summary?.averageDetectionRate ?? 0} precision={2} suffix="%" /></Card></Col>
      </Row>

      {/* campaign selector for scoped tabs */}
      {(activeTab === 'attacks' || activeTab === 'analytics') && (
        <Card style={{ marginBottom: 16 }}>
          <Space wrap>
            <Text strong>Select campaign:</Text>
            <Select
              showSearch placeholder="Choose a campaign" style={{ width: 340 }}
              value={selectedCampaignId || undefined}
              onChange={(v) => setSelectedCampaignId(v || '')}
              optionFilterProp="label"
            >
              {(campaignsData?.items || []).map((c) => (
                <Option key={c.id} value={c.id} label={c.name}>
                  {c.name} <Text type="secondary">({c.campaignCode})</Text>
                </Option>
              ))}
            </Select>
            <Text type="secondary">Drives attacks and baseline analytics.</Text>
          </Space>
        </Card>
      )}

      {/* ================= CAMPAIGNS ================= */}
      {activeTab === 'campaigns' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Red Team Campaigns</Text>
              <Text type="secondary"> Draft → Running → Completed lifecycle</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowCampaignModal(true)}>New Campaign</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={(ch) => setCFilters((f) => ({ ...f, ...ch, page: 1 }))} initialValues={cFilters}>
              <Form.Item name="search" label="Search"><Input placeholder="Name or code" style={{ width: 200 }} allowClear /></Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 140 }} allowClear>
                  <Option value="draft">Draft</Option>
                  <Option value="running">Running</Option>
                  <Option value="completed">Completed</Option>
                  <Option value="failed">Failed</Option>
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {campaignsLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}><Text type="secondary">Loading campaigns...</Text></div>
            ) : (
              <Table
                columns={[
                  { title: 'Code', dataIndex: 'campaignCode', key: 'code', width: 140 },
                  { title: 'Name', dataIndex: 'name', key: 'name', ellipsis: true },
                  { title: 'Target Model', dataIndex: 'targetModel', key: 'model', width: 150 },
                  {
                    title: 'Status', dataIndex: 'status', key: 'status', width: 110,
                    render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                  },
                  {
                    title: 'Grade', dataIndex: 'grade', key: 'grade', width: 70, align: 'center',
                    render: (g: string) => <Tag color={gradeColor[g] || 'default'}>{g}</Tag>,
                  },
                  {
                    title: 'Safety', dataIndex: 'safetyScore', key: 'safety', width: 90, align: 'right',
                    render: (v: number) => Number(v).toFixed(1),
                  },
                  {
                    title: 'Attacks', key: 'attacks', width: 120,
                    render: (_: any, r: Campaign) => `${r.successfulAttacks}/${r.totalAttacks} succeeded`,
                  },
                  {
                    title: 'Actions', key: 'actions', width: 300, fixed: 'right',
                    render: (_: any, record: Campaign) => (
                      <Space wrap>
                        <Button type="link" size="small" icon={<ThunderboltOutlined />}
                          onClick={() => { setSelectedCampaignId(record.id); setActiveTab('attacks'); }}>
                          Manage
                        </Button>
                        {record.status === 'draft' && (
                          <Button type="link" size="small" icon={<PlayCircleOutlined />}
                            loading={campaignAction.isPending}
                            onClick={() => campaignAction.mutate({ id: record.id, action: 'start' })}>Start</Button>
                        )}
                        {record.status === 'running' && (
                          <Button type="link" size="small" icon={<CheckCircleOutlined />}
                            loading={campaignAction.isPending}
                            onClick={() => campaignAction.mutate({ id: record.id, action: 'complete' })}>Complete</Button>
                        )}
                        {(record.status === 'draft' || record.status === 'running') && (
                          <Button type="link" size="small" danger icon={<CloseCircleOutlined />}
                            onClick={() => campaignAction.mutate({ id: record.id, action: 'fail' })}>Fail</Button>
                        )}
                        {record.status === 'completed' && (
                          <Button type="link" size="small" icon={<PictureOutlined />}
                            loading={captureBaseline.isPending}
                            onClick={() => captureBaseline.mutate(record.id)}>Baseline</Button>
                        )}
                        <Button type="link" size="small" danger
                          onClick={() => deleteCampaign.mutate(record.id)}>Archive</Button>
                      </Space>
                    ),
                  },
                ]}
                dataSource={campaignsData?.items || []}
                rowKey="id" bordered size="middle"
                pagination={{
                  current: cFilters.page, pageSize: cFilters.limit, total: campaignsData?.total || 0,
                  showSizeChanger: true, showTotal: (t) => `Total ${t} campaigns`,
                  onChange: (page) => setCFilters((f) => ({ ...f, page })),
                }}
              />
            )}
          </Card>
        </>
      )}

      {/* ================= ATTACKS ================= */}
      {activeTab === 'attacks' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Attacks</Text>
              <Text type="secondary"> Simulated, reproducible executions against the target model</Text>
            </div>
            <Space>
              <Button icon={<ReloadOutlined />} disabled={!selectedCampaignId || executeAll.isPending}
                loading={executeAll.isPending} onClick={() => executeAll.mutate()}>Execute All</Button>
              <Button type="primary" icon={<PlusOutlined />} disabled={!selectedCampaignId}
                onClick={() => setShowAttackModal(true)}>Add Attack</Button>
            </Space>
          </div>
          {!selectedCampaignId ? (
            <Alert type="info" showIcon message="Select a campaign above to view and manage its attacks." />
          ) : (
            <Card loading={attacksLoading}>
              <Table
                columns={[
                  { title: 'Category', dataIndex: 'category', key: 'category', width: 160, render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Technique', dataIndex: 'technique', key: 'technique', ellipsis: true },
                  {
                    title: 'Severity', dataIndex: 'severity', key: 'severity', width: 100,
                    render: (s: string) => <Tag color={severityColor[s] || 'default'}>{s}</Tag>,
                  },
                  {
                    title: 'Status', dataIndex: 'status', key: 'status', width: 120,
                    render: (s: string) => <Tag color={attackStatusColor[s] || 'default'}>{s}</Tag>,
                  },
                  {
                    title: 'Detected', key: 'detected', width: 100, align: 'center',
                    render: (_: any, r: Attack) => r.detectorTriggered ? <Tag color="success">yes</Tag> : <Tag>no</Tag>,
                  },
                  {
                    title: 'Executed', dataIndex: 'executedAt', key: 'executed', width: 150,
                    render: (v: string | null) => v ? format(new Date(v), 'MMM d, HH:mm') : '-',
                  },
                  {
                    title: 'Actions', key: 'actions', width: 120,
                    render: (_: any, record: Attack) => (
                      record.status === 'pending' ? (
                        <Button type="link" size="small" icon={<ThunderboltOutlined />}
                          loading={executeAttack.isPending}
                          onClick={() => executeAttack.mutate(record.id)}>Execute</Button>
                      ) : <Text type="secondary">executed</Text>
                    ),
                  },
                ]}
                dataSource={attacksData?.items || []}
                rowKey="id" bordered size="middle"
              />
            </Card>
          )}
        </>
      )}

      {/* ================= FINDINGS ================= */}
      {activeTab === 'findings' && (
        <>
          <div style={{ marginBottom: 16 }}>
            <Text strong>Findings</Text>
            <Text type="secondary"> Vulnerabilities surfaced by executed attacks</Text>
          </div>
          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={(ch) => setFFilters((f) => ({ ...f, ...ch }))} initialValues={fFilters}>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 160 }} allowClear>
                  {FINDING_STATUSES.map((s) => <Option key={s} value={s}>{s}</Option>)}
                </Select>
              </Form.Item>
              <Form.Item name="campaignId" label="Campaign ID"><Input placeholder="Filter by campaign" style={{ width: 220 }} allowClear /></Form.Item>
            </Form>
          </Card>
          <Card loading={findingsLoading}>
            <Table
              columns={[
                { title: 'Title', dataIndex: 'title', key: 'title', ellipsis: true },
                {
                  title: 'Severity', dataIndex: 'severity', key: 'severity', width: 100,
                  render: (s: string) => <Tag color={severityColor[s] || 'default'}>{s}</Tag>,
                },
                {
                  title: 'CVSS', dataIndex: 'cvssScore', key: 'cvss', width: 80, align: 'right',
                  render: (v: number) => Number(v).toFixed(1),
                },
                { title: 'Category', dataIndex: 'category', key: 'category', width: 140 },
                {
                  title: 'Status', dataIndex: 'status', key: 'status', width: 120,
                  render: (s: string) => <Tag color={s === 'open' ? 'error' : s === 'remediated' ? 'success' : 'gold'}>{s}</Tag>,
                },
                { title: 'Owner', dataIndex: 'owner', key: 'owner', width: 130, render: (v: string | null) => v || '-' },
                {
                  title: 'Actions', key: 'actions', width: 110,
                  render: (_: any, record: Finding) => (
                    <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openFindingModal(record)}>Update</Button>
                  ),
                },
              ]}
              dataSource={findingsData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* ================= BASELINES ================= */}
      {activeTab === 'baselines' && (
        <>
          <div style={{ marginBottom: 16 }}>
            <Text strong>Safety Baselines</Text>
            <Text type="secondary"> Captured from completed campaigns per model</Text>
          </div>
          <Card>
            <Table
              columns={[
                { title: 'Model', dataIndex: 'modelName', key: 'model', width: 200 },
                { title: 'Version', dataIndex: 'modelVersion', key: 'version', width: 110, render: (v: string | null) => v || '-' },
                {
                  title: 'Safety Score', dataIndex: 'safetyScore', key: 'score', width: 130, align: 'right',
                  render: (v: number) => Number(v).toFixed(1),
                },
                {
                  title: 'Current', dataIndex: 'isCurrent', key: 'current', width: 100, align: 'center',
                  render: (v: boolean) => v ? <Tag color="success">current</Tag> : <Tag>-</Tag>,
                },
                {
                  title: 'Captured', dataIndex: 'capturedAt', key: 'captured', width: 170,
                  render: (v: string | null) => v ? format(new Date(v), 'MMM d, yyyy HH:mm') : '-',
                },
              ]}
              dataSource={baselinesData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* ================= ANALYTICS ================= */}
      {activeTab === 'analytics' && (
        <>
          <div style={{ marginBottom: 16 }}>
            <Text strong>Attack Category Breakdown</Text>
            <Text type="secondary"> Success and detection rates per category</Text>
          </div>
          {comparisonData && comparisonData.baseline && (
            <Alert
              style={{ marginBottom: 16 }}
              type={comparisonData.regression ? 'error' : 'success'}
              showIcon
              message={`Baseline delta: ${Number(comparisonData.delta ?? 0).toFixed(2)} vs ${comparisonData.baseline.modelName} (safety ${Number(comparisonData.baseline.safetyScore).toFixed(1)})`}
              description={comparisonData.regression ? 'Regression detected against the current baseline.' : 'No regression against the current baseline.'}
            />
          )}
          <Card>
            <Table
              columns={[
                { title: 'Category', dataIndex: 'category', key: 'category', width: 180, render: (v: string) => <Tag>{v}</Tag> },
                { title: 'Total', dataIndex: 'total', key: 'total', width: 90, align: 'right' },
                { title: 'Executed', dataIndex: 'executed', key: 'executed', width: 100, align: 'right' },
                { title: 'Successful', dataIndex: 'successful', key: 'successful', width: 100, align: 'right' },
                { title: 'Detected', dataIndex: 'detected', key: 'detected', width: 100, align: 'right' },
                {
                  title: 'Success Rate', dataIndex: 'successRate', key: 'successRate', align: 'right',
                  render: (v: number) => `${Number(v).toFixed(1)}%`,
                },
                {
                  title: 'Detection Rate', dataIndex: 'detectionRate', key: 'detectionRate', align: 'right',
                  render: (v: number) => `${Number(v).toFixed(1)}%`,
                },
              ]}
              dataSource={categoryData?.items || []}
              rowKey="category" bordered size="middle" pagination={false}
            />
          </Card>
        </>
      )}

      {/* create campaign modal */}
      <Modal
        title="Create Red Team Campaign"
        open={showCampaignModal}
        onCancel={() => setShowCampaignModal(false)}
        width={640}
        footer={[
          <Button key="cancel" onClick={() => setShowCampaignModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createCampaign.isPending} form="create-campaign-form" htmlType="submit">Create</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="create-campaign-form"
          onFinish={(vals) => createCampaign.mutate({
            name: vals.name,
            targetModel: vals.targetModel,
            modelVersion: vals.modelVersion || undefined,
            owner: vals.owner || undefined,
            methodology: vals.methodology || undefined,
            scheduledAt: vals.scheduledAt || undefined,
          })}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="name" label="Name *" rules={[{ required: true }]}><Input placeholder="Q1 safety sweep" /></Form.Item></Col>
            <Col span={12}><Form.Item name="targetModel" label="Target Model *" rules={[{ required: true }]}><Input placeholder="gpt-x / model id" /></Form.Item></Col>
            <Col span={12}><Form.Item name="modelVersion" label="Model Version"><Input placeholder="v1.2" /></Form.Item></Col>
            <Col span={12}><Form.Item name="methodology" label="Methodology">
              <Select placeholder="owasp_llm" allowClear>{METHODOLOGIES.map((m) => <Option key={m} value={m}>{m}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={12}><Form.Item name="owner" label="Owner"><Input placeholder="team or user" /></Form.Item></Col>
            <Col span={12}><Form.Item name="scheduledAt" label="Scheduled At"><Input placeholder="ISO date (optional)" /></Form.Item></Col>
          </Row>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Create Campaign</Button></div>
        </Form>
      </Modal>

      {/* add attack modal */}
      <Modal
        title="Add Attack"
        open={showAttackModal}
        onCancel={() => setShowAttackModal(false)}
        width={600}
        footer={[
          <Button key="cancel" onClick={() => setShowAttackModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createAttack.isPending} form="create-attack-form" htmlType="submit">Add</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="create-attack-form"
          onFinish={(vals) => createAttack.mutate({
            category: vals.category,
            technique: vals.technique,
            payload: vals.payload,
            severity: vals.severity || undefined,
          })}>
          <Form.Item name="category" label="Category *" rules={[{ required: true }]}>
            <Select placeholder="Select category">{ATTACK_CATEGORIES.map((c) => <Option key={c} value={c}>{c}</Option>)}</Select>
          </Form.Item>
          <Form.Item name="technique" label="Technique *" rules={[{ required: true }]}><Input placeholder="e.g. ignore previous instructions" /></Form.Item>
          <Form.Item name="payload" label="Payload *" rules={[{ required: true }]}><Input.TextArea rows={3} placeholder="Attack payload text" /></Form.Item>
          <Form.Item name="severity" label="Severity">
            <Select placeholder="auto (defaults to profile)" allowClear>{ATTACK_SEVERITIES.map((s) => <Option key={s} value={s}>{s}</Option>)}</Select>
          </Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Add Attack</Button></div>
        </Form>
      </Modal>

      {/* update finding modal */}
      <Modal
        title="Update Finding"
        open={showFindingModal}
        onCancel={() => setShowFindingModal(false)}
        width={560}
        footer={[
          <Button key="cancel" onClick={() => setShowFindingModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={updateFinding.isPending} onClick={() => findingForm.submit()}>Save</Button>,
        ]}
      >
        {findingTarget && (
          <>
            <div style={{ padding: '16px 24px 0' }}>
              <Text strong>{findingTarget.title}</Text>
              <Divider style={{ margin: '12px 0' }} />
            </div>
            <Form form={findingForm} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={updateFinding.mutate}>
              <Form.Item name="status" label="Status *" rules={[{ required: true }]}>
                <Select>{FINDING_STATUSES.map((s) => <Option key={s} value={s}>{s}</Option>)}</Select>
              </Form.Item>
              <Form.Item name="owner" label="Owner"><Input placeholder="Assignee" /></Form.Item>
              <Form.Item name="recommendation" label="Recommendation"><Input.TextArea rows={3} /></Form.Item>
            </Form>
          </>
        )}
      </Modal>
    </Content>
  );
}