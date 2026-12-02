'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { securityCenterApi } from '@/lib/security-center';
import { apiErrorMessage } from '@/lib/api';
import { Shield, RefreshCw, Smartphone as Device, Bell, Trash2, Loader2, Activity } from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '@/components/ui/modal';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForm } from 'react-hook-form';

const MfaSchema = z.object({
  method: z.enum(['totp', 'sms', 'email']),
  phone: z.string().optional(),
  email: z.string().optional(),
});

export default function SecurityCenterPage() {
  const [mfa, setMfa] = useState<any>(null);
  const [devices, setDevices] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof MfaSchema>>({
    resolver: zodResolver(MfaSchema),
    defaultValues: { method: 'totp', phone: '', email: '' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, d, ev, s] = await Promise.all([
        securityCenterApi.getMfa(),
        securityCenterApi.listDevices(),
        securityCenterApi.listEvents({ limit: '20' }),
        securityCenterApi.listSessions(),
      ]);
      setMfa(m ?? null);
      setDevices(d ?? []);
      setEvents(ev ?? []);
      setSessions(s ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load security data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSetup = async (values: z.infer<typeof MfaSchema>) => {
    try {
      await securityCenterApi.setupMfa(values);
      await securityCenterApi.verifyMfa();
      form.reset();
      setOpen(false);
      await load();
      toast.success('MFA configured');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to configure MFA'));
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm('Revoke this session?')) return;
    try {
      await securityCenterApi.revokeSession(id);
      await load();
      toast.success('Session revoked');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to revoke'));
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-24" /> <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Security Center</h1>
          <p className="text-muted-foreground">MFA, trusted devices, security events, and API session management.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Shield size={18} className="mr-2" /> Setup MFA</Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="p-4"><CardTitle>MFA Status</CardTitle></CardHeader>
          <CardContent className="text-center">
            <Badge variant={mfa?.status === 'enabled' ? 'default' : 'outline'} className="text-lg">{mfa?.status ?? 'Not configured'}</Badge>
            <p className="text-xs text-muted-foreground mt-2">{mfa?.method ?? 'No MFA method configured'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Trusted Devices</CardTitle></CardHeader>
          <CardContent>
            {devices.length === 0 ? <EmptyState title="No devices" /> : (
              <Table><TableBody>
                {devices.map((d) => (
                  <TableRow key={d.id}><TableCell className="font-medium">{d.device_name ?? d.device_fingerprint?.slice(0, 16)}</TableCell><TableCell className="text-right"><Badge variant={d.is_active ? 'default' : 'secondary'}>{d.trust_level}</Badge></TableCell></TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>API Sessions</CardTitle></CardHeader>
          <CardContent>
            {sessions.length === 0 ? <EmptyState title="No sessions" /> : (
              <Table><TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}><TableCell className="font-medium">{s.session_token?.slice(0, 12)}...</TableCell><TableCell className="text-right"><Badge variant={s.status === 'active' ? 'default' : 'outline'}>{s.status}</Badge></TableCell></TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="p-4"><CardTitle>Recent Security Events</CardTitle></CardHeader>
        <CardContent>
          {events.length === 0 ? <EmptyState title="No events" /> : (
            <Table><TableBody>
              {events.map((e) => (
                <TableRow key={e.id}><TableCell className="font-medium">{e.event_type}</TableCell><TableCell className="text-center"><Badge variant={e.severity === 'critical' ? 'destructive' : e.severity === 'high' ? 'outline' : 'secondary'}>{e.severity}</Badge></TableCell><TableCell className="text-right text-xs">{new Date(e.created_at).toLocaleString()}</TableCell></TableRow>
              ))}
            </TableBody></Table>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleSetup)} className="p-4">
          <ModalHeader>Setup MFA</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField control={form.control} name="method" render={({ field }) => (
                <FormItem><FormLabel>Method</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem><FormLabel>Phone</FormLabel><FormControl {...field} placeholder="+91..." /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem><FormLabel>Email</FormLabel><FormControl {...field} placeholder="user@example.com" /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Enable MFA</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
