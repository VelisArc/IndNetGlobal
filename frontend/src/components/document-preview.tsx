'use client';

import { useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';

export function DocumentPreview({ id, name }: { id: string; name: string }) {
  const [preview, setPreview] = useState<{ kind: 'image' | 'pdf' | 'text'; value: string } | null>(null);
  const [message, setMessage] = useState('Loading preview…');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setPreview(null); setMessage('Loading preview…');
    void api.get<Blob>(`/private/documents/${id}/download`, { responseType: 'blob' }).then(async ({ data }) => {
      if (!active) return;
      const ext = name.toLowerCase().split('.').pop();
      const imageTypes: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
      if (data.size > 20 * 1024 * 1024) { setMessage('This file is too large to preview. Download it to view.'); return; }
      if ((ext === 'txt' || ext === 'csv') && data.size <= 1024 * 1024) {
        const value = await data.text();
        if (active) { setPreview({ kind: 'text', value }); setMessage(''); }
      } else if (ext === 'pdf' || (ext && imageTypes[ext])) {
        const type = ext === 'pdf' ? 'application/pdf' : imageTypes[ext!];
        objectUrl = URL.createObjectURL(new Blob([data], { type }));
        setPreview({ kind: ext === 'pdf' ? 'pdf' : 'image', value: objectUrl }); setMessage('');
      } else setMessage('Preview is unavailable for this file type. Download it to view.');
    }).catch(error => { if (active) setMessage(apiErrorMessage(error, 'Could not load preview')); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id, name]);
  if (!preview) return <p role="status" className="text-sm">{message}</p>;
  if (preview.kind === 'text') return <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words text-xs">{preview.value}</pre>;
  if (preview.kind === 'image') return <img src={preview.value} alt={name} className="max-h-[65vh] max-w-full object-contain" />;
  return <iframe src={preview.value} title={`Preview of ${name}`} sandbox="" className="h-[65vh] w-full border border-slate-200" />;
}
