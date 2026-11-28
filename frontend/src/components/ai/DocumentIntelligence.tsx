'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { apiPost, apiGet } from '@/lib/api';
import { FileText, Search, Upload, Eye, Download, AlertTriangle, CheckCircle, XCircle, Loader2, Zap, Shield, DollarSign, TrendingUp, ClipboardCheck, FileQuestion, Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Dropzone } from '@/components/ui/file-dropzone';

interface QuoteAnalysis {
  quote_id: string;
  supplier_id: string;
  supplier_name: string;
  total_price: number;
  currency: string;
  line_items: QuoteLineAnalysis[];
  terms: QuoteTerms;
  risk_score: number;
  anomalies: Anomaly[];
  score_breakdown: ScoreBreakdown;
}

interface QuoteLineAnalysis {
  line_item_id: string;
  product_name: string;
  specification: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  lead_time_days: number;
  payment_terms: string;
  warranty_months: number;
  certifications: string[];
  anomalies: Anomaly[];
}

interface QuoteTerms {
  payment_terms: string;
  delivery_terms: string;
  validity_days: number;
  warranty: string;
  penalties: string;
  special_conditions: string[];
}

interface ScoreBreakdown {
  price: number;
  lead_time: number;
  quality: number;
  terms: number;
  supplier_reliability: number;
  total: number;
}

interface Anomaly {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  field: string;
  expected: any;
  actual: any;
  description: string;
  confidence: number;
}

interface QuoteComparison {
  quote_request_id: string;
  quotes: QuoteAnalysis[];
  comparison: ComparisonMatrix;
  recommendation: QuoteRecommendation;
}

interface ComparisonMatrix {
  criteria: ComparisonCriterion[];
  rankings: SupplierRanking[];
}

interface ComparisonCriterion {
  name: string;
  weight: number;
  type: 'lower_better' | 'higher_better' | 'target';
  target_value?: number;
}

interface SupplierRanking {
  supplier_id: string;
  supplier_name: string;
  scores: Record<string, number>;
  weighted_score: number;
  rank: number;
}

interface QuoteRecommendation {
  recommended_quote_id: string;
  recommended_supplier_id: string;
  rationale: string;
  negotiation_points: string[];
  conditions: string[];
  estimated_savings: number;
}

interface InvoiceVerification {
  invoice_id: string;
  po_match: POMatchResult;
  grn_match: GRNMatchResult;
  price_verification: PriceVerification;
  quantity_verification: QuantityVerification;
  tax_verification: TaxVerification;
  overall_status: 'approved' | 'rejected' | 'requires_review';
  discrepancies: Discrepancy[];
  recommended_action: string;
}

interface POMatchResult {
  matched: boolean;
  po_id?: string;
  match_score: number;
  matched_fields: string[];
  unmatched_fields: string[];
}

interface GRNMatchResult {
  matched: boolean;
  grn_id?: string;
  match_score: number;
  received_quantity: number;
  invoiced_quantity: number;
  variance: number;
}

interface PriceVerification {
  verified: boolean;
  po_price: number;
  invoice_price: number;
  variance_pct: number;
  tolerance_pct: number;
}

interface QuantityVerification {
  verified: boolean;
  po_quantity: number;
  grn_quantity: number;
  invoice_quantity: number;
  variance_pct: number;
}

interface TaxVerification {
  verified: boolean;
  calculated_tax: number;
  invoice_tax: number;
  variance: number;
  tax_rate_applied: number;
}

interface Discrepancy {
  field: string;
  po_value: any;
  invoice_value: any;
  grn_value?: any;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

interface ContractAnalysis {
  contract_id: string;
  key_terms: ContractTerm[];
  obligations: ContractObligation[];
  risks: ContractRisk[];
  compliance_gaps: ComplianceGap[];
  renewal_dates: RenewalDate[];
  summary: string;
}

interface ContractTerm {
  clause: string;
  term: string;
  value: string;
  category: 'commercial' | 'legal' | 'operational' | 'compliance';
  importance: 'critical' | 'high' | 'medium' | 'low';
}

interface ContractObligation {
  party: 'buyer' | 'supplier' | 'both';
  description: string;
  deadline: string | null;
  frequency: 'once' | 'recurring' | 'continuous';
  measurable: boolean;
  metrics?: string[];
}

interface ContractRisk {
  clause: string;
  risk: string;
  likelihood: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  mitigation: string;
}

interface ComplianceGap {
  requirement: string;
  current_status: 'compliant' | 'non_compliant' | 'partial' | 'unknown';
  gap_description: string;
  remediation: string;
  deadline: string | null;
}

interface RenewalDate {
  event: string;
  date: string;
  notice_period_days: number;
  auto_renewal: boolean;
  action_required: string;
}

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

const severityColor = (severity: string) => {
  switch (severity) {
    case 'critical': return 'bg-red-100 text-red-700 border-red-200';
    case 'high': return 'bg-orange-100 text-orange-700 border-orange-200';
    case 'medium': return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'low': return 'bg-blue-100 text-blue-700 border-blue-200';
    default: return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

const statusColor = (status: string) => {
  switch (status) {
    case 'approved': return 'bg-emerald-100 text-emerald-700';
    case 'rejected': return 'bg-red-100 text-red-700';
    case 'requires_review': return 'bg-amber-100 text-amber-700';
    default: return 'bg-slate-100 text-slate-700';
  }
};

const importanceColor = (importance: string) => {
  switch (importance) {
    case 'critical': return 'bg-red-100 text-red-700';
    case 'high': return 'bg-orange-100 text-orange-700';
    case 'medium': return 'bg-amber-100 text-amber-700';
    case 'low': return 'bg-blue-100 text-blue-700';
    default: return 'bg-slate-100 text-slate-700';
  }
};

export function DocumentIntelligence() {
  const [activeTab, setActiveTab] = useState<'quotes' | 'invoices' | 'contracts' | 'analyze'>('quotes');
  const [loading, setLoading] = useState(false);
  const [quoteAnalyses, setQuoteAnalyses] = useState<QuoteAnalysis[]>([]);
  const [quoteComparisons, setQuoteComparisons] = useState<QuoteComparison[]>([]);
  const [invoiceVerifications, setInvoiceVerifications] = useState<InvoiceVerification[]>([]);
  const [contractAnalyses, setContractAnalyses] = useState<ContractAnalysis[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<QuoteAnalysis | null>(null);
  const [selectedComparison, setSelectedComparison] = useState<QuoteComparison | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceVerification | null>(null);
  const [selectedContract, setSelectedContract] = useState<ContractAnalysis | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [analysisResult, setAnalysisResult] = useState<any>(null);

  // Mock data loaders
  const loadMockData = useCallback(async () => {
    await new Promise(resolve => setTimeout(resolve, 300));

    // Mock quote analyses
    setQuoteAnalyses([
      {
        quote_id: 'q_1',
        supplier_id: 'sup_1',
        supplier_name: 'Global Steel Industries',
        total_price: 2850000,
        currency: 'INR',
        line_items: [
          { line_item_id: 'li_1', product_name: 'Steel Pipe 2"', specification: 'Schedule 40, ASTM A53', quantity: 500, unit_price: 4200, total_price: 2100000, lead_time_days: 21, payment_terms: 'Net 30', warranty_months: 12, certifications: ['ISO 9001'], anomalies: [] },
          { line_item_id: 'li_2', product_name: 'Steel Pipe 3"', specification: 'Schedule 40, ASTM A53', quantity: 300, unit_price: 5500, total_price: 1650000, lead_time_days: 21, payment_terms: 'Net 30', warranty_months: 12, certifications: ['ISO 9001'], anomalies: [] },
        ],
        terms: { payment_terms: 'Net 30', delivery_terms: 'FOB Mumbai', validity_days: 45, warranty: '12 months manufacturing defects', penalties: '0.5% per week delay', special_conditions: ['Price valid for 45 days'] },
        risk_score: 35,
        anomalies: [
          { type: 'price', severity: 'medium', field: 'line_items.li_1.unit_price', expected: 4000, actual: 4200, description: 'Unit price 5% above market average', confidence: 0.75 },
        ],
        score_breakdown: { price: 65, lead_time: 70, quality: 80, terms: 75, supplier_reliability: 60, total: 70 },
      },
      {
        quote_id: 'q_2',
        supplier_id: 'sup_2',
        supplier_name: 'Precision Steel Ltd',
        total_price: 2720000,
        currency: 'INR',
        line_items: [
          { line_item_id: 'li_3', product_name: 'Steel Pipe 2"', specification: 'Schedule 40, ASTM A53', quantity: 500, unit_price: 4000, total_price: 2000000, lead_time_days: 14, payment_terms: 'Net 45', warranty_months: 18, certifications: ['ISO 9001', 'ISO 14001'], anomalies: [] },
          { line_item_id: 'li_4', product_name: 'Steel Pipe 3"', specification: 'Schedule 40, ASTM A53', quantity: 300, unit_price: 5200, total_price: 1560000, lead_time_days: 14, payment_terms: 'Net 45', warranty_months: 18, certifications: ['ISO 9001', 'ISO 14001'], anomalies: [] },
        ],
        terms: { payment_terms: 'Net 45', delivery_terms: 'CIF Mumbai', validity_days: 60, warranty: '18 months comprehensive', penalties: '1% per week delay', special_conditions: ['Free shipping on orders >₹25L'] },
        risk_score: 18,
        anomalies: [],
        score_breakdown: { price: 85, lead_time: 90, quality: 90, terms: 85, supplier_reliability: 95, total: 89 },
      },
    ]);

    // Mock quote comparison
    setQuoteComparisons([
      {
        quote_request_id: 'qr_1',
        quotes: quoteAnalyses,
        comparison: {
          criteria: [
            { name: 'Total Price', weight: 0.35, type: 'lower_better' },
            { name: 'Lead Time', weight: 0.20, type: 'lower_better' },
            { name: 'Payment Terms', weight: 0.15, type: 'higher_better' },
            { name: 'Warranty', weight: 0.10, type: 'higher_better' },
            { name: 'Supplier Reliability', weight: 0.20, type: 'higher_better' },
          ],
          rankings: [
            { supplier_id: 'sup_2', supplier_name: 'Precision Steel Ltd', scores: { 'Total Price': 2720000, 'Lead Time': 14, 'Payment Terms': 45, 'Warranty': 18, 'Supplier Reliability': 95 }, weighted_score: 0.89, rank: 1 },
            { supplier_id: 'sup_1', supplier_name: 'Global Steel Industries', scores: { 'Total Price': 2850000, 'Lead Time': 21, 'Payment Terms': 30, 'Warranty': 12, 'Supplier Reliability': 60 }, weighted_score: 0.72, rank: 2 },
          ],
        },
        recommendation: {
          recommended_quote_id: 'q_2',
          recommended_supplier_id: 'sup_2',
          rationale: 'Precision Steel Ltd ranks highest with weighted score of 89. Lower price, faster delivery, better terms, longer warranty, and superior reliability.',
          negotiation_points: [
            'Request Global Steel to match Precision Steel\'s price of ₹4,000/unit for 2" pipe',
            'Negotiate extended payment terms (Net 60) with both suppliers',
            'Request Precision Steel to reduce lead time to 10 days',
          ],
          conditions: ['Subject to successful sample approval', 'First delivery within agreed lead time', 'Quality compliance with specifications'],
          estimated_savings: 130000,
        },
      },
    ]);

    // Mock invoice verifications
    setInvoiceVerifications([
      {
        invoice_id: 'inv_1',
        po_match: { matched: true, po_id: 'po_123', match_score: 0.98, matched_fields: ['po_number', 'supplier', 'line_items', 'prices'], unmatched_fields: [] },
        grn_match: { matched: true, grn_id: 'grn_456', match_score: 0.95, received_quantity: 490, invoiced_quantity: 500, variance: -10 },
        price_verification: { verified: true, po_price: 4200, invoice_price: 4200, variance_pct: 0, tolerance_pct: 2 },
        quantity_verification: { verified: false, po_quantity: 500, grn_quantity: 490, invoice_quantity: 500, variance_pct: 2 },
        tax_verification: { verified: true, calculated_tax: 378000, invoice_tax: 378000, variance: 0, tax_rate_applied: 18 },
        overall_status: 'requires_review',
        discrepancies: [
          { field: 'quantity', po_value: 500, invoice_value: 500, grn_value: 490, severity: 'medium', description: 'GRN shows 10 units less received than invoiced' },
        ],
        recommended_action: 'Contact supplier for credit note on 10 units shortfall. Hold payment for variance amount.',
      },
      {
        invoice_id: 'inv_2',
        po_match: { matched: true, po_id: 'po_124', match_score: 1.0, matched_fields: ['po_number', 'supplier', 'line_items', 'prices', 'terms'], unmatched_fields: [] },
        grn_match: { matched: true, grn_id: 'grn_457', match_score: 1.0, received_quantity: 200, invoiced_quantity: 200, variance: 0 },
        price_verification: { verified: true, po_price: 8500, invoice_price: 8500, variance_pct: 0, tolerance_pct: 2 },
        quantity_verification: { verified: true, po_quantity: 200, grn_quantity: 200, invoice_quantity: 200, variance_pct: 0 },
        tax_verification: { verified: true, calculated_tax: 306000, invoice_tax: 306000, variance: 0, tax_rate_applied: 18 },
        overall_status: 'approved',
        discrepancies: [],
        recommended_action: 'Process payment automatically',
      },
    ]);

    // Mock contract analyses
    setContractAnalyses([
      {
        contract_id: 'ct_1',
        key_terms: [
          { clause: 'Section 4.1', term: 'Payment Terms', value: 'Net 60 days from invoice date', category: 'commercial', importance: 'critical' },
          { clause: 'Section 5.2', term: 'Delivery Schedule', value: 'Monthly deliveries of 500 units', category: 'operational', importance: 'high' },
          { clause: 'Section 7.3', term: 'Quality Standards', value: 'ISO 9001:2015 compliance required', category: 'compliance', importance: 'critical' },
          { clause: 'Section 9.1', term: 'Termination', value: '90 days written notice', category: 'legal', importance: 'high' },
          { clause: 'Section 11.2', term: 'Price Escalation', value: 'Annual adjustment based on steel index', category: 'commercial', importance: 'medium' },
        ],
        obligations: [
          { party: 'buyer', description: 'Provide 30-day rolling forecast', deadline: null, frequency: 'recurring', measurable: true, metrics: ['Forecast accuracy > 85%'] },
          { party: 'supplier', description: 'Maintain ISO 9001 certification', deadline: null, frequency: 'continuous', measurable: true, metrics: ['Valid certificate on file'] },
          { party: 'both', description: 'Quarterly business review', deadline: null, frequency: 'recurring', measurable: true, metrics: ['Review completed on schedule'] },
        ],
        risks: [
          { clause: 'Section 11.2', risk: 'Price escalation formula may not reflect actual market conditions', likelihood: 'medium', impact: 'high', mitigation: 'Negotiate cap on annual increase (max 5%)' },
          { clause: 'Section 5.2', risk: 'Single source dependency for critical component', likelihood: 'high', impact: 'high', mitigation: 'Qualify secondary supplier within 6 months' },
        ],
        compliance_gaps: [
          { requirement: 'ISO 9001:2015', current_status: 'compliant', gap_description: 'Certificate valid until 2026-12-31', remediation: 'Monitor renewal', deadline: '2026-12-31' },
          { requirement: 'Environmental compliance', current_status: 'partial', gap_description: 'ISO 14001 not held by supplier', remediation: 'Request supplier to obtain ISO 14001', deadline: '2026-06-30' },
        ],
        renewal_dates: [
          { event: 'Contract renewal', date: '2027-03-15', notice_period_days: 90, auto_renewal: false, action_required: 'Initiate renewal negotiations by Dec 2026' },
          { event: 'Price review', date: '2026-03-15', notice_period_days: 30, auto_renewal: true, action_required: 'Submit steel index data' },
        ],
        summary: 'This is a 2-year supply agreement for steel pipes with Global Steel Industries. Key strengths include fixed delivery schedule and quality requirements. Main risks are price escalation uncertainty and single-source dependency. Recommend qualifying alternative supplier and negotiating price cap.',
      },
    ]);
  }, []);

  React.useEffect(() => {
    loadMockData();
  }, [activeTab]);

  const handleFileUpload = async (file: File) => {
    setUploadedFile(file);
    setLoading(true);
    try {
      // Simulate document analysis
      await new Promise(resolve => setTimeout(resolve, 2000));

      const fileType = file.name.split('.').pop()?.toLowerCase();
      let result: any;

      if (fileType === 'pdf' || file.name.toLowerCase().includes('quote')) {
        result = {
          document_type: 'quote',
          extracted_data: {
            supplier_name: 'Sample Supplier Ltd',
            quote_number: 'SQ-2026-001',
            total_amount: 1500000,
            currency: 'INR',
            validity_date: '2026-12-31',
            line_items: [
              { description: 'Steel Pipe 2"', quantity: 200, unit_price: 4500, total: 900000 },
              { description: 'Steel Pipe 3"', quantity: 100, unit_price: 6000, total: 600000 },
            ],
          },
          confidence_scores: { supplier_name: 0.95, total_amount: 0.98, line_items: 0.87 },
          anomalies: [
            { type: 'price', severity: 'low', field: 'unit_price', description: 'Prices within market range' },
          ],
          compliance_check: [
            { rule: 'Payment terms specified', status: 'pass', description: 'Net 30 terms found' },
            { rule: 'Validity period adequate', status: 'pass', description: 'Valid for 90 days' },
          ],
          summary: 'Standard quote document with 2 line items. All key fields extracted successfully. No critical anomalies detected.',
        };
      } else if (fileType === 'pdf' || file.name.toLowerCase().includes('invoice')) {
        result = {
          document_type: 'invoice',
          extracted_data: {
            invoice_number: 'INV-2026-001',
            invoice_date: '2026-01-15',
            supplier_name: 'Sample Supplier Ltd',
            po_number: 'PO-2026-001',
            total_amount: 1500000,
            currency: 'INR',
            line_items: [
              { description: 'Steel Pipe 2"', quantity: 200, unit_price: 4500, total: 900000 },
            ],
          },
          confidence_scores: { invoice_number: 0.99, total_amount: 0.97, line_items: 0.92 },
          anomalies: [],
          compliance_check: [
            { rule: 'PO number present', status: 'pass', description: 'PO-2026-001 matched' },
            { rule: 'GST details present', status: 'pass', description: 'GSTIN found for both parties' },
          ],
          summary: 'Invoice matches PO-2026-001. All amounts verified. Ready for 3-way match.',
        };
      } else if (file.name.toLowerCase().includes('contract')) {
        result = {
          document_type: 'contract',
          extracted_data: {
            contract_title: 'Supply Agreement',
            parties: ['Buyer Corp', 'Supplier Ltd'],
            effective_date: '2026-01-01',
            expiry_date: '2027-12-31',
            key_terms: [
              { clause: 'Payment Terms', value: 'Net 60' },
              { clause: 'Delivery', value: 'FOB Mumbai' },
              { clause: 'Quality', value: 'ISO 9001' },
            ],
          },
          confidence_scores: { parties: 0.95, dates: 0.90, terms: 0.88 },
          anomalies: [],
          compliance_check: [],
          summary: 'Standard supply agreement with 2-year term. Key commercial terms identified.',
        };
      } else {
        result = {
          document_type: 'unknown',
          extracted_data: {},
          confidence_scores: {},
          anomalies: [],
          compliance_check: [],
          summary: 'Document type not recognized. Please ensure document is a quote, invoice, or contract.',
        };
      }

      setAnalysisResult(result);
    } catch (error) {
      console.error('Analysis failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const onFileDrop = (files: File[]) => {
    if (files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Document Intelligence</h1>
          <p className="text-slate-500">AI-powered document analysis, extraction & verification</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => { setActiveTab('analyze'); setUploadedFile(null); setAnalysisResult(null); }}>
            <Upload className="h-4 w-4 mr-2" /> Analyze Document
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-4">
          <TabsTrigger value="quotes"><FileText className="h-4 w-4 mr-2" /> Quote Analysis</TabsTrigger>
          <TabsTrigger value="invoices"><DollarSign className="h-4 w-4 mr-2" /> Invoice Verification</TabsTrigger>
          <TabsTrigger value="contracts"><Shield className="h-4 w-4 mr-2" /> Contract Analysis</TabsTrigger>
          <TabsTrigger value="analyze"><Zap className="h-4 w-4 mr-2" /> Analyze Document</TabsTrigger>
        </TabsList>

        {/* Quote Analysis Tab */}
        <TabsContent value="quotes" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {quoteAnalyses.map(quote => (
              <QuoteAnalysisCard key={quote.quote_id} quote={quote} onViewDetails={() => setSelectedQuote(quote)} />
            ))}
          </div>

          {selectedQuote && (
            <QuoteAnalysisDetail quote={selectedQuote} onClose={() => setSelectedQuote(null)} />
          )}

          {selectedComparison && (
            <QuoteComparisonDetail comparison={selectedComparison} onClose={() => setSelectedComparison(null)} />
          )}
        </TabsContent>

        {/* Invoice Verification Tab */}
        <TabsContent value="invoices" className="space-y-4">
          <div className="space-y-3">
            {invoiceVerifications.map(inv => (
              <InvoiceVerificationCard key={inv.invoice_id} invoice={inv} onViewDetails={() => setSelectedInvoice(inv)} />
            ))}
          </div>

          {selectedInvoice && (
            <InvoiceVerificationDetail invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
          )}
        </TabsContent>

        {/* Contract Analysis Tab */}
        <TabsContent value="contracts" className="space-y-4">
          <div className="space-y-3">
            {contractAnalyses.map(contract => (
              <ContractAnalysisCard key={contract.contract_id} contract={contract} onViewDetails={() => setSelectedContract(contract)} />
            ))}
          </div>

          {selectedContract && (
            <ContractAnalysisDetail contract={selectedContract} onClose={() => setSelectedContract(null)} />
          )}
        </TabsContent>

        {/* Analyze Document Tab */}
        <TabsContent value="analyze" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Upload Document for Analysis</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Dropzone
                onFilesSelected={onFileDrop}
                accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
                maxFiles={1}
                maxSize={10 * 1024 * 1024}
                disabled={loading}
              >
                {({ isDragActive, getRootProps, getInputProps }) => (
                  <div
                    {...getRootProps()}
                    className={cn(
                      'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
                      isDragActive ? 'border-violet-500 bg-violet-50' : 'border-slate-300 hover:border-violet-400'
                    )}
                  >
                    <input {...getInputProps()} />
                    <Upload className="h-12 w-12 mx-auto text-slate-400 mb-4" />
                    <p className="text-lg font-medium text-slate-900">
                      {isDragActive ? 'Drop the document here' : 'Drag & drop a document, or click to select'}
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      Supports PDF, DOC, DOCX, TXT, JPG, PNG (max 10MB)
                    </p>
                  </div>
                )}
              </Dropzone>

              {uploadedFile && !analysisResult && (
                <div className="p-4 bg-slate-50 rounded-lg">
                  <p className="font-medium">Analyzing: {uploadedFile.name}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
                    <span className="text-slate-600">Processing with AI...</span>
                  </div>
                </div>
              )}

              {analysisResult && (
                <AnalysisResultDisplay result={analysisResult} onNewAnalysis={() => { setUploadedFile(null); setAnalysisResult(null); }} />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function QuoteAnalysisCard({ quote, onViewDetails }: { quote: QuoteAnalysis; onViewDetails: () => void }) {
  const riskColor = quote.risk_score > 50 ? 'text-red-600' : quote.risk_score > 25 ? 'text-amber-600' : 'text-emerald-600';

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-medium text-slate-900">{quote.supplier_name}</h4>
            <p className="text-sm text-slate-500">Quote ID: {quote.quote_id}</p>
          </div>
          <Badge variant={quote.risk_score > 50 ? 'destructive' : quote.risk_score > 25 ? 'secondary' : 'default'}>
            Risk: {quote.risk_score}
          </Badge>
        </div>

        <div className="flex items-center justify-between mb-3">
          <div className="text-right">
            <p className="text-2xl font-bold text-slate-900">{inr(quote.total_price)}</p>
            <p className="text-sm text-slate-500">Total Price</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-slate-900">{quote.line_items.length}</p>
            <p className="text-sm text-slate-500">Line Items</p>
          </div>
          <div className="text-left">
            <p className="text-lg font-bold {riskColor}">{quote.score_breakdown.total}</p>
            <p className="text-sm text-slate-500">Score</p>
          </div>
        </div>

        <div className="space-y-1 mb-3">
          {quote.line_items.slice(0, 2).map(item => (
            <div key={item.line_item_id} className="flex justify-between text-sm">
              <span className="truncate pr-2">{item.product_name}</span>
              <span className="font-mono font-medium">{inr(item.total_price)}</span>
            </div>
          ))}
          {quote.line_items.length > 2 && (
            <p className="text-xs text-slate-500 text-center">+{quote.line_items.length - 2} more items</p>
          )}
        </div>

        {quote.anomalies.length > 0 && (
          <div className="mb-3 p-2 bg-amber-50 rounded border border-amber-200">
            <div className="flex items-center gap-1 text-xs text-amber-700 mb-1">
              <AlertTriangle className="h-3 w-3" />
              {quote.anomalies.length} anomaly{quote.anomalies.length > 1 ? 's' : ''} detected
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onViewDetails}>View Details</Button>
          <Button size="sm" variant={quote.score_breakdown.total > 80 ? 'default' : 'secondary'}>
            <CheckCircle className="h-3.5 w-3.5 mr-1" /> Accept
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function QuoteAnalysisDetail({ quote, onClose }: { quote: QuoteAnalysis; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{quote.supplier_name}</CardTitle>
            <p className="text-sm text-slate-500">Quote: {quote.quote_id} • {inr(quote.total_price)}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Total Score</p>
              <p className="text-3xl font-bold text-slate-900">{quote.score_breakdown.total}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Price Score</p>
              <p className="text-3xl font-bold text-violet-800">{quote.score_breakdown.price}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Lead Time Score</p>
              <p className="text-3xl font-bold text-emerald-800">{quote.score_breakdown.lead_time}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Terms Score</p>
              <p className="text-3xl font-bold text-amber-800">{quote.score_breakdown.terms}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Line Items</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Specification</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Unit Price</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Lead Time</TableHead>
                  <TableHead>Warranty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quote.line_items.map(item => (
                  <TableRow key={item.line_item_id}>
                    <TableCell className="font-medium">{item.product_name}</TableCell>
                    <TableCell className="text-sm">{item.specification}</TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell className="text-right font-mono">{inr(item.unit_price)}</TableCell>
                    <TableCell className="text-right font-mono">{inr(item.total_price)}</TableCell>
                    <TableCell className="text-right">{item.lead_time_days}d</TableCell>
                    <TableCell className="text-right">{item.warranty_months}m</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Terms</h4>
            <div className="grid gap-4 md:grid-cols-3">
              <div><p className="text-sm text-slate-500">Payment</p><p className="font-medium">{quote.terms.payment_terms}</p></div>
              <div><p className="text-sm text-slate-500">Delivery</p><p className="font-medium">{quote.terms.delivery_terms}</p></div>
              <div><p className="text-sm text-slate-500">Validity</p><p className="font-medium">{quote.terms.validity_days} days</p></div>
              <div><p className="text-sm text-slate-500">Warranty</p><p className="font-medium">{quote.terms.warranty}</p></div>
              <div><p className="text-sm text-slate-500">Penalties</p><p className="font-medium">{quote.terms.penalties}</p></div>
            </div>
          </div>

          {quote.anomalies.length > 0 && (
            <div>
              <h4 className="font-medium mb-3">Anomalies Detected</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Field</TableHead>
                    <TableHead>Expected</TableHead>
                    <TableHead>Actual</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Confidence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {quote.anomalies.map((a, i) => (
                    <TableRow key={i}>
                      <TableCell>{a.type}</TableCell>
                      <TableCell><Badge className={severityColor(a.severity)}>{a.severity}</Badge></TableCell>
                      <TableCell className="font-mono text-sm">{a.field}</TableCell>
                      <TableCell>{String(a.expected)}</TableCell>
                      <TableCell>{String(a.actual)}</TableCell>
                      <TableCell>{a.description}</TableCell>
                      <TableCell className="text-right">{(a.confidence * 100).toFixed(0)}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button variant="outline" onClick={() => {}}>Compare</Button>
            <Button>Accept Quote</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function QuoteComparisonDetail({ comparison, onClose }: { comparison: QuoteComparison; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>Quote Comparison</CardTitle>
            <p className="text-sm text-slate-500">Request: {comparison.quote_request_id} • {comparison.quotes.length} quotes compared</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="font-medium text-emerald-800 mb-1">Recommended: {comparison.recommendation.recommended_supplier_id ? 'Supplier' : 'Quote'}</h4>
                <p className="text-emerald-700">{comparison.recommendation.rationale}</p>
                <p className="text-sm text-emerald-600 mt-2">Estimated savings: {inr(comparison.recommendation.estimated_savings)}</p>
              </div>
              <Badge variant="success" className="text-lg">BEST CHOICE</Badge>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Comparison Matrix</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Criteria</TableHead>
                  <TableHead>Weight</TableHead>
                  {comparison.comparison.rankings.map(r => (
                    <TableHead key={r.supplier_id} className="text-center">{r.supplier_name} <Badge variant={r.rank === 1 ? 'default' : 'secondary'} className="ml-1">#{r.rank}</Badge></TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {comparison.comparison.criteria.map(c => (
                  <TableRow key={c.name}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-right">{(c.weight * 100).toFixed(0)}%</TableCell>
                    {comparison.comparison.rankings.map(r => (
                      <TableCell key={r.supplier_id} className="text-center font-mono">{c.name === 'Total Price' ? inr(r.scores[c.name]) : r.scores[c.name]}</TableCell>
                    ))}
                  </TableRow>
                ))}
                <TableRow className="bg-slate-50 font-bold">
                  <TableCell>Weighted Score</TableCell>
                  <TableCell></TableCell>
                  {comparison.comparison.rankings.map(r => (
                    <TableCell key={r.supplier_id} className="text-center text-lg text-violet-600">{(r.weighted_score * 100).toFixed(1)}%</TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Negotiation Points</h4>
            <ul className="space-y-2">
              {comparison.recommendation.negotiation_points.map((point, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <TrendingUp className="h-4 w-4 flex-shrink-0 mt-0.5 text-violet-600" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button>Accept Recommendation</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function InvoiceVerificationCard({ invoice, onViewDetails }: { invoice: InvoiceVerification; onViewDetails: () => void }) {
  return (
    <Card className={cn('hover:shadow-md transition-shadow', invoice.overall_status === 'rejected' && 'border-red-200', invoice.overall_status === 'requires_review' && 'border-amber-200')}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-medium text-slate-900">Invoice {invoice.invoice_id}</h4>
            <p className="text-sm text-slate-500">3-Way Match Verification</p>
          </div>
          <Badge className={statusColor(invoice.overall_status)}>{invoice.overall_status.toUpperCase()}</Badge>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-3">
          <div className={cn('p-3 rounded-lg text-center', invoice.po_match.matched ? 'bg-emerald-50' : 'bg-red-50')}>
            <p className="text-sm text-slate-500">PO Match</p>
            <p className="text-2xl font-bold {invoice.po_match.matched ? 'text-emerald-600' : 'text-red-600'}">
              {invoice.po_match.matched ? '✓' : '✗'}
            </p>
            <p className="text-xs text-slate-500">{(invoice.po_match.match_score * 100).toFixed(0)}%</p>
          </div>
          <div className={cn('p-3 rounded-lg text-center', invoice.grn_match.matched ? 'bg-emerald-50' : 'bg-red-50')}>
            <p className="text-sm text-slate-500">GRN Match</p>
            <p className="text-2xl font-bold {invoice.grn_match.matched ? 'text-emerald-600' : 'text-red-600'}">
              {invoice.grn_match.matched ? '✓' : '✗'}
            </p>
            <p className="text-xs text-slate-500">{(invoice.grn_match.match_score * 100).toFixed(0)}%</p>
          </div>
          <div className={cn('p-3 rounded-lg text-center', invoice.price_verification.verified && invoice.quantity_verification.verified ? 'bg-emerald-50' : 'bg-amber-50')}>
            <p className="text-sm text-slate-500">Price & Qty</p>
            <p className="text-2xl font-bold {invoice.price_verification.verified && invoice.quantity_verification.verified ? 'text-emerald-600' : 'text-amber-600'}">
              {invoice.price_verification.verified && invoice.quantity_verification.verified ? '✓' : '⚠'}
            </p>
            <p className="text-xs text-slate-500">
              P:{invoice.price_verification.variance_pct.toFixed(1)}% Q:{invoice.quantity_verification.variance_pct.toFixed(1)}%
            </p>
          </div>
        </div>

        {invoice.discrepancies.length > 0 && (
          <div className="mb-3 p-2 bg-amber-50 rounded border border-amber-200">
            <div className="flex items-center gap-1 text-xs text-amber-700 mb-1">
              <AlertTriangle className="h-3 w-3" />
              {invoice.discrepancies.length} discrepancy{invoice.discrepancies.length > 1 ? 'ies' : ''} found
            </div>
            <ul className="space-y-1 text-xs text-amber-800">
              {invoice.discrepancies.map((d, i) => (
                <li key={i} className="flex items-start gap-1">
                  <XCircle className="h-3 w-3 flex-shrink-0 mt-0.5" />
                  <span>{d.description}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onViewDetails}>View Details</Button>
          <Button size="sm" variant={invoice.overall_status === 'approved' ? 'default' : 'secondary'}>
            {invoice.overall_status === 'approved' ? 'Approve' : 'Review'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function InvoiceVerificationDetail({ invoice, onClose }: { invoice: InvoiceVerification; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>Invoice Verification</CardTitle>
            <p className="text-sm text-slate-500">{invoice.invoice_id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className={cn('p-4 rounded-lg text-center', invoice.po_match.matched ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200')}>
              <p className="text-sm text-slate-500">PO Match</p>
              <p className="text-3xl font-bold {invoice.po_match.matched ? 'text-emerald-600' : 'text-red-600'}">
                {invoice.po_match.matched ? 'MATCHED' : 'NO MATCH'}
              </p>
              <p className="text-xs text-slate-500">Score: {(invoice.po_match.match_score * 100).toFixed(0)}%</p>
            </div>
            <div className={cn('p-4 rounded-lg text-center', invoice.grn_match.matched ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200')}>
              <p className="text-sm text-slate-500">GRN Match</p>
              <p className="text-3xl font-bold {invoice.grn_match.matched ? 'text-emerald-600' : 'text-red-600'}">
                {invoice.grn_match.matched ? 'MATCHED' : 'NO MATCH'}
              </p>
              <p className="text-xs text-slate-500">Score: {(invoice.grn_match.match_score * 100).toFixed(0)}%</p>
            </div>
            <div className={cn('p-4 rounded-lg text-center', invoice.overall_status === 'approved' ? 'bg-emerald-50 border-emerald-200' : invoice.overall_status === 'rejected' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200')}>
              <p className="text-sm text-slate-500">Overall Status</p>
              <p className="text-2xl font-bold capitalize {statusColor(invoice.overall_status)}">{invoice.overall_status.replace('_', ' ')}</p>
            </div>
          </div>

          {invoice.discrepancies.length > 0 && (
            <div>
              <h4 className="font-medium mb-3">Discrepancies</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    <TableHead>PO Value</TableHead>
                    <TableHead>Invoice Value</TableHead>
                    <TableHead>GRN Value</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Description</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoice.discrepancies.map((d, i) => (
                    <TableRow key={i} className={d.severity === 'high' ? 'bg-red-50' : ''}>
                      <TableCell className="font-medium">{d.field}</TableCell>
                      <TableCell className="font-mono">{String(d.po_value)}</TableCell>
                      <TableCell className="font-mono">{String(d.invoice_value)}</TableCell>
                      <TableCell className="font-mono">{d.grn_value !== undefined ? String(d.grn_value) : 'N/A'}</TableCell>
                      <TableCell><Badge className={severityColor(d.severity)}>{d.severity}</Badge></TableCell>
                      <TableCell>{d.description}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="p-4 bg-slate-50 rounded-lg">
            <h4 className="font-medium mb-2">Recommended Action</h4>
            <p className="text-slate-600">{invoice.recommended_action}</p>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button variant={invoice.overall_status === 'approved' ? 'default' : 'secondary'}>
              {invoice.overall_status === 'approved' ? 'Approve & Pay' : 'Mark Reviewed'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ContractAnalysisCard({ contract, onViewDetails }: { contract: ContractAnalysis; onViewDetails: () => void }) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-medium text-slate-900">Contract {contract.contract_id}</h4>
            <p className="text-sm text-slate-500">{contract.key_terms.length} key terms • {contract.obligations.length} obligations</p>
          </div>
          <Badge variant="outline">View</Badge>
        </div>

        <div className="space-y-1 mb-3 text-sm">
          <p className="text-slate-600">{contract.summary.substring(0, 150)}...</p>
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          {contract.risks.slice(0, 2).map((risk, i) => (
            <Badge key={i} variant={risk.impact === 'high' ? 'destructive' : risk.impact === 'medium' ? 'secondary' : 'outline'} className="text-xs">
              {risk.clause}: {risk.risk.substring(0, 30)}...
            </Badge>
          ))}
          {contract.risks.length > 2 && <Badge variant="outline" className="text-xs">+{contract.risks.length - 2} more risks</Badge>}
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          {contract.compliance_gaps.slice(0, 2).map((gap, i) => (
            <Badge key={i} variant={gap.current_status === 'compliant' ? 'default' : gap.current_status === 'non_compliant' ? 'destructive' : 'secondary'} className="text-xs">
              {gap.requirement}: {gap.current_status}
            </Badge>
          ))}
          {contract.compliance_gaps.length > 2 && <Badge variant="outline" className="text-xs">+{contract.compliance_gaps.length - 2} more</Badge>}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onViewDetails}>View Details</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ContractAnalysisDetail({ contract, onClose }: { contract: ContractAnalysis; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>Contract Analysis</CardTitle>
            <p className="text-sm text-slate-500">{contract.contract_id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div>
            <h4 className="font-medium mb-3">Executive Summary</h4>
            <p className="text-slate-600">{contract.summary}</p>
          </div>

          <div>
            <h4 className="font-medium mb-3">Key Terms</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Clause</TableHead>
                  <TableHead>Term</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Importance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.key_terms.map((term, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-sm">{term.clause}</TableCell>
                    <TableCell className="font-medium">{term.term}</TableCell>
                    <TableCell>{term.value}</TableCell>
                    <TableCell><Badge variant="outline" className="text-xs capitalize">{term.category}</Badge></TableCell>
                    <TableCell><Badge className={`${importanceColor(term.importance)} text-xs capitalize`}>{term.importance}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Obligations</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Party</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Measurable</TableHead>
                  <TableHead>Metrics</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.obligations.map((obs, i) => (
                  <TableRow key={i}>
                    <TableCell><Badge variant="outline" className="capitalize">{obs.party}</Badge></TableCell>
                    <TableCell>{obs.description}</TableCell>
                    <TableCell>{obs.deadline ? format(new Date(obs.deadline), 'MMM dd, yyyy') : 'Ongoing'}</TableCell>
                    <TableCell><Badge variant="secondary" className="text-xs capitalize">{obs.frequency}</Badge></TableCell>
                    <TableCell>{obs.measurable ? 'Yes' : 'No'}</TableCell>
                    <TableCell>{obs.metrics?.join(', ') || 'N/A'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Risks</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Clause</TableHead>
                  <TableHead>Risk</TableHead>
                  <TableHead>Likelihood</TableHead>
                  <TableHead>Impact</TableHead>
                  <TableHead>Mitigation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.risks.map((risk, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-sm">{risk.clause}</TableCell>
                    <TableCell>{risk.risk}</TableCell>
                    <TableCell><Badge variant={risk.likelihood === 'high' ? 'destructive' : risk.likelihood === 'medium' ? 'secondary' : 'outline'} className="capitalize">{risk.likelihood}</Badge></TableCell>
                    <TableCell><Badge variant={risk.impact === 'high' ? 'destructive' : risk.impact === 'medium' ? 'secondary' : 'outline'} className="capitalize">{risk.impact}</Badge></TableCell>
                    <TableCell>{risk.mitigation}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Compliance Gaps</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Requirement</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Gap</TableHead>
                  <TableHead>Remediation</TableHead>
                  <TableHead>Deadline</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.compliance_gaps.map((gap, i) => (
                  <TableRow key={i} className={gap.current_status === 'non_compliant' ? 'bg-red-50' : gap.current_status === 'partial' ? 'bg-amber-50' : ''}>
                    <TableCell className="font-medium">{gap.requirement}</TableCell>
                    <TableCell><Badge variant={gap.current_status === 'compliant' ? 'default' : gap.current_status === 'non_compliant' ? 'destructive' : 'secondary'} className="capitalize">{gap.current_status.replace('_', ' ')}</Badge></TableCell>
                    <TableCell>{gap.gap_description}</TableCell>
                    <TableCell>{gap.remediation}</TableCell>
                    <TableCell>{gap.deadline ? format(new Date(gap.deadline), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Renewal Dates</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Notice Period</TableHead>
                  <TableHead>Auto Renewal</TableHead>
                  <TableHead>Action Required</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.renewal_dates.map((rd, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{rd.event}</TableCell>
                    <TableCell>{format(new Date(rd.date), 'MMM dd, yyyy')}</TableCell>
                    <TableCell className="text-right">{rd.notice_period_days} days</TableCell>
                    <TableCell><Badge variant={rd.auto_renewal ? 'default' : 'secondary'} className="text-xs">{rd.auto_renewal ? 'Yes' : 'No'}</Badge></TableCell>
                    <TableCell>{rd.action_required}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button>Export Report</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AnalysisResultDisplay({ result, onNewAnalysis }: { result: any; onNewAnalysis: () => void }) {
  const docTypeIcons: Record<string, React.ReactNode> = {
    quote: <FileText className="h-5 w-5" />,
    invoice: <DollarSign className="h-5 w-5" />,
    contract: <Shield className="h-5 w-5" />,
    unknown: <FileQuestion className="h-5 w-5" />,
  };

  const docTypeColors: Record<string, string> = {
    quote: 'bg-blue-100 text-blue-700',
    invoice: 'bg-emerald-100 text-emerald-700',
    contract: 'bg-violet-100 text-violet-700',
    unknown: 'bg-slate-100 text-slate-700',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn('p-2 rounded-lg', docTypeColors[result.document_type] || docTypeColors.unknown)}>
            {docTypeIcons[result.document_type] || docTypeIcons.unknown}
          </div>
          <div>
            <h4 className="font-medium text-slate-900 capitalize">{result.document_type} Analysis Complete</h4>
            <p className="text-sm text-slate-500">Extracted {Object.keys(result.extracted_data).length} key fields</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onNewAnalysis}>
          <Upload className="h-3.5 w-3.5 mr-1" /> Analyze Another
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Extracted Data</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="text-sm bg-slate-50 p-3 rounded max-h-64 overflow-auto">
              {JSON.stringify(result.extracted_data, null, 2)}
            </pre>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Confidence Scores</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(result.confidence_scores).map(([field, score]) => (
                <div key={field} className="flex items-center gap-3">
                  <span className="text-sm font-medium w-40">{field}</span>
                  <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-full bg-violet-600" style={{ width: `${(score as number) * 100}%` }} />
                  </div>
                  <span className="text-sm font-mono w-12 text-right">{(score as number * 100).toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {result.anomalies && result.anomalies.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Anomalies Detected
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {result.anomalies.map((a: any, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Badge className={`${severityColor(a.severity)} text-xs`}>{a.severity}</Badge>
                    <span className="font-medium">{a.field}</span>
                    <span className="text-slate-500">{a.description}</span>
                    <span className="text-xs text-slate-400 ml-auto">{(a.confidence * 100).toFixed(0)}%</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {result.compliance_check && result.compliance_check.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-500" /> Compliance Checks
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {result.compliance_check.map((c: any, i: number) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <Badge variant={c.status === 'pass' ? 'default' : c.status === 'fail' ? 'destructive' : 'secondary'} className="text-xs capitalize">{c.status}</Badge>
                    <span className="font-medium">{c.rule}</span>
                    <span className="text-slate-500">{c.details}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600">{result.summary}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
