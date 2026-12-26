'use client';

import { submitInquiry } from '@/lib/submit-inquiry';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  MessageSquare, 
  Send, 
  Package, 
  Clock, 
  Eye, 
  Search, 
  Inbox, 
  CornerDownRight,
  ShieldCheck,
  Check,
  Info,
  Building,
  UserRound,
  PlusCircle,
  FileSpreadsheet
} from 'lucide-react';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getStatusBadge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { getFullImageUrl, formatProductPrice } from '@/lib/utils';
import {
  displayEntityName,
  organizationKind,
  organizationProfileHref,
} from '@/lib/entity';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import { useAccountKind } from '@/components/account-kind-provider';

interface Inquiry {
  id: string;
  subject: string;
  message: string;
  product_name?: string;
  quantity?: number;
  unit?: string;
  status: string;
  created_at: string;
  buyer_org_id: string;
  supplier_org_id: string;
  buyer_organization?: { id: string; name: string; type?: string; status?: string; verification_status?: string; logo_url?: string; city?: string; country?: string };
  supplier_organization?: { id: string; name: string; type?: string; status?: string; verification_status?: string; logo_url?: string; city?: string; country?: string };
  metadata?: {
    product_price?: number;
    product_currency?: string;
    product_image?: string;
    product_id?: string;
    currency?: string;
    supplier_product?: { currency?: string; name?: string; images?: Array<{ url?: string }> };
    estimated_total?: number;
  };
}

const getInquiryCurrency = (inquiry?: Inquiry | null) =>
  inquiry?.metadata?.product_currency ||
  inquiry?.metadata?.currency ||
  inquiry?.metadata?.supplier_product?.currency ||
  'INR';

const getInquiryProductImage = (inquiry?: Inquiry | null) => {
  const imageUrl =
    inquiry?.metadata?.product_image ||
    inquiry?.metadata?.supplier_product?.images?.find((image: any) => image.url)?.url ||
    inquiry?.metadata?.supplier_product?.images?.[0]?.url;
  return getFullImageUrl(imageUrl);
};

interface InquiryReply {
  id: string;
  inquiry_id: string;
  sender_user_id: string;
  sender_org_id: string;
  message: string;
  created_at: string;
  sender_user?: { first_name: string; last_name: string; avatar_url?: string };
}

export default function InquiriesPage() {
  const { kind, isLoading: kindLoading } = useAccountKind();
  const isPersonal = kind !== 'company';
  const { user } = useAuthStore();
  const [sentInquiries, setSentInquiries] = useState<Inquiry[]>([]);
  const [receivedInquiries, setReceivedInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'buyer' | 'supplier'>('buyer');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  // Deep link from the Product Ecosystem tab: ?as=supplier&id=<inquiry>
  const [deepLinkId, setDeepLinkId] = useState<string | null>(null);

  // Selected inquiry & replies
  const [selectedInquiry, setSelectedInquiry] = useState<Inquiry | null>(null);
  const [replies, setReplies] = useState<InquiryReply[]>([]);
  const [recordTrail, setRecordTrail] = useState<any[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [nowMs, setNowMs] = useState(0);

  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);

  // Modals state
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [suppliers, setSuppliers] = useState<any[]>([]);

  // Submit Quote Form values
  const [quoteUnitPrice, setQuoteUnitPrice] = useState('');
  const [quoteShipping, setQuoteShipping] = useState('0');
  const [quoteTax, setQuoteTax] = useState('0');
  const [quoteNotes, setQuoteNotes] = useState('');

  // New Inquiry Form values
  const [newInquirySupplierId, setNewInquirySupplierId] = useState('');
  const [newInquirySubject, setNewInquirySubject] = useState('');
  const [newInquiryProductName, setNewInquiryProductName] = useState('');
  const [newInquiryQty, setNewInquiryQty] = useState('');
  const [newInquiryUnit, setNewInquiryUnit] = useState('units');
  const [newInquiryMessage, setNewInquiryMessage] = useState('');

  const chatEndRef = useRef<HTMLDivElement>(null);
  const repliesReqSeq = useRef(0);

  // Customizer state
  const [config, setConfig] = useState({
    priority: 'medium',
    sla: 24
  });

  const loadConfig = () => {
    if (typeof window !== 'undefined') {
      setConfig({
        priority: localStorage.getItem('indnet_inquiries_priority') || 'medium',
        sla: Number(localStorage.getItem('indnet_inquiries_sla') || 24)
      });
    }
  };

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [sent, received] = await Promise.all([
        apiGet<Inquiry[]>('/inquiries?as=buyer'),
        // Personal accounts cannot sell, so skip the supplier inbox entirely.
        isPersonal ? Promise.resolve([] as Inquiry[]) : apiGet<Inquiry[]>('/inquiries?as=supplier'),
      ]);
      setSentInquiries(sent);
      setReceivedInquiries(received);
      
      if (selectedInquiry) {
        const updated = (view === 'buyer' ? sent : received).find(i => i.id === selectedInquiry.id);
        if (updated) {
          setSelectedInquiry(updated);
        }
      }
    } catch (err) {
      toast.error('Failed to load inquiries');
    } finally {
      setLoading(false);
    }
  };

  // Opening a thread from Product Ecosystem lands directly on that inquiry.
  // Read the query on every navigation so a notification opened while this
  // page is already mounted still selects the right thread.
  const searchParams = useSearchParams();
  const deepLinkRole = searchParams?.get('as');
  const deepLinkParam = searchParams?.get('id');
  useEffect(() => {
    if (kindLoading) return;
    if (!isPersonal && deepLinkRole === 'supplier') setView('supplier');
    if (deepLinkParam) setDeepLinkId(deepLinkParam);
  }, [deepLinkRole, deepLinkParam, isPersonal, kindLoading]);

  useEffect(() => {
    if (!deepLinkId || loading) return;
    const sentMatch = sentInquiries.find((inquiry) => inquiry.id === deepLinkId);
    if (sentMatch) {
      setView('buyer');
      setSelectedInquiry(sentMatch);
      setDeepLinkId(null);
      return;
    }
    const receivedMatch = receivedInquiries.find((inquiry) => inquiry.id === deepLinkId);
    if (receivedMatch) {
      setView('supplier');
      setSelectedInquiry(receivedMatch);
      setDeepLinkId(null);
    }
  }, [deepLinkId, loading, sentInquiries, receivedInquiries]);

  const fetchReplies = async (inquiryId: string) => {
    const seq = ++repliesReqSeq.current;
    setLoadingReplies(true);
    try {
      const data = await apiGet<InquiryReply[]>(`/inquiries/${inquiryId}/replies`);
      if (seq !== repliesReqSeq.current) return;
      setReplies(data);
    } catch {
      if (seq !== repliesReqSeq.current) return;
      setReplies([]);
    } finally {
      if (seq === repliesReqSeq.current) setLoadingReplies(false);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const data = await apiGet<any[]>('/private/procurement/suppliers');
      setSuppliers(data);
    } catch {
      // Silent error
    }
  };

  // Who created, replied to or changed this inquiry — the deal's audit trail.
  useEffect(() => {
    let cancelled = false;
    if (!selectedInquiry?.id || kind !== 'company' || kindLoading) {
      setRecordTrail([]);
      return;
    }
    apiGet<any[]>(`/private/activity/resource/inquiry/${selectedInquiry.id}`)
      .then((rows) => {
        if (!cancelled) setRecordTrail(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setRecordTrail([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedInquiry?.id, kind, kindLoading]);

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInquirySupplierId || !newInquirySubject || !newInquiryMessage) {
      toast.error('Please fill in all required fields');
      return;
    }
    setActionLoading(true);
    try {
      const payload = {
        supplier_org_id: newInquirySupplierId,
        subject: newInquirySubject,
        message: newInquiryMessage,
        product_name: newInquiryProductName || undefined,
        quantity: newInquiryQty ? Number(newInquiryQty) : undefined,
        unit: newInquiryUnit || undefined
      };
      
      const newInq = await submitInquiry<any>(payload);
      toast.success('Sourcing inquiry sent successfully!');
      
      setNewInquirySupplierId('');
      setNewInquirySubject('');
      setNewInquiryProductName('');
      setNewInquiryQty('');
      setNewInquiryUnit('units');
      setNewInquiryMessage('');
      setShowInquiryModal(false);
      
      setView('buyer');
      await fetchAllData();
      if (newInq && newInq.id) {
        setSelectedInquiry(newInq);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to dispatch sourcing inquiry');
    } finally {
      setActionLoading(false);
    }
  };

  useEffect(() => {
    if (kindLoading) return;
    void fetchAllData();
    void fetchSuppliers();
  }, [kind, kindLoading]);

  useEffect(() => {
    loadConfig();

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset || ['inquiriesPriority', 'inquiriesSla'].includes(customEvent.detail?.key)) {
        loadConfig();
      }
    };
    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
  }, [sentInquiries, receivedInquiries, config.sla]);

  const selectedInquiryId = selectedInquiry?.id ?? null;
  useEffect(() => {
    if (selectedInquiryId) {
      void fetchReplies(selectedInquiryId);
    } else {
      repliesReqSeq.current += 1;
      setReplies([]);
    }
  }, [selectedInquiryId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [replies]);

  const handleSelectInquiry = async (inquiry: Inquiry) => {
    setSelectedInquiry(inquiry);
    
    if (view === 'supplier' && inquiry.status === 'pending') {
      try {
        await apiPut(`/inquiries/${inquiry.id}/status`, { status: 'viewed' });
        setReceivedInquiries(prev => 
          prev.map(i => i.id === inquiry.id ? { ...i, status: 'viewed' } : i)
        );
        setSelectedInquiry(prev => prev && prev.id === inquiry.id ? { ...prev, status: 'viewed' } : prev);
      } catch {
        // Silent fail
      }
    }
  };

  const sendReply = async () => {
    if (!replyText.trim() || !selectedInquiry) return;
    try {
      await apiPost(`/inquiries/${selectedInquiry.id}/reply`, { message: replyText });
      toast.success('Response dispatched to partner');
      setReplyText('');
      await fetchReplies(selectedInquiry.id);
      await fetchAllData();
    } catch {
      toast.error('Failed to send response');
    }
  };

  const markViewed = async (inquiryId: string) => {
    try {
      await apiPut(`/inquiries/${inquiryId}/status`, { status: 'viewed' });
      toast.success('Inquiry marked as reviewed');
      fetchAllData();
      if (selectedInquiry && selectedInquiry.id === inquiryId) {
        setSelectedInquiry(prev => prev ? { ...prev, status: 'viewed' } : null);
      }
    } catch {
      toast.error('Failed to update status');
    }
  };

  const insertTemplate = () => {
    const templates: Record<string, string> = {
      high: '[URGENT SOURCING DEVIATION] SCM Team: We have registered this inquiry as priority. Our technical squad is looking into specifications right now.',
      medium: 'Dear SCM partner, we have registered your inquiries. Our team will verify factory production BOM costs and get back to you.',
      low: 'Thank you for your message. We have received your query regarding product specs and will address it shortly.'
    };
    setReplyText(templates[config.priority] || templates.medium);
    toast.success('SCM Template inserted');
  };

  const openQuoteProposal = () => {
    if (selectedInquiry?.metadata?.product_price && !quoteUnitPrice) {
      setQuoteUnitPrice(String(selectedInquiry.metadata.product_price));
    }
    setShowQuoteModal(true);
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry) return;
    setActionLoading(true);
    try {
      const inquiryCurrency = getInquiryCurrency(selectedInquiry);
      const unit = Number(quoteUnitPrice || 0);
      const qty = Number(selectedInquiry.quantity || 1);
      const subtotal = unit * qty;
      const ship = Number(quoteShipping || 0);
      const tax = Number(quoteTax || 0);
      const total = subtotal + ship + tax;

      const quote = await apiPost<{ id: string }>('/private/procurement/quotes', {
        quote_request_id: selectedInquiry.id,
        supplier_profile_id: user?.organization_id || '',
        total_amount: subtotal,
        currency: inquiryCurrency,
        notes: quoteNotes,
        shipping_cost: ship,
        tax_amount: tax,
        line_items: [
          {
            component_name: selectedInquiry.product_name || 'Materials Sourcing',
            quantity: qty,
            unit_price: unit,
            lead_time_days: 7
          }
        ]
      });

      await apiPost(`/inquiries/${selectedInquiry.id}/reply`, {
        message: `[System SCM Action] Supplier quote proposal submitted for this inquiry. Total proposal value: ${formatProductPrice(total, inquiryCurrency)} including tax and shipping. Quote ID: Q-${quote.id.slice(0, 8).toUpperCase()}`
      });

      await apiPut(`/inquiries/${selectedInquiry.id}/status`, { status: 'responded' });

      toast.success('Vendor Quote submitted and registered successfully!');
      setShowQuoteModal(false);
      setQuoteUnitPrice('');
      setQuoteShipping('0');
      setQuoteTax('0');
      setQuoteNotes('');
      await fetchReplies(selectedInquiry.id);
      await fetchAllData();
    } catch {
      toast.error('Failed to submit quote for this inquiry context');
    } finally {
      setActionLoading(false);
    }
  };

  const currentList = view === 'buyer' ? sentInquiries : receivedInquiries;
  
  const filteredInquiries = currentList.filter(inq => {
    const targetCompany = view === 'buyer' 
      ? inq.supplier_organization?.name 
      : inq.buyer_organization?.name;
      
    const matchesSearch = 
      inq.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inq.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (inq.product_name && inq.product_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (targetCompany && targetCompany.toLowerCase().includes(searchTerm.toLowerCase()));
      
    const matchesStatus = statusFilter === 'all' || inq.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const getAgeHours = (createdAt: string) =>
    Math.round((nowMs - new Date(createdAt).getTime()) / (1000 * 60 * 60));

  const getSlaInfo = (createdAt: string) => {
    const elapsedHours = getAgeHours(createdAt);
    const remainingHours = Math.max(0, config.sla - elapsedHours);
    const percentLeft = Math.round((remainingHours / config.sla) * 100);
    return { remainingHours, percentLeft, isNearBreach: remainingHours <= 4 && remainingHours > 0 };
  };

  return (
    <div className="flex flex-col h-[calc(100%_+_0.875rem)] min-h-0 space-y-2.5 -mt-3.5">
      <Toaster position="top-right" />
      
      {/* Highly compact title, action buttons, and tabs row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/80 pb-0.5 bg-transparent shrink-0">
        <div className="flex flex-wrap items-center gap-3 pb-2 md:pb-0">
          <h1 className="text-base font-bold tracking-tight text-text">
            Product Inquiries & SCM Collaboration Hub
          </h1>
          <button 
            onClick={() => { setShowInquiryModal(true); fetchSuppliers(); }}
            className="rounded-md h-6 px-2.5 text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1 transition-colors cursor-pointer shadow-sm"
          >
            <PlusCircle className="h-3 w-3" />
            <span>New Sourcing Inquiry</span>
          </button>
        </div>

        {/* Tab buttons blended with layout background */}
        <div className="flex bg-transparent -mb-[1px]">
          {[
            { id: 'buyer', label: 'Buying (Sent)', count: sentInquiries.length },
            ...(isPersonal
              ? []
              : [{ id: 'supplier', label: 'Selling (Received)', count: receivedInquiries.length }]),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setView(tab.id as any);
                setSelectedInquiry(null);
              }}
              className={`px-3 py-2 text-[11px] font-bold transition-all duration-155 uppercase tracking-wider border-b-2 cursor-pointer ${
                view === tab.id
                  ? 'border-slate-900 text-slate-900 bg-transparent'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/40'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-1 text-[9px] font-normal text-slate-500">
                ({tab.count})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Split-Pane Content */}
      <div className="flex-1 flex gap-4 min-h-0 overflow-hidden">
        {/* Left Side Pane: Inquiries Master Sourcing Inbox */}
        {showLeftPanel && (
          <div className="w-full md:w-64 lg:w-72 flex flex-col gap-2 min-h-0 shrink-0 bg-transparent">
            {/* Search and Filters sidebar panel */}
            <div className="bg-transparent flex gap-1.5 shrink-0">
              {/* Search */}
              <div className="relative flex-grow">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
                <input 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search threads..."
                  className="w-full pl-7 pr-2 py-1 border border-slate-200 hover:border-slate-300 bg-white focus:bg-white text-xs h-7.5 outline-none rounded-md transition-colors focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
                />
              </div>
              
              {/* Status dropdown */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-[11px] font-bold border border-slate-200 hover:border-slate-300 px-2 py-1 bg-white focus:bg-white outline-none h-7.5 rounded-md w-20 shrink-0 focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="viewed">Viewed</option>
                <option value="responded">Responded</option>
              </select>
            </div>

            {/* Sourcing Inbox List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-0">
              {loading ? (
                [1, 2, 3].map(i => (
                  <Card key={i} className="p-4 border border-slate-200 bg-white/70 shadow-none">
                    <div className="flex items-center gap-3">
                      <Skeleton variant="circle" className="h-8 w-8 rounded-full shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton variant="text" className="w-1/2 h-3" />
                        <Skeleton variant="text" className="w-3/4 h-2.5" />
                      </div>
                    </div>
                  </Card>
                ))
              ) : filteredInquiries.length === 0 ? (
                <div className="text-center py-10 bg-white/75 backdrop-blur-xs rounded-lg border border-dashed border-slate-200 p-6 max-w-md mx-auto my-2 shadow-none">
                  <Inbox className="w-8 h-8 text-text-light mx-auto mb-2.5 opacity-40" />
                  <p className="text-xs font-semibold text-slate-900">No communication threads</p>
                  <p className="text-[10px] text-slate-500 mt-1 max-w-xs leading-relaxed">Start browsing catalog products and click Ask Specifications to begin.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredInquiries.map((inq) => {
                    const isSelected = selectedInquiry?.id === inq.id;
                    const targetOrg = view === 'buyer'
                      ? inq.supplier_organization
                      : inq.buyer_organization;
                    const targetKind = organizationKind(targetOrg);
                    const targetCompanyName = displayEntityName(
                      targetOrg?.name,
                      targetKind === 'personal' ? 'Personal account' : 'SCM Partner',
                    );

                    const { remainingHours, isNearBreach } = getSlaInfo(inq.created_at);

                    return (
                      <div
                        key={inq.id}
                        onClick={() => handleSelectInquiry(inq)}
                        className={`p-1.5 px-2.5 border rounded-md cursor-pointer transition-all duration-155 relative overflow-hidden ${
                          isSelected 
                            ? 'border-slate-900 border-l-4 border-l-slate-900 bg-gradient-to-r from-slate-950 to-slate-900 text-white shadow-sm' 
                            : isNearBreach && inq.status === 'pending'
                              ? 'border-rose-300 bg-rose-500/5 hover:border-rose-455 hover:bg-rose-500/10' 
                              : 'border-slate-200 bg-white/75 hover:bg-slate-50 hover:border-slate-300 hover:shadow-xs'
                        }`}
                      >
                        {inq.status === 'pending' && isNearBreach && (
                          <span className="absolute top-0 right-0 h-1.5 w-1.5 rounded-full bg-danger-600 animate-ping m-2" />
                        )}

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h4 className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                              {inq.subject}
                            </h4>
                            <p className={`text-[10px] font-semibold mt-0.5 flex items-center gap-1 ${isSelected ? 'text-slate-300' : 'text-slate-600'}`}>
                              {targetKind === 'personal' ? (
                                <UserRound className="w-3 h-3 text-slate-405" />
                              ) : (
                                <Building className="w-3 h-3 text-slate-405" />
                              )}
                              {targetCompanyName}
                            </p>
                          </div>
                          <span className="shrink-0 scale-80 origin-right">
                            {React.cloneElement(getStatusBadge(inq.status), {
                              className: 'uppercase tracking-wider text-[9px] px-2 py-0.5'
                            })}
                          </span>
                        </div>

                        <p className={`text-[10px] line-clamp-1 mt-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                          {inq.message}
                        </p>

                        <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-100/10 flex-wrap gap-2">
                          <span className={`text-[9px] ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                            {new Date(inq.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {inq.status === 'pending' && (
                            <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md ${
                              isNearBreach 
                                ? 'bg-rose-600 text-white animate-pulse' 
                                : isSelected ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}>
                              {isNearBreach ? '⚠️ SLA Warning' : `${remainingHours}h remaining`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Center Pane & Right Context Pane inside split container */}
        <div className="flex-1 flex gap-4 min-h-0 overflow-hidden bg-transparent">
          {selectedInquiry ? (
            <>
              {/* Center Panel: Slack/Intercom style chat conversation thread */}
              <div className="flex-1 flex flex-col min-h-0 bg-white border border-slate-200 rounded-lg shadow-none overflow-hidden">
                {/* Thread Header */}
                <div className="p-2.5 px-4 border-b border-slate-200 bg-slate-50/70 shrink-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowLeftPanel(!showLeftPanel)}
                        title={showLeftPanel ? "Hide Inbox" : "Show Inbox"}
                        className="p-1 h-7 w-7 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/50 rounded-full transition-colors border border-slate-200 cursor-pointer shrink-0"
                      >
                        {showLeftPanel ? "◀" : "▶"}
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-md uppercase">
                            Thread #{selectedInquiry.id.slice(0, 8)}
                          </span>
                          {React.cloneElement(getStatusBadge(selectedInquiry.status), {
                            className: 'uppercase tracking-wider text-[9px] px-2 py-0.5'
                          })}
                          {(() => {
                            const partnerOrg = view === 'buyer'
                              ? selectedInquiry.supplier_organization
                              : selectedInquiry.buyer_organization;
                            return <EntityKindBadge kind={organizationKind(partnerOrg)} />;
                          })()}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 mt-1 leading-tight">
                          {selectedInquiry.subject}
                        </h3>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      {view === 'supplier' && selectedInquiry.status === 'pending' && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => markViewed(selectedInquiry.id)}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          className="shrink-0 text-xs h-8 font-bold"
                        >
                          Mark Viewed
                        </Button>
                      )}
                      
                      <button
                        type="button"
                        onClick={() => setShowRightPanel(!showRightPanel)}
                        title={showRightPanel ? "Hide Details" : "Show Details"}
                        className="p-1 h-7 w-7 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/50 rounded-full transition-colors border border-slate-200 cursor-pointer shrink-0"
                      >
                        {showRightPanel ? "▶" : "◀"}
                      </button>
                    </div>
                  </div>

                  {/* SCM SLA Countdown visual bar */}
                  {selectedInquiry.status === 'pending' && (
                    <div className="mt-3 pt-3 border-t border-slate-200/50">
                      {(() => {
                        const { remainingHours, percentLeft, isNearBreach } = getSlaInfo(selectedInquiry.created_at);
                        return (
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-bold">
                              <span className="text-slate-500">Response SLA Time Frame:</span>
                              <span className={isNearBreach ? 'text-danger-600 animate-pulse font-extrabold' : 'text-slate-900'}>
                                {remainingHours} hours remaining ({percentLeft}% left)
                              </span>
                            </div>
                            <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className={`h-full rounded-full transition-all duration-300 ${isNearBreach ? 'bg-rose-500 animate-pulse' : 'bg-gradient-to-r from-blue-500 to-slate-600'}`}
                                style={{ width: `${percentLeft}%` }}
                              />
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Message list */}
                <div className="flex-grow overflow-y-auto p-2.5 px-3.5 space-y-2.5 bg-slate-50/20 min-h-0">
                  {/* Original Inquiry Card */}
                  {(() => {
                    const isOriginalInquiryOurs = user && selectedInquiry.buyer_org_id === user.organization_id;
                    const buyerKind = organizationKind(selectedInquiry.buyer_organization);
                    const buyerHref = organizationProfileHref(
                      selectedInquiry.buyer_organization,
                      selectedInquiry.buyer_org_id,
                    );
                    const buyerLogo = getFullImageUrl(selectedInquiry.buyer_organization?.logo_url);
                    const buyerName = displayEntityName(
                      selectedInquiry.buyer_organization?.name,
                      buyerKind === 'personal' ? 'Personal buyer' : 'Buyer Company',
                    );
                    const buyerKindLabel = buyerKind === 'personal' ? 'Personal buyer' : 'Buyer company';

                    return (
                      <div className={`flex items-start gap-2 max-w-[85%] ${isOriginalInquiryOurs ? 'ml-auto flex-row-reverse' : ''}`}>
                        {isOriginalInquiryOurs ? (
                          <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[10px] shrink-0 rounded-full overflow-hidden">
                            {user?.avatar_url ? (
                              <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
                            ) : (
                              <span>{((user?.first_name?.[0] || '') + (user?.last_name?.[0] || '')).toUpperCase() || 'B'}</span>
                            )}
                          </div>
                        ) : buyerHref ? (
                          <Link href={buyerHref} target="_blank" rel="noopener noreferrer" title={`View ${buyerName} profile`}>
                            <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[10px] shrink-0 rounded-full overflow-hidden hover:opacity-80 transition-opacity cursor-pointer">
                              {buyerLogo ? (
                                <img src={buyerLogo} alt="Logo" className="w-full h-full object-cover" />
                              ) : (
                                <span>{buyerName.slice(0, 1).toUpperCase()}</span>
                              )}
                            </div>
                          </Link>
                        ) : (
                          <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[10px] shrink-0 rounded-full overflow-hidden">
                            <span>{buyerName.slice(0, 1).toUpperCase()}</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className={`p-1.5 px-2.5 shadow-none rounded-md ${
                            isOriginalInquiryOurs 
                              ? 'bg-gradient-to-r from-slate-800 to-slate-900 text-white border border-slate-700 shadow-xs' 
                              : 'bg-slate-100/80 text-slate-950 border border-slate-200/80 shadow-xs'
                          }`}>
                            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                              <span className="text-xs font-bold leading-none">
                                {isOriginalInquiryOurs ? 'You' : buyerName}
                              </span>
                              {isOriginalInquiryOurs ? (
                                <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-800 text-slate-200">{buyerKindLabel}</span>
                              ) : buyerHref ? (
                                <Link href={buyerHref} target="_blank" rel="noopener noreferrer">
                                  <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200/50 transition-colors cursor-pointer" title={`View ${buyerKindLabel} profile`}>{buyerKindLabel}</span>
                                </Link>
                              ) : (
                                <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">{buyerKindLabel}</span>
                              )}
                            </div>
                            <p className="text-xs leading-relaxed whitespace-pre-wrap">
                              {selectedInquiry.message}
                            </p>
                          </div>
                          <span className={`text-[8px] text-slate-400 mt-0.5 block ${isOriginalInquiryOurs ? 'text-right mr-1' : 'ml-1'}`}>
                            Original Inquiry • {new Date(selectedInquiry.created_at).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Replies Map */}
                  {loadingReplies ? (
                    <div className="flex justify-center py-4">
                      <Clock className="w-4 h-4 text-slate-400 animate-spin" />
                    </div>
                  ) : (
                    replies.map((reply) => {
                      const isOurReply = user && reply.sender_org_id === user.organization_id;
                      const isSystem = reply.message.startsWith('[System SCM Action]');
                      
                      if (isSystem) {
                        return (
                          <div key={reply.id} className="flex justify-center py-0.5">
                            <span className="bg-blue-50/60 border border-blue-150/80 text-blue-700 text-[9px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1.5 shadow-none max-w-lg text-center leading-normal">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-blue-650" />
                              {reply.message.replace('[System SCM Action]', '').trim()}
                            </span>
                          </div>
                        );
                      }

                      const senderCompany = reply.sender_org_id === selectedInquiry.buyer_org_id
                        ? selectedInquiry.buyer_organization
                        : selectedInquiry.supplier_organization;
                      const senderKind = organizationKind(senderCompany);
                      const senderHref = organizationProfileHref(senderCompany, reply.sender_org_id);
                      const senderCompanyName = displayEntityName(
                        senderCompany?.name,
                        senderKind === 'personal' ? 'Personal account' : 'Partner',
                      );

                      const userInitials = reply.sender_user 
                        ? ((reply.sender_user.first_name?.[0] || '') + (reply.sender_user.last_name?.[0] || '')).toUpperCase()
                        : (isOurReply ? ((user?.first_name?.[0] || '') + (user?.last_name?.[0] || '')).toUpperCase() : '');

                      const companyInitials = senderCompany?.name ? senderCompany.name.slice(0, 2).toUpperCase() : 'CO';
                      const isCompanyIcon = !userInitials;

                      return (
                        <div 
                          key={reply.id} 
                          className={`flex items-start gap-2 max-w-[85%] ${isOurReply ? 'ml-auto flex-row-reverse' : ''}`}
                        >
                          {isOurReply ? (
                            <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[10px] shrink-0 rounded-full overflow-hidden">
                              {user?.avatar_url ? (
                                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
                              ) : (
                                <span>{userInitials}</span>
                              )}
                            </div>
                          ) : (() => {
                            const avatar = (
                              <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[10px] shrink-0 rounded-full overflow-hidden hover:opacity-80 transition-opacity cursor-pointer">
                                {reply.sender_user?.avatar_url ? (
                                  <img src={getFullImageUrl(reply.sender_user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
                                ) : isCompanyIcon ? (
                                  senderCompany?.logo_url ? (
                                    <img src={getFullImageUrl(senderCompany.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                                  ) : (
                                    <span>{companyInitials}</span>
                                  )
                                ) : (
                                  <span>{userInitials}</span>
                                )}
                              </div>
                            );
                            return senderHref ? (
                              <Link href={senderHref} target="_blank" rel="noopener noreferrer" title={`View ${senderKind === 'personal' ? 'personal' : 'company'} profile`}>{avatar}</Link>
                            ) : avatar;
                          })()}
                          <div className="min-w-0">
                            <div className={`p-1.5 px-2.5 shadow-none rounded-md ${
                              isOurReply 
                                ? 'bg-gradient-to-r from-slate-800 to-slate-900 text-white border border-slate-700 shadow-xs' 
                                : 'bg-slate-100/80 text-slate-950 border border-slate-200/80 shadow-xs'
                            }`}>
                              <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                {isOurReply ? (
                                  <span className="text-xs font-bold leading-none text-white/95">
                                    {reply.sender_user ? `${reply.sender_user.first_name} ${reply.sender_user.last_name}` : 'You'}
                                  </span>
                                ) : senderHref ? (
                                  <Link href={senderHref} target="_blank" rel="noopener noreferrer" className="hover:underline cursor-pointer" title="View Profile">
                                    <span className="text-xs font-bold leading-none text-slate-900">
                                      {reply.sender_user ? `${reply.sender_user.first_name} ${reply.sender_user.last_name}` : 'Partner'}
                                    </span>
                                  </Link>
                                ) : (
                                  <span className="text-xs font-bold leading-none text-slate-900">
                                    {reply.sender_user ? `${reply.sender_user.first_name} ${reply.sender_user.last_name}` : 'Partner'}
                                  </span>
                                )}
                                {senderKind === 'personal' ? (
                                  isOurReply ? (
                                    <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-950/30 text-white/90 border border-white/10">
                                      Personal account
                                    </span>
                                  ) : (
                                    <EntityKindBadge kind="personal" />
                                  )
                                ) : senderCompany?.name && (
                                  isOurReply ? (
                                    <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-950/30 text-white/90 border border-white/10">
                                      {senderCompanyName}
                                    </span>
                                  ) : senderHref ? (
                                    <Link href={senderHref} target="_blank" rel="noopener noreferrer">
                                      <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200/40 hover:bg-slate-200/50 transition-colors cursor-pointer" title="View company profile">
                                        {senderCompanyName}
                                      </span>
                                    </Link>
                                  ) : (
                                    <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200/40">
                                      {senderCompanyName}
                                    </span>
                                  )
                                )}
                              </div>
                              <p className="text-xs leading-relaxed whitespace-pre-wrap">
                                {reply.message}
                              </p>
                            </div>
                            <div className={`flex items-center gap-1 text-[8px] text-slate-400 mt-0.5 ${isOurReply ? 'justify-end mr-1' : 'ml-1'}`}>
                              <span>{new Date(reply.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
                              {isOurReply && (
                                <span className="text-slate-500"><Check className="w-3 h-3" /></span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* SCM Priority Reply tools & Chat Input */}
                <div className="p-1.5 px-3 border-t border-slate-200 bg-slate-55 shrink-0 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] text-slate-800 font-extrabold uppercase tracking-wider flex items-center gap-1">
                      <CornerDownRight className="w-3 h-3 text-slate-500" />
                      Priority Reply Tool ({config.priority})
                    </span>
                    <button 
                      onClick={insertTemplate}
                      className="text-[9px] text-slate-700 hover:text-slate-900 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PlusCircle className="w-3 h-3" />
                      Insert Template
                    </button>
                  </div>
                  
                  <div className="flex gap-1.5">
                    <textarea
                      rows={1}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write SCM response message... (Press Enter to Send)"
                      className="flex-grow py-1 px-2.5 h-8 border border-slate-200 hover:border-slate-300 bg-white focus:bg-white text-xs outline-none rounded-md resize-none transition-all duration-155 leading-normal shadow-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          sendReply();
                        }
                      }}
                    />
                    <Button 
                      className="self-end px-3.5 h-8 shadow-sm font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white" 
                      onClick={sendReply}
                      disabled={!replyText.trim()}
                      leftIcon={<Send className="w-3 h-3" />}
                    >
                      Send
                    </Button>
                  </div>
                </div>
              </div>
              {/* Right Context Pane: Transaction Sourcing & Vendor Context */}
              {showRightPanel && (
                <div className="w-60 bg-white border border-slate-200 rounded-lg shadow-none p-3 overflow-y-auto shrink-0 space-y-4 hidden lg:block">
                  <div>
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Sourcing Context</h4>
                    
                    {/* Product card inside context */}
                    {selectedInquiry.product_name ? (
                      <div className="p-2.5 bg-white border border-slate-200 rounded-md relative overflow-hidden flex flex-col gap-2 transition hover:border-slate-300">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 shrink-0 border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                            {selectedInquiry.metadata?.product_image ? (
                              <img 
                                src={getFullImageUrl(selectedInquiry.metadata.product_image)} 
                                alt={selectedInquiry.product_name} 
                                className="w-full h-full object-cover" 
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-grow">
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Item Spec</span>
                              {selectedInquiry.metadata?.product_id && (
                                <Link 
                                  href={`/product/${selectedInquiry.metadata.product_id}`}
                                  className="text-[9px] font-bold text-slate-900 hover:underline"
                                >
                                  View catalog
                                </Link>
                              )}
                            </div>
                            <p className="text-xs font-extrabold text-slate-800 leading-snug truncate mt-0.5" title={selectedInquiry.product_name}>{selectedInquiry.product_name}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-100 text-[10px]">
                          {selectedInquiry.quantity && (
                            <div>
                              <p className="text-slate-400 font-bold uppercase leading-none">Volume</p>
                              <p className="font-extrabold text-slate-800 mt-1">{selectedInquiry.quantity} {selectedInquiry.unit || 'units'}</p>
                            </div>
                          )}
                          {selectedInquiry.metadata?.product_price ? (
                            <div>
                              <p className="text-slate-400 font-bold uppercase leading-none">Price</p>
                              <p className="font-extrabold text-slate-800 mt-1">
                                {formatProductPrice(selectedInquiry.metadata.product_price, selectedInquiry.metadata.product_currency)}
                              </p>
                            </div>
                          ) : (
                            <div>
                              <p className="text-slate-400 font-bold uppercase leading-none">Price</p>
                              <p className="font-bold text-amber-600 mt-1">Request Quote</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic">No linked product specs.</p>
                    )}
                  </div>

                  <hr className="border-slate-100" />

                  {/* SCM Partner details */}
                  <div>
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Partner Profile</h4>
                    {(() => {
                      const partnerOrg = view === 'buyer' 
                        ? selectedInquiry.supplier_organization 
                        : selectedInquiry.buyer_organization;
                      const partnerId = (view === 'buyer'
                        ? selectedInquiry.supplier_org_id
                        : selectedInquiry.buyer_org_id) || partnerOrg?.id;
                      const partnerKind = organizationKind(partnerOrg);
                      const partnerHref = organizationProfileHref(partnerOrg, partnerId);
                      const partnerName = displayEntityName(
                        partnerOrg?.name,
                        partnerKind === 'personal' ? 'Personal account' : 'SCM Partner',
                      );

                      const identityCard = (
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 flex items-center justify-center bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs shrink-0 rounded-full overflow-hidden">
                            {partnerOrg?.logo_url ? (
                              <img src={getFullImageUrl(partnerOrg.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                            ) : partnerKind === 'personal' ? (
                              <UserRound className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <span>{(partnerOrg?.name || 'CO').slice(0, 1).toUpperCase()}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-500 block font-semibold leading-none">
                              {partnerKind === 'personal' ? 'Account Holder' : 'Company Name'}
                            </span>
                            <span className="font-extrabold text-slate-900 truncate block text-[11px] mt-0.5">{partnerName}</span>
                          </div>
                        </div>
                      );

                      return (
                        <div className="space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            {partnerHref ? (
                              <Link href={partnerHref} target="_blank" rel="noopener noreferrer" className="min-w-0 hover:opacity-85 transition-opacity cursor-pointer" title={`View ${partnerKind === 'personal' ? 'personal' : 'company'} profile`}>
                                {identityCard}
                              </Link>
                            ) : (
                              <div className="min-w-0">{identityCard}</div>
                            )}
                            <EntityKindBadge kind={partnerKind} className="shrink-0" />
                          </div>
                          {partnerKind === 'personal' ? (
                            <>
                              <div>
                                <span className="text-[10px] text-slate-500 font-semibold block leading-none">Account Type</span>
                                <span className="font-bold text-slate-800 block mt-0.5">Personal account</span>
                              </div>
                              {(partnerOrg?.city || partnerOrg?.country) && (
                                <div>
                                  <span className="text-[10px] text-slate-500 font-semibold block leading-none">Location</span>
                                  <span className="font-bold text-slate-800 block mt-0.5">{[partnerOrg.city, partnerOrg.country].filter(Boolean).join(', ')}</span>
                                </div>
                              )}
                              <div>
                                <span className="text-[10px] text-slate-500 font-semibold block leading-none">Company Profile</span>
                                <span className="font-semibold text-slate-600 block mt-0.5">Not published</span>
                              </div>
                            </>
                          ) : (
                            <>
                              {partnerOrg?.type && (
                                <div>
                                  <span className="text-[10px] text-slate-500 font-semibold block leading-none">Organization Type</span>
                                  <span className="font-bold text-slate-800 block mt-0.5">{partnerOrg.type}</span>
                                </div>
                              )}
                              {(partnerOrg?.city || partnerOrg?.country) && (
                                <div>
                                  <span className="text-[10px] text-slate-500 font-semibold block leading-none">Location</span>
                                  <span className="font-bold text-slate-800 block mt-0.5">{[partnerOrg.city, partnerOrg.country].filter(Boolean).join(', ')}</span>
                                </div>
                              )}
                              <div>
                                <span className="text-[10px] text-slate-500 font-semibold block leading-none">Gate Verification</span>
                                <div className="mt-1">
                                  {React.cloneElement(
                                    getStatusBadge(partnerOrg?.verification_status || 'unverified'),
                                    {
                                      className: '!rounded-none uppercase tracking-wider text-[9px] px-2 py-0.5',
                                    },
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {recordTrail.length > 0 && (
                    <>
                      <hr className="border-slate-100" />
                      <div>
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                          Audit trail
                        </h4>
                        <ul className="space-y-1.5">
                          {recordTrail
                            .slice(-6)
                            .reverse()
                            .map((event) => (
                              <li
                                key={event.id}
                                className="flex items-start justify-between gap-2 text-[10px] leading-relaxed"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-slate-700">
                                    {event.actor_name || event.actor_email || 'System'}
                                  </span>
                                  <span className="text-slate-500"> · {event.action}</span>
                                  {event.actor_role && (
                                    <span className="text-slate-400">
                                      {' '}
                                      ({String(event.actor_role).replace(/_/g, ' ')})
                                    </span>
                                  )}
                                </div>
                                <span className="shrink-0 text-slate-400">
                                  {new Date(event.created_at).toLocaleString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    </>
                  )}

                  <hr className="border-slate-100" />

                  {/* Action Trigger Box */}
                  {selectedInquiry.status !== 'responded' && (
                    <div className="pt-1">
                      <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Sourcing Actions</h4>
                      {view === 'buyer' ? (
                        <div className="border border-slate-200 bg-slate-50 p-2.5 text-[11px] font-semibold leading-relaxed text-slate-600">
                          Pricing, tax and shipping are submitted by the seller from the Selling tab. Buyer can continue the thread while waiting for a quote proposal.
                        </div>
                      ) : (
                        <Button 
                          onClick={openQuoteProposal} 
                          leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" />}
                          className="w-full text-xs font-bold shadow-sm bg-slate-900 hover:bg-slate-800 text-white h-7.5"
                        >
                          Submit Supplier Quote
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-white/75 backdrop-blur-xs rounded-lg border border-dashed border-slate-200 shadow-none relative">
              <div className="absolute top-3 left-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowLeftPanel(!showLeftPanel)}
                  className="px-2 py-1 text-[10px] bg-slate-100 border border-slate-200 hover:bg-slate-200/50 rounded-md font-bold cursor-pointer"
                >
                  {showLeftPanel ? "Hide Inbox" : "Show Inbox"}
                </button>
              </div>
              <div className="w-10 h-10 bg-slate-100 border border-slate-200 flex items-center justify-center rounded-lg text-slate-400 mb-2.5 shadow-none">
                <MessageSquare className="w-5 h-5 text-slate-500" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">Select SCM Thread</h3>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs leading-relaxed">
                Select an active sourcing query from the inbox on the left to review partner details, SLA timing parameters, and chat in real-time.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Submit Quote Modal (Supplier only) */}
      <Modal isOpen={showQuoteModal} onClose={() => setShowQuoteModal(false)} title="Submit B2B Quote Proposal" size="lg">
        {selectedInquiry && (
          <form onSubmit={handleSubmitQuote} className="space-y-5 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 text-slate-800 rounded-md flex items-start gap-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white">
                {getInquiryProductImage(selectedInquiry) ? (
                  <img src={getInquiryProductImage(selectedInquiry)} alt={selectedInquiry.product_name || 'Product'} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Package className="h-5 w-5 text-slate-400" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-bold text-slate-900">{selectedInquiry.product_name || 'Sourcing product'}</p>
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                    {getInquiryCurrency(selectedInquiry)}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed text-slate-600">
                  Submit your quote in the product's listed currency. The buyer will compare pricing, tax, freight, delivery and warranty terms in the same currency.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <Input 
                  label={`Unit Price (${getInquiryCurrency(selectedInquiry)})`} 
                  value={quoteUnitPrice} 
                  onChange={(e) => setQuoteUnitPrice(e.target.value)} 
                  required 
                  type="number"
                  placeholder="e.g. 12000"
                />
                <Input 
                  label={`Shipping Charges (${getInquiryCurrency(selectedInquiry)})`} 
                  value={quoteShipping} 
                  onChange={(e) => setQuoteShipping(e.target.value)} 
                  type="number"
                />
                <Input 
                  label={`Tax Amount (${getInquiryCurrency(selectedInquiry)})`} 
                  value={quoteTax} 
                  onChange={(e) => setQuoteTax(e.target.value)} 
                  type="number"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                <p className="font-bold text-slate-500 uppercase text-[9px] mb-1">Price Summary Calculations</p>
                <div className="grid grid-cols-3 gap-2 font-mono text-[10px] text-slate-600">
                  <div>Subtotal: {formatProductPrice((Number(quoteUnitPrice || 0)) * (selectedInquiry.quantity || 1), getInquiryCurrency(selectedInquiry))}</div>
                  <div>Tax: {formatProductPrice(Number(quoteTax || 0), getInquiryCurrency(selectedInquiry))}</div>
                  <div className="font-bold text-slate-900">Total: {formatProductPrice(((Number(quoteUnitPrice || 0)) * (selectedInquiry.quantity || 1)) + Number(quoteShipping || 0) + Number(quoteTax || 0), getInquiryCurrency(selectedInquiry))}</div>
                </div>
              </div>

              <Textarea 
                label="Terms of Delivery & Warranty Notes" 
                value={quoteNotes} 
                onChange={(e) => setQuoteNotes(e.target.value)} 
                placeholder="Include lead time commitments, warranties, shipping methods..."
                rows={3}
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setShowQuoteModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={actionLoading} className="bg-slate-900 hover:bg-slate-800 text-white font-bold">Submit Quote Proposal</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Create New Inquiry Modal */}
      <Modal isOpen={showInquiryModal} onClose={() => setShowInquiryModal(false)} title="Create Sourcing Inquiry" size="lg">
        <form onSubmit={handleCreateInquiry} className="space-y-4 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 text-slate-700 rounded-md flex items-start gap-2">
            <Info className="w-4.5 h-4.5 text-slate-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Inquire about specifications, production capabilities, or custom line items with key suppliers in your network.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Supplier *</label>
              <select
                value={newInquirySupplierId}
                onChange={(e) => setNewInquirySupplierId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-slate-900 text-sm outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-medium h-9"
              >
                <option value="">-- Choose a supplier --</option>
                {suppliers.map(s => (
                  <option key={s.id} value={s.org_id}>{displayEntityName(s.company_name, 'Supplier')}</option>
                ))}
              </select>
            </div>

            <Input 
              label="Subject *" 
              value={newInquirySubject} 
              onChange={(e) => setNewInquirySubject(e.target.value)} 
              placeholder="e.g. Sourcing quote request for Brass Knurled Inserts"
              required
            />

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Input 
                  label="Product Name (optional)" 
                  value={newInquiryProductName} 
                  onChange={(e) => setNewInquiryProductName(e.target.value)} 
                  placeholder="e.g. Brass Inserts M4"
                />
              </div>
              <div>
                <Input 
                  label="Qty (optional)" 
                  value={newInquiryQty} 
                  onChange={(e) => setNewInquiryQty(e.target.value)} 
                  type="number"
                  placeholder="e.g. 5000"
                />
              </div>
            </div>

            <Textarea 
              label="SCM Sourcing Details & Requirements *" 
              value={newInquiryMessage} 
              onChange={(e) => setNewInquiryMessage(e.target.value)} 
              placeholder="Enter your detailed specification queries, quality checkpoints, expected timelines..." 
              required
              rows={4}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-150">
            <Button type="button" variant="outline" onClick={() => setShowInquiryModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={actionLoading} className="bg-slate-900 hover:bg-slate-800 text-white font-bold">Dispatch Sourcing Inquiry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
