'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, X, RotateCcw, Copy, Check, Loader2, Sparkles, Zap, Brain, MessageSquare, FileText, BarChart3, Users, Package, Truck, AlertTriangle, Lightbulb, Download, Settings, ChevronDown, ChevronUp, Pin, PinOff as Unpin, Mic, MicOff, Image, Paperclip, Trash2, Edit2, RefreshCw as RegenerateResponse } from '@/components/icons/lucide-fallback';
import { aiEngine, type AIMessage, type AIInsight, type AIAction, type AISkill } from '@/lib/ai/engine';
import { AVAILABLE_SKILLS, getAllCategories } from '@/lib/ai/assistant';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';
import { useAuthStore } from '@/stores/auth-store';

interface AIAssistantProps {
  isOpen?: boolean;
  onClose?: () => void;
  defaultContext?: Record<string, any>;
}

const SKILL_CATEGORIES = getAllCategories();

export function AIAssistant({ isOpen = true, onClose, defaultContext }: AIAssistantProps) {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSkills, setShowSkills] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<AISkill | null>(null);
  const [showContext, setShowContext] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  useEffect(() => {
    if (user) {
      aiEngine.setContext({
        userId: user.id,
        organizationId: user.organization_id,
        currentPage: typeof window !== 'undefined' ? window.location.pathname : '/',
        preferences: {
          language: 'en',
          responseLength: 'detailed',
          includeDataSources: true,
          autoExecuteActions: false,
          notifyOnCompletion: true,
        },
        ...defaultContext,
      });
    }
  }, [user, defaultContext]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);
    setIsStreaming(true);

    try {
      const response = await aiEngine.sendMessage(userMessage);
      setMessages(aiEngine.getHistory());
    } catch (error) {
      toast.error('Failed to send message');
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
    }
  };

  const handleSkillSelect = (skill: AISkill) => {
    setSelectedSkill(skill);
    setShowSkills(false);
    const prompt = `Use the ${skill.name} skill: ${skill.examples[0]}`;
    setInput(prompt);
    inputRef.current?.focus();
  };

  const handleActionClick = async (action: AIAction) => {
    const results = await aiEngine.executeActions([action]);
    const hasErrors = results.some((r) => r.error);
    if (hasErrors) {
      toast.error('Some actions failed');
    } else {
      toast.success('Actions completed');
    }
    setMessages(aiEngine.getHistory());
  };

  const handleRegenerate = async (messageId: string) => {
    const msgIndex = messages.findIndex((m) => m.id === messageId);
    if (msgIndex <= 0) return;
    const userMsg = messages[msgIndex - 1];
    if (userMsg.role !== 'user') return;

    setMessages((prev) => prev.slice(0, msgIndex));
    aiEngine.clearHistory();
    messages.slice(0, msgIndex).forEach((m) => {
      if (m.role === 'user' || m.role === 'assistant') {
        // Re-add to engine history
      }
    });
    setIsLoading(true);
    try {
      await aiEngine.sendMessage(userMsg.content);
      setMessages(aiEngine.getHistory());
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success('Copied to clipboard');
  };

  const handleExport = async (message: AIMessage) => {
    const content = `IndNetGlobal AI Assistant Export\n${format(new Date(), 'PPpp')}\n\n${message.content}`;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-assistant-${format(new Date(), 'yyyy-MM-dd-HHmm')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getSkillIcon = (category: string) => {
    switch (category) {
      case 'Procurement': return <Package className="h-4 w-4" />;
      case 'Supplier Management': return <Users className="h-4 w-4" />;
      case 'Planning': return <BarChart3 className="h-4 w-4" />;
      case 'Inventory': return <Package className="h-4 w-4" />;
      case 'Legal & Compliance': return <FileText className="h-4 w-4" />;
      case 'Finance': return <BarChart3 className="h-4 w-4" />;
      case 'Automation': return <Zap className="h-4 w-4" />;
      case 'Sourcing': return <Users className="h-4 w-4" />;
      case 'Sustainability': return <Lightbulb className="h-4 w-4" />;
      case 'Operations': return <Truck className="h-4 w-4" />;
      default: return <Sparkles className="h-4 w-4" />;
    }
  };

  if (!isOpen) return null;

  return (
    <div className={`fixed bottom-4 right-4 z-50 flex flex-col transition-all duration-300 ${pinned ? 'w-[480px] h-[600px] max-h-[80vh]' : 'w-[420px] h-[500px]'} bg-white border border-slate-200 rounded-none shadow-xl overflow-hidden animate-slide-up`}>
      <Toaster position="bottom-right" />

      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white">
            <Brain className="h-4 w-4" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-sm">AI Procurement Assistant</p>
            <p className="text-[10px] text-slate-500">Powered by IndNetGlobal Intelligence</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Tooltip content="Pin/Unpin">
            <Button variant="ghost" size="icon" onClick={() => setPinned(!pinned)} className={pinned ? 'text-slate-900' : ''}>
              {pinned ? <Pin className="h-4 w-4" /> : <Unpin className="h-4 w-4" />}
            </Button>
          </Tooltip>
          <Tooltip content="Skills">
            <Button variant="ghost" size="icon" onClick={() => setShowSkills(!showSkills)}>
              <Zap className="h-4 w-4" />
            </Button>
          </Tooltip>
          <Tooltip content="Context">
            <Button variant="ghost" size="icon" onClick={() => setShowContext(!showContext)}>
              <MessageSquare className="h-4 w-4" />
            </Button>
          </Tooltip>
          {onClose && (
            <Tooltip content="Close">
              <Button variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      {showContext && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
          <p className="font-semibold mb-1">Current Context</p>
          <div className="grid grid-cols-2 gap-1 text-[10px]">
            <span>Org: {user?.organization_id?.slice(0, 8)}...</span>
            <span>Page: {typeof window !== 'undefined' ? window.location.pathname : '/'}</span>
            <span>User: {user?.first_name} {user?.last_name}</span>
            <span>Role: {user?.role}</span>
          </div>
        </div>
      )}

      {showSkills && (
        <div className="border-b border-slate-200 bg-white px-3 py-3 max-h-64 overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold text-slate-900 text-sm">Available Skills</p>
            <Button variant="ghost" size="sm" onClick={() => setShowSkills(false)}>
              <X className="h-3 w-3" />
            </Button>
          </div>
          {SKILL_CATEGORIES.map((category) => (
            <div key={category} className="mb-3">
              <p className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">{category}</p>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_SKILLS.filter((s) => s.category === category).map((skill) => (
                  <Button
                    key={skill.name}
                    variant="outline"
                    size="sm"
                    className="h-auto px-2 py-1.5 text-[10px] justify-start gap-1"
                    onClick={() => handleSkillSelect(skill)}
                  >
                    <span className="font-medium">{skill.name.replace(/_/g, ' ')}</span>
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-hidden flex flex-col">
        <ScrollArea className="flex-1 pr-2">
          <div className="space-y-4 pb-4">
            {messages.length === 0 && (
              <div className="text-center py-8 text-slate-500">
                <Brain className="h-12 w-12 mx-auto mb-3 text-slate-300" />
                <p className="font-medium text-slate-700">How can I help you today?</p>
                <p className="text-sm mt-1">Ask me about procurement, suppliers, inventory, analytics, or any workspace task.</p>
                <div className="mt-4 flex flex-wrap gap-2 justify-center">
                  {[
                    'Show top 10 suppliers by spend',
                    'Forecast demand for PROD-123',
                    'Optimize inventory for WH-001',
                    'Analyze contract risks',
                    'Create approval workflow',
                  ].map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="outline"
                      size="sm"
                      className="h-auto px-3 py-1.5 text-xs"
                      onClick={() => {
                        setInput(suggestion);
                        handleSend();
                      }}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div
                  className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    message.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : message.role === 'tool'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  {message.role === 'user' ? (
                    <span>{user?.first_name?.[0]}{user?.last_name?.[0]}</span>
                  ) : message.role === 'tool' ? (
                    <Zap className="h-4 w-4" />
                  ) : (
                    <Brain className="h-4 w-4" />
                  )}
                </div>
                <div className={`flex-1 max-w-[320px] ${message.role === 'user' ? 'text-right' : ''}`}>
                  <div
                    className={`relative rounded-lg p-3 ${
                      message.role === 'user'
                        ? 'bg-slate-900 text-white rounded-tr-none'
                        : message.role === 'tool'
                        ? 'bg-amber-50 border border-amber-200 text-slate-900 rounded-tl-none'
                        : 'bg-slate-50 border border-slate-200 text-slate-900 rounded-bl-none'
                    }`}
                  >
                    {message.toolCalls && message.toolCalls.length > 0 && (
                      <div className="mb-2 text-xs text-slate-500">
                        {message.toolCalls.map((tc: any) => (
                          <div key={tc.id} className="flex items-center gap-1">
                            <Zap className="h-3 w-3" />
                            <span>Running {tc.name}...</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="prose prose-sm max-w-none whitespace-pre-wrap">{message.content}</div>
                    {message.metadata?.insights && message.metadata.insights.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {message.metadata.insights.map((insight: AIInsight) => (
                          <Card key={insight.id} className="p-3 border-l-4 border-slate-900 bg-slate-50">
                            <div className="flex items-start gap-2">
                              <div className={`h-2 w-2 rounded-full mt-1.5 ${
                                insight.severity === 'critical' ? 'bg-red-500' : insight.severity === 'warning' ? 'bg-amber-500' : 'bg-blue-500'
                              }`} />
                              <div className="flex-1">
                                <p className="font-semibold text-xs text-slate-900">{insight.title}</p>
                                <p className="text-[10px] text-slate-600 mt-0.5">{insight.description}</p>
                                <div className="flex items-center gap-2 mt-1.5">
                                  <span className="text-[9px] text-slate-400">Confidence: {Math.round(insight.confidence * 100)}%</span>
                                  {insight.actionable && (
                                    <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded">Actionable</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </Card>
                        ))}
                      </div>
                    )}
                    {message.metadata?.actions && message.metadata.actions.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {message.metadata.actions.map((action: AIAction) => (
                          <Button
                            key={action.type + action.label}
                            variant="outline"
                            size="sm"
                            className="w-full justify-start gap-2"
                            onClick={() => handleActionClick(action)}
                            disabled={isLoading}
                          >
                            <Zap className="h-3.5 w-3.5" />
                            <span className="font-medium">{action.label}</span>
                            <span className="text-[10px] text-slate-500">{action.estimatedImpact}</span>
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-1 mt-1.5">
                    <span className="text-[9px] text-slate-400">{format(new Date(message.timestamp), 'HH:mm')}</span>
                    {message.role === 'assistant' && (
                      <>
                        <Tooltip content="Copy">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleCopy(message.content)}>
                            <Copy className="h-3 w-3" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Regenerate">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleRegenerate(message.id)} disabled={isLoading}>
                            <RotateCcw className="h-3 w-3" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Export">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleExport(message)}>
                            <Download className="h-3 w-3" />
                          </Button>
                        </Tooltip>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        <form onSubmit={handleSend} className="border-t border-slate-200 p-3 bg-white">
          <div className="flex items-end gap-2">
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
                placeholder="Ask about procurement, suppliers, inventory, analytics..."
                className="w-full min-h-[44px] max-h-32 px-4 py-2.5 pr-12 text-sm border border-slate-200 rounded-lg bg-white resize-none focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent"
                disabled={isLoading}
                rows={1}
              />
              <div className="absolute right-2 bottom-2 flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowSkills(!showSkills)} disabled={isLoading}>
                  <Zap className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={isLoading}>
                  <Paperclip className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={isLoading}>
                  <Image className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={isLoading}>
                  <Mic className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <Button type="submit" disabled={!input.trim() || isLoading} size="icon" className="h-10 w-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white">
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5 text-center">Press Enter to send, Shift+Enter for new line</p>
        </form>
      </div>
    </div>
  );
}

export function AIAssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick} leftIcon={<Brain className="h-4 w-4" />}>
      AI Assistant
    </Button>
  );
}