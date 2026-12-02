import { MainLayout } from '@/components/layout/main-layout';
import { CPMPlanningDashboard } from '@/components/planning/cpm-dashboard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export const metadata = {
  title: 'Advanced Planning - IndNetGlobal',
  description: 'CPM MRP, Production Scheduling, Capacity Planning & Demand Planning',
};

export default function AdvancedPlanningPage() {
  return (
    <MainLayout>
      <div className="container mx-auto p-6">
        <h1 className="text-3xl font-bold mb-6">Advanced Planning & Scheduling</h1>
        
        <Tabs defaultValue="dashboard" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="mrp">MRP Planning</TabsTrigger>
            <TabsTrigger value="schedules">Production Schedules</TabsTrigger>
            <TabsTrigger value="capacity">Capacity Planning</TabsTrigger>
            <TabsTrigger value="demand">Demand Planning</TabsTrigger>
            <TabsTrigger value="analysis">Supply Chain Analysis</TabsTrigger>
          </TabsList>
          
          <TabsContent value="dashboard">
            <CPMPlanningDashboard />
          </TabsContent>
          
          <TabsContent value="mrp">
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">MRP Planning</h2>
              {/* MRP Plans list and creation forms go here */}
            </div>
          </TabsContent>
          
          <TabsContent value="schedules">
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Production Schedules</h2>
              {/* Schedule Gantt chart and list go here */}
            </div>
          </TabsContent>
          
          <TabsContent value="capacity">
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Capacity Planning</h2>
              {/* Capacity utilization charts go here */}
            </div>
          </TabsContent>
          
          <TabsContent value="demand">
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Demand Planning</h2>
              {/* Demand plans list and creation go here */}
            </div>
          </TabsContent>
          
          <TabsContent value="analysis">
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Supply Chain Analysis</h2>
              {/* Ripple impact analysis goes here */}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}