import { SupplyChainOrchestrationDashboard } from '@/components/supply-chain/SupplyChainOrchestrationDashboard';
import { WorkspaceHeader } from '@/components/workspace-header';

export const metadata = {
  title: 'Supply Chain Orchestration | IndNetGlobal',
  description: 'Visualize, monitor, and orchestrate your multi-tier supply chain',
};

export default function SupplyChainOrchestrationPage() {
  return (
    <div className="flex flex-col h-full">
      <WorkspaceHeader
        title="Supply Chain Orchestration"
        description="Visualize, monitor, and orchestrate your multi-tier supply chain"
      />
      <main className="flex-1 overflow-hidden">
        <SupplyChainOrchestrationDashboard />
      </main>
    </div>
  );
}