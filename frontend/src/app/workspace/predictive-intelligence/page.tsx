'use client';

import { useState } from 'react';
import {
  Layout,
  Card,
  Table,
  Button,
  Tag,
  Select,
  Tabs,
  Modal,
  Form,
  Space,
  Typography,
  Row,
  Col,
  Statistic,
  Input,
  InputNumber,
  Switch,
  Popconfirm,
  Drawer,
  Descriptions,
  Alert,
} from 'antd';
import {
  PlusOutlined,
  ThunderboltOutlined,
  LineChartOutlined,
  ExperimentOutlined,
  RocketOutlined,
  ReloadOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useAuthStore } from '@/stores/auth-store';
import {
  predictiveIntelligenceAPI,
  type PredictiveModelRecord,
  type PredictiveForecastRecord,
  type PredictiveScenarioRecord,
  type CreatePredictiveModelPayload,
} from '@/lib/api-client';

const { Title, Text } = Typography;
const { Content } = Layout;

const MODEL_TYPES = ['demand', 'supply', 'price', 'risk', 'anomaly', 'churn', 'revenue'] as const;
const HORIZONS = ['7d', '14d', '30d', '90d', '180d', '365d'] as const;
const SCENARIO_TYPES = ['what_if', 'stress_test', 'monte_carlo', 'sensitivity', 'optimization'] as const;
const SCENARIO_SCOPES = ['enterprise', 'supply_chain', 'procurement', 'finance', 'operations'] as const;

const statusColor: Record<string, string> = {
  draft: 'default',
  training: 'processing',
  trained: 'blue',
  deployed: 'green',
  failed: 'red',
  completed: 'green',
  running: 'processing',
  pending: 'gold',
  validated: 'cyan',
};

const fmtDate = (v?: string) => (v ? format(new Date(v), 'MMM d, yyyy HH:mm') : '-');

export default function PredictiveIntelligencePage() {
  const { user } = useAuthStore();
  const orgId = user?.organization_id || 'default';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('models');
  const [modelFilter, setModelFilter] = useState<string>('');
  const [showModelModal, setShowModelModal] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);
  const [showScenarioModal, setShowScenarioModal] = useState(false);
  const [selectedModel, setSelectedModel] = useState<PredictiveModelRecord | null>(null);
  const [domainResult, setDomainResult] = useState<{ kind: string; rows: any[] } | null>(null);

  const [modelForm] = Form.useForm();
  const [forecastForm] = Form.useForm();
  const [scenarioForm] = Form.useForm();
  const [domainForm] = Form.useForm();

  const { data: models = [], isLoading: modelsLoading } = useQuery<PredictiveModelRecord[]>({
    queryKey: ['predictive-models', orgId, modelFilter],
    queryFn: () =>
      predictiveIntelligenceAPI.getModels({
        organization_id: orgId,
        model_type: modelFilter || undefined,
      }),
  });

  const { data: forecasts = [], isLoading: forecastsLoading } = useQuery<PredictiveForecastRecord[]>({
    queryKey: ['predictive-forecasts', orgId],
    queryFn: () => predictiveIntelligenceAPI.getForecasts({ organization_id: orgId }),
  });

  const { data: scenarios = [], isLoading: scenariosLoading } = useQuery<PredictiveScenarioRecord[]>({
    queryKey: ['predictive-scenarios', orgId],
    queryFn: () => predictiveIntelligenceAPI.getScenarios({ organization_id: orgId }),
  });

  const { data: templates = [] } = useQuery<any[]>({
    queryKey: ['predictive-scenario-templates'],
    queryFn: () => predictiveIntelligenceAPI.getScenarioTemplates(),
  });

  const selectedModelHealth = useQuery({
    queryKey: ['predictive-model-health', selectedModel?.id],
    enabled: Boolean(selectedModel?.id),
    queryFn: () => {
      const end = new Date().toISOString();
      const start = new Date(Date.now() - 30 * 86400_000).toISOString();
      return predictiveIntelligenceAPI.getModelHealth(selectedModel!.id, start, end);
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['predictive-models'] });
    queryClient.invalidateQueries({ queryKey: ['predictive-forecasts'] });
    queryClient.invalidateQueries({ queryKey: ['predictive-scenarios'] });
  };

  const createModelMut = useMutation({
    mutationFn: (vals: any) =>
      predictiveIntelligenceAPI.createModel({
        organization_id: orgId,
        name: vals.name,
        description: vals.description,
        model_type: vals.model_type,
        algorithm: vals.algorithm,
        target_variable: vals.target_variable,
        feature_columns: String(vals.feature_columns || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        tags: vals.tags
          ? String(vals.tags)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      } as CreatePredictiveModelPayload),
    onSuccess: () => {
      setShowModelModal(false);
      modelForm.resetFields();
      invalidateAll();
    },
  });

  const deployModelMut = useMutation({
    mutationFn: (id: string) => predictiveIntelligenceAPI.deployModel(id, orgId),
    onSuccess: invalidateAll,
  });

  const retrainModelMut = useMutation({
    mutationFn: (id: string) => predictiveIntelligenceAPI.retrainModel(id, orgId),
    onSuccess: invalidateAll,
  });

  const deleteModelMut = useMutation({
    mutationFn: (id: string) => predictiveIntelligenceAPI.deleteModel(id),
    onSuccess: invalidateAll,
  });

  const generateForecastMut = useMutation({
    mutationFn: (vals: any) =>
      predictiveIntelligenceAPI.generateForecast({
        organization_id: orgId,
        model_type: vals.model_type,
        entity_type: vals.entity_type,
        entity_id: vals.entity_id,
        horizon: vals.horizon,
        confidence_level: Number(vals.confidence_level ?? 0.95),
      }),
    onSuccess: () => {
      setShowForecastModal(false);
      forecastForm.resetFields();
      invalidateAll();
    },
  });

  const runDomainForecastMut = useMutation({
    mutationFn: async (vals: any) => {
      const horizon = vals.horizon || '30d';
      const confidence_level = Number(vals.confidence_level ?? 0.95);
      switch (vals.domain) {
        case 'demand':
          return {
            kind: 'Demand Forecast',
            rows: await predictiveIntelligenceAPI.generateDemandForecast({
              organization_id: orgId,
              horizon,
              include_promotions: Boolean(vals.flagA),
              include_seasonality: Boolean(vals.flagB),
              include_external_factors: Boolean(vals.flagC),
              confidence_level,
            }),
          };
        case 'supply':
          return {
            kind: 'Supply Forecast',
            rows: await predictiveIntelligenceAPI.generateSupplyForecast({
              organization_id: orgId,
              horizon,
              include_lead_time_variability: Boolean(vals.flagA),
              include_supplier_risk: Boolean(vals.flagB),
              include_market_conditions: Boolean(vals.flagC),
              confidence_level,
            }),
          };
        case 'price':
          return {
            kind: 'Price Forecast',
            rows: await predictiveIntelligenceAPI.generatePriceForecast({
              organization_id: orgId,
              horizon,
              include_commodity_indices: Boolean(vals.flagA),
              include_currency_impact: Boolean(vals.flagB),
              include_supplier_cost_structure: Boolean(vals.flagC),
              include_market_demand: true,
              confidence_level,
            }),
          };
        case 'risk':
          return {
            kind: 'Risk Forecast',
            rows: await predictiveIntelligenceAPI.generateRiskForecast({
              organization_id: orgId,
              horizon,
              include_external_threats: Boolean(vals.flagA),
              include_operational_risks: Boolean(vals.flagB),
              include_financial_risks: Boolean(vals.flagC),
              include_compliance_risks: true,
              include_cyber_risks: true,
              confidence_level,
            }),
          };
        default:
          return {
            kind: 'Anomaly Forecast',
            rows: await predictiveIntelligenceAPI.generateAnomalyForecast({
              organization_id: orgId,
              horizon,
              include_seasonal_patterns: Boolean(vals.flagA),
              include_correlation_patterns: Boolean(vals.flagB),
              include_ml_predictions: Boolean(vals.flagC),
              confidence_level,
            }),
          };
      }
    },
    onSuccess: (res) => {
      setDomainResult({
        kind: res.kind,
        rows: Array.isArray(res.rows) ? res.rows : [res.rows],
      });
      invalidateAll();
    },
  });

  const createScenarioMut = useMutation({
    mutationFn: (vals: any) =>
      predictiveIntelligenceAPI.createScenario({
        organization_id: orgId,
        name: vals.name,
        description: vals.description,
        scenario_type: vals.scenario_type,
        scope: vals.scope,
        base_assumptions: { baseline_growth: Number(vals.baseline_growth ?? 0.05) },
        variable_parameters: [
          {
            name: vals.variable_name || 'demand_shock',
            min: Number(vals.var_min ?? -0.2),
            max: Number(vals.var_max ?? 0.2),
          },
        ],
        iterations: Number(vals.iterations ?? 500),
      }),
    onSuccess: () => {
      setShowScenarioModal(false);
      scenarioForm.resetFields();
      invalidateAll();
    },
  });

  const runScenarioMut = useMutation({
    mutationFn: (id: string) => predictiveIntelligenceAPI.runScenario(id),
    onSuccess: invalidateAll,
  });

  const deployedCount = models.filter((m) => m.status === 'deployed').length;
  const completedScenarios = scenarios.filter((s) => s.status === 'completed').length;

  return (
    <Layout style={{ background: '#f8fafc', minHeight: '100vh' }}>
      <Content style={{ padding: 24 }}>
        <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
          <Col>
            <Title level={3} style={{ margin: 0 }}>
              Predictive Intelligence Studio
            </Title>
            <Text type="secondary">
              Enterprise ML forecasting models, demand/supply/price/risk projections, and Monte Carlo scenario planning
            </Text>
          </Col>
          <Col>
            <Space>
              <Button icon={<PlusOutlined />} onClick={() => setShowForecastModal(true)}>
                Generate Forecast
              </Button>
              <Button icon={<ExperimentOutlined />} onClick={() => setShowScenarioModal(true)}>
                New Scenario
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowModelModal(true)}>
                Register Model
              </Button>
            </Space>
          </Col>
        </Row>

        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={12} md={6}>
            <Card>
              <Statistic title="Registered Models" value={models.length} prefix={<LineChartOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic
                title="Deployed Models"
                value={deployedCount}
                valueStyle={{ color: '#16a34a' }}
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic title="Forecasts Generated" value={forecasts.length} prefix={<ThunderboltOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic
                title="Completed Scenarios"
                value={completedScenarios}
                suffix={`/ ${scenarios.length}`}
                prefix={<ExperimentOutlined />}
              />
            </Card>
          </Col>
        </Row>

        <Card>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'models',
                label: `Predictive Models (${models.length})`,
                children: (
                  <>
                    <Space style={{ marginBottom: 16 }}>
                      <Select
                        allowClear
                        placeholder="Filter by model type"
                        style={{ width: 200 }}
                        value={modelFilter || undefined}
                        onChange={(v) => setModelFilter(v || '')}
                        options={MODEL_TYPES.map((t) => ({ label: t.toUpperCase(), value: t }))}
                      />
                    </Space>
                    <Table
                      rowKey="id"
                      loading={modelsLoading}
                      dataSource={models}
                      columns={[
                        {
                          title: 'Model',
                          dataIndex: 'name',
                          render: (name: string, r: PredictiveModelRecord) => (
                            <Button type="link" style={{ padding: 0 }} onClick={() => setSelectedModel(r)}>
                              {name}
                            </Button>
                          ),
                        },
                        { title: 'Type', dataIndex: 'model_type', render: (v: string) => <Tag>{v}</Tag> },
                        { title: 'Algorithm', dataIndex: 'algorithm' },
                        { title: 'Target', dataIndex: 'target_variable' },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Updated', dataIndex: 'updated_at', render: fmtDate },
                        {
                          title: 'Actions',
                          key: 'actions',
                          render: (_: any, r: PredictiveModelRecord) => (
                            <Space>
                              <Button
                                size="small"
                                icon={<RocketOutlined />}
                                disabled={r.status === 'deployed'}
                                onClick={() => deployModelMut.mutate(r.id)}
                              >
                                Deploy
                              </Button>
                              <Button
                                size="small"
                                icon={<ReloadOutlined />}
                                onClick={() => retrainModelMut.mutate(r.id)}
                              >
                                Retrain
                              </Button>
                              <Popconfirm title="Delete model?" onConfirm={() => deleteModelMut.mutate(r.id)}>
                                <Button size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'forecasts',
                label: `Forecasting Studio (${forecasts.length})`,
                children: (
                  <>
                    <Card size="small" title="Domain Forecast Generator" style={{ marginBottom: 16 }}>
                      <Form
                        form={domainForm}
                        layout="inline"
                        initialValues={{
                          domain: 'demand',
                          horizon: '30d',
                          confidence_level: 0.95,
                          flagA: true,
                          flagB: true,
                          flagC: true,
                        }}
                        onFinish={(vals) => runDomainForecastMut.mutate(vals)}
                      >
                        <Form.Item name="domain" label="Domain">
                          <Select
                            style={{ width: 140 }}
                            options={[
                              { label: 'Demand', value: 'demand' },
                              { label: 'Supply', value: 'supply' },
                              { label: 'Price', value: 'price' },
                              { label: 'Risk', value: 'risk' },
                              { label: 'Anomaly', value: 'anomaly' },
                            ]}
                          />
                        </Form.Item>
                        <Form.Item name="horizon" label="Horizon">
                          <Select
                            style={{ width: 110 }}
                            options={HORIZONS.map((h) => ({ label: h, value: h }))}
                          />
                        </Form.Item>
                        <Form.Item name="confidence_level" label="Confidence">
                          <InputNumber min={0.5} max={0.99} step={0.01} style={{ width: 90 }} />
                        </Form.Item>
                        <Form.Item name="flagA" label="Seasonality/Risk" valuePropName="checked">
                          <Switch />
                        </Form.Item>
                        <Form.Item name="flagB" label="External Signals" valuePropName="checked">
                          <Switch />
                        </Form.Item>
                        <Form.Item>
                          <Button
                            type="primary"
                            htmlType="submit"
                            loading={runDomainForecastMut.isPending}
                            icon={<ThunderboltOutlined />}
                          >
                            Run Projection
                          </Button>
                        </Form.Item>
                      </Form>
                    </Card>

                    {domainResult && (
                      <Alert
                        type="info"
                        showIcon
                        closable
                        onClose={() => setDomainResult(null)}
                        style={{ marginBottom: 16 }}
                        message={`${domainResult.kind}: ${domainResult.rows.length} projection(s) computed`}
                        description={
                          <pre style={{ margin: 0, maxHeight: 160, overflow: 'auto', fontSize: 12 }}>
                            {JSON.stringify(domainResult.rows.slice(0, 3), null, 2)}
                          </pre>
                        }
                      />
                    )}

                    <Table
                      rowKey="id"
                      loading={forecastsLoading}
                      dataSource={forecasts}
                      columns={[
                        { title: 'Type', dataIndex: 'model_type', render: (v: string) => <Tag>{v}</Tag> },
                        { title: 'Entity Type', dataIndex: 'entity_type' },
                        { title: 'Entity ID', dataIndex: 'entity_id' },
                        { title: 'Horizon', dataIndex: 'horizon' },
                        {
                          title: 'Confidence',
                          dataIndex: 'confidence_level',
                          render: (v: number) => `${Math.round((v ?? 0.95) * 100)}%`,
                        },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Created', dataIndex: 'created_at', render: fmtDate },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'scenarios',
                label: `Scenario Planning (${scenarios.length})`,
                children: (
                  <>
                    {templates.length > 0 && (
                      <Alert
                        type="success"
                        style={{ marginBottom: 16 }}
                        message={`${templates.length} predefined scenario templates available: ${templates
                          .slice(0, 4)
                          .map((t: any) => t.name || t.title)
                          .join(', ')}`}
                      />
                    )}
                    <Table
                      rowKey="id"
                      loading={scenariosLoading}
                      dataSource={scenarios}
                      columns={[
                        { title: 'Scenario', dataIndex: 'name' },
                        { title: 'Type', dataIndex: 'scenario_type', render: (v: string) => <Tag>{v}</Tag> },
                        { title: 'Scope', dataIndex: 'scope' },
                        { title: 'Iterations', dataIndex: 'iterations' },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Created', dataIndex: 'created_at', render: fmtDate },
                        {
                          title: 'Action',
                          key: 'action',
                          render: (_: any, r: PredictiveScenarioRecord) => (
                            <Button
                              size="small"
                              type="primary"
                              loading={runScenarioMut.isPending}
                              onClick={() => runScenarioMut.mutate(r.id)}
                            >
                              Run Simulation
                            </Button>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
            ]}
          />
        </Card>

        <Modal
          title="Register Predictive Model"
          open={showModelModal}
          onCancel={() => setShowModelModal(false)}
          onOk={() => modelForm.submit()}
          confirmLoading={createModelMut.isPending}
        >
          <Form
            form={modelForm}
            layout="vertical"
            initialValues={{ model_type: 'demand', algorithm: 'xgboost', feature_columns: 'spend,lead_time,seasonality' }}
            onFinish={(vals) => createModelMut.mutate(vals)}
          >
            <Form.Item name="name" label="Model Name" rules={[{ required: true }]}>
              <Input placeholder="Q4 Demand Elasticity Model" />
            </Form.Item>
            <Form.Item name="model_type" label="Model Type" rules={[{ required: true }]}>
              <Select options={MODEL_TYPES.map((t) => ({ label: t, value: t }))} />
            </Form.Item>
            <Form.Item name="algorithm" label="Algorithm" rules={[{ required: true }]}>
              <Input placeholder="xgboost / prophet / random_forest" />
            </Form.Item>
            <Form.Item name="target_variable" label="Target Variable" rules={[{ required: true }]}>
              <Input placeholder="order_quantity" />
            </Form.Item>
            <Form.Item name="feature_columns" label="Feature Columns (comma-separated)" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Generate Point Forecast"
          open={showForecastModal}
          onCancel={() => setShowForecastModal(false)}
          onOk={() => forecastForm.submit()}
          confirmLoading={generateForecastMut.isPending}
        >
          <Form
            form={forecastForm}
            layout="vertical"
            initialValues={{ model_type: 'demand', entity_type: 'product', horizon: '30d', confidence_level: 0.95 }}
            onFinish={(vals) => generateForecastMut.mutate(vals)}
          >
            <Form.Item name="model_type" label="Model Type" rules={[{ required: true }]}>
              <Select options={MODEL_TYPES.map((t) => ({ label: t, value: t }))} />
            </Form.Item>
            <Form.Item name="entity_type" label="Entity Type" rules={[{ required: true }]}>
              <Input placeholder="product / supplier / category" />
            </Form.Item>
            <Form.Item name="entity_id" label="Entity ID" rules={[{ required: true }]}>
              <Input placeholder="SKU-1001" />
            </Form.Item>
            <Form.Item name="horizon" label="Horizon" rules={[{ required: true }]}>
              <Select options={HORIZONS.map((h) => ({ label: h, value: h }))} />
            </Form.Item>
            <Form.Item name="confidence_level" label="Confidence Level">
              <InputNumber min={0.5} max={0.99} step={0.01} style={{ width: '100%' }} />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Create Predictive Scenario"
          open={showScenarioModal}
          onCancel={() => setShowScenarioModal(false)}
          onOk={() => scenarioForm.submit()}
          confirmLoading={createScenarioMut.isPending}
        >
          <Form
            form={scenarioForm}
            layout="vertical"
            initialValues={{
              scenario_type: 'monte_carlo',
              scope: 'supply_chain',
              iterations: 500,
              baseline_growth: 0.05,
              variable_name: 'lead_time_shock',
              var_min: -0.15,
              var_max: 0.35,
            }}
            onFinish={(vals) => createScenarioMut.mutate(vals)}
          >
            <Form.Item name="name" label="Scenario Name" rules={[{ required: true }]}>
              <Input placeholder="Port Congestion Stress Test" />
            </Form.Item>
            <Form.Item name="scenario_type" label="Scenario Type" rules={[{ required: true }]}>
              <Select options={SCENARIO_TYPES.map((t) => ({ label: t, value: t }))} />
            </Form.Item>
            <Form.Item name="scope" label="Scope" rules={[{ required: true }]}>
              <Select options={SCENARIO_SCOPES.map((s) => ({ label: s, value: s }))} />
            </Form.Item>
            <Form.Item name="iterations" label="Iterations">
              <InputNumber min={10} max={10000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        </Modal>

        <Drawer
          title={selectedModel ? `Model: ${selectedModel.name}` : 'Model Detail'}
          open={Boolean(selectedModel)}
          onClose={() => setSelectedModel(null)}
          width={520}
        >
          {selectedModel && (
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="ID">{selectedModel.id}</Descriptions.Item>
              <Descriptions.Item label="Type">{selectedModel.model_type}</Descriptions.Item>
              <Descriptions.Item label="Algorithm">{selectedModel.algorithm}</Descriptions.Item>
              <Descriptions.Item label="Status">{selectedModel.status}</Descriptions.Item>
              <Descriptions.Item label="Target">{selectedModel.target_variable}</Descriptions.Item>
              <Descriptions.Item label="Features">
                {(selectedModel.feature_columns || []).join(', ')}
              </Descriptions.Item>
              <Descriptions.Item label="Health Report">
                <pre style={{ margin: 0, fontSize: 12 }}>
                  {JSON.stringify(selectedModelHealth.data ?? { status: 'Loading or no telemetry' }, null, 2)}
                </pre>
              </Descriptions.Item>
            </Descriptions>
          )}
        </Drawer>
      </Content>
    </Layout>
  );
}
