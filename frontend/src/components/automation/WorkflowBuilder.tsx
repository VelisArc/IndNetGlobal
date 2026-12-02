'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  WorkflowDefinition,
  WorkflowNode,
  WorkflowEdge,
  WorkflowTrigger,
  WorkflowAction,
  WorkflowCondition,
  WorkflowVariable,
  WorkflowSettings,
  WORKFLOW_TEMPLATES,
  validateWorkflow,
  getAllCategories,
} from '@/lib/automation/engine';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import {
  Plus,
  Minus,
  Trash2,
  Copy,
  Save,
  Play,
  Pause,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Search,
  Filter,
  Tag,
  Zap,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  HelpCircle,
  Download,
  Upload,
  GitBranch,
  ArrowRight,
  GripVertical,
  PanelsTopLeft,
  Layers,
  Link2,
  Code,
  Database,
  Mail,
  Bell,
  UserCheck,
  Timer,
  Split,
  Merge,
  Diamond,
  Circle,
  Square,
  LucideIcon,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';

interface WorkflowBuilderProps {
  initialWorkflow?: Partial<WorkflowDefinition>;
  onSave?: (workflow: WorkflowDefinition) => Promise<void>;
  onDeploy?: (workflow: WorkflowDefinition) => Promise<void>;
  onTest?: (workflow: WorkflowDefinition) => Promise<void>;
  readOnly?: boolean;
}

const NODE_TYPES = [
  { type: 'trigger', label: 'Trigger', icon: Zap, color: 'bg-purple-500', category: 'Triggers' },
  { type: 'action', label: 'Action', icon: ArrowRight, color: 'bg-blue-500', category: 'Actions' },
  { type: 'condition', label: 'Condition', icon: Diamond, color: 'bg-amber-500', category: 'Logic' },
  { type: 'delay', label: 'Delay', icon: Timer, color: 'bg-green-500', category: 'Logic' },
  { type: 'approval', label: 'Approval', icon: UserCheck, color: 'bg-indigo-500', category: 'Logic' },
  { type: 'parallel', label: 'Parallel', icon: Split, color: 'bg-pink-500', category: 'Flow' },
  { type: 'merge', label: 'Merge', icon: Merge, color: 'bg-pink-500', category: 'Flow' },
] as const;

const ACTION_TYPES: { type: WorkflowAction['type']; label: string; icon: LucideIcon; description: string; configFields: string[] }[] = [
  { type: 'api_call', label: 'API Call', icon: Link2, description: 'Make HTTP request to external API', configFields: ['url', 'method', 'headers', 'body'] },
  { type: 'notification', label: 'Notification', icon: Bell, description: 'Send in-app notification', configFields: ['channel', 'template', 'recipients'] },
  { type: 'email', label: 'Email', icon: Mail, description: 'Send email notification', configFields: ['template', 'recipients', 'subject', 'attachments'] },
  { type: 'sms', label: 'SMS', icon: Bell, description: 'Send SMS message', configFields: ['template', 'recipients', 'message'] },
  { type: 'webhook', label: 'Webhook', icon: Link2, description: 'Call webhook URL', configFields: ['url', 'method', 'headers', 'payload'] },
  { type: 'create_record', label: 'Create Record', icon: Database, description: 'Create new record in system', configFields: ['entity', 'fields'] },
  { type: 'update_record', label: 'Update Record', icon: Database, description: 'Update existing record', configFields: ['entity', 'id', 'fields'] },
  { type: 'delete_record', label: 'Delete Record', icon: Trash2, description: 'Delete record', configFields: ['entity', 'id'] },
  { type: 'assign_task', label: 'Assign Task', icon: UserCheck, description: 'Assign task to user/team', configFields: ['assignee', 'title', 'description', 'dueDate'] },
  { type: 'approve', label: 'Approve', icon: CheckCircle, description: 'Approve request automatically', configFields: ['approvalLevel', 'comment'] },
  { type: 'reject', label: 'Reject', icon: XCircle, description: 'Reject request automatically', configFields: ['reason', 'notifyRequester'] },
  { type: 'escalate', label: 'Escalate', icon: AlertTriangle, description: 'Escalate to higher authority', configFields: ['level', 'channels', 'urgency'] },
  { type: 'delay', label: 'Delay', icon: Timer, description: 'Wait for specified duration', configFields: ['duration', 'unit'] },
  { type: 'branch', label: 'Branch', icon: GitBranch, description: 'Conditional branching', configFields: ['condition', 'truePath', 'falsePath'] },
  { type: 'loop', label: 'Loop', icon: GitBranch, description: 'Iterate over collection', configFields: ['collection', 'iterator', 'body'] },
  { type: 'script', label: 'Custom Script', icon: Code, description: 'Execute JavaScript code', configFields: ['script'] },
];

export function WorkflowBuilder({
  initialWorkflow,
  onSave,
  onDeploy,
  onTest,
  readOnly = false,
}: WorkflowBuilderProps) {
  const [workflow, setWorkflow] = useState<WorkflowDefinition>({
    id: initialWorkflow?.id || `wf-${Date.now()}`,
    name: initialWorkflow?.name || 'New Workflow',
    description: initialWorkflow?.description || '',
    version: initialWorkflow?.version || '1.0.0',
    status: initialWorkflow?.status || 'draft',
    category: initialWorkflow?.category || 'General',
    tags: initialWorkflow?.tags || [],
    trigger: initialWorkflow?.trigger || {
      id: 'trigger-1',
      type: 'event',
      event: '',
      description: '',
    },
    nodes: initialWorkflow?.nodes || [
      {
        id: 'trigger-1',
        type: 'trigger',
        position: { x: 100, y: 100 },
        data: initialWorkflow?.trigger || { id: 'trigger-1', type: 'event', event: '', description: '' },
        connections: [],
      },
    ],
    edges: initialWorkflow?.edges || [],
    variables: initialWorkflow?.variables || [],
    secrets: initialWorkflow?.secrets || [],
    settings: initialWorkflow?.settings || {
      maxConcurrentRuns: 10,
      timeoutMinutes: 30,
      enableLogging: true,
      logLevel: 'info',
      notifyOnSuccess: false,
      notifyOnFailure: true,
      notificationChannels: ['email'],
      retryFailedRuns: true,
      maxRetries: 3,
    },
    createdAt: initialWorkflow?.createdAt || new Date(),
    updatedAt: new Date(),
    createdBy: initialWorkflow?.createdBy || 'current-user',
    runCount: initialWorkflow?.runCount || 0,
    successCount: initialWorkflow?.successCount || 0,
    errorCount: initialWorkflow?.errorCount || 0,
  });

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showNodePanel, setShowNodePanel] = useState(false);
  const [showTemplatePanel, setShowTemplatePanel] = useState(false);
  const [activeTab, setActiveTab] = useState<'canvas' | 'variables' | 'settings' | 'versions' | 'logs'>('canvas');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    workflow.nodes.forEach((node) => {
      if (!nodePositions[node.id]) {
        setNodePositions((prev) => ({ ...prev, [node.id]: node.position }));
      }
    });
  }, [workflow.nodes, nodePositions]);

  const updateNodePosition = useCallback((nodeId: string, position: { x: number; y: number }) => {
    setWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, position } : n)),
      updatedAt: new Date(),
    }));
    setNodePositions((prev) => ({ ...prev, [nodeId]: position }));
  }, []);

  const addNode = useCallback((type: WorkflowNode['type'], position: { x: number; y: number }, data?: any) => {
    const newNode: WorkflowNode = {
      id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      position,
      data: data || getDefaultNodeData(type),
      connections: [],
    };
    setWorkflow((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
      updatedAt: new Date(),
    }));
    return newNode.id;
  }, []);

  const deleteNode = useCallback((nodeId: string) => {
    if (workflow.nodes.length <= 1) return;
    setWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      updatedAt: new Date(),
    }));
    setSelectedNodeId(null);
  }, [workflow.nodes.length]);

  const duplicateNode = useCallback((nodeId: string) => {
    const node = workflow.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const newNode: WorkflowNode = {
      ...node,
      id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      position: { x: node.position.x + 50, y: node.position.y + 50 },
      connections: [],
    };
    setWorkflow((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
      updatedAt: new Date(),
    }));
  }, [workflow.nodes]);

  const updateNodeData = useCallback((nodeId: string, data: any) => {
    setWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n)),
      updatedAt: new Date(),
    }));
  }, []);

  const addEdge = useCallback((source: string, target: string, sourceHandle?: string, targetHandle?: string) => {
    if (source === target) return;
    const exists = workflow.edges.some((e) => e.source === source && e.target === target);
    if (exists) return;
    const newEdge: WorkflowEdge = {
      id: `edge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      source,
      target,
      sourceHandle,
      targetHandle,
    };
    setWorkflow((prev) => ({
      ...prev,
      edges: [...prev.edges, newEdge],
      nodes: prev.nodes.map((n) =>
        n.id === source ? { ...n, connections: [...n.connections, target] } : n
      ),
      updatedAt: new Date(),
    }));
    setConnectingFrom(null);
  }, [workflow.edges]);

  const deleteEdge = useCallback((edgeId: string) => {
    setWorkflow((prev) => {
      const edge = prev.edges.find((e) => e.id === edgeId);
      return {
        ...prev,
        edges: prev.edges.filter((e) => e.id !== edgeId),
        nodes: edge
          ? prev.nodes.map((n) =>
              n.id === edge.source
                ? { ...n, connections: n.connections.filter((c) => c !== edge.target) }
                : n
            )
          : prev.nodes,
        updatedAt: new Date(),
      };
    });
    setSelectedEdgeId(null);
  }, []);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (connectingFrom) {
      setConnectingFrom(null);
    }
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }, [connectingFrom]);

  const handleNodeMouseDown = useCallback((e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    if (e.button === 0 && !e.shiftKey) {
      setSelectedNodeId(nodeId);
      setConnectingFrom(null);
    }
  }, []);

  const handleHandleMouseDown = useCallback((e: React.MouseEvent, nodeId: string, handleType: 'source' | 'target') => {
    e.stopPropagation();
    e.preventDefault();
    if (handleType === 'source') {
      setConnectingFrom(nodeId);
    }
  }, []);

  const handleHandleMouseUp = useCallback((e: React.MouseEvent, nodeId: string, handleType: 'source' | 'target') => {
    e.stopPropagation();
    if (connectingFrom && handleType === 'target' && connectingFrom !== nodeId) {
      addEdge(connectingFrom, nodeId);
    }
    setConnectingFrom(null);
  }, [connectingFrom, addEdge]);

  const validate = useCallback(() => {
    const result = validateWorkflow(workflow);
    if (result.valid) {
      toast.success('Workflow is valid');
    } else {
      toast.error(`Validation failed: ${result.errors.join(', ')}`);
    }
    return result;
  }, [workflow]);

  const handleSave = async () => {
    const validation = validate();
    if (!validation.valid) return;
    if (onSave) {
      await onSave(workflow);
      toast.success('Workflow saved');
    }
  };

  const handleDeploy = async () => {
    const validation = validate();
    if (!validation.valid) return;
    if (onDeploy) {
      await onDeploy({ ...workflow, status: 'active' });
      toast.success('Workflow deployed');
    }
  };

  const handleTest = async () => {
    const validation = validate();
    if (!validation.valid) return;
    if (onTest) {
      await onTest(workflow);
      toast.success('Test execution started');
    }
  };

  const applyTemplate = (templateId: string) => {
    const template = WORKFLOW_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    const newWorkflow: WorkflowDefinition = {
      ...workflow,
      ...template.definition,
      id: workflow.id,
      name: template.name,
      description: template.description,
      category: template.category,
      nodes: template.definition.nodes?.map((n, i) => ({
        ...n,
        id: n.id.replace(/^node-/, `node-${Date.now()}-${i}-`),
        position: { x: n.position.x, y: n.position.y + i * 100 },
      })) || [],
      edges: template.definition.edges?.map((e, i) => ({
        ...e,
        id: e.id.replace(/^edge-/, `edge-${Date.now()}-${i}-`),
      })) || [],
      updatedAt: new Date(),
    } as WorkflowDefinition;
    setWorkflow(newWorkflow);
    setShowTemplatePanel(false);
    toast.success(`Applied template: ${template.name}`);
  };

  const filteredNodeTypes = NODE_TYPES.filter((nt) =>
    nt.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    nt.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredActions = ACTION_TYPES.filter((at) =>
    at.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    at.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId);
  const selectedEdge = workflow.edges.find((e) => e.id === selectedEdgeId);

  return (
    <div className="h-full flex flex-col bg-white">
      <Toaster position="top-right" />

      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Input
            value={workflow.name}
            onChange={(e) => setWorkflow((p) => ({ ...p, name: e.target.value, updatedAt: new Date() }))}
            className="w-64 text-lg font-bold bg-transparent border-none focus:ring-0"
            placeholder="Workflow name"
            disabled={readOnly}
          />
          <Badge variant="outline" className="text-xs">
            {workflow.status}
          </Badge>
          <Badge variant="secondary" className="text-xs">
            v{workflow.version}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="hidden md:flex">
            <TabsTrigger value="canvas">Canvas</TabsTrigger>
            <TabsTrigger value="variables">Variables</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </Tabs>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<PanelsTopLeft className="h-4 w-4" />}>
                Templates
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto p-2">
              <div className="flex items-center justify-between mb-2 px-2">
                <Input placeholder="Search templates..." className="text-sm" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              </div>
              {getAllCategories().map((category) => (
                <div key={category} className="mb-3">
                  <p className="text-xs font-semibold uppercase text-slate-500 px-2 mb-1">{category}</p>
                  {WORKFLOW_TEMPLATES.filter((t) => t.category === category && t.name.toLowerCase().includes(searchQuery.toLowerCase())).map((template) => (
                    <DropdownMenuItem key={template.id} onClick={() => applyTemplate(template.id)} className="px-2 py-1.5 text-sm flex items-center gap-2">
                      <span className="text-lg">{template.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{template.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{template.description}</p>
                      </div>
                      <Badge variant="outline" className="text-[9px]">{template.usageCount} uses</Badge>
                    </DropdownMenuItem>
                  ))}
                </div>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip content="Validate">
            <Button variant="outline" size="icon" onClick={validate} disabled={readOnly}>
              <CheckCircle className="h-4 w-4" />
            </Button>
          </Tooltip>
          {!readOnly && (
            <>
              <Button variant="outline" size="sm" onClick={handleSave} leftIcon={<Save className="h-4 w-4" />}>
                Save
              </Button>
              <Button variant="outline" size="sm" onClick={handleTest} leftIcon={<Play className="h-4 w-4" />}>
                Test
              </Button>
              <Button variant="default" size="sm" onClick={handleDeploy} leftIcon={<Zap className="h-4 w-4" />}>
                Deploy
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-80 border-r border-slate-200 bg-slate-50 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200">
            <Input
              placeholder="Search nodes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              className="text-sm"
            />
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-4">
              {Object.entries(
                NODE_TYPES.reduce((acc, nt) => {
                  const category = nt.category;
                  if (!acc[category]) acc[category] = [];
                  acc[category].push(nt);
                  return acc;
                }, {} as Record<string, (typeof NODE_TYPES)[number][]>)
              ).map(([category, categoryNodes]) => (
                <div key={category}>
                  <p className="text-xs font-semibold uppercase text-slate-500 mb-2 px-1">{category}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {categoryNodes
                      .filter((nt) =>
                        nt.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        nt.category.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((nt) => (
                        <button
                          key={nt.type}
                          onClick={() => {
                            const canvas = canvasRef.current;
                            if (canvas) {
                              const rect = canvas.getBoundingClientRect();
                              addNode(nt.type, { x: rect.width / 2 - 100, y: 200 });
                            }
                          }}
                          disabled={readOnly}
                          className="p-2 border border-slate-200 rounded-lg text-left hover:bg-white hover:border-slate-400 transition-colors group flex items-center gap-2"
                        >
                          <span className={`h-8 w-8 rounded-lg flex items-center justify-center ${nt.color} text-white`}>
                            <nt.icon className="h-4 w-4" />
                          </span>
                          <span className="text-sm font-medium text-slate-900">{nt.label}</span>
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        <div className="flex-1 relative overflow-hidden">
          <div
            ref={canvasRef}
            className="absolute inset-0 bg-white"
            onClick={handleCanvasClick}
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setViewport((v) => ({
                  ...v,
                  zoom: Math.max(0.1, Math.min(3, v.zoom - e.deltaY * 0.001)),
                }));
              }
            }}
          >
            <svg className="w-full h-full" style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, transformOrigin: '0 0' }}>
              <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
                </marker>
              </defs>
              {workflow.edges.map((edge) => {
                const sourceNode = workflow.nodes.find((n) => n.id === edge.source);
                const targetNode = workflow.nodes.find((n) => n.id === edge.target);
                if (!sourceNode || !targetNode) return null;
                const sx = sourceNode.position.x + 220;
                const sy = sourceNode.position.y + 40;
                const tx = targetNode.position.x;
                const ty = targetNode.position.y + 40;
                const cx = (sx + tx) / 2;
                const isSelected = selectedEdgeId === edge.id;
                return (
                  <g key={edge.id}>
                    <path
                      d={`M${sx} ${sy} C${cx} ${sy}, ${cx} ${ty}, ${tx} ${ty}`}
                      stroke={isSelected ? '#0f172a' : '#94a3b8'}
                      strokeWidth={isSelected ? 3 : 2}
                      fill="none"
                      markerEnd="url(#arrowhead)"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeId(null);
                      }}
                    />
                    {edge.label && (
                      <text x={cx} y={(sy + ty) / 2 - 5} textAnchor="middle" fontSize="10" fill="#64748b">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
              {connectingFrom && (() => {
                const src = workflow.nodes.find((n) => n.id === connectingFrom);
                const sx = (src?.position.x ?? 0) + 220;
                const sy = (src?.position.y ?? 0) + 40;
                const cx = (sx + 200) / 2;
                return (
                  <path
                    d={`M${sx} ${sy} C${cx} ${sy}, ${cx} 200, 200 200`}
                    stroke="#2563eb"
                    strokeWidth={2}
                    strokeDasharray="5,5"
                    fill="none"
                    markerEnd="url(#arrowhead)"
                    pointerEvents="none"
                  />
                );
              })()}
            </svg>
            {workflow.nodes.map((node) => (
              <WorkflowNodeComponent
                key={node.id}
                node={node}
                isSelected={selectedNodeId === node.id}
                isConnecting={connectingFrom === node.id}
                onSelect={(id) => setSelectedNodeId(id)}
                onDrag={(id, pos) => updateNodePosition(id, pos)}
                onConnect={(id) => setConnectingFrom(id)}
                onDisconnect={(edgeId) => deleteEdge(edgeId)}
                readOnly={readOnly}
              />
            ))}
          </div>
        </div>

        <div className="w-80 border-l border-slate-200 bg-slate-50 flex flex-col overflow-hidden">
          {selectedNode && (
            <NodePropertiesPanel
              node={selectedNode}
              workflow={workflow}
              onUpdate={updateNodeData}
              onDelete={() => deleteNode(selectedNode.id)}
              onDuplicate={() => duplicateNode(selectedNode.id)}
              actionTypes={ACTION_TYPES}
              readOnly={readOnly}
            />
          )}
          {selectedEdge && !selectedNode && (
            <EdgePropertiesPanel edge={selectedEdge} onDelete={() => deleteEdge(selectedEdge.id)} readOnly={readOnly} />
          )}
          {!selectedNode && !selectedEdge && (
            <div className="flex-1 flex items-center justify-center p-4 text-slate-500">
              <p className="text-sm">Select a node or edge to edit properties</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WorkflowNodeComponent({
  node,
  isSelected,
  isConnecting,
  onSelect,
  onDrag,
  onConnect,
  onDisconnect,
  readOnly,
}: {
  node: WorkflowNode;
  isSelected: boolean;
  isConnecting: boolean;
  onSelect: (id: string) => void;
  onDrag: (id: string, pos: { x: number; y: number }) => void;
  onConnect: (id: string) => void;
  onDisconnect: (edgeId: string) => void;
  readOnly: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const nodeTypeInfo = NODE_TYPES.find((nt) => nt.type === node.type);
  const actionTypeInfo = node.type === 'action' ? ACTION_TYPES.find((at) => at.type === node.data?.type) : null;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (readOnly) return;
    if (e.target instanceof HTMLElement && (e.target.closest('.node-handle') || e.target.closest('.node-action-btn'))) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX - node.position.x, y: e.clientY - node.position.y };
    onSelect(node.id);
    e.stopPropagation();
  };

  useEffect(() => {
    if (dragging) {
      const handleMove = (e: MouseEvent) => {
        onDrag(node.id, { x: e.clientX - dragStartRef.current.x, y: e.clientY - dragStartRef.current.y });
      };
      const handleUp = () => setDragging(false);
      window.addEventListener('mousemove', handleMove);
      window.addEventListener('mouseup', handleUp);
      return () => {
        window.removeEventListener('mousemove', handleMove);
        window.removeEventListener('mouseup', handleUp);
      };
    }
  }, [dragging, node.id, onDrag]);

  return (
    <g
      transform={`translate(${node.position.x}, ${node.position.y})`}
      onMouseDown={handleMouseDown}
      style={{ cursor: dragging ? 'grabbing' : 'grab' }}
    >
      <rect
        x="0"
        y="0"
        width="220"
        height="80"
        rx="8"
        fill={isSelected ? '#fef3c7' : isConnecting ? '#dbeafe' : 'white'}
        stroke={isSelected ? '#f59e0b' : isConnecting ? '#2563eb' : '#e2e8f0'}
        strokeWidth={isSelected || isConnecting ? 2 : 1}
        filter="drop-shadow(0 2px 4px rgba(0,0,0,0.1))"
      />
      <rect
        x="0"
        y="0"
        width="220"
        height="32"
        rx="8"
        fill={nodeTypeInfo?.color || '#64748b'}
      />
      <text x="10" y="21" fill="white" fontSize="12" fontWeight="bold" fontFamily="system-ui">
        {nodeTypeInfo?.label || node.type}
      </text>
      <text x="210" y="21" fill="white" fontSize="10" fontFamily="system-ui" textAnchor="end">
        {actionTypeInfo?.label || (node.data?.name ? node.data.name.slice(0, 15) : '')}
      </text>
      <circle
        className="node-handle"
        cx="220"
        cy="40"
        r="8"
        fill="#2563eb"
        stroke="white"
        strokeWidth={2}
        style={{ cursor: 'crosshair' }}
        onMouseDown={(e) => {
          e.stopPropagation();
          onConnect(node.id);
        }}
      />
      <circle
        className="node-handle"
        cx="0"
        cy="40"
        r="8"
        fill="#2563eb"
        stroke="white"
        strokeWidth={2}
        style={{ cursor: 'crosshair' }}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onMouseUp={(e) => {
          e.stopPropagation();
        }}
      />
      {!readOnly && (
        <g transform="translate(185, 2)">
          <rect x="0" y="0" width="30" height="26" rx="4" fill="rgba(0,0,0,0.05)" />
          <text x="15" y="17" textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="system-ui" pointerEvents="none">⋮</text>
        </g>
      )}
    </g>
  );
}

function NodePropertiesPanel({
  node,
  workflow,
  onUpdate,
  onDelete,
  onDuplicate,
  actionTypes,
  readOnly,
}: {
  node: WorkflowNode;
  workflow: WorkflowDefinition;
  onUpdate: (nodeId: string, data: any) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  actionTypes: typeof ACTION_TYPES;
  readOnly: boolean;
}) {
  const [expandedSections, setExpandedSections] = useState({ general: true, config: true, advanced: false });

  return (
    <div className="flex-1 flex flex-col overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Node Properties</h3>
        <div className="flex gap-1">
          {!readOnly && (
            <>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onDuplicate} title="Duplicate">
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={onDelete} title="Delete">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setExpandedSections((p) => ({ ...p, general: !p.general }))}
            className="w-full px-3 py-2 bg-slate-50 flex items-center justify-between text-left"
          >
            <span className="font-medium text-slate-900">General</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.general ? 'rotate-180' : ''}`} />
          </button>
          {expandedSections.general && (
            <div className="p-3 space-y-3 border-t border-slate-200">
              <div>
                <label className="text-xs font-medium text-slate-500">Node Name</label>
                <Input
                  value={node.data.name || ''}
                  onChange={(e) => onUpdate(node.id, { ...node.data, name: e.target.value })}
                  placeholder="Enter node name"
                  className="mt-1"
                  disabled={readOnly}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Description</label>
                <Textarea
                  value={node.data.description || ''}
                  onChange={(e) => onUpdate(node.id, { ...node.data, description: e.target.value })}
                  placeholder="Node description"
                  className="mt-1"
                  rows={2}
                  disabled={readOnly}
                />
              </div>
              {node.type === 'action' && (
                <div>
                  <label className="text-xs font-medium text-slate-500">Action Type</label>
                  <Select
                    value={node.data.type || ''}
                    onValueChange={(value) => onUpdate(node.id, { ...node.data, type: value, config: {} })}
                    disabled={readOnly}
                    className="mt-1"
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select action type" />
                    </SelectTrigger>
                    <SelectContent>
                      {actionTypes.map((at) => (
                        <SelectItem key={at.type} value={at.type}>
                          <div className="flex items-center gap-2">
                            <at.icon className="h-4 w-4" />
                            <span>{at.label}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
        </div>

        {node.type === 'action' && node.data.type && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setExpandedSections((p) => ({ ...p, config: !p.config }))}
              className="w-full px-3 py-2 bg-slate-50 flex items-center justify-between text-left"
            >
              <span className="font-medium text-slate-900">Configuration</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.config ? 'rotate-180' : ''}`} />
            </button>
            {expandedSections.config && (
              <div className="p-3 space-y-3 border-t border-slate-200">
                <ActionConfigEditor
                  actionType={node.data.type}
                  config={node.data.config || {}}
                  onChange={(config) => onUpdate(node.id, { ...node.data, config })}
                  readOnly={readOnly}
                />
              </div>
            )}
          </div>
        )}

        {!readOnly && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setExpandedSections((p) => ({ ...p, advanced: !p.advanced }))}
              className="w-full px-3 py-2 bg-slate-50 flex items-center justify-between text-left"
            >
              <span className="font-medium text-slate-900">Advanced</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.advanced ? 'rotate-180' : ''}`} />
            </button>
            {expandedSections.advanced && (
              <div className="p-3 space-y-3 border-t border-slate-200">
                <div>
                  <label className="text-xs font-medium text-slate-500">Retry Policy</label>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <Input placeholder="Max Attempts" value={node.data.retryPolicy?.maxAttempts || 3} onChange={(e) => onUpdate(node.id, { ...node.data, retryPolicy: { ...node.data.retryPolicy, maxAttempts: Number(e.target.value) } })} type="number" className="text-sm" />
                    <Input placeholder="Initial Delay (ms)" value={node.data.retryPolicy?.initialDelayMs || 1000} onChange={(e) => onUpdate(node.id, { ...node.data, retryPolicy: { ...node.data.retryPolicy, initialDelayMs: Number(e.target.value) } })} type="number" className="text-sm" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Timeout (ms)</label>
                  <Input placeholder="30000" value={node.data.timeout || 30000} onChange={(e) => onUpdate(node.id, { ...node.data, timeout: Number(e.target.value) })} type="number" className="mt-1 text-sm" />
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={node.data.continueOnError || false} onChange={(e) => onUpdate(node.id, { ...node.data, continueOnError: e.target.checked })} className="h-4 w-4" />
                    Continue on error
                  </label>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ActionConfigEditor({
  actionType,
  config,
  onChange,
  readOnly,
}: {
  actionType: WorkflowAction['type'];
  config: Record<string, any>;
  onChange: (config: Record<string, any>) => void;
  readOnly: boolean;
}) {
  const actionInfo = ACTION_TYPES.find((at) => at.type === actionType);
  if (!actionInfo) return <p className="text-sm text-slate-500">Select an action type to configure</p>;

  return (
    <div className="space-y-3">
      {actionInfo.configFields.map((field) => (
        <div key={field}>
          <label className="text-xs font-medium text-slate-500 capitalize">{field.replace(/_/g, ' ')}</label>
          {field === 'script' ? (
            <Textarea
              value={config[field] || ''}
              onChange={(e) => onChange({ ...config, [field]: e.target.value })}
              placeholder="// Enter JavaScript code"
              className="mt-1 font-mono text-sm"
              rows={6}
              disabled={readOnly}
            />
          ) : field === 'method' ? (
            <Select value={config[field] || 'POST'} onValueChange={(v) => onChange({ ...config, [field]: v })} disabled={readOnly} className="mt-1">
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : field === 'channel' ? (
            <Select value={config[field] || 'in_app'} onValueChange={(v) => onChange({ ...config, [field]: v })} disabled={readOnly} className="mt-1">
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['in_app', 'email', 'slack', 'sms', 'push'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : field === 'urgency' ? (
            <Select value={config[field] || 'medium'} onValueChange={(v) => onChange({ ...config, [field]: v })} disabled={readOnly} className="mt-1">
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['low', 'medium', 'high', 'critical'].map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : field === 'unit' ? (
            <Select value={config[field] || 'minutes'} onValueChange={(v) => onChange({ ...config, [field]: v })} disabled={readOnly} className="mt-1">
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['seconds', 'minutes', 'hours', 'days'].map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={config[field] || ''}
              onChange={(e) => onChange({ ...config, [field]: e.target.value })}
              placeholder={`Enter ${field}`}
              className="mt-1"
              disabled={readOnly}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function EdgePropertiesPanel({
  edge,
  onDelete,
  readOnly,
}: {
  edge: WorkflowEdge;
  onDelete: () => void;
  readOnly: boolean;
}) {
  return (
    <div className="flex-1 flex flex-col overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Edge Properties</h3>
        {!readOnly && (
          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={onDelete} title="Delete">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium text-slate-500">Condition (optional)</label>
          <Input
            value={edge.condition || ''}
            onChange={(e) => {}}
            placeholder="e.g., variables.approved === true"
            className="mt-1 text-sm"
            disabled
          />
          <p className="text-[10px] text-slate-500 mt-1">Edge conditions are evaluated at runtime</p>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Label</label>
          <Input
            value={edge.label || ''}
            onChange={(e) => {}}
            placeholder="Optional label"
            className="mt-1 text-sm"
            disabled
          />
        </div>
        <div className="text-sm text-slate-500">
          <p>Source: {edge.source}</p>
          <p>Target: {edge.target}</p>
        </div>
      </div>
    </div>
  );
}

function ScrollArea({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`${className || ''} overflow-y-auto`}>{children}</div>;
}

function getDefaultNodeData(type: WorkflowNode['type']): any {
  switch (type) {
    case 'trigger':
      return { id: `trigger-${Date.now()}`, type: 'event', event: '', description: '' };
    case 'action':
      return { type: 'notification', name: 'New Action', description: '', config: {}, retryPolicy: { maxAttempts: 3, backoffMultiplier: 2, initialDelayMs: 1000, maxDelayMs: 30000 }, timeout: 30000, continueOnError: false };
    case 'condition':
      return { field: '', operator: 'equals', value: '' };
    case 'delay':
      return { duration: 1, unit: 'hours' };
    case 'approval':
      return { approvers: [], required: 'all' };
    case 'parallel':
      return { branches: [] };
    case 'merge':
      return { strategy: 'wait_all' };
    default:
      return {};
  }
}