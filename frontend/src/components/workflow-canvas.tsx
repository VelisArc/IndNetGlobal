'use client';

import React, {
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
} from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  Toggle,
  ToggleGroup,
  ToggleItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui';
import { Plus, Play, Save, Trash2, Zap, ArrowRight, Settings } from 'lucide-react';

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'action' | 'condition' | 'delay' | 'approval' | 'webhook';
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
}

interface WorkflowCanvasProps {
  initialNodes?: WorkflowNode[];
  initialEdges?: WorkflowEdge[];
  onSave?: (nodes: WorkflowNode[], edges: WorkflowEdge[]) => void;
  onRun?: () => void;
}

export function WorkflowCanvas({
  initialNodes = [],
  initialEdges = [],
  onSave,
  onRun,
}: WorkflowCanvasProps) {
  const [nodes, setNodes] = useState<WorkflowNode[]>(initialNodes);
  const [edges, setEdges] = useState<WorkflowEdge[]>(initialEdges);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  const addNode = useCallback((type: WorkflowNode['type']) => {
    const newNode: WorkflowNode = {
      id: crypto.randomUUID(),
      type,
      name: `${type.charAt(0).toUpperCase() + type.slice(1)} Step`,
      position: { x: 200, y: 200 },
      config: {},
    };
    setNodes((prev) => [...prev, newNode]);
  }, []);

  const deleteNode = useCallback((id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((prev) => prev.filter((e) => e.source !== id && e.target !== id));
    if (selectedNode === id) setSelectedNode(null);
  }, [selectedNode]);

  const addEdge = useCallback((source: string, target: string) => {
    const newEdge: WorkflowEdge = {
      id: crypto.randomUUID(),
      source,
      target,
    };
    setEdges((prev) => [...prev, newEdge]);
  }, []);

  const updateNodeConfig = useCallback((id: string, config: Record<string, unknown>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, config } : n)),
    );
  }, []);

  const handleSave = useCallback(() => {
    onSave?.(nodes, edges);
  }, [nodes, edges, onSave]);

  const handleRun = useCallback(() => {
    setIsRunning(true);
    onRun?.();
    setTimeout(() => setIsRunning(false), 2000);
  }, [onRun]);

  const nodeTypes = useMemo(
    () => [
      { type: 'trigger' as const, label: 'Trigger', color: 'bg-blue-100 text-blue-700' },
      { type: 'action' as const, label: 'Action', color: 'bg-green-100 text-green-700' },
      { type: 'condition' as const, label: 'Condition', color: 'bg-yellow-100 text-yellow-700' },
      { type: 'delay' as const, label: 'Delay', color: 'bg-purple-100 text-purple-700' },
      { type: 'approval' as const, label: 'Approval', color: 'bg-orange-100 text-orange-700' },
      { type: 'webhook' as const, label: 'Webhook', color: 'bg-indigo-100 text-indigo-700' },
    ],
    [],
  );

  return (
    <div className="flex flex-col h-full bg-gray-50 border rounded-lg overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b bg-white">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-600">
            <Zap size={16} />
          </div>
          <h2 className="font-semibold text-gray-900">Workflow Builder</h2>
        </div>
        <ToggleGroup type="single" size="sm">
          <ToggleItem value="design" className="flex items-center gap-2">
            <Settings size={14} /> Design
          </ToggleItem>
          <ToggleItem value="runs" className="flex items-center gap-2">
            <ArrowRight size={14} /> Runs
          </ToggleItem>
        </ToggleGroup>
      </div>

      <div className="flex-1 relative overflow-hidden bg-white">
        {/* Node Palette */}
        <div className="absolute left-0 top-0 bottom-0 w-64 bg-gray-50 border-r border-gray-200 p-4 z-10">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Node Types</h3>
          <div className="space-y-2">
            {nodeTypes.map((nt) => (
              <Button
                key={nt.type}
                onClick={() => addNode(nt.type)}
                variant="outline"
                className="w-full justify-start text-sm gap-2 border-gray-200"
              >
                <span className={`w-2 h-2 rounded-full ${nt.color.split(' ')[0]}`} />
                {nt.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Canvas */}
        <div className="absolute inset-0 overflow-auto relative" ref={canvasRef}>
          <div
            className="relative w-[2000px] h-[2000px] bg-gray-50"
            style={{
              backgroundImage: `radial-gradient(#e5e7eb 1px, transparent 1px)`,
              backgroundSize: '40px 40px',
            }}
          >
            {/* Edges */}
            {edges.map((edge) => {
              const sourceNode = nodes.find((n) => n.id === edge.source);
              const targetNode = nodes.find((n) => n.id === edge.target);
              if (!sourceNode || !targetNode) return null;

              return (
                <svg
                  key={edge.id}
                  className="absolute"
                  style={{
                    top: sourceNode.position.y + 20,
                    left: sourceNode.position.x + 100,
                    width: Math.abs(targetNode.position.x - sourceNode.position.x),
                    height: Math.abs(targetNode.position.y - sourceNode.position.y),
                  }}
                >
                  <path
                    d={`M0,0 C${(targetNode.position.x - sourceNode.position.x) / 2},${targetNode.position.y - sourceNode.position.y} ${targetNode.position.x - sourceNode.position.x},0 ${targetNode.position.x - sourceNode.position.x},${targetNode.position.y - sourceNode.position.y}`}
                    stroke="#94a3b8"
                    strokeWidth="2"
                    fill="none"
                    className="transition-colors hover:stroke-indigo-500"
                  />
                </svg>
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => (
              <div
                key={node.id}
                className="absolute cursor-move z-20"
                style={{
                  left: node.position.x,
                  top: node.position.y,
                }}
              >
                <Card className="w-64 shadow-md border-gray-200">
                  <CardHeader className="px-3 py-2 flex items-center justify-between bg-gray-50 border-b">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${node.type === 'trigger' ? 'bg-blue-100 text-blue-700' : node.type === 'action' ? 'bg-green-100 text-green-700' : node.type === 'condition' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'}`}
                      >
                        {node.type}
                      </span>
                      {selectedNode === node.id && (
                        <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                      )}
                    </div>
                    <Button
                      size="icon"
                      onClick={() => setSelectedNode(node.id)}
                      className="h-6 w-6 p-1 opacity-0 hover:opacity-100 group-hover:opacity-100"
                    >
                      <Settings size={12} />
                    </Button>
                  </CardHeader>
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-900 truncate">
                        {node.name}
                      </span>
                      <Button
                        size="icon"
                        variant="destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNode(node.id);
                        }}
                        className="h-6 w-6 p-1"
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="p-4 border-t bg-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Separator orientation="vertical" className="h-4" />
            <span className="text-xs text-gray-500">
              {nodes.length} nodes • {edges.length} connections
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={handleSave}
              disabled={isRunning}
              className="flex items-center gap-2"
            >
              <Save size={14} /> Save Workflow
            </Button>
            <Button
              onClick={handleRun}
              disabled={isRunning || nodes.length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 flex items-center gap-2"
            >
              <Play size={14} /> {isRunning ? 'Running...' : 'Run Workflow'}
            </Button>
          </div>
        </div>

        {selectedNode && (
          <div className="mt-4 p-4 border rounded-lg bg-gray-50">
            <h4 className="text-sm font-semibold text-gray-900 mb-2">Node Configuration</h4>
            <div className="space-y-3">
              <label className="text-xs font-medium text-gray-500">Node Name</label>
              <input
                className="w-full px-3 py-2 border rounded-md text-sm bg-white"
                defaultValue={nodes.find((n) => n.id === selectedNode)?.name}
              />
              <Separator />
              <label className="text-xs font-medium text-gray-500">Configuration</label>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span>Configure node settings in the properties panel</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}