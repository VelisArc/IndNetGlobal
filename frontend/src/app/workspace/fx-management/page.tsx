'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { fxManagementApi } from '@/lib/fx-management';
import { apiErrorMessage } from '@/lib/api';
import { RefreshCw, Trash2, DollarSign, Loader2, Activity, Percent } from '@/components/icons/lucide-fallback';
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

const RateSchema = z.object({
  base_currency: z.string().min(1, 'Base currency is required').length(3),
  quote_currency: z.string().min(1, 'Quote currency is required').length(3),
  rate: z.coerce.number().positive('Rate must be positive'),
});

const ConvertSchema = z.object({
  from_currency: z.string().min(1).length(3),
  to_currency: z.string().min(1).length(3),
  from_amount: z.coerce.number().positive(),
});

export default function FxManagementPage() {
  const [rates, setRates] = useState<any[]>([]);
  const [conversions, setConversions] = useState<any[]>([]);
  const [gainLoss, setGainLoss] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [rateOpen, setRateOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const rateForm = useForm<z.infer<typeof RateSchema>>({
    resolver: zodResolver(RateSchema),
    defaultValues: { base_currency: 'USD', quote_currency: 'INR', rate: 83 },
  });
  const convertForm = useForm<z.infer<typeof ConvertSchema>>({
    resolver: zodResolver(ConvertSchema),
    defaultValues: { from_currency: 'USD', to_currency: 'INR', from_amount: 100 },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, c, g] = await Promise.all([
        fxManagementApi.listRates(),
        fxManagementApi.listConversions(),
        fxManagementApi.listGainLoss(),
      ]);
      setRates(r ?? []);
      setConversions(c ?? []);
      setGainLoss(g ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load FX data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUpsertRate = async (values: z.infer<typeof RateSchema>) => {
    try {
      await fxManagementApi.upsertRate(values);
      rateForm.reset();
      setRateOpen(false);
      await load();
      toast.success('FX rate updated');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to update rate'));
    }
  };

  const handleConvert = async (values: z.infer<typeof ConvertSchema>) => {
    try {
      await fxManagementApi.convert(values);
      convertForm.reset();
      setConvertOpen(false);
      await load();
      toast.success('Conversion recorded');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to convert'));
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
          <h1 className="text-2xl font-semibold tracking-tight">FX Management</h1>
          <p className="text-muted-foreground">Manage currency rates, conversions, and gain/loss reporting.</p>
        </div>
        <Button onClick={() => setRateOpen(true)}><DollarSign size={18} className="mr-2" /> Add Rate</Button>
        <Button onClick={() => setConvertOpen(true)} variant="outline"><Percent size={18} className="mr-2" /> Convert</Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between p-4"><CardTitle>FX Rates</CardTitle></CardHeader>
          <CardContent>
            {rates.length === 0 ? <EmptyState title="No rates" description="Add currency rates to enable conversion." /> : (
              <Table><TableBody>
                {rates.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.base_currency}/{r.quote_currency}</TableCell>
                    <TableCell className="text-center">{r.rate}</TableCell>
                    <TableCell className="text-right text-xs">{r.rate_type}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Conversions</CardTitle></CardHeader>
          <CardContent>
            {conversions.length === 0 ? <EmptyState title="No conversions" /> : (
              <Table><TableBody>
                {conversions.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.from_currency} → {c.to_currency}</TableCell>
                    <TableCell className="text-center">{c.from_amount}</TableCell>
                    <TableCell className="text-right">{c.to_amount}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Gain / Loss</CardTitle></CardHeader>
          <CardContent>
            {gainLoss.length === 0 ? <EmptyState title="No gain/loss records" /> : (
              <Table><TableBody>
                {gainLoss.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">{g.currency}</TableCell>
                    <TableCell className="text-center">{g.accounting_period}</TableCell>
                    <TableCell className="text-right">Realized: {g.realized_gain}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={rateOpen} onOpenChange={setRateOpen}>
        <form onSubmit={rateForm.handleSubmit(handleUpsertRate)} className="p-4">
          <ModalHeader>Add FX Rate</ModalHeader>
          <ModalContent>
            <Form {...rateForm}>
              <FormField control={rateForm.control} name="base_currency" render={({ field }) => (
                <FormItem><FormLabel>Base Currency</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={rateForm.control} name="quote_currency" render={({ field }) => (
                <FormItem><FormLabel>Quote Currency</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={rateForm.control} name="rate" render={({ field }) => (
                <FormItem><FormLabel>Rate</FormLabel><FormControl {...field} type="number" step="0.000001" /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setRateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Rate</Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal open={convertOpen} onOpenChange={setConvertOpen}>
        <form onSubmit={convertForm.handleSubmit(handleConvert)} className="p-4">
          <ModalHeader>Currency Conversion</ModalHeader>
          <ModalContent>
            <Form {...convertForm}>
              <FormField control={convertForm.control} name="from_currency" render={({ field }) => (
                <FormItem><FormLabel>From Currency</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={convertForm.control} name="to_currency" render={({ field }) => (
                <FormItem><FormLabel>To Currency</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={convertForm.control} name="from_amount" render={({ field }) => (
                <FormItem><FormLabel>Amount</FormLabel><FormControl {...field} type="number" /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setConvertOpen(false)}>Cancel</Button>
            <Button type="submit">Convert</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
