'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Send, Mic, Paperclip, Bot, User, Copy, ThumbsUp, ThumbsDown, RefreshCw as Regenerate, Settings, ChevronDown, X, Loader2, Sparkles, Zap, Brain, MessageSquare, FileText, BarChart, TrendingUp, Shield, Wand2 } from 'lucide-react';
import { apiPost, apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  metadata?: {
    tool_calls?: any[];
    tool_results?: any[];
    sources?: any[];
    confidence?: number;
    sql?: string;
    execution_time_ms?: number;
  };
  isStreaming?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  message_count: number;
}

interface KnowledgeBase {
  id: string;
  name: string;
  type: string;
  document_count: number;
}

const INITIAL_MESSAGES: Message[] = [
  {
    id: 'welcome',
    role: 'assistant',
    content: `Welcome to **IndNetGlobal AI Assistant**! I'm your intelligent procurement copilot powered by advanced AI.

I can help you with:
- 🔍 **Natural Language Queries** - "Show me overdue POs from last month"
- 📊 **Demand Forecasting** - Predict future demand for products
- 💰 **Cost Optimization** - Find savings opportunities across your spend
- 📄 **Document Intelligence** - Analyze quotes, invoices, contracts
- 🤖 **AI Agents** - Automate repetitive workflows
- 🧠 **Knowledge Base** - Query your company documents
- ⚡ **Workflow Builder** - Create automation from natural language

**Quick start:** Try asking me anything about your procurement data, or select a capability from the sidebar.`,
    timestamp: new Date(),
  },
];

export function AIChatInterface() {
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [selectedKnowledgeBases, setSelectedKnowledgeBases] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'chat' | 'agents' | 'workflows' | 'analytics' | 'knowledge'>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [model, setModel] = useState('gpt-4o');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [systemPrompt, setSystemPrompt] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    loadConversations();
    loadKnowledgeBases();
  }, []);

  const loadConversations = async () => {
    try {
      const data = await apiGet<{ items: Conversation[] }>('/private/ai-assistant/conversations?limit=20');
      setConversations(data.items || []);
      if (data.items?.length > 0 && !currentConversationId) {
        setCurrentConversationId(data.items[0].id);
        loadConversation(data.items[0].id);
      }
    } catch (error) {
      console.error('Failed to load conversations:', error);
    }
  };

  const loadKnowledgeBases = async () => {
    try {
      const data = await apiGet<KnowledgeBase[]>('/private/ai-ml/knowledge-bases?organization_id=current');
      setKnowledgeBases(data || []);
    } catch (error) {
      console.error('Failed to load knowledge bases:', error);
    }
  };

  const loadConversation = async (id: string) => {
    try {
      const data = await apiGet<Message[] | { items: Message[] }>(`/private/ai-assistant/conversations/${id}/messages`);
      const items = Array.isArray(data) ? data : data.items || [];
      setMessages(items.map((message: any) => ({
        id: message.id,
        role: message.role === 'user' ? 'user' : 'assistant',
        content: message.content,
        timestamp: new Date(message.created_at || message.timestamp || Date.now()),
        metadata: message.metadata,
      })));
      setCurrentConversationId(id);
    } catch (error) {
      console.error('Failed to load conversation:', error);
    }
  };

  const createConversation = async () => {
    try {
      const data = await apiPost('/private/ai-assistant/conversations', {
        title: 'New Conversation',
        type: 'CHAT',
      });
      setConversations([data, ...conversations]);
      setCurrentConversationId(data.id);
      setMessages(INITIAL_MESSAGES);
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }
  };

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isLoading || !currentConversationId) return;

    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const currentInput = input;
    setInput('');
    setIsLoading(true);
    setIsStreaming(true);

    abortControllerRef.current = new AbortController();

    try {
      const response = await apiPost<any>(
        `/private/ai-assistant/conversations/${currentConversationId}/messages`,
        { content: currentInput },
      );

      const assistantMessage: Message = {
        id: `msg_${Date.now()}_assistant`,
        role: 'assistant',
        content: response.content || 'I apologize, but I couldn\'t generate a response.',
        timestamp: new Date(),
        metadata: {
          confidence: 0.9,
        },
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      const errorMessage: Message = {
        id: `msg_${Date.now()}_error`,
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
    }
  }, [input, isLoading, currentConversationId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const regenerateResponse = async (messageId: string) => {
    const messageIndex = messages.findIndex(m => m.id === messageId);
    if (messageIndex <= 0) return;

    const userMessage = messages[messageIndex - 1];
    if (userMessage.role !== 'user') return;

    setMessages(prev => prev.slice(0, messageIndex));
    setInput(userMessage.content);
    await sendMessage();
  };

  const copyMessage = (content: string) => {
    navigator.clipboard.writeText(content);
  };

  const toggleKnowledgeBase = (kbId: string) => {
    setSelectedKnowledgeBases(prev =>
      prev.includes(kbId) ? prev.filter(id => id !== kbId) : [...prev, kbId]
    );
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderMessageContent = (content: string) => {
    // Simple markdown rendering for code blocks, bold, etc.
    return (
      <div className="prose prose-sm max-w-none">
        {content.split('\n').map((line, i) => (
          <p key={i} className="whitespace-pre-wrap">{line}</p>
        ))}
      </div>
    );
  };

  return (
    <div className="flex h-full bg-slate-50">
      {/* Sidebar */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 w-72 bg-white border-r border-slate-200 transition-all duration-300 flex flex-col',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )}>
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-sm">AI Assistant</h2>
              <p className="text-xs text-slate-500">IndNetGlobal</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-slate-100"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col p-3">
          <TabsList className="grid grid-cols-5 gap-1 mb-3 bg-slate-100 p-1 rounded-lg" aria-label="AI Capabilities">
            <TabsTrigger value="chat" className="text-xs py-1.5"><MessageSquare className="h-3.5 w-3.5 mx-auto mb-0.5" />Chat</TabsTrigger>
            <TabsTrigger value="agents" className="text-xs py-1.5"><Bot className="h-3.5 w-3.5 mx-auto mb-0.5" />Agents</TabsTrigger>
            <TabsTrigger value="workflows" className="text-xs py-1.5"><Wand2 className="h-3.5 w-3.5 mx-auto mb-0.5" />Workflows</TabsTrigger>
            <TabsTrigger value="analytics" className="text-xs py-1.5"><TrendingUp className="h-3.5 w-3.5 mx-auto mb-0.5" />Analytics</TabsTrigger>
            <TabsTrigger value="knowledge" className="text-xs py-1.5"><FileText className="h-3.5 w-3.5 mx-auto mb-0.5" />Knowledge</TabsTrigger>
          </TabsList>

          <TabsContent value="chat" className="flex-1 overflow-y-auto space-y-3">
            <div className="space-y-2">
              <button
                onClick={createConversation}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-violet-600">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                </span>
                New Conversation
              </button>
              {conversations.map(conv => (
                <button
                  key={conv.id}
                  onClick={() => loadConversation(conv.id)}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors text-left',
                    currentConversationId === conv.id
                      ? 'bg-violet-50 text-violet-700'
                      : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <MessageSquare className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate flex-1">{conv.title}</span>
                  <Badge variant="secondary" className="text-xs">{conv.message_count}</Badge>
                </button>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="agents" className="flex-1 overflow-y-auto space-y-3">
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Bot className="h-8 w-8 text-violet-600" />
              <p className="text-sm text-slate-600">Create, configure, and monitor agents in the agent workspace.</p>
              <Link href="/workspace/ai-agents" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Open AI Agents
              </Link>
            </div>
          </TabsContent>

          <TabsContent value="workflows" className="flex-1 overflow-y-auto space-y-3">
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Zap className="h-8 w-8 text-violet-600" />
              <p className="text-sm text-slate-600">Build workflows, run them manually, and review execution history.</p>
              <Link href="/workspace/ai-workflows" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Open Workflow Builder
              </Link>
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="flex-1 overflow-y-auto space-y-3">
            <div className="space-y-2">
              <Link href="/workspace/advanced-analytics" className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
                <BarChart className="h-4 w-4" /> Demand Forecasting
              </Link>
              <Link href="/workspace/advanced-analytics" className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
                <TrendingUp className="h-4 w-4" /> Price Trends
              </Link>
              <Link href="/workspace/compliance-risk" className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
                <Shield className="h-4 w-4" /> Supplier Risk
              </Link>
              <Link href="/workspace/advanced-analytics" className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
                <Zap className="h-4 w-4" /> Cost Optimization
              </Link>
            </div>
          </TabsContent>

          <TabsContent value="knowledge" className="flex-1 overflow-y-auto space-y-3">
            <div className="space-y-2">
              <h4 className="px-2 text-xs font-bold uppercase text-slate-500">Knowledge Bases</h4>
              {knowledgeBases.length === 0 ? (
                <p className="px-2 text-sm text-slate-500 text-center py-4">No knowledge bases yet</p>
              ) : (
                knowledgeBases.map(kb => (
                  <label key={kb.id} className="flex items-center gap-2 px-2 py-2 text-sm rounded-lg hover:bg-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedKnowledgeBases.includes(kb.id)}
                      onChange={() => toggleKnowledgeBase(kb.id)}
                      className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900 truncate">{kb.name}</p>
                      <p className="text-xs text-slate-500">{kb.document_count} docs • {kb.type}</p>
                    </div>
                  </label>
                ))
              )}
              <button className="w-full mt-2 flex items-center gap-2 px-3 py-2 text-sm font-medium text-violet-600 rounded-lg hover:bg-violet-50 transition-colors">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                </span>
                Create Knowledge Base
              </button>
            </div>
          </TabsContent>
        </Tabs>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col lg:ml-72 min-w-0">
        {/* Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between px-4 bg-white/80 backdrop-blur-sm border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1 rounded hover:bg-slate-100"
              aria-label="Open sidebar"
            >
              <MessageSquare className="h-5 w-5" />
            </button>
            <h1 className="font-bold text-slate-900">
              {activeTab === 'chat' && currentConversationId
                ? conversations.find(c => c.id === currentConversationId)?.title || 'Chat'
                : activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setShowSettings(true)}
                    className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
                    aria-label="Settings"
                  >
                    <Settings className="h-5 w-5 text-slate-500" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="end">
                  <div className="space-y-2 p-2">
                    <label className="flex items-center gap-2 text-sm">
                      <Select value={model} onValueChange={setModel}>
                        <SelectTrigger className="w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="gpt-4o">GPT-4o</SelectItem>
                          <SelectItem value="gpt-4o-mini">GPT-4o Mini</SelectItem>
                          <SelectItem value="gpt-4-turbo">GPT-4 Turbo</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-slate-500">Model</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.1"
                        value={temperature}
                        onChange={e => setTemperature(parseFloat(e.target.value))}
                        className="w-32"
                      />
                      <span>Temp: {temperature}</span>
                    </label>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="flex h-8 w-px bg-slate-200 mx-1" />
            <Avatar className="h-8 w-8">
              <AvatarImage src="/avatar.png" alt="User" />
              <AvatarFallback>U</AvatarFallback>
            </Avatar>
          </div>
        </header>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4 space-y-6">
          {messages.map((message, index) => (
            <div
              key={message.id}
              className={cn(
                'flex gap-3 max-w-3xl',
                message.role === 'user' ? 'ml-auto flex-row-reverse' : ''
              )}
            >
              <Avatar className={cn('h-8 w-8 flex-shrink-0 mt-0.5', message.role === 'user' ? 'ml-2' : 'mr-2')}>
                {message.role === 'user' ? (
                  <AvatarFallback className="bg-slate-100 text-slate-600">U</AvatarFallback>
                ) : (
                  <AvatarFallback className="bg-gradient-to-br from-violet-600 to-indigo-600">
                    <Bot className="h-4 w-4" />
                  </AvatarFallback>
                )}
              </Avatar>
              <div className={cn('flex-1 min-w-0', message.role === 'user' ? 'text-right' : '')}>
                <div className={cn(
                  'relative rounded-2xl px-4 py-2.5',
                  message.role === 'user'
                    ? 'bg-violet-600 text-white rounded-tr-none'
                    : 'bg-white text-slate-900 shadow-sm border border-slate-100 rounded-tl-none'
                )}>
                  <div className="prose prose-sm max-w-none whitespace-pre-wrap">{message.content}</div>

                  {/* Metadata */}
                  {message.metadata && (
                    <div className="mt-2 pt-2 border-t border-current/20 flex flex-wrap items-center gap-2 text-xs opacity-70">
                      {message.metadata.confidence && (
                        <Badge variant="secondary" className="h-4 px-1.5">
                          Confidence: {(message.metadata.confidence * 100).toFixed(0)}%
                        </Badge>
                      )}
                      {message.metadata.execution_time_ms && (
                        <Badge variant="secondary" className="h-4 px-1.5">
                          {message.metadata.execution_time_ms}ms
                        </Badge>
                      )}
                      {message.metadata.sources && message.metadata.sources.length > 0 && (
                        <Badge variant="outline" className="h-4 px-1.5">
                          {message.metadata.sources.length} sources
                        </Badge>
                      )}
                    </div>
                  )}

                  {/* SQL Display */}
                  {message.metadata?.sql && (
                    <details className="mt-2 group">
                      <summary className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1">
                        <span>SQL Query</span>
                        <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                      </summary>
                      <pre className="mt-2 p-2 bg-slate-100 rounded text-xs overflow-x-auto text-slate-800">
                        <code>{message.metadata.sql}</code>
                      </pre>
                    </details>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  {message.role === 'assistant' && (
                    <>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => copyMessage(message.content)}
                              className="p-1.5 rounded hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-600"
                              aria-label="Copy"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Copy</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => regenerateResponse(message.id)}
                              disabled={isLoading}
                              className="p-1.5 rounded hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-600 disabled:opacity-50"
                              aria-label="Regenerate"
                            >
                              <Regenerate className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Regenerate</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button className="p-1.5 rounded hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-600" aria-label="Good response">
                              <ThumbsUp className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Good response</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button className="p-1.5 rounded hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-600" aria-label="Bad response">
                              <ThumbsDown className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Bad response</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </>
                  )}
                  <span className="text-[10px] text-slate-400 ml-auto mr-1">{formatTime(message.timestamp)}</span>
                </div>
              </div>
            </div>
          ))}

          {isStreaming && (
            <div className="flex gap-3 max-w-3xl">
              <Avatar className="h-8 w-8 flex-shrink-0 mt-0.5">
                <AvatarFallback className="bg-gradient-to-br from-violet-600 to-indigo-600">
                  <Bot className="h-4 w-4" />
                </AvatarFallback>
              </Avatar>
              <div className="bg-white rounded-2xl rounded-tl-none px-4 py-2.5 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                  <span className="text-sm">AI is thinking...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </ScrollArea>

        {/* Input Area */}
        <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/80 backdrop-blur-sm p-3">
          <div className="max-w-3xl mx-auto flex items-end gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button className="p-2 rounded-lg hover:bg-slate-100 transition-colors text-slate-500" aria-label="Attach file">
                    <Paperclip className="h-5 w-5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">Attach file</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button className="p-2 rounded-lg hover:bg-slate-100 transition-colors text-slate-500" aria-label="Voice input">
                    <Mic className="h-5 w-5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">Voice input</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask me anything about procurement... (Shift+Enter for new line)"
              className="flex-1 min-h-[44px] max-h-48 resize-none rounded-xl border-slate-200 focus:border-violet-500 focus:ring-violet-500/20"
              rows={1}
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || isLoading}
              className="p-2.5 rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
              aria-label="Send message"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
          <p className="text-center text-[11px] text-slate-400 mt-2">
            Press Enter to send • Shift+Enter for new line • AI responses are generated from your workspace data
          </p>
        </div>
      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Model</label>
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gpt-4o">GPT-4o (Most capable)</SelectItem>
                    <SelectItem value="gpt-4o-mini">GPT-4o Mini (Fast, cost-effective)</SelectItem>
                    <SelectItem value="gpt-4-turbo">GPT-4 Turbo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Temperature: {temperature}</label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={temperature}
                  onChange={e => setTemperature(parseFloat(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Max Tokens</label>
                <input
                  type="number"
                  value={maxTokens}
                  onChange={e => setMaxTokens(parseInt(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-violet-500 focus:ring-violet-500/20"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">System Prompt</label>
                <Textarea
                  value={systemPrompt}
                  onChange={e => setSystemPrompt(e.target.value)}
                  placeholder="Custom system prompt..."
                  rows={4}
                  className="rounded-lg border border-slate-200 focus:border-violet-500 focus:ring-violet-500/20"
                />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setShowSettings(false)}>Cancel</Button>
                <Button onClick={() => setShowSettings(false)}>Save</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
