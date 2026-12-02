'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, Key, Clock, BarChart3, Users, Settings } from '@/components/icons/lucide-fallback';
import { useAuthStore } from '@/stores/auth-store';
import { apiGet } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { PermissionTemplatesTab } from '@/components/advanced-iam/permission-templates-tab';
import { AccessRequestsTab } from '@/components/advanced-iam/access-requests-tab';
import { JITAccessTab } from '@/components/advanced-iam/jit-access-tab';
import { SessionAnalyticsTab } from '@/components/advanced-iam/session-analytics-tab';
import { RoleHierarchyTab } from '@/components/advanced-iam/role-hierarchy-tab';

export default function AdvancedIAMPage() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('permission-templates');

  const { data: roleCounts } = useQuery({
    queryKey: ['role-counts'],
    queryFn: async () => {
      const response = await apiGet('/private/iam/users', {
        params: { limit: 1 },
      });
      return response;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Advanced IAM & Security</h1>
        <p className="text-muted-foreground">
          Enterprise-grade access management with permission templates, just-in-time access, and session analytics
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Permission Templates</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>Role-based access control with fine-grained permissions</CardDescription>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Access Requests</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>Request and approve access with audit trails</CardDescription>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">JIT Access</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>Just-in-time elevated access with time-based expiration</CardDescription>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Session Analytics</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>Monitor user sessions and detect anomalies</CardDescription>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="permission-templates">
            <Shield className="h-4 w-4 mr-2" />
            Permission Templates
          </TabsTrigger>
          <TabsTrigger value="access-requests">
            <Key className="h-4 w-4 mr-2" />
            Access Requests
          </TabsTrigger>
          <TabsTrigger value="jit-access">
            <Clock className="h-4 w-4 mr-2" />
            JIT Access
          </TabsTrigger>
          <TabsTrigger value="session-analytics">
            <BarChart3 className="h-4 w-4 mr-2" />
            Session Analytics
          </TabsTrigger>
          <TabsTrigger value="role-hierarchy">
            <Users className="h-4 w-4 mr-2" />
            Role Hierarchy
          </TabsTrigger>
        </TabsList>

        <TabsContent value="permission-templates">
          <PermissionTemplatesTab />
        </TabsContent>

        <TabsContent value="access-requests">
          <AccessRequestsTab />
        </TabsContent>

        <TabsContent value="jit-access">
          <JITAccessTab />
        </TabsContent>

        <TabsContent value="session-analytics">
          <SessionAnalyticsTab />
        </TabsContent>

        <TabsContent value="role-hierarchy">
          <RoleHierarchyTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}