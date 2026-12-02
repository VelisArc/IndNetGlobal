'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { traceErrorsApi } from '@/lib/trace-errors';
import { apiErrorMessage } from '@/lib/api';
import { Activity, RefreshCw, Trash2, Bug, Loader2, BarChart3 } from '@/components/icons/lucide-fallback';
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

const ErrorSchema = z.object({
  error_signature: z.string().min(1, 'Signature is required'),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  message: z.string().min(1, 'Message is required'),
  service_name: z.string().optional(),
});

export default function TraceErrorsPage() {
  const [traces, setTraces] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof ErrorSchema>>({
    resolver: zodResolver(ErrorSchema),
    defaultValues: { error_signature: '', severity: 'medium', message: '', service_name: '' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, e, m] = await Promise.all([
        traceErrorsApi.listTraces({ limit: '20' }),
        traceErrorsApi.listErrors({ limit: '20' }),
        traceErrorsApi.listMetrics({ limit: '20' }),
      ]);
      setTraces(t ?? []);
      setErrors(e ?? []);
      setMetrics(m ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load traces'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRecord = async (values: z.infer<typeof ErrorSchema>) => {
    try {
      await traceErrorsApi.recordError(values);
      form.reset();
      setOpen(false);
      await load();
      toast.success('Error event recorded');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to record error'));
    }
  };

  const handleResolve = async (id: string) => {
    try {
      await traceErrorsApi.resolveError(id);
      await load();
      toast.success('Error resolved');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to resolve'));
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
          <h1 className="text-2xl font-semibold tracking-tight">Distributed Tracing & Errors</h1>
          <p className="text-muted-foreground">Monitor traces, track errors, and view performance metrics.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Bug size={18} className="mr-2" /> Record Error</Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="p-4"><CardTitle>Traces</CardTitle></CardHeader>
          <CardContent>
            {traces.length === 0 ? <EmptyState title="No traces" /> : (
              <Table><TableBody>
                {traces.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-xs">{t.service_name}</TableCell>
                    <TableCell className="text-center text-xs">{t.operation_name}</TableCell>
                    <TableCell className="text-right text-xs">{t.duration_ms} ms</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Error Events</CardTitle></CardHeader>
          <CardContent>
            {errors.length === 0 ? <EmptyState title="No errors" /> : (
              <Table><TableBody>
                {errors.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium text-xs">{e.error_signature.slice(0, 30)}</TableCell>
                    <TableCell className="text-center"><Badge variant={e.severity === 'critical' ? 'destructive' : 'outline'}>{e.severity}</Badge></TableCell>
                    <TableCell className="text-right"><Button size="sm" onClick={() => handleResolve(e.id)}>Resolve</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Performance Metrics</CardTitle></CardHeader>
          <CardContent>
            {metrics.length === 0 ? <EmptyState title="No metrics" /> : (
              <Table><TableBody>
                {metrics.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium text-xs">{m.metric_name}</TableCell>
                    <TableCell className="text-center text-xs">{m.endpoint}</TableCell>
                    <TableCell className="text-right text-xs">{m.duration_ms} ms</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleRecord)} className="p-4">
          <ModalHeader>Record Error Event</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField control={form.control} name="error_signature" render={({ field }) => (
                <FormItem><FormLabel>Error Signature</FormLabel><FormControl {...field} placeholder="NullPointerException" /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="severity" render={({ field }) => (
                <FormItem><FormLabel>Severity</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="message" render={({ field }) => (
                <FormItem><FormLabel>Message</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Record</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
