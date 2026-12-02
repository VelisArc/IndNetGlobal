'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { pushNotificationsApi } from '@/lib/push-notifications';
import { apiErrorMessage } from '@/lib/api';
import { Plus, RefreshCw, Bell, Trash2, Play, Loader2 } from '@/components/icons/lucide-fallback';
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

const DeviceSchema = z.object({
  provider: z.enum(['fcm', 'apns', 'webpush']),
  device_token: z.string().min(1, 'Device token is required'),
  device_model: z.string().optional(),
  os: z.string().optional(),
  os_version: z.string().optional(),
  app_version: z.string().optional(),
});

export default function PushNotificationsPage() {
  const [devices, setDevices] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof DeviceSchema>>({
    resolver: zodResolver(DeviceSchema),
    defaultValues: { provider: 'fcm', device_token: '', device_model: '', os: '', os_version: '', app_version: '' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [devs, camps] = await Promise.all([
        pushNotificationsApi.listDevices(),
        pushNotificationsApi.listCampaigns(),
      ]);
      setDevices(devs ?? []);
      setCampaigns(camps ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load push data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRegister = async (values: z.infer<typeof DeviceSchema>) => {
    try {
      await pushNotificationsApi.registerDevice(values);
      form.reset();
      setOpen(false);
      await load();
      toast.success('Device registered');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to register device'));
    }
  };

  const handleCreateCampaign = async () => {
    try {
      await pushNotificationsApi.createCampaign({
        name: 'Campaign',
        title: 'Hello',
        body: 'This is a push notification',
      });
      await load();
      toast.success('Campaign created');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to create campaign'));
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
          <h1 className="text-2xl font-semibold tracking-tight">Push Notifications</h1>
          <p className="text-muted-foreground">Register devices and run push notification campaigns.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus size={18} className="mr-2" /> Register Device</Button>
        <Button onClick={handleCreateCampaign} variant="outline"><Bell size={18} className="mr-2" /> New Campaign</Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="p-4"><CardTitle>Registered Devices</CardTitle></CardHeader>
          <CardContent>
            {devices.length === 0 ? (
              <EmptyState title="No devices" description="Register a push device to receive notifications." />
            ) : (
              <Table>
                <TableBody>
                  {devices.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.device_token.slice(0, 20)}...</TableCell>
                      <TableCell className="text-center text-xs">{d.provider}</TableCell>
                      <TableCell className="text-right"><Badge variant={d.is_active ? 'default' : 'secondary'}>{d.is_active ? 'Active' : 'Inactive'}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Campaigns</CardTitle></CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <EmptyState title="No campaigns" description="Create your first push campaign." />
            ) : (
              <Table>
                <TableBody>
                  {campaigns.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-center text-xs">{c.status}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleRegister)} className="p-4">
          <ModalHeader>Register Push Device</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField control={form.control} name="provider" render={({ field }) => (
                <FormItem><FormLabel>Provider</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="device_token" render={({ field }) => (
                <FormItem><FormLabel>Device Token</FormLabel><FormControl {...field} placeholder="device token..." /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Register</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
