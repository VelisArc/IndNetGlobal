'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { featureExperimentsApi } from '@/lib/feature-experiments';
import { apiErrorMessage } from '@/lib/api';
import { Settings, Play, Trash2, RefreshCw, Flag, Loader2 } from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '@/components/ui/modal';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForm } from 'react-hook-form';

const FlagSchema = z.object({
  flag_key: z.string().min(1, 'Flag key is required'),
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
});

export default function FeatureExperimentsPage() {
  const [flags, setFlags] = useState<any[]>([]);
  const [experiments, setExperiments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof FlagSchema>>({
    resolver: zodResolver(FlagSchema),
    defaultValues: { flag_key: '', name: '', description: '' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fl, ex] = await Promise.all([
        featureExperimentsApi.listFlags(),
        featureExperimentsApi.listExperiments(),
      ]);
      setFlags(fl ?? []);
      setExperiments(ex ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load feature flags'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (values: z.infer<typeof FlagSchema>) => {
    try {
      await featureExperimentsApi.createFlag(values);
      form.reset();
      setOpen(false);
      await load();
      toast.success('Feature flag created');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to create flag'));
    }
  };

  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      await featureExperimentsApi.updateFlag(id, { status: enabled ? 'enabled' : 'disabled' });
      await load();
      toast.success(`Flag ${enabled ? 'enabled' : 'disabled'}`);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to toggle flag'));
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
          <h1 className="text-2xl font-semibold tracking-tight">Feature Flags & Experiments</h1>
          <p className="text-muted-foreground">Roll out features gradually and run A/B experiments.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Flag size={18} className="mr-2" /> New Flag</Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between p-4"><CardTitle>Feature Flags</CardTitle></CardHeader>
        <CardContent>
          {flags.length === 0 ? <EmptyState title="No flags" description="Create your first feature flag." /> : (
            <Table><TableBody>
              {flags.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="font-medium">{f.name} <span className="text-xs text-muted-foreground block">({f.flag_key})</span></TableCell>
                  <TableCell className="text-center">
                    <Switch checked={f.status === 'enabled'} onCheckedChange={(checked) => handleToggle(f.id, checked)} />
                  </TableCell>
                  <TableCell className="text-right"><Badge variant={f.status === 'enabled' ? 'default' : 'secondary'}>{f.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody></Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4"><CardTitle>A/B Experiments</CardTitle></CardHeader>
        <CardContent>
          {experiments.length === 0 ? <EmptyState title="No experiments" description="Create experiments to test variants." /> : (
            <Table><TableBody>
              {experiments.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.name}</TableCell>
                  <TableCell className="text-center text-xs">{e.status}</TableCell>
                  <TableCell className="text-right text-xs">{e.traffic_percentage}% traffic</TableCell>
                </TableRow>
              ))}
            </TableBody></Table>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleCreate)} className="p-4">
          <ModalHeader>New Feature Flag</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField control={form.control} name="flag_key" render={({ field }) => (
                <FormItem><FormLabel>Flag Key</FormLabel><FormControl {...field} placeholder="ai_assistant" /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Name</FormLabel><FormControl {...field} placeholder="AI Assistant" /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Flag</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
