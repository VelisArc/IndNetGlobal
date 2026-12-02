'use client';

import React from 'react';
import { WorkflowCanvas } from '@/components/workflow-canvas';

export function WorkflowBuilderPage() {
  const handleSave = (nodes: any[], edges: any[]) => {
    console.log('Workflow saved:', { nodes, edges });
  };

  const handleRun = () => {
    console.log('Workflow running');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Workflow Builder</h1>
        <p className="text-gray-600">
          Design and automate business processes with a visual drag-and-drop workflow builder.
        </p>
      </div>

      <WorkflowCanvas
        onSave={handleSave}
        onRun={handleRun}
      />
    </div>
  );
}