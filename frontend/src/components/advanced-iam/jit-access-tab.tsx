'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Clock, Plus, Check, X, AlertCircle, Timer } from '@/components/icons/lucide-fallback';
import { useAuthStore } from '@/stores/auth-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQuery } from '@tanstack/react-query';
import { useOrgId } from '@/hooks/useOrgId';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';

export function JITAccessTab() {
  const { user } = useAuthStore();
  const orgId = useOrgId();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: activeJIT, isLoading } = useQuery({
    queryKey: ['jit-access-active', orgId, user?.id],
    queryFn: async () => {
      const response = await fetch(`/api/v1/private/advanced-iam/jit-access/user/${user?.id}?orgId=${orgId}`);
      return response.json();
    },
    enabled: !!orgId && !!user,
    staleTime: 30000,
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Just-in-Time Access</h2>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Request JIT Access
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Request Just-in-Time Access</DialogTitle>
              <DialogDescription>
                Request temporary elevated access with time-based expiration.
              </DialogDescription>
            </DialogHeader>
            <CreateJITForm
              onSuccess={() => setCreateDialogOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Your Active JIT Access</CardTitle>
            <CardDescription>
              Currently active temporary and elevated access sessions
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-4">
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-4 bg-gray-200 rounded animate-pulse w-32" />
              </div>
            ) : activeJIT && activeJIT.length > 0 ? (
              <div className="space-y-4">
                {activeJIT.map((jit: any) => (
                  <JITSessionCard key={jit.id} jit={jit} />
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No active JIT access</h3>
                <p className="text-muted-foreground mb-4">
                  Request JIT access when you need temporary elevated permissions.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <JITPolicyCard />
      </div>
    </div>
  );
}

function JITSessionCard({ jit }: { jit: any }) {
  const now = new Date();
  const expiresAt = new Date(jit.expires_at);
  const timeRemaining = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 60000));
  const isExpired = timeRemaining === 0;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'success';
      case 'expired': return 'secondary';
      case 'denied': return 'destructive';
      case 'pending': return 'warning';
      case 'revoked': return 'secondary';
      default: return 'default';
    }
  };

  const formatTimeRemaining = (minutes: number): string => {
    if (minutes === 0) return 'Expired';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-base">{jit.resource_type}</CardTitle>
            <CardDescription>
              {jit.permissions?.join(', ') || 'No permissions'}
            </CardDescription>
          </div>
          <Badge variant={getStatusColor(jit.status) as any}>
            {jit.status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Access Type</span>
            <p className="font-medium capitalize">{jit.access_type?.replace('_', ' ')}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Granted</span>
            <p className="font-medium">{new Date(jit.granted_at).toLocaleString()}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Expires</span>
            <p className="font-medium">{new Date(jit.expires_at).toLocaleString()}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Time Remaining</span>
            <p className={`font-medium ${isExpired ? 'text-destructive' : 'text-orange-600'}`}>
              {formatTimeRemaining(timeRemaining)}
            </p>
          </div>
        </div>
        {jit.reason && (
          <div className="mt-4 p-3 bg-muted rounded-md">
            <p className="text-sm"><strong>Reason:</strong> {jit.reason}</p>
          </div>
        )}
      </CardContent>
      {!isExpired && jit.status === 'approved' && (
        <CardFooter className="border-t pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              // Extend access
              toast('Extend functionality would go here');
            }}
          >
            <Timer className="h-4 w-4 mr-2" />
            Extend (max {jit.auto_revoke_after_minutes} min)
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function JITPolicyCard() {
  return (
    <Card className="bg-blue-50 border-blue-200">
      <CardHeader>
        <CardTitle className="text-blue-900 flex items-center gap-2">
          <AlertCircle className="h-5 w-5" />
          JIT Access Policies
        </CardTitle>
        <CardDescription className="text-blue-700">
          Just-in-Time access automatically expires after the configured duration.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="font-medium text-blue-900">Maximum Duration</span>
            <p className="text-blue-700">4 hours (break-glass: 24 hours)</p>
          </div>
          <div>
            <span className="font-medium text-blue-900">Approval Threshold</span>
            <p className="text-blue-700">3+ permissions or high-risk scope</p>
          </div>
          <div>
            <span className="font-medium text-blue-900">Auto-Revoke</span>
            <p className="text-blue-700">After expiration, access is immediately revoked</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CreateJITForm({ onSuccess }: { onSuccess: () => void }) {
  const [resourceType, setResourceType] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [urgency, setUrgency] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [accessType, setAccessType] = useState<'temporary' | 'elevated' | 'break_glass'>('temporary');

  const ACCESS_TYPES = [
    { value: 'temporary', label: 'Temporary Access', description: 'Standard temporary elevated access' },
    { value: 'elevated', label: 'Elevated Access', description: 'Extended duration elevated access' },
    { value: 'break_glass', label: 'Break Glass', description: 'Critical emergency access (24h max)' },
  ];

  const PERMISSIONS = [
    'read',
    'write',
    'delete',
    'approve',
    'manage',
    'export',
    'admin',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceType || permissions.length === 0) {
      toast.error('Resource type and at least one permission are required');
      return;
    }

    try {
      const response = await fetch('/api/v1/private/advanced-iam/jit-access?orgId=', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource_type: resourceType,
          resource_id: resourceId,
          permissions,
          reason,
          urgency,
          access_type: accessType,
          auto_revoke_after_minutes: accessType === 'break_glass' ? 1440 : 240,
        }),
      });

      if (!response.ok) throw new Error('Failed to request JIT access');

      toast.success('JIT access request submitted successfully');
      onSuccess();
    } catch (error) {
      toast.error('Failed to request JIT access');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="resource-type">Resource Type</Label>
        <Select value={resourceType} onValueChange={setResourceType}>
          <SelectTrigger id="resource-type">
            <SelectValue placeholder="Select resource type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="production">Production Systems</SelectItem>
            <SelectItem value="database">Database</SelectItem>
            <SelectItem value="payment">Payment Systems</SelectItem>
            <SelectItem value="user-management">User Management</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="resource-id">Resource ID (optional)</Label>
        <Input
          id="resource-id"
          placeholder="Specific resource identifier"
          value={resourceId}
          onChange={(e) => setResourceId(e.target.value)}
        />
      </div>

      <div>
        <Label>Requested Permissions</Label>
        <div className="flex flex-wrap gap-2 mt-2">
          {PERMISSIONS.map((perm) => (
            <label key={perm} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={permissions.includes(perm)}
                onChange={() => setPermissions(prev =>
                  prev.includes(perm)
                    ? prev.filter(p => p !== perm)
                    : [...prev, perm]
                )}
                className="h-4 w-4"
              />
              <span className="text-sm capitalize">{perm}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <Label htmlFor="urgency">Urgency Level</Label>
        <Select value={urgency} onValueChange={(v) => setUrgency(v as any)}>
          <SelectTrigger id="urgency">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="low">Low - Normal business need</SelectItem>
            <SelectItem value="medium">Medium - Time-sensitive</SelectItem>
            <SelectItem value="high">High - Critical for operations</SelectItem>
            <SelectItem value="critical">Critical - Urgent emergency</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="reason">Business Justification</Label>
        <textarea
          id="reason"
          placeholder="Why do you need this access?"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 w-full px-3 py-2 border rounded-md"
          rows={3}
        />
      </div>

      <DialogFooter>
        <Button type="submit" disabled={!resourceType || permissions.length === 0}>
          Submit JIT Request
        </Button>
      </DialogFooter>
    </form>
  );
}