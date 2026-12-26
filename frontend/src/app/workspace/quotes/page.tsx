'use client';

import React, { useEffect, useState } from 'react';
import { 
  MessageSquare, 
  TrendingUp, 
  CheckCircle, 
  XCircle, 
  ShoppingCart, 
  Eye, 
  ArrowLeftRight,
  Check,
  Info,
  FileSpreadsheet,
  BarChart3,
  Clock
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import type { Quote } from '@/lib/types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const formatMoney = (amount: number | string | undefined | null, currency = 'INR') => {
  const numericAmount = Number(amount || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
};

export default function QuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [myOrgId, setMyOrgId] = useState<string>('');

  // Determine if the current user is the buyer (request owner) or the supplier (quote submitter)
  const isBuyerForQuote = (q: Quote) => {
    if (!myOrgId) return false;
    // The buyer is the org that owns the legacy quote request or the inquiry
    if (q.quote_request?.organization_id) {
      return q.quote_request.organization_id === myOrgId;
    }
    if ((q as any).inquiry?.buyer_org_id) {
      return (q as any).inquiry.buyer_org_id === myOrgId;
    }
    return false;
  };
  const isSupplierForQuote = (q: Quote) => {
    if (!myOrgId) return false;
    // The supplier is the org that submitted the quote
    return q.organization_id === myOrgId;
  };
  
  // Quote Comparison state
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'all'>('dashboard');
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    quoteId: string;
    action: 'accept' | 'reject';
  }>({
    isOpen: false,
    quoteId: '',
    action: 'accept',
  });

  const triggerDecisionConfirm = (quoteId: string, action: 'accept' | 'reject') => {
    setConfirmModal({
      isOpen: true,
      quoteId,
      action,
    });
  };

  // Quote Negotiation state
  const [isEditing, setIsEditing] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [editForm, setEditForm] = useState<{
    shipping_cost: number;
    tax_amount: number;
    discounts: number;
    notes: string;
    line_items: { id: string; unit_price: number; quantity: number; lead_time_days: number }[];
  }>({
    shipping_cost: 0,
    tax_amount: 0,
    discounts: 0,
    notes: '',
    line_items: [],
  });

  const handleSaveNegotiation = async () => {
    if (!selectedQuote) return;
    setSaveLoading(true);
    try {
      const updated = await apiPut<Quote>(`/private/procurement/quotes/${selectedQuote.id}`, editForm);
      toast.success('Quote pricing updated successfully');
      setSelectedQuote(updated);
      setIsEditing(false);
      fetchQuotes();
    } catch {
      toast.error('Failed to update quote charges');
    } finally {
      setSaveLoading(false);
    }
  };

  useEffect(() => {
    if (selectedQuote) {
      setEditForm({
        shipping_cost: Number(selectedQuote.shipping_cost || 0),
        tax_amount: Number(selectedQuote.tax_amount || 0),
        discounts: Number(selectedQuote.discounts || 0),
        notes: selectedQuote.notes || '',
        line_items: selectedQuote.line_items?.map((item) => ({
          id: item.id,
          unit_price: Number(item.unit_price || 0),
          quantity: Number(item.quantity || 0),
          lead_time_days: Number(item.lead_time_days || 7),
        })) || [],
      });
    } else {
      setIsEditing(false);
    }
  }, [selectedQuote]);

  const fetchQuotes = async () => {
    try { 
      const data = await apiGet<Quote[]>('/private/procurement/quotes');
      setQuotes(data);
    }
    catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load quotes'));
    }
    finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setIsMounted(true);
    fetchQuotes();
    setMyOrgId(localStorage.getItem('organization_id') || '');
  }, []);

  const handleDecision = async (quoteId: string, action: 'accept' | 'reject') => {
    setActionLoading(true);
    try {
      await apiPost(`/private/procurement/quotes/${quoteId}/${action}`, {});
      toast.success(`Quote ${action}ed successfully`);
    } catch (err) {
      toast.error(apiErrorMessage(err, `Failed to ${action} quote`));
      setActionLoading(false);
      return;
    }
    if (action === 'accept') {
      try {
        const po = await apiPost<{ po_number?: string; id: string }>('/private/procurement/purchase-orders/from-quote', { quote_id: quoteId });
        toast.success(`Purchase Order ${po.po_number || po.id} generated`);
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Quote accepted, but automatic PO generation failed. Create the PO from the accepted quote.'));
      }
    }
    setSelectedQuote(null);
    setShowCompareModal(false);
    fetchQuotes();
    setActionLoading(false);
  };

  const getGrandTotal = (quote: Quote) => {
    const subtotal = Number(quote.total_amount || 0);
    const shipping = quote.shipping_cost !== undefined && quote.shipping_cost !== null 
      ? Number(quote.shipping_cost) 
      : 0;
    const tax = quote.tax_amount !== undefined && quote.tax_amount !== null 
      ? Number(quote.tax_amount) 
      : 0;
    const discount = quote.discounts !== undefined && quote.discounts !== null 
      ? Number(quote.discounts) 
      : 0;
    return Math.round(subtotal + shipping + tax - discount);
  };

  const isActionableQuote = (status: string) => ['submitted', 'pending', 'under_review'].includes(status);

  const sorted = [...quotes].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Metrics
  const lowestQuote = quotes.length ? [...quotes].sort((a, b) => getGrandTotal(a) - getGrandTotal(b))[0] : null;
  const lowestGrandTotal = lowestQuote ? getGrandTotal(lowestQuote) : 0;
  const getQuoteSpreadPercent = (quote: Quote, totalOverride?: number) => {
    if (!lowestGrandTotal) return 0;
    const total = totalOverride ?? getGrandTotal(quote);
    return Math.max(0, Math.round(((total - lowestGrandTotal) / lowestGrandTotal) * 100));
  };
  const averageSpread = quotes.length
    ? Math.round(quotes.reduce((sum, quote) => sum + getQuoteSpreadPercent(quote), 0) / quotes.length)
    : 0;
  const reviewCount = quotes.filter((quote) => isActionableQuote(quote.status)).length;

  // Comparison logic
  const handleToggleCompare = (id: string) => {
    setSelectedCompareIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(x => x !== id);
      }
      if (prev.length >= 3) {
        toast.warning('You can compare a maximum of 3 quotes side-by-side');
        return prev;
      }
      return [...prev, id];
    });
  };

  // Filter selected quotes for compare matrix
  const comparedQuotes = quotes.filter(q => selectedCompareIds.includes(q.id));

  // Extract unique component names
  const uniqueComponents = Array.from(
    new Set(
      comparedQuotes.flatMap(q => 
        q.line_items?.map(item => item.component_name || (item as any).description) || []
      )
    )
  );

  // Prepare chart data
  const chartData = sorted.map(q => {
    // calculate average lead time or fallback
    const items = q.line_items || [];
    const avgLeadTime = items.length 
      ? Math.round(items.reduce((sum, item) => sum + (item.lead_time_days || 7), 0) / items.length)
      : 7;

    return {
      name: (q as any).supplier_name ? (q as any).supplier_name.split(' ')[0] : `Q-${q.id.slice(0, 4)}`,
      fullName: (q as any).supplier_name || `Quote #${q.id.slice(0, 8)}`,
      amount: getGrandTotal(q),
      spread: getQuoteSpreadPercent(q),
      leadTime: avgLeadTime,
      id: q.id
    };
  });

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-slate-800" />
            Supplier Quotes & Purchase Order Dashboard
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Review seller quote proposals, compare landed cost, and convert accepted quotes into purchase orders.
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          {selectedCompareIds.length >= 2 && (
            <Button 
              onClick={() => setShowCompareModal(true)} 
              leftIcon={<ArrowLeftRight className="w-4 h-4" />}
              className="shadow-sm"
            >
              Compare Quotes ({selectedCompareIds.length})
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 text-sm font-semibold gap-4">
        <button 
          onClick={() => setActiveTab('dashboard')}
          className={`pb-2.5 px-1 border-b-2 transition-all ${activeTab === 'dashboard' ? 'border-slate-900 text-slate-950 font-bold' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Procurement Overview
        </button>
        <button 
          onClick={() => setActiveTab('all')}
          className={`pb-2.5 px-1 border-b-2 transition-all ${activeTab === 'all' ? 'border-slate-900 text-slate-950 font-bold' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          All Quotes ({quotes.length})
        </button>
      </div>

      {activeTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* Stats Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="bg-white border-slate-200 p-3.5 shadow-sm rounded-lg flex items-center gap-3">
              <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Total Quotes</p>
                <p className="text-lg font-bold text-slate-900">{quotes.length}</p>
              </div>
            </Card>
            <Card className="bg-white border-slate-200 p-3.5 shadow-sm rounded-lg flex items-center gap-3">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Average Spread</p>
                <p className="text-lg font-bold text-slate-900">{averageSpread}%</p>
              </div>
            </Card>
            <Card className="bg-white border-slate-200 p-3.5 shadow-sm rounded-lg flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <CheckCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Lowest Quote</p>
                <p className="text-lg font-bold text-slate-900">
                  {lowestQuote ? formatMoney(getGrandTotal(lowestQuote), lowestQuote.currency) : '-'}
                </p>
              </div>
            </Card>
            <Card className="bg-white border-slate-200 p-3.5 shadow-sm rounded-lg flex items-center gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-lg">
                <XCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Actionable</p>
                <p className="text-lg font-bold text-red-600">{reviewCount} Quotes</p>
              </div>
            </Card>
          </div>

          {/* Visual Charts Analysis Row */}
          {!loading && quotes.length > 0 && (
            <div className="grid lg:grid-cols-2 gap-4">
              {/* Chart 1: Price Quote Comparison */}
              <Card className="bg-white border-slate-200 shadow-sm rounded-lg">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-slate-500" />
                    Quote Value Comparison
                  </CardTitle>
                  <CardDescription className="text-[10px] text-slate-500">
                    Visual cost mapping across active supplier proposals. Values use each quote's stored currency in the quote details.
                  </CardDescription>
                </CardHeader>
                <div className="h-64 px-4 pb-4">
                  {isMounted && (
                    <ResponsiveContainer width="100%" height="100%" minHeight={200}>
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} />
                        <YAxis tick={{ fontSize: 10 }} tickLine={false} />
                        <Tooltip formatter={(value) => [Number(value).toLocaleString(), 'Total Amount']} />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                          {chartData.map((entry, index) => {
                            const isLowest = lowestQuote && entry.id === lowestQuote.id;
                            const isAboveLowest = entry.spread > 0;
                            return (
                              <Cell 
                                key={`cell-${index}`} 
                                fill={isLowest ? '#10b981' : isAboveLowest ? '#6366f1' : '#94a3b8'} 
                              />
                            );
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Card>

              {/* Chart 2: Lead Times comparison */}
              <Card className="bg-white border-slate-200 shadow-sm rounded-lg">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-500" />
                    Average Delivery Lead Times (Days)
                  </CardTitle>
                  <CardDescription className="text-[10px] text-slate-500">
                    Mean production & shipping turnaround times. Lower lead times represent faster supply chain turnaround.
                  </CardDescription>
                </CardHeader>
                <div className="h-64 px-4 pb-4">
                  {isMounted && (
                    <ResponsiveContainer width="100%" height="100%" minHeight={200}>
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} />
                        <YAxis tick={{ fontSize: 10 }} tickLine={false} />
                        <Tooltip formatter={(value) => [`${value} Days`, 'Avg Lead Time']} />
                        <Bar dataKey="leadTime" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Card>
            </div>
          )}

          {/* Quick Actions Quotes Table */}
          <Card className="bg-white border-slate-200 shadow-sm rounded-lg overflow-hidden">
            <CardHeader className="border-b border-slate-100 bg-slate-50/50 p-4">
              <CardTitle className="text-sm font-bold text-slate-900">Supplier Quote Register</CardTitle>
              <CardDescription className="text-xs text-slate-500">
                A list of incoming seller quote proposals. Select quotes via checkboxes at the right to compare them side-by-side.
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                    <th className="p-3 pl-4">Supplier Partner</th>
                    <th className="p-3 text-right">Proposed Cost</th>
                    <th className="p-3 text-right">Price Spread</th>
                    <th className="p-3">Review Status</th>
                    <th className="p-3">Action</th>
                    <th className="p-3 text-center w-24">Compare</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="p-4 text-center">
                        <Clock className="w-5 h-5 text-slate-400 animate-spin mx-auto" />
                      </td>
                    </tr>
                  ) : quotes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500">
                        No active quotes available.
                      </td>
                    </tr>
                  ) : (
                    sorted.map((q) => {
                      const spread = getQuoteSpreadPercent(q);
                      const isLowest = lowestQuote && q.id === lowestQuote.id;
                      const isSelected = selectedCompareIds.includes(q.id);
                      
                      return (
                        <tr key={q.id} className="border-b border-slate-200 hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 pl-4 font-bold text-slate-900">
                            {(q as any).supplier_name || 'Supplier'}
                          </td>
                          <td className="p-3 text-right font-extrabold text-slate-950">
                            {formatMoney(getGrandTotal(q), q.currency)}
                          </td>
                          <td className="p-3 text-right">
                            <span className={`font-bold ${isLowest ? 'text-emerald-700' : 'text-slate-700'}`}>
                              {isLowest ? 'Lowest' : `+${spread}%`}
                            </span>
                          </td>
                          <td className="p-3">
                            {isActionableQuote(q.status) ? (
                              <Badge variant="success">Actionable</Badge>
                            ) : (
                              getStatusBadge(q.status)
                            )}
                          </td>
                          <td className="p-3 flex items-center gap-1">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => setSelectedQuote(q)}
                              leftIcon={<Eye className="w-3.5 h-3.5" />}
                              className="text-xs"
                            >
                              Details
                            </Button>
                          </td>
                          <td className="p-3 text-center">
                            <input 
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleCompare(q.id)}
                              className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        /* Grid card list of all quotes */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            [1, 2, 3].map((i) => (
              <Card key={i} className="bg-white border-slate-200 p-4">
                <Skeleton className="h-4 w-1/3 mb-3" />
                <Skeleton className="h-6 w-1/2 mb-4" />
                <Skeleton className="h-10 w-full" />
              </Card>
            ))
          ) : quotes.length === 0 ? (
            <div className="col-span-full">
              <EmptyState 
                icon={<MessageSquare className="w-8 h-8 text-slate-300" />} 
                title="No quotes received"
                description="Quotes will appear here when suppliers respond to product inquiries or connected-company requests." 
              />
            </div>
          ) : (
            sorted.map((quote) => {
              const spreadPercent = getQuoteSpreadPercent(quote);
              const isLowest = lowestQuote && quote.id === lowestQuote.id;
              const isSelectedForCompare = selectedCompareIds.includes(quote.id);

              return (
                <Card 
                  key={quote.id} 
                  className={`relative border transition-all duration-200 rounded-lg shadow-sm flex flex-col justify-between ${
                    isSelectedForCompare 
                      ? 'border-slate-900 ring-1 ring-slate-900 bg-slate-50/20' 
                      : isLowest
                        ? 'border-emerald-200 bg-emerald-50/5'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-md'
                  }`}
                >
                  {/* Compare Checkbox */}
                  <div className="absolute top-3.5 right-3.5 z-10">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input 
                        type="checkbox"
                        checked={isSelectedForCompare}
                        onChange={() => handleToggleCompare(quote.id)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 h-3.5 w-3.5"
                      />
                      <span className="text-[10px] text-slate-500 font-bold select-none">Compare</span>
                    </label>
                  </div>

                  <div className="p-4 flex-1">
                    {/* Quote ID & Status */}
                    <div className="flex items-center gap-1.5 flex-wrap mb-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">
                        Quote #{quote.id.slice(0, 8)}
                      </span>
                      {getStatusBadge(quote.status)}
                    </div>

                    {/* Supplier Info */}
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-slate-800 flex items-center justify-center font-bold text-xs border border-slate-200">
                        {(quote as any).supplier_name?.[0] || 'S'}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-950">
                          {(quote as any).supplier_name || 'Supplier Partner'}
                        </p>
                        <p className="text-[9px] text-slate-400">
                          Received on {new Date(quote.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    {/* Total Pricing Display */}
                    <div className="my-4">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Proposed Cost</p>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold text-slate-900">
                          {formatMoney(getGrandTotal(quote), quote.currency)}
                        </span>
                        <span className="text-[10px] text-slate-500 font-semibold">{quote.currency}</span>
                      </div>
                    </div>

                    {/* Quote Spread Bar */}
                    <div className="space-y-1.5 mb-3 bg-slate-50 p-2.5 rounded border border-slate-100">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-500 font-semibold">Price Position:</span>
                        <span className={`font-bold ${isLowest ? 'text-emerald-700' : 'text-slate-700'}`}>
                          {isLowest ? 'Lowest quote' : `+${spreadPercent}% above lowest`}
                        </span>
                      </div>
                      {/* Visual Progress Bar */}
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-300 ${isLowest ? 'bg-emerald-500' : 'bg-slate-500'}`}
                          style={{ width: `${isLowest ? 100 : Math.min(100, Math.max(8, spreadPercent))}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[8px] text-slate-400">
                        <span>Lowest</span>
                        <span>Higher cost</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between rounded-b-lg">
                    <span className="text-[10px] text-slate-500 font-semibold">
                      {quote.line_items?.length || 0} line items
                    </span>
                    
                    <div className="flex items-center gap-1">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setSelectedQuote(quote)}
                        leftIcon={<Eye className="w-3 h-3" />}
                        className="text-xs"
                      >
                        Details
                      </Button>
                      
                      {isActionableQuote(quote.status) && isBuyerForQuote(quote) && (
                        <>
                          <button 
                            onClick={() => triggerDecisionConfirm(quote.id, 'accept')}
                            className="p-1.5 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="Accept Quote & Create PO"
                          >
                            <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" />
                          </button>
                          <button 
                            onClick={() => triggerDecisionConfirm(quote.id, 'reject')}
                            className="p-1.5 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="Reject Quote"
                          >
                            <XCircle className="w-3.5 h-3.5 text-red-500" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                </Card>
              );
            })
          )}
        </div>
      )}
      {/* Compare side-by-side Modal */}
      <Modal 
        isOpen={showCompareModal} 
        onClose={() => setShowCompareModal(false)} 
        title="Side-by-Side Quote Comparison"
        size="xl"
      >
        <div className="space-y-4">
          <div className="p-3 bg-slate-50/70 backdrop-blur-sm border border-slate-200/80 rounded-xl flex items-start gap-2.5">
            <Info className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 leading-normal">
              Comparing <strong className="text-slate-900">{comparedQuotes.length} quotes</strong> for B2B purchase-order readiness.
              <span className="block mt-1 font-medium text-slate-400">Green headers indicate budget compliance. Red/Amber headers indicate goals not met or policy blocks.</span>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200/70 rounded-xl shadow-lg bg-white/60 backdrop-blur-sm">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/60">
                  <th className="text-left p-4 text-slate-500 font-bold uppercase tracking-wider w-64">B2B Specifications</th>
                  {comparedQuotes.map((q) => {
                    const isLowest = lowestQuote && q.id === lowestQuote.id;
                    const spread = getQuoteSpreadPercent(q);
                    
                    let headerStyle = "bg-slate-100/50 border-slate-200/60";
                    let textStyle = "text-slate-900";
                    let badgeLabel = "";
                    if (isLowest) {
                      headerStyle = "bg-gradient-to-b from-emerald-50/90 to-emerald-100/50 border-emerald-200/60";
                      textStyle = "text-emerald-950";
                      badgeLabel = "Lowest Quote";
                    } else {
                      headerStyle = "bg-gradient-to-b from-slate-50/90 to-slate-100/50 border-slate-200/60";
                      badgeLabel = `+${spread}% Higher`;
                    }

                    return (
                      <th key={q.id} className={`text-right p-4 border-l border-slate-200/60 min-w-[200px] transition-all duration-200 ${headerStyle}`}>
                        <div className="flex flex-col items-end gap-1">
                          {badgeLabel && (
                            <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                              isLowest ? 'bg-emerald-200 text-emerald-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {badgeLabel}
                            </span>
                          )}
                          <div className={`font-black text-[13px] ${textStyle}`}>Quote #{q.id.slice(0, 8)}</div>
                          <div className="text-[10px] text-slate-500 font-semibold mt-0.5">{(q as any).supplier_name}</div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {/* Financial Quote (Subtotal) Row */}
                <tr className="border-b border-slate-200/50">
                  <td className="p-4 font-semibold text-slate-600">Quoted Subtotal</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.id} className="text-right p-4 border-l border-slate-200/60 text-slate-700 font-medium">
                      {formatMoney(q.total_amount, q.currency)}
                    </td>
                  ))}
                </tr>

                {/* Shipping Cost Row */}
                <tr className="border-b border-slate-200/50">
                  <td className="p-4 font-semibold text-slate-600">Shipping Cost</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.id} className="text-right p-4 border-l border-slate-200/60 text-slate-700 font-medium">
                      {formatMoney(q.shipping_cost !== undefined && q.shipping_cost !== null ? Number(q.shipping_cost) : 0, q.currency)}
                    </td>
                  ))}
                </tr>

                {/* GST / Tax Row */}
                <tr className="border-b border-slate-200/50">
                  <td className="p-4 font-semibold text-slate-600">GST / Tax</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.id} className="text-right p-4 border-l border-slate-200/60 text-slate-700 font-medium">
                      {formatMoney(q.tax_amount !== undefined && q.tax_amount !== null ? q.tax_amount : 0, q.currency)}
                    </td>
                  ))}
                </tr>

                {/* Total Quote Value Row */}
                <tr className="border-b border-slate-200/50 bg-slate-50/40">
                  <td className="p-4 font-bold text-slate-750">Total Quote Value</td>
                  {comparedQuotes.map((q) => {
                    const subtotal = q.total_amount || 0;
                    const shipping = q.shipping_cost !== undefined && q.shipping_cost !== null ? Number(q.shipping_cost) : 0;
                    const tax = q.tax_amount !== undefined && q.tax_amount !== null ? Number(q.tax_amount) : 0;
                    const discount = q.discounts !== undefined && q.discounts !== null ? Number(q.discounts) : 0;
                    const totalVal = Math.round(subtotal + shipping + tax - discount);

                    const isLowest = lowestQuote && q.id === lowestQuote.id;
                    return (
                      <td key={q.id} className={`text-right p-4 border-l border-slate-200/60 font-black text-sm transition-all duration-150 ${
                        isLowest ? 'text-emerald-700 bg-emerald-50/10' : 'text-slate-900'
                      }`}>
                        {formatMoney(totalVal, q.currency)}
                      </td>
                    );
                  })}
                </tr>

                {/* Price Spread Row */}
                <tr className="border-b border-slate-200/50">
                  <td className="p-4 font-semibold text-slate-600">Price Spread Against Lowest</td>
                  {comparedQuotes.map((q) => {
                    const spread = getQuoteSpreadPercent(q);
                    const isLowest = lowestQuote && q.id === lowestQuote.id;
                    return (
                      <td key={q.id} className="text-right p-4 border-l border-slate-200/60">
                        <div className="flex flex-col items-end gap-1.5">
                          <span className={`inline-flex items-center gap-1 font-bold ${isLowest ? 'text-emerald-700' : 'text-slate-700'}`}>
                            <TrendingUp className="w-4 h-4" />
                            {isLowest ? 'Lowest quote' : `+${spread}%`}
                          </span>
                          <div className="w-24 bg-slate-200 h-1.5 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-300 ${isLowest ? 'bg-emerald-500' : 'bg-slate-500'}`}
                              style={{ width: `${isLowest ? 100 : Math.min(100, Math.max(8, spread))}%` }}
                            />
                          </div>
                          <span className="text-[8px] text-slate-400 font-bold uppercase">Seller quote comparison</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Section Header */}
                <tr className="bg-slate-100/50 border-b border-slate-200/50">
                  <td colSpan={comparedQuotes.length + 1} className="p-3 pl-4 font-bold text-slate-500 text-[10px] uppercase tracking-wider">
                    Itemized Cost & Lead Time Breakdown
                  </td>
                </tr>

                {/* Line Items comparison */}
                {uniqueComponents.map((compName) => (
                  <tr key={compName} className="border-b border-slate-200/40 hover:bg-slate-50/50 transition-colors duration-150">
                    <td className="p-4 text-slate-800 font-bold pl-4">{compName}</td>
                    {comparedQuotes.map((q) => {
                      const item = q.line_items?.find(
                        li => (li.component_name || (li as any).description) === compName
                      );
                      
                      return (
                        <td key={q.id} className="text-right p-4 border-l border-slate-200/60">
                          {item ? (
                            <div className="space-y-1">
                              <div className="font-extrabold text-slate-900">{formatMoney(item.unit_price * item.quantity, q.currency)}</div>
                              <div className="text-[10px] text-slate-500 font-medium">
                                Qty: {item.quantity} • Unit: {formatMoney(item.unit_price, q.currency)}
                              </div>
                              <div className="text-[9px] text-amber-700 font-bold flex items-center gap-1 justify-end">
                                <Clock className="w-3 h-3 text-amber-600 shrink-0" /> Lead time: {item.lead_time_days || 7} days
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300 italic font-mono">-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Review status row */}
                <tr className="border-b border-slate-200/60 bg-slate-50/20">
                  <td className="p-4 font-semibold text-slate-700">Buyer Action Status</td>
                  {comparedQuotes.map((q) => {
                    return (
                      <td key={q.id} className="text-right p-4 border-l border-slate-200/60">
                        {isActionableQuote(q.status) ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 shadow-sm text-[10px]">
                            <Check className="w-3.5 h-3.5 text-emerald-600" /> Ready for buyer action
                          </span>
                        ) : (
                          getStatusBadge(q.status)
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Quick decision triggers inside comparison matrix */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-150">
            <Button variant="outline" onClick={() => setShowCompareModal(false)}>Close Matrix</Button>
            {comparedQuotes.map((q) => {
              if (!isActionableQuote(q.status) || !isBuyerForQuote(q)) return null;
              
              return (
                <Button 
                  key={q.id}
                  onClick={() => triggerDecisionConfirm(q.id, 'accept')}
                  isLoading={actionLoading}
                  leftIcon={<ShoppingCart className="w-4 h-4" />}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-md font-bold"
                >
                  Accept Quote #{q.id.slice(0, 8)}
                </Button>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Quote Details View Modal */}
      <Modal isOpen={!!selectedQuote} onClose={() => setSelectedQuote(null)} title="Quote Specifications & SCM Details" size="lg">
        {selectedQuote && (() => {
          const currentSubtotal = isEditing 
            ? editForm.line_items.reduce((sum, li) => {
                return sum + (Number(li.unit_price) * Number(li.quantity || 0));
              }, 0)
            : selectedQuote.total_amount || 0;
          const currentShipping = isEditing ? editForm.shipping_cost : Number(selectedQuote.shipping_cost || 0);
          const currentTax = isEditing ? editForm.tax_amount : Number(selectedQuote.tax_amount || 0);
          const currentDiscount = isEditing ? editForm.discounts : Number(selectedQuote.discounts || 0);
          const currentPOVal = Math.round(currentSubtotal + currentShipping + currentTax - currentDiscount);

          const currentSpreadPercent = getQuoteSpreadPercent(selectedQuote, currentPOVal);
          const currentIsLowest = lowestQuote && selectedQuote.id === lowestQuote.id && currentSpreadPercent === 0;

          return (
            <div className="space-y-6">
              
              {/* Header info */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Proposed Quote Amount</p>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-slate-900">
                      {formatMoney(currentPOVal, selectedQuote.currency)}
                    </span>
                    <span className="text-sm text-slate-500 font-semibold">{selectedQuote.currency}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs text-slate-700 font-medium">
                      Supplier: <strong>{(selectedQuote as any).supplier_name || 'Supplier'}</strong>
                    </span>
                    <span>•</span>
                    <span className="text-xs text-slate-500">
                      Submitted: {new Date(selectedQuote.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  {getStatusBadge(selectedQuote.status)}
                  <Badge variant={currentIsLowest ? 'success' : 'warning'}>
                    {currentIsLowest ? 'Lowest quote' : `+${currentSpreadPercent}% above lowest`}
                  </Badge>
                </div>
              </div>

              {/* Line Items Table */}
              {selectedQuote.line_items && selectedQuote.line_items.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Proposed Line Items</h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="text-left p-2.5 text-slate-500 font-bold uppercase">Component/Desc</th>
                          <th className="text-right p-2.5 text-slate-500 font-bold uppercase">Qty</th>
                          <th className="text-right p-2.5 text-slate-500 font-bold uppercase">Unit Price</th>
                          <th className="text-right p-2.5 text-slate-500 font-bold uppercase">Lead Time</th>
                          <th className="text-right p-2.5 text-slate-500 font-bold uppercase">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedQuote.line_items.map((item: any, i: number) => {
                          const editItem = editForm.line_items.find(li => li.id === item.id);
                          const currentPrice = editItem ? editItem.unit_price : item.unit_price;
                          const currentQty = editItem ? editItem.quantity : item.quantity;
                          const currentLeadTime = editItem ? editItem.lead_time_days : item.lead_time_days;

                          return (
                            <tr key={i} className="border-b border-slate-150 hover:bg-slate-50/30">
                              <td className="p-2.5 text-slate-800 font-medium">{item.component_name || `Item ${i + 1}`}</td>
                              <td className="p-2.5 text-right text-slate-600">
                                {isEditing ? (
                                  <input
                                    type="number"
                                    value={currentQty}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setEditForm(prev => ({
                                        ...prev,
                                        line_items: prev.line_items.map(li => li.id === item.id ? { ...li, quantity: val } : li)
                                      }));
                                    }}
                                    className="w-16 text-right border border-slate-300 rounded px-1 py-0.5 text-xs font-semibold"
                                    min="1"
                                  />
                                ) : (
                                  item.quantity
                                )}
                              </td>
                              <td className="p-2.5 text-right text-slate-600">
                                {isEditing ? (
                                  <input
                                    type="number"
                                    value={currentPrice}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setEditForm(prev => ({
                                        ...prev,
                                        line_items: prev.line_items.map(li => li.id === item.id ? { ...li, unit_price: val } : li)
                                      }));
                                    }}
                                    className="w-20 text-right border border-slate-300 rounded px-1 py-0.5 text-xs font-semibold"
                                    min="0"
                                    step="0.01"
                                  />
                                ) : (
                                  formatMoney(item.unit_price, selectedQuote.currency)
                                )}
                              </td>
                              <td className="p-2.5 text-right text-amber-600 font-medium">
                                {isEditing ? (
                                  <input
                                    type="number"
                                    value={currentLeadTime}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setEditForm(prev => ({
                                        ...prev,
                                        line_items: prev.line_items.map(li => li.id === item.id ? { ...li, lead_time_days: val } : li)
                                      }));
                                    }}
                                    className="w-16 text-right border border-slate-300 rounded px-1 py-0.5 text-xs font-semibold"
                                    min="1"
                                  />
                                ) : (
                                  `${item.lead_time_days || 7} days`
                                )}
                              </td>
                              <td className="p-2.5 text-right text-slate-900 font-bold">
                                {formatMoney((currentQty || 0) * (currentPrice || 0), selectedQuote.currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* GST & PO Calculations */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Info className="w-4 h-4 text-slate-400" />
                  SCM Transaction Calculations
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-semibold">{formatMoney(currentSubtotal, selectedQuote.currency)}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Shipping Cost:</span>
                    {isEditing ? (
                      <input
                        type="number"
                        value={editForm.shipping_cost}
                        onChange={(e) => setEditForm(prev => ({ ...prev, shipping_cost: Number(e.target.value) }))}
                        className="w-24 text-right border border-slate-300 rounded px-1.5 py-0.5 text-xs font-semibold"
                        min="0"
                      />
                    ) : (
                      <span className="font-semibold">{formatMoney(currentShipping, selectedQuote.currency)}</span>
                    )}
                  </div>

                  <div className="flex justify-between items-center text-slate-600">
                    <span>GST / Tax:</span>
                    {isEditing ? (
                      <input
                        type="number"
                        value={editForm.tax_amount}
                        onChange={(e) => setEditForm(prev => ({ ...prev, tax_amount: Number(e.target.value) }))}
                        className="w-24 text-right border border-slate-300 rounded px-1.5 py-0.5 text-xs font-semibold"
                        min="0"
                      />
                    ) : (
                      <span className="font-semibold">{formatMoney(currentTax, selectedQuote.currency)}</span>
                    )}
                  </div>

                  {(isEditing || currentDiscount > 0) && (
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Discounts:</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm.discounts}
                          onChange={(e) => setEditForm(prev => ({ ...prev, discounts: Number(e.target.value) }))}
                          className="w-24 text-right border border-slate-300 rounded px-1.5 py-0.5 text-xs font-semibold text-emerald-600"
                          min="0"
                        />
                      ) : (
                        <span className="font-semibold text-emerald-650">- {formatMoney(currentDiscount, selectedQuote.currency)}</span>
                      )}
                    </div>
                  )}

                  <div className="flex justify-between text-slate-900 font-bold border-t border-slate-200 pt-2 text-sm">
                    <span>Estimated PO Value:</span>
                    <span>{formatMoney(currentPOVal, selectedQuote.currency)}</span>
                  </div>
                </div>

                {(isEditing || selectedQuote.notes) && (
                  <div className="flex flex-col gap-1 text-slate-600 pt-2 border-t border-slate-200">
                    <span className="font-bold text-[10px] uppercase text-slate-400">Negotiation / Audit Remarks:</span>
                    {isEditing ? (
                      <textarea
                        value={editForm.notes}
                        onChange={(e) => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                        className="w-full border border-slate-300 rounded p-1.5 text-xs font-medium focus:ring-slate-950"
                        rows={2}
                        placeholder="Add remarks or updates..."
                      />
                    ) : (
                      <p className="text-xs text-slate-700 whitespace-pre-line">{selectedQuote.notes}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Accept / Reject actions */}
              {selectedQuote.status !== 'accepted' && (
                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                  {/* Supplier: Negotiate / Edit Charges */}
                  <div>
                    {isSupplierForQuote(selectedQuote) && (
                      <>
                        {isEditing ? (
                          <div className="flex gap-2">
                            <Button 
                              onClick={handleSaveNegotiation} 
                              isLoading={saveLoading}
                              className="bg-slate-900 hover:bg-slate-800 text-white font-bold"
                            >
                              Save Changes
                            </Button>
                            <Button 
                              variant="outline" 
                              onClick={() => setIsEditing(false)}
                              disabled={saveLoading}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button 
                            variant="outline" 
                            onClick={() => setIsEditing(true)}
                          >
                            Negotiate / Edit Charges
                          </Button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Buyer: Accept / Reject */}
                  {!isEditing && isActionableQuote(selectedQuote.status) && isBuyerForQuote(selectedQuote) && (
                    <div className="flex gap-3">
                      <Button 
                        variant="outline" 
                        onClick={() => triggerDecisionConfirm(selectedQuote.id, 'reject')}
                        isLoading={actionLoading} 
                        leftIcon={<XCircle className="w-4 h-4" />}
                      >
                        Reject Proposal
                      </Button>
                      
                      <Button 
                        onClick={() => triggerDecisionConfirm(selectedQuote.id, 'accept')}
                        isLoading={actionLoading} 
                        leftIcon={<ShoppingCart className="w-4 h-4" />}
                      >
                        Accept Quote & Create PO
                      </Button>
                    </div>
                  )}
                </div>
              )}

            </div>
          );
        })()}
      </Modal>

      {/* Confirmation Modal */}
      <Modal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        title={confirmModal.action === 'accept' ? 'Confirm Accept Quote' : 'Confirm Reject Quote'}
        size="sm"
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-slate-600 leading-normal">
            {confirmModal.action === 'accept' 
              ? 'Are you sure you want to accept this quote? This action will finalize the proposal and automatically generate a Purchase Order (PO).'
              : 'Are you sure you want to reject this quote? This action will mark the supplier proposal as declined.'}
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button 
              variant="outline" 
              onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                await handleDecision(confirmModal.quoteId, confirmModal.action);
              }}
              isLoading={actionLoading}
              className={confirmModal.action === 'accept' ? 'bg-emerald-600 hover:bg-emerald-700 text-white font-bold' : 'bg-red-650 hover:bg-red-700 text-white font-bold'}
            >
              {confirmModal.action === 'accept' ? 'Confirm Accept' : 'Confirm Reject'}
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
