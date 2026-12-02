"use client";

import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Play, Pause, Square, Save } from 'lucide-react';
import { CreateSupplyChainOrchestrationDto, OrchestrationStatus } from '@/lib/supply-chain-orchestration';

interface OrchestrationBuilderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingOrchestration?: any;
  onSave: (orchestration: CreateSupplyChainOrchestrationDto) => void;
}

export function OrchestrationBuilder({ 
  open, 
  onOpenChange, 
  existingOrchestration,
  onSave 
}: OrchestrationBuilderProps) {
  const [formData, setFormData] = useState<CreateSupplyChainOrchestrationDto>({
    name: '',
    description: '',
    workflowDefinition: {
      nodes: [],
      edges: [],
    },
    settings: {
      maxRetries: 3,
      retryDelaySeconds: 60,
      timeoutSeconds: 300,
    },
  });

  const handleSubmit = () => {
    onSave(formData);
    onOpenChange(false);
  };

  const addNode = () => {
    const newNode = {
      id: `node_${Date.now()}`,
      type: 'trigger',
      config: { condition: 'event', eventType: 'order_created' },
    };
    setFormData(prev => ({
      ...prev,
      workflowDefinition: {
        ...prev.workflowDefinition,
        nodes: [...prev.workflowDefinition.nodes, newNode],
      },
    }));
  };

  const addAction = () => {
    const newAction = {
      id: `node_${Date.now()}`,
      type: 'action',
      config: { action: 'send_notification', channel: 'slack' },
    };
    setFormData(prev => ({
      ...prev,
      workflowDefinition: {
        ...prev.workflowDefinition,
        nodes: [...prev.workflowDefinition.nodes, newAction],
      },
    }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>
            {existingOrchestration ? 'Edit Orchestration' : 'Create Orchestration'}
          </DialogTitle>
          <DialogDescription>
            Define automated supply chain workflows and reactions
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 overflow-y-auto">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div>
                <Label htmlFor="name">Orchestration Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Auto-Create Purchase Orders"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="mt-2"
                />
              </div>

              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  placeholder="What does this orchestration do?"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  className="mt-2"
                  rows={3}
                />
              </div>

              <div className="flex gap-2">
                <Badge variant="outline">Nodes: {formData.workflowDefinition.nodes.length}</Badge>
                <Badge variant="outline">Edges: {formData.workflowDefinition.edges.length}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Button variant="outline" onClick={addNode}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Trigger/Action
                </Button>
                <Button variant="outline">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Condition
                </Button>
              </div>

              <div>
                <Label>Workflow Visualization</Label>
                <div className="mt-2 border-2 border-dashed rounded-lg p-8 text-center">
                  <WorkflowVisual nodes={formData.workflowDefinition.nodes} />
                </div>
              </div>

              <div>
                <Label>Settings</Label>
                <div className="grid grid-cols-3 gap-4 mt-2">
                  <div>
                    <Label>Max Retries</Label>
                    <Input
                      type="number"
                      value={formData.settings?.maxRetries || 3}
                      onChange={e => setFormData({
                        ...formData,
                        settings: { ...formData.settings, maxRetries: parseInt(e.target.value) || 3 }
                      })}
                    />
                  </div>
                  <div>
                    <Label>Retry Delay (seconds)</Label>
                    <Input
                      type="number"
                      value={formData.settings?.retryDelaySeconds || 60}
                      onChange={e => setFormData({
                        ...formData,
                        settings: { ...formData.settings, retryDelaySeconds: parseInt(e.target.value) || 60 }
                      })}
                    />
                  </div>
                  <div>
                    <Label>Timeout (seconds)</Label>
                    <Input
                      type="number"
                      value={formData.settings?.timeoutSeconds || 300}
                      onChange={e => setFormData({
                        ...formData,
                        settings: { ...formData.settings, timeoutSeconds: parseInt(e.target.value) || 300 }
                      })}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit}>
            <Save className="h-4 w-4 mr-2" />
            {existingOrchestration ? 'Update' : 'Create'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Plus({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function WorkflowVisual({ nodes }: { nodes: Array<{ id: string; type: string; name?: string }> }) {
  if (nodes.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground mb-2">No workflow steps defined</p>
        <p className="text-sm">Add nodes to build your orchestration workflow</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {nodes.map((node, index) => (
        <div key={node.id} className="flex items-center gap-4">
          <Badge>{node.type}</Badge>
          <span className="text-sm">{node.name || node.type}</span>
          {index < nodes.length - 1 && (
            <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M5 12h14" />
              <path d="M12 5l7 7-7 7" />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}