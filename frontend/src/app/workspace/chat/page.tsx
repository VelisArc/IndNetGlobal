'use client';

import React, { useEffect, useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  MessagesSquare,
  Users,
  Search,
  Paperclip,
  ChevronDown,
  ChevronRight,
  MessageCircle,
  Building2,
  ShieldCheck,
  Plus,
  X,
  ChevronLeft,
  Send,
  PanelRight,
  Flag,
  FileText,
  Loader2,
  SmilePlus,
  Pin,
  Search as ThreadSearch,
  FolderOpen,
  Ellipsis,
} from 'lucide-react';
import api, {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  apiUpload,
  apiErrorMessage,
  resolveAssetUrl,
} from '@/lib/api';
import { getRealtimeSocket } from '@/lib/realtime';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { formatTime, formatDate } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import { ChatThreadTools } from '@/components/chat-thread-tools';
import { ChatMessageActions } from '@/components/chat-message-actions';
import '@/components/chat-workspace.css';
import {
  displayEntityName,
  organizationKind,
  organizationProfileHref,
} from '@/lib/entity';

interface UserProfile {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  avatar_url?: string;
}

interface PartnerOrg {
  id: string;
  name: string;
  type: string;
  verification_status?: string;
  users?: UserProfile[];
}

/**
 * Rows written by the retired client-side encryption experiments are still in
 * the database. They cannot be rendered as text, so they are treated as
 * tombstones and kept out of the thread and its preview.
 */
const isLegacyCiphertext = (content?: string) =>
  typeof content === 'string' &&
  (content.startsWith('[E2EE') || content.startsWith('[🔒'));

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '👏'];

const formatFileSize = (bytes?: number) => {
  if (!bytes || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Rows written before the server started decoding multipart filenames as
 * UTF-8 still hold latin1-mangled names ("à¤°à¤¿..."). Recover the original
 * bytes when they form valid UTF-8, otherwise keep the stored value.
 */
function repairFilename(name?: string): string {
  if (!name) return '';
  for (const char of name) {
    if ((char.codePointAt(0) as number) > 0xff) return name;
  }
  try {
    const bytes = Uint8Array.from(name, (char) => char.charCodeAt(0) & 0xff);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return name;
  }
}

interface ChatAttachment {
  file_name?: string;
  file_url?: string;
  file_size?: number;
  mime_type?: string;
  // Legacy rows used shorter keys.
  name?: string;
  url?: string;
  size?: number;
  mimetype?: string;
}

/** Tolerate both the current array shape and legacy JSON-string rows. */
function parseAttachments(value: unknown): ChatAttachment[] {
  let parsed: unknown = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed)
    ? parsed.filter((item): item is ChatAttachment => !!item && typeof item === 'object')
    : [];
}

const attachmentUrl = (attachment: ChatAttachment) =>
  attachment.file_url || attachment.url || '';
const attachmentName = (attachment: ChatAttachment) =>
  repairFilename(attachment.file_name || attachment.name) || 'Attachment';
const attachmentSize = (attachment: ChatAttachment) =>
  attachment.file_size ?? attachment.size;
const attachmentMime = (attachment: ChatAttachment) =>
  attachment.mime_type || attachment.mimetype || '';

/**
 * Chat images load through the membership-checked download endpoint as an
 * authenticated blob. Public `/uploads/chat` URLs are blocked server-side,
 * so a plain <img src> would 404 (and previously leaked attachments to
 * anyone holding the URL).
 */
function ChatImage({
  messageId,
  index,
  label,
}: {
  messageId?: string;
  index: number;
  label: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!messageId) return;
    let cancelled = false;
    let objectUrl = '';
    api
      .get(
        `/private/chat/messages/${messageId}/attachments/${index}/download`,
        { responseType: 'blob' },
      )
      .then((response) => {
        if (cancelled) return;
        const blob = response.data instanceof Blob
          ? response.data : new Blob([response.data], { type: typeof response.headers['content-type'] === 'string' ? response.headers['content-type'] : 'image/png' });
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [messageId, index, attempt]);

  if (!messageId || failed) {
    return (
      <div className="flex min-w-40 flex-col gap-1 rounded-lg border border-slate-300 bg-slate-100 p-3 text-xs text-slate-700">
        <span className="max-w-52 truncate">{label}</span>
        <span>Image unavailable</span>
        {messageId && <button type="button" className="self-start font-medium text-sky-700 underline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Retry preview</button>}
      </div>
    );
  }
  if (!src) {
    return <div className="h-24 w-40 animate-pulse rounded-md bg-black/5" />;
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      className="chat-image-preview block overflow-hidden rounded-xl"
    >
      <img
        src={src}
        alt={label}
        loading="lazy"
        className="max-h-60 w-auto max-w-full object-contain"
      />
    </a>
  );
}

function MessageAttachments({
  attachments,
  messageId,
}: {
  attachments?: ChatAttachment[];
  messageId?: string;
}) {
  const list = parseAttachments(attachments);
  if (list.length === 0) return null;

  const downloadAttachment = async (
    event: React.MouseEvent<HTMLAnchorElement>,
    index: number,
    label: string,
  ) => {
    if (!messageId) return;
    event.preventDefault();
    try {
      // Cross-origin `download` attributes are ignored, so fetch the file as
      // a blob to preserve the original (often non-ASCII) filename.
      const response = await api.get(
        `/private/chat/messages/${messageId}/attachments/${index}/download`,
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = label;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Download failed'));
    }
  };

  return (
    <div className="space-y-1.5">
      {list.map((attachment, index) => {
        const url = resolveAssetUrl(attachmentUrl(attachment));
        if (!url) return null;
        const label = attachmentName(attachment);
        const isImage = String(attachmentMime(attachment)).startsWith('image/') ||
          (!attachmentMime(attachment) && /\.(png|jpe?g|webp|gif)$/i.test(label));

        if (isImage) {
          return (
            <ChatImage
              key={`${messageId || url}-${index}`}
              messageId={messageId}
              index={index}
              label={label}
            />
          );
        }

        return (
          <a
            key={`${url}-${index}`}
            href={url}
            target="_blank"
            rel="noreferrer"
            download={label}
            onClick={(event) => void downloadAttachment(event, index, label)}
            className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
            <span
              className="shrink-0 text-[9.5px] text-slate-500"
            >
              {formatFileSize(attachmentSize(attachment))}
            </span>
          </a>
        );
      })}
    </div>
  );
}

type PendingChatAttachment = {
  conversationId: string;
  content: string;
  requestId: string;
  file: { file_name: string; file_url: string; file_size: number; mime_type: string };
};

function newChatRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export default function ChatPage() {
  const { user } = useAuthStore();
  const [conversations, setConversations] = useState<any[]>([]);
  const [conversationPage, setConversationPage] = useState(1);
  const [hasMoreConversations, setHasMoreConversations] = useState(false);
  const conversationPageRef = useRef(1);
  const conversationLoadRef = useRef(0);
  const [selected, setSelected] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  // Realtime presence/typing states, fed by the /ws gateway.
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [partnerOnline, setPartnerOnline] = useState(false);
  const typingStopTimerRef = useRef<number | undefined>(undefined);
  const typingResetTimerRef = useRef<number | undefined>(undefined);
  const lastTypingSentRef = useRef(0);

  // Search query to filter active conversations
  const [searchQuery, setSearchQuery] = useState('');

  // Trust & safety: report the active conversation to platform moderation
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const submitReport = async () => {
    if (!selected?.id) return;
    setReportSubmitting(true);
    try {
      await apiPost(`/private/chat/conversations/${selected.id}/report`, {
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      toast.success('Report submitted. Our trust & safety team will review it.');
      setReportOpen(false);
      setReportDetails('');
      setReportReason('harassment');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit report');
    } finally {
      setReportSubmitting(false);
    }
  };

  // SCM Sourcing Contacts (Connected Partners)
  const [partners, setPartners] = useState<PartnerOrg[]>([]);
  const [expandedPartners, setExpandedPartners] = useState<Record<string, boolean>>({});
  const [loadingContacts, setLoadingContacts] = useState(false);

  // Cache for resolved user profiles (user_id -> UserProfile)
  const [userCache, setUserCache] = useState<Record<string, UserProfile>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftFileInputRef = useRef<HTMLInputElement>(null);
  const sendingRef = useRef(false);
  const selectedIdRef = useRef<string | undefined>(undefined);
  selectedIdRef.current = selected?.id;
  const pendingTextIds = useRef(new Map<string, string>());
  const [savedDraft, setSavedDraft] = useState<{ id: string; conversation_id: string; content: string; request_id: string; revision: number; attachments?: ChatAttachment[] | null } | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftUploading, setDraftUploading] = useState(false);
  const [draftReload, setDraftReload] = useState(0);
  useEffect(() => {
    const id = selected?.id;
    let live = true;
    setSavedDraft(null); setDraftReady(false);
    if (id) apiGet<any>(`/private/chat/conversations/${id}/draft`)
      .then(draft => { if (live) { setSavedDraft(draft); setDraftReady(true); } })
      .catch(() => { if (live) setDraftReady(false); });
    return () => { live = false; };
  }, [selected?.id, draftReload]);

  const saveChatDraft = async (files = savedDraft?.attachments || [], content = messageText.trim()) => {
    if (!selected?.id || (!content && !files.length) || !draftReady || draftBusy) return;
    const id = selected.id;
    if (savedDraft && savedDraft.conversation_id !== id) return;
    const urls = files.map(attachmentUrl);
    const sameFiles = JSON.stringify(urls) === JSON.stringify((savedDraft?.attachments || []).map(attachmentUrl));
    const key = JSON.stringify(files.length ? [id, content, urls] : [id, content]);
    const requestId = pendingTextIds.current.get(key) ||
      (savedDraft?.content === content && sameFiles ? savedDraft.request_id : newChatRequestId());
    setDraftBusy(true);
    try {
      const draft = await apiPut<any>(`/private/chat/conversations/${id}/draft`, {
        content, attachments: files, revision: savedDraft?.revision || 0, draft_id: savedDraft?.id, request_id: requestId,
      });
      if (selectedIdRef.current === id) setSavedDraft(draft);
      toast.success('Draft saved privately.');
    } catch (err) { toast.error(apiErrorMessage(err, 'Could not save draft. Reload to check for changes.')); }
    finally { setDraftBusy(false); }
  };

  const addDraftFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selected || !draftReady || draftBusy || draftUploading || !files.length) return;
    const existing = savedDraft?.attachments || [];
    if (existing.length + files.length > 10 || files.some(file => file.size > 10 * 1024 * 1024)) {
      toast.error('A draft can hold 10 files, each up to 10 MB.'); return;
    }
    setDraftUploading(true);
    try {
      const uploaded: ChatAttachment[] = [];
      for (const file of files) {
        const form = new FormData(); form.append('file', file);
        uploaded.push(await apiUpload<ChatAttachment>('/private/chat/upload', form));
      }
      await saveChatDraft([...existing, ...uploaded], savedDraft?.content ?? messageText.trim());
    } catch (err) { toast.error(apiErrorMessage(err, 'Could not upload draft attachments.')); }
    finally { setDraftUploading(false); }
  };

  const sendSavedDraft = async () => {
    if (!selected || !savedDraft || draftBusy) return;
    const id = selected.id, draft = savedDraft;
    setDraftBusy(true);
    try {
      const message = await apiPost<any>(`/private/chat/conversations/${id}/draft/send`, {
        draft_id: draft.id, revision: draft.revision, request_id: draft.request_id,
      });
      if (selectedIdRef.current === id) {
        appendMessage(message);
        setSavedDraft(current => current?.id === draft.id && current.revision === draft.revision ? null : current);
        setMessageText(current => current.trim() === draft.content ? '' : current);
      }
      loadConversationsSilent();
      toast.success('Saved draft sent.');
    } catch (err) { toast.error(apiErrorMessage(err, 'Delivery is unconfirmed. Retry the saved draft safely.')); }
    finally { setDraftBusy(false); }
  };

  const discardChatDraft = async () => {
    if (!selected?.id || !savedDraft || draftBusy || !window.confirm('Discard this saved draft?')) return;
    const id = selected.id, draft = savedDraft;
    setDraftBusy(true);
    try {
      await apiDelete(`/private/chat/conversations/${id}/draft?revision=${draft.revision}&draft_id=${draft.id}`);
      if (selectedIdRef.current === id) setSavedDraft(null);
    } catch (err) { toast.error(apiErrorMessage(err, 'Could not discard draft. Reload to check for changes.')); }
    finally { setDraftBusy(false); }
  };
  const failedDrafts = useRef(new Map<string, string>());
  useEffect(() => {
    const id = selected?.id;
    if (!id) return;
    const draft = failedDrafts.current.get(id);
    if (draft) {
      setMessageText(current => current || draft);

    }
  }, [selected?.id]);
  const [pendingAttachment, setPendingAttachment] = useState<PendingChatAttachment | null>(null);
  const [uploading, setUploading] = useState(false);

  // Redesigned messenger UI state
  const [listTab, setListTab] = useState<'chats' | 'contacts'>('chats');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'pinned' | 'archived'>('all');
  const archivedRef = useRef(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [toolTab, setToolTab] = useState<'search' | 'pins' | 'files' | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [pinRevision, setPinRevision] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [hasOlder, setHasOlder] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<string | null>(null);
  const historyBusyRef = useRef(false);
  useEffect(() => {
    const id = selected?.id;
    let live = true;
    setPinnedIds([]);
    if (id) apiGet<{ message_id: string }[]>(`/private/chat/conversations/${id}/pinned-messages`)
      .then(rows => { if (live) setPinnedIds(rows.map(row => row.message_id)); })
      .catch(() => {});
    return () => { live = false; };
  }, [selected?.id, pinRevision]);
  useEffect(() => {
    setToolTab(null); setShowDetails(false); setHistoryPage(1); setHasOlder(false);
    setJumpTarget(null); setHistoryBusy(false); historyBusyRef.current = false;
  }, [selected?.id]);
  useEffect(() => {
    if (!jumpTarget) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById('chat-message-' + jumpTarget)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setJumpTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [jumpTarget, messages]);
  const [atBottom, setAtBottom] = useState(true);
  const readSent = useRef(new Map<string, string>());
  useEffect(() => {
    let timer: number | undefined;
    let live = true;
    const markVisible = () => {
      if (!live || !selected?.id || !atBottom || document.visibilityState !== 'visible' ||
        (!mobileChatOpen && !window.matchMedia('(min-width: 1024px)').matches)) return;
      const latest = [...messages].reverse().find(m => m.conversation_id === selected.id);
      if (!latest?.id || readSent.current.get(selected.id) === latest.id) return;
      const conversationId = selected.id;
      if (readSent.current.size >= 100) readSent.current.delete(readSent.current.keys().next().value!);
      readSent.current.set(conversationId, latest.id);
      apiPost(`/private/chat/conversations/${conversationId}/messages/read`, { message_id: latest.id })
        .then(() => apiGet<any>('/private/chat/unread'))
        .then(data => { if (live) setUnreadCount(data?.total ?? data?.unread_count ?? 0); })
        .catch(() => {
          if (readSent.current.get(conversationId) === latest.id) readSent.current.delete(conversationId);
          if (live) timer = window.setTimeout(markVisible, 5000);
        });
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    window.addEventListener('resize', markVisible);
    return () => {
      live = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', markVisible);
      window.removeEventListener('resize', markVisible);
    };
  }, [selected?.id, messages, atBottom, mobileChatOpen]);


  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null);

  // Dismiss the emoji picker when the user clicks elsewhere in the page.
  useEffect(() => {
    if (!reactionPickerFor) return;
    const dismiss = () => setReactionPickerFor(null);
    window.addEventListener('click', dismiss);
    return () => window.removeEventListener('click', dismiss);
  }, [reactionPickerFor]);

  // Keep the composer compact until the draft needs more room.
  useEffect(() => {
    const element = composerRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  }, [messageText]);

  const selectConversation = (conversation: any) => {
    setSelected(conversation);
    setMobileChatOpen(true);
  };

  // Deep link from a chat notification: open the referenced conversation
  // instead of dropping the user on the first thread.
  useEffect(() => {
    if (!conversations.length) return;
    const params = new URLSearchParams(window.location.search);
    const targetId =
      params.get('conversation_id') || params.get('conversation');
    if (!targetId) return;
    const match = conversations.find(
      (conversation) => String(conversation.id) === targetId,
    );
    if (!match) return;
    setSelected(match);
    setMobileChatOpen(true);
    params.delete('conversation_id');
    params.delete('conversation');
    const query = params.toString();
    window.history.replaceState(
      {},
      '',
      `/workspace/chat${query ? `?${query}` : ''}`,
    );
  }, [conversations]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  const loadOlder = async () => {
    if (!selected?.id || historyBusyRef.current || !hasOlder) return;
    const id = selected.id, page = historyPage + 1;
    historyBusyRef.current = true; setHistoryBusy(true);
    try {
      const rows = await apiGet<any[]>(`/private/chat/conversations/${id}/messages`, { page, limit: 50 });
      if (selectedIdRef.current !== id) return;
      const first = messages[0]?.id;
      setAtBottom(false);
      setMessages(current => {
        const known = new Set(current.map(m => m.id));
        return [...rows.filter(m => !known.has(m.id) && !isLegacyCiphertext(m.content)).reverse(), ...current];
      });
      setHistoryPage(page); setHasOlder(rows.length === 50);
      if (first) requestAnimationFrame(() => requestAnimationFrame(() =>
        document.getElementById('chat-message-' + first)?.scrollIntoView({ block: 'start' })));
    } catch (e) { toast.error(apiErrorMessage(e, 'Could not load older messages')); }
    finally { historyBusyRef.current = false; setHistoryBusy(false); }
  };

  const jumpToMessage = async (messageId: string) => {
    if (!selected?.id || historyBusyRef.current) return;
    const id = selected.id;
    if (messages.some(m => m.id === messageId)) {
      setAtBottom(false); setJumpTarget(messageId); return;
    }
    historyBusyRef.current = true; setHistoryBusy(true);
    let page = historyPage;
    const collected: any[] = [];
    try {
      let more = hasOlder;
      while (more && page < 100) {
        const rows = await apiGet<any[]>(`/private/chat/conversations/${id}/messages`, { page: ++page, limit: 50 });
        if (selectedIdRef.current !== id) return;
        collected.push(...rows); more = rows.length === 50;
        if (rows.some(m => m.id === messageId)) break;
      }
      setAtBottom(false);
      setMessages(current => {
        const unique = new Map([...collected, ...current].filter(m => !isLegacyCiphertext(m.content)).map(m => [m.id, m]));
        return [...unique.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id));
      });
      setHistoryPage(page); setHasOlder(more);
      if (collected.some(m => m.id === messageId && !isLegacyCiphertext(m.content))) setJumpTarget(messageId);
      else toast.info('Message is unavailable in the loaded history');
    } catch (e) { toast.error(apiErrorMessage(e, 'Could not open message')); }
    finally { historyBusyRef.current = false; setHistoryBusy(false); }
  };

  const downloadChatFile = async (messageId: string, index: number, name: string) => {
    try {
      const response = await api.get(`/private/chat/messages/${messageId}/attachments/${index}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data instanceof Blob ? response.data : new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast.error(apiErrorMessage(e, 'Download failed')); }
  };
  const threadFiles = useMemo(() => messages.flatMap(m => m.is_deleted ? [] :
    parseAttachments(m.attachments).map((file, index) => ({ messageId: m.id, index, name: attachmentName(file) }))), [messages]);

  // Resolve Full Name from user cache
  const getUserFullName = (userId: string) => {
    const u = userCache[userId];
    if (!u) return 'Loading...';
    if (u.first_name || u.last_name) {
      return `${u.first_name || ''} ${u.last_name || ''}`.trim();
    }
    return u.email || 'Unknown';
  };

  // Populate cache with current user
  useEffect(() => {
    if (user) {
      setUserCache(prev => ({
        ...prev,
        [user.id]: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          role: user.role,
          avatar_url: user.avatar_url
        }
      }));
    }
  }, [user]);

  // Load conversations and contacts
  const loadConversations = async (silent = false) => {
    if (!silent) setLoading(true);
    const archived = archivedRef.current;
    const page = conversationPageRef.current;
    const request = ++conversationLoadRef.current;
    try {
      // The backend filters and sorts before paging. Preserve the current
      // page across polling, and discard any response for an older view.
      const participantsList = await apiGet<any[]>('/private/chat/conversations',
        { ...(archived ? { archived: 'true' } : {}), page, limit: 100 });
      if (request !== conversationLoadRef.current || archived !== archivedRef.current || page !== conversationPageRef.current) return;
      setHasMoreConversations(participantsList.length === 100);
      const formattedConvs: any[] = [];

      // 2. The API returns sidebar details, latest message and safe participant
      // profiles in batches, avoiding one network round trip per conversation.
      for (const p of participantsList) {
        if (p.conversation) {
          try {
            const fullConv = p.conversation;
            fullConv.unread_count = p.unread_count ?? fullConv.unread_count ?? 0;
            fullConv.is_pinned = Boolean(p.is_pinned);
            fullConv.is_muted = Boolean(p.is_muted);
            fullConv.is_archived = Boolean(p.is_archived);

            if (fullConv.last_message) {
              const last = fullConv.last_message;
              if (isLegacyCiphertext(last.content)) {
                last.content = 'Message unavailable';
              } else if (!last.content) {
                const firstAttachment = parseAttachments(last.attachments)[0];
                if (firstAttachment) {
                  last.content = `Attachment · ${attachmentName(firstAttachment)}`;
                }
              }
            }

            formattedConvs.push(fullConv);

            // Seed participants into user cache
            if (fullConv.participants) {
              for (const part of fullConv.participants) {
                if (part.user_id && part.user && !userCache[part.user_id]) {
                  setUserCache((current) => ({ ...current, [part.user_id]: part.user }));
                }
              }
            }
          } catch {
            // fallback to shallow conversation if details fail
            formattedConvs.push(p.conversation);
          }
        }
      }
      setConversations(formattedConvs);

      // 3. Get unread count
      const unreadData = await apiGet<any>('/private/chat/unread');
      if (request !== conversationLoadRef.current) return;
      setUnreadCount(unreadData?.total ?? unreadData?.unread_count ?? 0);
      if (Array.isArray(unreadData?.conversations)) {
        const counts = new Map<string, number>(unreadData.conversations.map((row: any) => [row.conversation_id, Number(row.unread_count) || 0]));
        setConversations(current => current.map(c => ({ ...c, unread_count: counts.get(c.id) || 0 })));
      }

    } catch (err) {
      logger.error('Failed to load SCM conversations', err);
    } finally {
      if (request === conversationLoadRef.current) setLoading(false);
    }
  };

  const loadConversationsSilent = () => loadConversations(true);
  const changeConversationPage = (nextPage: number) => {
    if (nextPage < 1 || nextPage === conversationPageRef.current) return;
    conversationPageRef.current = nextPage;
    setConversationPage(nextPage);
    setConversations([]);
    setHasMoreConversations(false);
    void loadConversations();
  };
  const changeInboxFilter = (filter: typeof inboxFilter) => {
    const archived = filter === 'archived';
    setInboxFilter(filter);
    if (archived !== archivedRef.current) {
      archivedRef.current = archived;
      conversationPageRef.current = 1;
      setConversationPage(1);
      setConversations([]);
      setHasMoreConversations(false);
      setSelected(null); setMobileChatOpen(false);
      void loadConversations();
    }
  };
  const updateConversationSetting = async (action: 'pin' | 'mute' | 'archive') => {
    if (!selected?.id) return;
    const id = selected.id;
    try {
      const base = `/private/chat/conversations/${id}`;
      if (action === 'archive') {
        await apiPost(base + (selected.is_archived ? '/unarchive' : '/archive'));
        setSelected(null); setShowDetails(false); setMobileChatOpen(false);
        void loadConversations(true);
        toast.success(selected.is_archived ? 'Conversation restored' : 'Conversation archived');
      } else {
        const patch = action === 'pin' ? { is_pinned: !selected.is_pinned } : { is_muted: !selected.is_muted };
        if (action === 'pin') {
          if (selected.is_pinned) await apiDelete(base + '/pin');
          else await apiPost(base + '/pin');
        } else await apiPost(base + '/mute', { duration_minutes: selected.is_muted ? 0 : 60 });
        setSelected((current: any) => current?.id === id ? { ...current, ...patch } : current);
        setConversations(current => current.map(c => c.id === id ? { ...c, ...patch } : c));
        toast.success(action === 'pin' ? (patch.is_pinned ? 'Conversation pinned' : 'Conversation unpinned') : (patch.is_muted ? 'Muted for one hour' : 'Notifications unmuted'));
      }
    } catch (e) { toast.error(apiErrorMessage(e, 'Could not update conversation')); }
  };

  // Fetch SCM Sourcing contacts (accepted partner organizations and their employees)
  const fetchSourcingContacts = async () => {
    setLoadingContacts(true);
    try {
      const connectionsData = await apiGet<any[]>('/private/iam/connections');
      const acceptedConns = connectionsData.filter(c => c.status === 'accepted');

      const resolvedPartners: PartnerOrg[] = [];
      for (const conn of acceptedConns) {
        const partnerOrg = conn.sender_org_id === user?.organization_id
          ? conn.receiver_organization
          : conn.sender_organization;

        if (partnerOrg) {
          try {
            // Accepted connections expose their active member directory.
            const directory = await apiGet<{ contacts: UserProfile[] }>(`/private/iam/connections/${partnerOrg.id}/contacts`);
            const contacts = directory.contacts || [];
            resolvedPartners.push({
              id: partnerOrg.id,
              name: partnerOrg.name,
              type: partnerOrg.type,
              verification_status: partnerOrg.verification_status,
              users: contacts
            });

            // Cache partner employees so they resolve instantly in message feeds
            contacts.forEach((u) => {
              setUserCache(prev => ({ ...prev, [u.id]: u }));
            });
          } catch {
            resolvedPartners.push({
              id: partnerOrg.id,
              name: partnerOrg.name,
              type: partnerOrg.type,
              verification_status: partnerOrg.verification_status,
              users: []
            });
          }
        }
      }
      setPartners(resolvedPartners);
    } catch {
      toast.error('Failed to load SCM sourcing contacts');
    } finally {
      setLoadingContacts(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadConversations();
    fetchSourcingContacts();
  }, [user?.id]);

  // Fetch messages when conversation selection changes
  useEffect(() => {
    if (selected) {
      apiGet<any[]>(`/private/chat/conversations/${selected.id}/messages`)
        .then(async (data) => {
          if (selectedIdRef.current !== selected.id) return;
          const rawMessages = Array.isArray(data) ? data.reverse() : [];
          setHasOlder(rawMessages.length === 50);
          setMessages(rawMessages.filter((msg: any) => !isLegacyCiphertext(msg.content)));


        })
        .catch(() => {
          toast.error('Failed to load message history');
        });
    } else {
      setMessages([]);
    }
  }, [selected?.id]);

  // A freshly opened thread always starts at the latest message.
  useEffect(() => {
    setAtBottom(true);
  }, [selected?.id]);

  // Scroll to bottom when messages load/change, unless the reader scrolled up.
  useEffect(() => {
    if (!atBottom) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, atBottom]);

  // Merge a realtime/persisted message row into the open thread. New rows are
  // appended in arrival order; existing rows are patched in place so reactions
  // and edits do not reshuffle the conversation.
  const applyMessageUpdate = React.useCallback((updated: any) => {
    if (!updated?.id) return;
    setMessages((prev) => {
      const index = prev.findIndex((m: any) => m.id === updated.id);
      if (index === -1) return [...prev, updated];
      const next = [...prev];
      next[index] = { ...next[index], ...updated };
      return next;
    });
  }, []);

  const toggleReaction = async (message: any, emoji: string) => {
    if (!message?.id) return;
    setReactionPickerFor(null);
    const mine = Array.isArray(message.reactions)
      ? message.reactions.some(
          (r: any) => r?.emoji === emoji && r?.user_ids?.includes(user?.id),
        )
      : false;
    try {
      const updated = mine
        ? await apiDelete<any>(
            `/private/chat/messages/${message.id}/reactions/${encodeURIComponent(emoji)}`,
          )
        : await apiPost<any>(`/private/chat/messages/${message.id}/reactions`, {
            emoji,
          });
      applyMessageUpdate(updated);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not update the reaction'));
    }
  };

  // Pull down only messages the UI has not seen yet. Shared by the fallback
  // poll and realtime push triggers. Deduplication is done against the latest
  // state inside the updater so a realtime push and the poll cannot add the
  // same row twice.
  const refreshNewMessages = React.useCallback(async () => {
    const conversationId = selected?.id;
    if (!conversationId) return;

    apiGet<any[]>(`/private/chat/conversations/${conversationId}/messages?limit=50`)
      .then((data) => {
        if (selectedIdRef.current !== conversationId) return;
        const loadedMsg = Array.isArray(data) ? data.reverse() : [];
        const incoming = loadedMsg.filter(
          (m: any) => !isLegacyCiphertext(m.content),
        );
        if (incoming.length === 0) return;
        setMessages((prev) => {
          if (selectedIdRef.current !== conversationId) return prev;
          const known = new Map(prev.map((m: any) => [m.id, m]));
          const additions: any[] = [];
          let patched = false;
          for (const m of incoming) {
            const existing = known.get(m.id);
            if (!existing) {
              additions.push(m);
              continue;
            }
            // Reactions and edits arrive through this path when the socket is
            // unavailable, so refresh the row when anything visible changed.
            if (
              JSON.stringify(existing.reactions || []) !==
                JSON.stringify(m.reactions || []) ||
              existing.content !== m.content ||
              existing.is_edited !== m.is_edited ||
              parseAttachments(existing.attachments).length !==
                parseAttachments(m.attachments).length
            ) {
              known.set(m.id, { ...existing, ...m });
              patched = true;
            }
          }
          if (!patched && additions.length === 0) return prev;
          const merged = prev.map((m: any) => known.get(m.id) || m);
          return additions.length > 0 ? [...merged, ...additions] : merged;
        });
      })
      .catch(() => {});
  }, [selected]);

  // Fallback poll. Realtime pushes trigger the same refresh within
  // milliseconds, so the safety-net interval stays relaxed.
  useEffect(() => {
    if (!selected) return;
    const id = window.setInterval(() => {
      void refreshNewMessages();
    }, 15000);
    return () => window.clearInterval(id);
  }, [selected, refreshNewMessages]);

  // Realtime wiring: join the open conversation's room, refresh instantly on
  // gateway pushes, and surface typing/presence in the header.
  useEffect(() => {
    if (!selected) return;
    const socket = getRealtimeSocket();
    if (!socket) return;

    const partnerId =
      selected.participants?.find((p: any) => p.user_id !== user?.id)?.user_id ?? null;

    const join = () => {
      socket.emit('conversation:join', { conversation_id: selected.id });
      if (partnerId) {
        socket.emit('presence:check', { user_ids: [partnerId] }, (res: any) => {
          setPartnerOnline(!!res?.online?.[partnerId]);
        });
      }
    };
    socket.on('connect', join);
    if (socket.connected) join();

    const onMessageNew = (msg: any) => {
      if (msg?.conversation_id && msg.conversation_id !== selected.id) {
        // Activity in another conversation — refresh the sidebar only.
        loadConversationsSilent();
        return;
      }
      void refreshNewMessages();
    };
    const onMessageUpdated = (msg: any) => {
      if (msg?.conversation_id && msg.conversation_id !== selected.id) return;
      applyMessageUpdate(msg);
    };
    const onTypingStart = (data: any) => {
      if (data?.conversation_id === selected.id && data?.user_id !== user?.id) {
        setPartnerTyping(true);
        // Defensive auto-clear in case the peer disconnects mid-typing.
        window.clearTimeout(typingResetTimerRef.current);
        typingResetTimerRef.current = window.setTimeout(
          () => setPartnerTyping(false),
          6000,
        );
      }
    };
    const onTypingStop = (data: any) => {
      if (data?.conversation_id === selected.id && data?.user_id !== user?.id) {
        setPartnerTyping(false);
      }
    };
    const onUserOnline = (data: any) => {
      if (partnerId && data?.user_id === partnerId) setPartnerOnline(true);
    };
    const onUserOffline = (data: any) => {
      if (partnerId && data?.user_id === partnerId) setPartnerOnline(false);
    };

    socket.on('message:new', onMessageNew);
    socket.on('message:updated', onMessageUpdated);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('user:online', onUserOnline);
    socket.on('user:offline', onUserOffline);

    return () => {
      socket.off('connect', join);
      socket.off('message:new', onMessageNew);
      socket.off('message:updated', onMessageUpdated);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('user:online', onUserOnline);
      socket.off('user:offline', onUserOffline);
      window.clearTimeout(typingResetTimerRef.current);
      socket.emit('conversation:leave', { conversation_id: selected.id });
      setPartnerTyping(false);
      setPartnerOnline(false);
    };
  }, [selected, user?.id, refreshNewMessages, applyMessageUpdate]);

  // Throttled typing announcement for the composer.
  const notifyTyping = () => {
    if (!selected) return;
    const socket = getRealtimeSocket();
    if (!socket?.connected) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      socket.emit('typing:start', { conversation_id: selected.id });
    }
    window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', { conversation_id: selected.id });
      lastTypingSentRef.current = 0;
    }, 3000);
  };

  // Start direct message session with partner contact
  const handleStartDM = async (contactUserId: string) => {
    try {
      const dmConv = await apiPost<any>(`/private/chat/dm/${contactUserId}`);
      if (dmConv) {
        toast.success('Chat opened');
        await loadConversations();
        setSelected(await hydrateDmConversation(dmConv, contactUserId));
      }
    } catch {
      toast.error('Failed to start chat session with partner');
    }
  };

  /**
   * `POST /chat/dm/:userId` returns the bare conversation row without
   * participants. Load the conversation detail (which includes participants)
   * and merge the target user as a safety net so titles resolve immediately.
   */
  const hydrateDmConversation = async (conversation: any, partnerUserId: string) => {
    let hydrated = conversation;
    try {
      hydrated = await apiGet<any>(`/private/chat/conversations/${conversation.id}`);
    } catch {
      // Fall through to the minimal participant below.
    }
    const participants = Array.isArray(hydrated?.participants)
      ? [...hydrated.participants]
      : [];
    if (partnerUserId && !participants.some((p: any) => p.user_id === partnerUserId)) {
      participants.push({ user_id: partnerUserId });
    }
    return { ...hydrated, participants };
  };

  // Resolve DM chat automatically from query parameters (?org=... or ?user=...)
  async function resolveChatFromParams(userId: string | null, orgId: string | null) {
    try {
      let targetUserId = userId;
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      // If only orgId is provided, fetch the organization's first employee/user
      if (!targetUserId && orgId) {
        // Safe check for invalid orgId values like 'undefined' or 'null'
        if (orgId === 'undefined' || orgId === 'null' || !orgId.trim() || !uuidRegex.test(orgId)) {
          // Clear query parameters silently and return
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
          return;
        }
        const directory = await apiGet<{ contacts: UserProfile[] }>(`/private/iam/connections/${orgId}/contacts`);
        if (directory?.contacts && directory.contacts.length > 0) {
          const firstContact = directory.contacts[0];
          targetUserId = firstContact.id;
          // Seed employee details in cache
          setUserCache(prev => ({
            ...prev,
            [firstContact.id]: firstContact
          }));
        } else {
          toast.error('No representative contacts found for this partner organization.');
          // Clear query parameters silently and return
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
          return;
        }
      }

      if (targetUserId && targetUserId !== 'undefined' && targetUserId !== 'null') {
        if (!uuidRegex.test(targetUserId)) {
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
          return;
        }
        const dmConv = await apiPost<any>(`/private/chat/dm/${targetUserId}`);
        if (dmConv) {
          await loadConversations(true);
          setSelected(await hydrateDmConversation(dmConv, targetUserId));
          toast.success('Chat opened');
        }
      }

      // Clean query parameters from address bar silently
      if (typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch (err) {
      logger.error('Failed to resolve chat session from params', err);
      toast.error('Failed to start chat session');
      // Clean query parameters from address bar silently
      if (typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  }

  // Hook to listen to query string parameters for automated DM resolution
  useEffect(() => {
    if (typeof window !== 'undefined' && user?.id) {
      const params = new URLSearchParams(window.location.search);
      const userId = params.get('user');
      const orgId = params.get('org');
      if (userId || orgId) {
        resolveChatFromParams(userId, orgId);
      }
    }
  }, [user]);

  const appendMessage = (message: any) => {
    setMessages(prev =>
      prev.some((m: any) => m.id === message.id) ? prev : [...prev, message],
    );
  };

  // Send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim() || !selected) return;
    // A form submit and the Enter shortcut can fire together; never post the
    // same draft twice.
    if (sendingRef.current) return;
    sendingRef.current = true;

    const content = messageText.trim();
    const conversationId = selected.id;
    const attachmentDraft = savedDraft && savedDraft.conversation_id === conversationId && savedDraft.attachments?.length ? savedDraft : null;
    const key = JSON.stringify(attachmentDraft
      ? [conversationId, content, attachmentDraft.attachments!.map(attachmentUrl)] : [conversationId, content]);
    const sendingDraft = savedDraft && savedDraft.conversation_id === conversationId && savedDraft.content === content ? savedDraft : null;
    let requestId = sendingDraft?.request_id || pendingTextIds.current.get(key);
    if (!requestId) {
      if (pendingTextIds.current.size >= 50) pendingTextIds.current.delete(pendingTextIds.current.keys().next().value!);
      requestId = newChatRequestId();
      pendingTextIds.current.set(key, requestId);
    }
    setMessageText(''); // Clear input box instantly

    try {
      const newMsg = sendingDraft?.attachments?.length
        ? await apiPost<any>(`/private/chat/conversations/${conversationId}/draft/send`, {
            draft_id: sendingDraft.id, revision: sendingDraft.revision, request_id: sendingDraft.request_id,
          })
        : await apiPost<any>(`/private/chat/conversations/${conversationId}/messages`, {
        content,
        message_type: 'text',
        ...(attachmentDraft ? { attachments: attachmentDraft.attachments } : {}),
        client_request_id: requestId,
      });
      pendingTextIds.current.delete(key);
      const consumedDraft = sendingDraft || attachmentDraft;
      if (consumedDraft) {
        void apiDelete(`/private/chat/conversations/${conversationId}/draft?revision=${consumedDraft.revision}&draft_id=${consumedDraft.id}`)
          .then(() => { if (selectedIdRef.current === conversationId) setSavedDraft(current => current?.id === consumedDraft.id && current.revision === consumedDraft.revision ? null : current); })
          .catch(() => { if (selectedIdRef.current === conversationId) setDraftReload(value => value + 1); });
      }
      failedDrafts.current.delete(conversationId);
      if (selectedIdRef.current === conversationId) appendMessage(newMsg);

      // Stop the peer's typing indicator: the answer has arrived.
      getRealtimeSocket()?.emit('typing:stop', { conversation_id: conversationId });
      window.clearTimeout(typingStopTimerRef.current);
      lastTypingSentRef.current = 0;

      loadConversationsSilent();
    } catch {
      // Restore the draft so a failed send never loses the user's message.
      if (selectedIdRef.current === conversationId) setMessageText(current => current || content);
      else {
        if (failedDrafts.current.size >= 50) failedDrafts.current.delete(failedDrafts.current.keys().next().value!);
        failedDrafts.current.set(conversationId, content);
      }
      toast.error('Message delivery is unconfirmed. Retry the draft to check it safely.');
    } finally {
      sendingRef.current = false;
    }
  };

  const sendPendingAttachment = async (pending: PendingChatAttachment) => {
    try {
      const newMsg = await apiPost<any>(`/private/chat/conversations/${pending.conversationId}/messages`, {
        content: pending.content,
        message_type: pending.file.mime_type.startsWith('image/') ? 'image' : 'file',
        attachments: [pending.file],
        client_request_id: pending.requestId,
      });
      if (selectedIdRef.current === pending.conversationId) {
        appendMessage(newMsg);
        setMessageText(current => current.trim() === pending.content ? '' : current);
      }
      setPendingAttachment(null);
      getRealtimeSocket()?.emit('typing:stop', { conversation_id: pending.conversationId });
      loadConversationsSilent();
      toast.success('File sent');
    } catch {
      toast.error('Attachment delivery is unconfirmed. Use Retry to check it safely.');
    }
  };

  // Upload a file first, then post it as a message (with any draft caption).
  const handleFilePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selected || uploading || pendingAttachment) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File is larger than 10 MB');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiUpload<{
        file_name: string;
        file_url: string;
        file_size: number;
        mime_type: string;
      }>('/private/chat/upload', formData);

      const pending = { conversationId: selected.id, content: messageText.trim(), requestId: newChatRequestId(), file: uploaded };
      setPendingAttachment(pending);
      await sendPendingAttachment(pending);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'File upload failed'));
    } finally {
      setUploading(false);
    }
  };

  // Collapsible toggle for partner directory
  const togglePartnerExpand = (partnerId: string) => {
    setExpandedPartners(prev => ({
      ...prev,
      [partnerId]: !prev[partnerId]
    }));
  };

  // Filter active chats by query
  const filteredConversations = useMemo(() => {
    return conversations.filter(c => {
      if (inboxFilter === 'unread' && !Number(c.unread_count || 0)) return false;
      if (inboxFilter === 'pinned' && !c.is_pinned) return false;
      const title = c.name || c.subject || '';
      const matchesName = title.toLowerCase().includes(searchQuery.toLowerCase());

      // Also match other participant names for DMs
      let matchesParticipant = false;
      if (c.type === 'direct' && c.participants) {
        const otherParticipant = c.participants.find((p: any) => p.user_id !== user?.id);
        if (otherParticipant) {
          const name = getUserFullName(otherParticipant.user_id);
          matchesParticipant = name.toLowerCase().includes(searchQuery.toLowerCase());
        }
      }

      return matchesName || matchesParticipant;
    });
  }, [conversations, searchQuery, userCache, user, inboxFilter]);

  // Filter connected partner organisations and their published contacts
  const filteredPartners = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return partners;
    return partners
      .map((partner) => {
        if (partner.name.toLowerCase().includes(query)) return partner;
        const users = (partner.users || []).filter((person) => {
          const name = `${person.first_name || ''} ${person.last_name || ''}`.trim();
          return (
            name.toLowerCase().includes(query) ||
            String(person.email || '').toLowerCase().includes(query)
          );
        });
        return { ...partner, users };
      })
      .filter((partner) => partner.name.toLowerCase().includes(query) || (partner.users || []).length > 0);
  }, [partners, searchQuery]);

  // Resolve DM chat title
  const getConversationTitle = (conv: any) => {
    if (conv.type === 'direct' && conv.participants) {
      const otherParticipant = conv.participants.find((p: any) => p.user_id !== user?.id);
      if (otherParticipant) {
        const name = getUserFullName(otherParticipant.user_id);
        if (name !== 'Loading...') return name;
      }
    }
    return conv.name || conv.subject || (conv.type === 'direct' ? 'Direct conversation' : 'Group conversation');
  };

  // Date Divider group computation
  const messageGroups = useMemo(() => {
    const groups: { [key: string]: any[] } = {};
    messages.forEach(msg => {
      if (isLegacyCiphertext(msg.content)) {
        return;
      }
      const dateStr = formatDate(msg.created_at);
      if (!groups[dateStr]) {
        groups[dateStr] = [];
      }
      groups[dateStr].push(msg);
    });
    return groups;
  }, [messages]);

  return (
    <div className="chat-workspace fixed inset-x-0 bottom-0 top-12 z-10 flex overflow-hidden bg-white md:static md:z-auto md:h-full md:min-h-0 [font-family:var(--font-inter),ui-sans-serif,system-ui,sans-serif] [&_svg]:[stroke-width:1.6]">
      <Toaster position="top-right" />

      {/* ================= CONVERSATION LIST ================= */}
      <aside
        className={`chat-sidebar ${mobileChatOpen && selected ? 'hidden md:flex' : 'flex'} min-h-0 w-full md:w-[310px] shrink-0 flex-col border-r border-slate-200 bg-white`}
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-primary-600">
              <MessagesSquare className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate [font-family:var(--font-outfit)] text-[16px] font-medium tracking-tight text-slate-900">
                Workspace Chat
              </h1>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] font-normal text-slate-400">
                <ShieldCheck className="h-3 w-3 text-emerald-500" />
                {user?.organization_name || 'Sourcing workspace'}
              </p>
            </div>
          </div>
          <button type="button" className="chat-icon-button" aria-label="Start a conversation" title="Browse sourcing contacts"
            onClick={() => { setListTab('contacts'); setSearchQuery(''); }}><Plus className="h-4 w-4" /></button>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-medium text-white shadow-sm">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </div>

        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-8 text-[12.5px] font-normal text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
              placeholder={listTab === 'chats' ? 'Search this conversation page…' : 'Search partners or people…'}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-1 border-b border-slate-100 px-4">
          {([
            ['chats', 'Chats', filteredConversations.length],
            ['contacts', 'Sourcing contacts', partners.length],
          ] as const).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setListTab(key)}
              className={`relative -mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2.5 pt-1 text-[11.5px] font-medium transition-colors ${
                listTab === key
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-400 hover:text-slate-700'
              }`}
            >
              {label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                  listTab === key ? 'bg-transparent text-slate-600' : 'bg-transparent text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        {listTab === 'chats' && <div className="chat-inbox-filters" aria-label="Filter conversations">
          {(['all', 'unread', 'pinned', 'archived'] as const).map(filter => <button type="button" key={filter}
            aria-pressed={inboxFilter === filter} onClick={() => changeInboxFilter(filter)}>{filter}</button>)}
        </div>}
        {listTab === 'chats' && (conversationPage > 1 || hasMoreConversations) && (
          <nav className="flex items-center justify-between gap-2 px-4 py-2 text-xs" aria-label="Conversation pages">
            <button type="button" className="rounded border px-2 py-1 disabled:opacity-40"
              disabled={loading || conversationPage <= 1}
              onClick={() => changeConversationPage(conversationPage - 1)}>Previous</button>
            <span aria-live="polite">Page {conversationPage}</span>
            <button type="button" className="rounded border px-2 py-1 disabled:opacity-40"
              disabled={loading || !hasMoreConversations}
              onClick={() => changeConversationPage(conversationPage + 1)}>Next</button>
          </nav>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {listTab === 'chats' ? (
            loading ? (
              <div className="space-y-1 p-1">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-md p-2.5">
                    <Skeleton className="h-10 w-10 rounded-md bg-slate-100" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-1/2 bg-slate-100" />
                      <Skeleton className="h-2.5 w-3/4 bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="mx-auto mt-8 max-w-[220px] text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-slate-100 text-slate-400">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-slate-600">
                  {searchQuery ? 'No matching conversations' : 'No conversations yet'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  {searchQuery
                    ? 'Try a different name or clear the search.'
                    : inboxFilter !== 'all' ? 'No conversations in this view.' : 'Open Sourcing contacts and message a partner to start.'}
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredConversations.map((c) => {
                  const isSelected = selected?.id === c.id;
                  const title = getConversationTitle(c);
                  const unread = Number(c.unread_count || 0);
                  return (
                    <button
                      key={c.id}
                      onClick={() => selectConversation(c)}
                      className={`chat-conversation-row group flex w-full items-center gap-3 rounded-md px-2.5 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-slate-100/80'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[11px] font-semibold text-slate-600`}
                      >
                        {c.type === 'direct' ? (title[0] || '?').toUpperCase() : <Users className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`truncate text-[13px] ${
                              isSelected ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                            }`}
                          >
                            {title}
                          </span>
                          <span className="shrink-0 text-[10px] font-normal text-slate-400">
                            {c.updated_at ? formatTime(c.updated_at) : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-[11.5px] font-normal leading-snug text-slate-500">
                            {c.last_message?.content || 'No messages yet'}
                          </p>
                          {unread > 0 && (
                            <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-primary-600 px-1 text-[9px] font-medium text-white">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : loadingContacts ? (
            <div className="space-y-2 p-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 w-full rounded-md bg-slate-100" />
              ))}
            </div>
          ) : filteredPartners.length === 0 ? (
            <div className="mx-auto mt-8 max-w-[230px] text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-slate-100 text-slate-400">
                <Building2 className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-slate-600">
                {searchQuery ? 'No matching partners' : 'No connected partners'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Send a connection invite from Connections, then start a chat here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredPartners.map((partner) => {
                const isExpanded = !!expandedPartners[partner.id];
                return (
                  <div key={partner.id} className="rounded-md">
                    <button
                      onClick={() => togglePartnerExpand(partner.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2.5 text-left transition-colors ${
                        isExpanded ? 'bg-slate-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-slate-700">{displayEntityName(partner.name, 'Partner')}</p>
                          <p className="flex items-center gap-1.5 truncate text-[11px] font-normal text-slate-400">
                            <span className="truncate">
                              {partner.type || 'Partner'}
                              {partner.verification_status === 'verified' ? ' · Verified' : ''}
                            </span>
                            <EntityKindBadge kind={organizationKind(partner)} />
                          </p>
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="ml-4 space-y-0.5 border-l border-slate-100 pl-3 pb-2">
                        {partner.users && partner.users.length > 0 ? (
                          partner.users.map((employee) => {
                            const empName =
                              `${employee.first_name || ''} ${employee.last_name || ''}`.trim() ||
                              employee.email;
                            return (
                              <button
                                key={employee.id}
                                onClick={() => handleStartDM(employee.id)}
                                className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-primary-50/70"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                  <div
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[9px] font-semibold text-slate-600`}
                                  >
                                    {(empName[0] || 'U').toUpperCase()}
                                  </div>
                                  <span className="truncate text-[11.5px] font-normal text-slate-600 group-hover:text-slate-900">
                                    {empName}
                                  </span>
                                </div>
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors group-hover:bg-slate-900 group-hover:text-white">
                                  <Plus className="h-3.5 w-3.5" />
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <p className="px-2 py-1.5 text-[10px] italic text-slate-400">
                            No employees published
                          </p>
                        )}
                        <Link
                          href={organizationProfileHref(partner, partner.id) || '/search'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center px-2 py-1 text-[10.5px] font-medium text-slate-500 transition-colors hover:text-slate-900"
                        >
                          View {organizationKind(partner) === 'personal' ? 'personal' : 'company'} profile
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-4 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-normal text-slate-400">
            <ShieldCheck className="h-3 w-3 text-emerald-500" />
            Visible to thread members only
          </p>
        </div>
      </aside>

      {/* ================= ACTIVE CONVERSATION ================= */}
      <section
        className={`chat-thread ${mobileChatOpen && selected ? 'flex' : 'hidden md:flex'} relative min-h-0 min-w-0 flex-1 flex-col bg-white`}
      >
        {!selected ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-lg border border-slate-200 bg-white text-primary-600">
                <MessagesSquare className="h-7 w-7" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Your sourcing command centre</h2>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                Pick a thread on the left, or open <span className="font-semibold text-slate-700">Sourcing contacts</span>{' '}
                and hit <span className="font-semibold text-slate-700">+</span> next to a partner&apos;s team member
                to start a real-time conversation.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-500">
                  <Building2 className="h-3 w-3 text-slate-400" /> Partner-only threads
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-500">
                  <ShieldCheck className="h-3 w-3 text-emerald-500" /> Signed-in members only
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <header className="chat-thread-header flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:h-16 sm:px-4">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  className="-ml-1 flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 md:hidden"
                  aria-label="Back to conversations"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div
                  className="chat-thread-avatar flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold"
                >
                  {selected.type === 'direct' ? (
                    (getConversationTitle(selected)[0] || '?').toUpperCase()
                  ) : (
                    <Users className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold leading-tight text-slate-900">
                    {getConversationTitle(selected)}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-normal text-slate-400">
                    {partnerTyping ? (
                      <span className="font-medium text-slate-500">typing…</span>
                    ) : selected.type === 'direct' && partnerOnline ? (
                      <span className="flex items-center gap-1 font-medium text-emerald-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> online now
                      </span>
                    ) : (
                      <span>{selected.type === 'direct' ? 'Direct message' : 'Group thread'}</span>
                    )}
                    {selected.type !== 'direct' && selected.participants && (
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" /> {selected.participants.length} members
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button type="button" className="chat-icon-button" title="Search conversation" aria-label="Search conversation"
                  onClick={() => { setShowDetails(false); setToolTab(t => t === 'search' ? null : 'search'); }}><ThreadSearch className="h-4 w-4" /></button>
                <button type="button" className="chat-icon-button" title="Pinned messages" aria-label="Pinned messages"
                  onClick={() => { setShowDetails(false); setToolTab(t => t === 'pins' ? null : 'pins'); }}><Pin className="h-4 w-4" /></button>
                <button type="button" className="chat-icon-button" title="Shared files" aria-label="Shared files"
                  onClick={() => { setShowDetails(false); setToolTab(t => t === 'files' ? null : 'files'); }}><FolderOpen className="h-4 w-4" /></button>
                <button
                  type="button"
                  onClick={() => { setToolTab(null); setShowDetails((value) => !value); }}
                  title="Conversation details"
                  className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                    showDetails ? 'bg-slate-100 text-slate-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  <PanelRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  title="Report this conversation"
                  className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <Flag className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div
              onScroll={(event) => {
                const element = event.currentTarget;
                const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
                setAtBottom(distance < 80);
              }}
              className="chat-timeline relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4 lg:px-8 lg:py-5"
            >
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-white text-slate-400 ring-1 ring-slate-200">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-medium text-slate-600">No messages yet</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Say hello — your first message starts the thread.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                {hasOlder && <div className="mb-4 text-center"><button type="button" className="chat-history-button" disabled={historyBusy}
                  onClick={() => void loadOlder()}>{historyBusy ? 'Loading...' : 'Load older messages'}</button></div>}
                {Object.keys(messageGroups).map((dateStr) => (
                  <div key={dateStr} className="mb-6 last:mb-0">
                    <div className="mb-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-slate-200/60" />
                      <span className="px-1 text-[10px] font-medium text-slate-400">{dateStr}</span>
                      <span className="h-px flex-1 bg-slate-200/60" />
                    </div>

                    {messageGroups[dateStr].map((m: any, index: number) => {
                      const isMine = m.sender_id === user?.id;
                      const senderName = getUserFullName(m.sender_id);
                      const previous = index > 0 ? messageGroups[dateStr][index - 1] : null;
                      const sameSender = previous && previous.sender_id === m.sender_id;
                      const closeInTime =
                        previous &&
                        Math.abs(
                          new Date(m.created_at).getTime() - new Date(previous.created_at).getTime(),
                        ) < 5 * 60 * 1000;
                      const grouped = !!sameSender && !!closeInTime;
                      const hasAttachments =
                        parseAttachments(m.attachments).length > 0;
                      const reactions = Array.isArray(m.reactions)
                        ? m.reactions.filter(
                            (r: any) =>
                              r?.emoji && (r.count > 0 || r.user_ids?.length > 0),
                          )
                        : [];

                      return (
                        <div
                          key={m.id}
                          id={'chat-message-' + m.id}
                          className={`flex w-full items-end gap-2.5 ${isMine ? 'justify-end' : 'justify-start'} ${
                            grouped ? 'mt-1' : 'mt-4 first:mt-0'
                          }`}
                        >
                          {!isMine && (
                            <div className="w-8 shrink-0">
                              {!grouped && (
                                <div
                                  className={`flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[10px] font-semibold text-slate-600`}
                                >
                                  {(senderName[0] || 'U').toUpperCase()}
                                </div>
                              )}
                            </div>
                          )}

                          <div className={`flex max-w-[85%] flex-col ${isMine ? 'items-end' : 'items-start'} lg:max-w-[68%]`}>
                            {!isMine && !grouped && (
                              <span className="mb-1 ml-1.5 text-[11px] font-medium text-slate-500">
                                {senderName}
                              </span>
                            )}
                            <div
                              className={`break-words text-[13.5px] font-normal leading-[1.65] ${
                                hasAttachments ? 'p-2' : 'px-4 py-2.5'
                              } ${hasAttachments && !m.content?.trim() ? 'chat-bubble-attachment' : ''} ${
                                isMine
                                  ? 'chat-bubble-mine'
                                  : 'chat-bubble-other'
                              }`}
                            >
                              {!m.is_deleted && <MessageAttachments
                                attachments={m.attachments}
                                messageId={m.id}
                              />}
                              {m.content && (
                                <p
                                  className={`whitespace-pre-wrap ${
                                    hasAttachments ? 'px-1 pb-0.5 pt-2' : ''
                                  }`}
                                >
                                  {m.content}
                                </p>
                              )}
                            </div>
                            {reactions.length > 0 && (
                              <div
                                className={`mt-1 flex flex-wrap items-center gap-1 ${
                                  isMine ? 'justify-end' : 'justify-start'
                                }`}
                              >
                                {reactions.map((r: any) => {
                                  const reacted = r.user_ids?.includes(user?.id);
                                  return (
                                    <button
                                      key={r.emoji}
                                      type="button"
                                      onClick={() => void toggleReaction(m, r.emoji)}
                                      title={
                                        reacted
                                          ? 'Remove your reaction'
                                          : 'Add your reaction'
                                      }
                                      className={`flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] leading-none transition-colors ${
                                        reacted
                                          ? 'border-primary-200 bg-primary-50 text-primary-700'
                                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                                      }`}
                                    >
                                      <span>{r.emoji}</span>
                                      {r.count > 1 && (
                                        <span className="text-[10px] text-slate-400">
                                          {r.count}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            {reactionPickerFor === m.id && (
                              <div
                                onClick={(event) => event.stopPropagation()}
                                className="mt-1 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-1 shadow-sm"
                              >
                                {REACTION_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => void toggleReaction(m, emoji)}
                                    className="flex h-7 w-7 items-center justify-center rounded text-[15px] leading-none transition-colors hover:bg-slate-100"
                                    aria-label={`React with ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div
                              className={`mt-1 flex items-center gap-1.5 text-[10px] font-normal ${
                                isMine ? 'mr-1 text-slate-400' : 'ml-1 text-slate-400'
                              }`}
                            >
                              <span>{formatTime(m.created_at)}</span>
                              {m.is_edited && !m.is_deleted && <span>Edited</span>}
                              {pinnedIds.includes(m.id) && <Pin className="h-3 w-3 text-sky-700" aria-label="Pinned" />}
                              {!m.is_deleted && <ChatMessageActions message={m} mine={isMine} conversationId={selected.id}
                                pinned={pinnedIds.includes(m.id)} onUpdated={updated => {
                                  if (selectedIdRef.current === selected.id) applyMessageUpdate(updated);
                                }}
                                onPinChanged={() => setPinRevision(n => n + 1)} getName={getUserFullName} />}
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setReactionPickerFor((current) =>
                                    current === m.id ? null : m.id,
                                  );
                                }}
                                title="Add a reaction"
                                aria-label="Add a reaction"
                                className="flex h-5 w-5 items-center justify-center rounded text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-500"
                              >
                                <SmilePlus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                </>
              )}

              <div ref={messagesEndRef} />
            </div>

            {!atBottom && messages.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToBottom()}
                className="absolute bottom-24 right-5 z-10 flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50"
                aria-label="Scroll to latest message"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            )}

            <form
              onSubmit={handleSendMessage}
              className="chat-composer"
            >
              {savedDraft?.attachments?.length ? <div className="mb-2 space-y-1 text-xs" aria-label="Saved draft attachments">
                <p className="font-semibold">Saved draft attachments</p>
                {savedDraft.attachments.map(file => <div key={attachmentUrl(file)} className="flex items-center gap-2">
                  <span className="flex-1">{attachmentName(file)}</span>
                  <button type="button" disabled={draftBusy || draftUploading} className="underline" onClick={() => {
                    const remaining = (savedDraft.attachments || []).filter(item => attachmentUrl(item) !== attachmentUrl(file));
                    if (!remaining.length && !savedDraft.content.trim()) void discardChatDraft();
                    else void saveChatDraft(remaining, savedDraft.content);
                  }}>Remove</button>
                </div>)}
              </div> : null}
              {pendingAttachment && <div className="mb-2 flex flex-wrap items-center gap-2 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="min-w-0 flex-1">Unconfirmed attachment · {pendingAttachment.file.file_name}
                  {pendingAttachment.conversationId !== selected.id ? ' · another conversation' : ''}</span>
                <button type="button" disabled={uploading} className="font-semibold underline" onClick={() => {
                  setUploading(true);
                  void sendPendingAttachment(pendingAttachment).finally(() => setUploading(false));
                }}>Retry</button>
                <button type="button" disabled={uploading} className="font-semibold underline" onClick={() => setPendingAttachment(null)}>Dismiss</button>
              </div>}
              <div className="chat-compose-box">
                <input ref={draftFileInputRef} type="file" multiple className="hidden" onChange={addDraftFiles}
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" />
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFilePicked}
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                />
                <button
                  type="button"
                  className="chat-compose-attach"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || Boolean(pendingAttachment)}
                  aria-label="Attach a file"
                  title="Attach a file (max 10 MB)"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                  <span>Attach</span>
                </button>
                <textarea
                  ref={composerRef}
                  rows={1}
                  aria-label="Message text"
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    notifyTyping();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (messageText.trim()) void handleSendMessage();
                    }
                  }}
                  placeholder="Write a message..."
                  className="chat-compose-input"
                />
                <details className="chat-draft-options">
                  <summary aria-label="Draft options" title="Draft options"><Ellipsis className="h-4 w-4" /></summary>
                  <div className="chat-draft-menu">
                    <button type="button" disabled={!draftReady || draftBusy || draftUploading || (!messageText.trim() && !savedDraft?.attachments?.length)} onClick={() => void saveChatDraft()}>Save draft</button>
                    <button type="button" disabled={!draftReady || draftBusy || draftUploading} onClick={() => draftFileInputRef.current?.click()}>
                      {draftUploading ? 'Uploading files…' : 'Add files to saved draft'}
                    </button>
                    {savedDraft && <>
                      <button type="button" disabled={draftBusy || draftUploading} onClick={() => void sendSavedDraft()}>Send saved draft</button>
                      <button type="button" onClick={() => {
                        if (!messageText || window.confirm('Replace the current text with the saved draft?')) setMessageText(savedDraft.content);
                      }}>Restore saved draft</button>
                      <button type="button" disabled={draftBusy || draftUploading} onClick={() => void discardChatDraft()}>Discard saved draft</button>
                    </>}
                    <button type="button" onClick={() => setDraftReload(value => value + 1)}>Reload draft</button>
                  </div>
                </details>
                <span className="chat-compose-hint">Shift + Enter for new line</span>
                <button
                  type="submit"
                  disabled={!messageText.trim() || uploading}
                  className="chat-primary-button"
                  aria-label="Send message"
                >
                  <span>Send</span>
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </>
        )}
      </section>

      {selected && toolTab && <>
        <button type="button" aria-label="Close conversation tools" className="chat-tools-backdrop" onClick={() => setToolTab(null)} />
        <ChatThreadTools key={selected.id} conversationId={selected.id} initialTab={toolTab} messages={messages}
          files={threadFiles} pinRevision={pinRevision} onClose={() => setToolTab(null)}
          onJump={id => void jumpToMessage(id)} onDownload={(id, index, name) => void downloadChatFile(id, index, name)} />
      </>}

      {/* ================= DETAILS PANE ================= */}
      {selected && showDetails && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 xl:hidden"
            onClick={() => setShowDetails(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-[300px] max-w-[90vw] flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-2xl xl:static xl:z-auto xl:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
              <h3 className="text-[13px] font-semibold text-slate-900">Conversation details</h3>
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center border-b border-slate-100 px-5 py-6 text-center">
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-full border border-slate-200 bg-white text-xl font-medium text-slate-700`}
              >
                {selected.type === 'direct' ? (
                  (getConversationTitle(selected)[0] || '?').toUpperCase()
                ) : (
                  <Users className="h-6 w-6" />
                )}
              </div>
              <h4 className="mt-3 text-sm font-semibold text-slate-900">{getConversationTitle(selected)}</h4>
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                {selected.type === 'direct' ? 'Direct sourcing conversation' : `${selected.type} thread`}
              </p>
            </div>

            <div className="border-b border-slate-100 px-4 py-4">
              <p className="mb-2 text-[10.5px] font-normal text-slate-400">
                Participants ({selected.participants?.length || 0})
              </p>
              <div className="space-y-1.5">
                {(selected.participants || []).map((participant: any) => {
                  const name = getUserFullName(participant.user_id);
                  const isSelf = participant.user_id === user?.id;
                  return (
                    <div key={participant.user_id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[9px] font-semibold text-slate-600`}
                      >
                        {(name[0] || 'U').toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium text-slate-700">
                          {name} {isSelf && <span className="font-normal text-slate-400">(you)</span>}
                        </p>
                        <p className="truncate text-[9.5px] text-slate-400">
                          {participant.role || (isSelf ? 'Creator' : 'Member')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 px-4 py-4">
              <div className="chat-setting-actions">
                <p className="mb-2 text-xs font-medium text-slate-500">Conversation settings</p>
                <button type="button" onClick={() => void updateConversationSetting('pin')}><Pin className="h-4 w-4" />{selected.is_pinned ? 'Unpin conversation' : 'Pin conversation'}</button>
                <button type="button" onClick={() => void updateConversationSetting('mute')}><ShieldCheck className="h-4 w-4" />{selected.is_muted ? 'Unmute notifications' : 'Mute for 1 hour'}</button>
                <button type="button" onClick={() => void updateConversationSetting('archive')}><FolderOpen className="h-4 w-4" />{selected.is_archived ? 'Restore conversation' : 'Archive conversation'}</button>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <p className="text-[11.5px] font-medium text-slate-800">Access</p>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  Only signed-in members of this thread can open it. Messages travel over HTTPS
                  and are stored with your workspace data.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowDetails(false);
                  setReportOpen(true);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-rose-600 transition-colors hover:bg-slate-50"
              >
                <Flag className="h-3.5 w-3.5" /> Report this conversation
              </button>
            </div>
          </aside>
        </>
      )}

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Report conversation</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Flag abusive behaviour, spam or fraud to platform moderation.
                </p>
              </div>
              <button
                onClick={() => setReportOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close report dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 px-5 py-4">
              <label className="block text-[11px] font-medium text-slate-500">
                Reason
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-slate-400"
                >
                  <option value="harassment">Harassment or threats</option>
                  <option value="spam">Spam or unsolicited promotion</option>
                  <option value="fraud">Fraud or payment scam</option>
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="impersonation">Impersonation</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="block text-[11px] font-medium text-slate-500">
                Details (optional)
                <textarea
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Describe what happened. Do not include passwords or secrets."
                  className="mt-1 w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-slate-400"
                />
              </label>
              <p className="text-[10px] leading-relaxed text-slate-400">
                Reports are stored with your workspace data and reviewed by the platform
                trust &amp; safety team.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setReportOpen(false)} className="rounded-md">
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => void submitReport()}
                isLoading={reportSubmitting}
                className="rounded-md bg-rose-600 text-white hover:bg-rose-700"
              >
                Submit report
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
