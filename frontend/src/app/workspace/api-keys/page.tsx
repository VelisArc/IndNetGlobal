'use client';

import React from 'react';
import { KeyRound } from 'lucide-react';
import { ApiKeyManager } from '@/components/api-key-manager';

export default function WorkspaceApiKeysPage() {
  return <div className="space-y-4"><div className="flex items-center gap-3"><KeyRound className="h-6 w-6 text-slate-700" /><div><h1 className="text-xl font-bold text-slate-900">Workspace API keys</h1><p className="text-sm text-slate-500">Connect approved AI assistants and integrations to workspace data.</p></div></div><ApiKeyManager scope="workspace" /></div>;
}
