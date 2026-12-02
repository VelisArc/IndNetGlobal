'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiClient } from '@/lib/api';
import { useAccountAccess } from '@/lib/account-access';
import { formatDistanceToNow } from 'date-fns';
import { io, Socket } from 'socket.io-client';

interface Session {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  resourceId?: string;
  resourceType?: string;
  currentVersion: number;
  conflictResolution: string;
  settings: any;
  initialContent?: any;
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
}

interface Participant {
  id: string;
  userId?: string;
  name: string;
  color?: string;
  avatarUrl?: string;
  role: string;
  status: string;
  cursorPosition?: { x: number; y: number; selectionStart?: number; selectionEnd?: number };
  joinedAt: string;
  leftAt?: string;
}

interface Comment {
  id: string;
  userId: string;
  userName?: string;
  userAvatar?: string;
  content: string;
  anchor?: { path: (string | number)[]; offset: number; length: number };
  parentId?: string;
  status: string;
  mentions: string[];
  reactions: Record<string, string[]>;
  createdAt: string;
  updatedAt: string;
  replies?: Comment[];
}

interface Presence {
  userId: string;
  userName?: string;
  userAvatar?: string;
  status: string;
  customStatus?: string;
  cursor?: { x: number; y: number; selectionStart?: number; selectionEnd?: number; elementId?: string };
  viewport?: { x: number; y: number; width: number; height: number; zoom: number };
  activeTool?: string;
  lastHeartbeat: string;
}

interface Invitation {
  id: string;
  email: string;
  name?: string;
  role: string;
  status: string;
  invitedBy: string;
  invitedByName?: string;
  expiresAt: string;
  createdAt: string;
}

const SESSION_TYPES = ['document', 'whiteboard', 'code', 'design', 'spreadsheet', 'custom'];
const SESSION_STATUSES = ['active', 'paused', 'ended', 'archived'];
const PARTICIPANT_ROLES = ['owner', 'editor', 'commenter', 'viewer'];
const PRESENCE_STATUSES = ['online', 'away', 'busy', 'offline'];

export default function RealtimeCollaborationPage() {
  const { hasAccess } = useAccountAccess();
  const [activeTab, setActiveTab] = useState<'sessions' | 'participants' | 'comments' | 'invitations'>('sessions');
  
  // Sessions
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [sessionForm, setSessionForm] = useState({
    name: '',
    description: '',
    type: 'document' as typeof SESSION_TYPES[number],
    resourceId: '',
    resourceType: '',
    initialContent: '{}',
    conflictResolution: 'operational_transform',
    settings: {
      maxParticipants: 50,
      allowAnonymous: false,
      requireApproval: false,
      autoSaveIntervalMs: 30000,
      historyRetentionDays: 90,
      enableCursors: true,
      enableSelection: true,
      enableComments: true,
      enableReactions: true,
      readOnly: false,
    },
  });

  // Participants
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [addParticipantForm, setAddParticipantForm] = useState({
    userId: '',
    name: '',
    role: 'viewer' as typeof PARTICIPANT_ROLES[number],
    color: '',
    avatarUrl: '',
  });

  // Comments
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [commentForm, setCommentForm] = useState({
    content: '',
    parentId: '',
  });

  // Invitations
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [showInvitationModal, setShowInvitationModal] = useState(false);
  const [invitationForm, setInvitationForm] = useState({
    email: '',
    name: '',
    role: 'viewer' as typeof PARTICIPANT_ROLES[number],
    expiresInHours: 72,
  });

  // Realtime
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [liveCursors, setLiveCursors] = useState<Map<string, Presence['cursor']>>(new Map());

  // Fetch data
  const fetchSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const response = await apiClient.get('/api/v1/private/realtime-collaboration/sessions');
      setSessions(response.data);
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const fetchParticipants = useCallback(async (sessionId: string) => {
    setParticipantsLoading(true);
    try {
      const response = await apiClient.get(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/participants`);
      setParticipants(response.data);
    } catch (error) {
      console.error('Failed to fetch participants:', error);
    } finally {
      setParticipantsLoading(false);
    }
  }, []);

  const fetchComments = useCallback(async (sessionId: string) => {
    setCommentsLoading(true);
    try {
      const response = await apiClient.get(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/comments`);
      setComments(response.data);
    } catch (error) {
      console.error('Failed to fetch comments:', error);
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  const fetchInvitations = useCallback(async (sessionId: string) => {
    setInvitationsLoading(true);
    try {
      const response = await apiClient.get(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/invitations`);
      setInvitations(response.data);
    } catch (error) {
      console.error('Failed to fetch invitations:', error);
    } finally {
      setInvitationsLoading(false);
    }
  }, []);

  const fetchPresence = useCallback(async (sessionId: string) => {
    try {
      const response = await apiClient.get(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/presence`);
      setPresence(response.data);
    } catch (error) {
      console.error('Failed to fetch presence:', error);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    if (selectedSession) {
      fetchParticipants(selectedSession.id);
      fetchComments(selectedSession.id);
      fetchInvitations(selectedSession.id);
      fetchPresence(selectedSession.id);
      connectSocket(selectedSession.id);
    } else {
      setParticipants([]);
      setComments([]);
      setInvitations([]);
      setPresence([]);
      disconnectSocket();
    }
  }, [selectedSession, fetchParticipants, fetchComments, fetchInvitations, fetchPresence]);

  // Socket connection
  const connectSocket = (sessionId: string) => {
    disconnectSocket();
    
    const token = localStorage.getItem('access_token');
    if (!token) return;

    const newSocket = io('/collaboration', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    newSocket.on('connect', () => {
      setConnected(true);
      newSocket.emit('join_session', { sessionId });
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
    });

    newSocket.on('user_joined', (data) => {
      setParticipants(prev => [...prev.filter(p => p.userId !== data.userId), {
        id: data.participant?.id || data.userId,
        userId: data.userId,
        name: data.user?.name || 'User',
        color: data.participant?.color,
        role: data.participant?.role || 'viewer',
        status: 'online',
        joinedAt: new Date().toISOString(),
      }]);
    });

    newSocket.on('user_left', (data) => {
      setParticipants(prev => prev.filter(p => p.userId !== data.userId));
    });

    newSocket.on('presence_updated', (data) => {
      setPresence(prev => {
        const idx = prev.findIndex(p => p.userId === data.presence.userId);
        if (idx >= 0) {
          const newPresence = [...prev];
          newPresence[idx] = data.presence;
          return newPresence;
        }
        return [...prev, data.presence];
      });
      
      if (data.presence.cursor) {
        setLiveCursors(prev => {
          const next = new Map(prev);
          next.set(data.presence.userId, data.presence.cursor);
          return next;
        });
      }
    });

    newSocket.on('comment_added', (data) => {
      setComments(prev => [...prev, data.comment]);
    });

    newSocket.on('comment_resolved', (data) => {
      setComments(prev => prev.map(c => 
        c.id === data.commentId ? { ...c, status: 'resolved' } : c
      ));
    });

    newSocket.on('operation', (data) => {
      // Handle realtime operations
      console.log('Operation received:', data);
    });

    newSocket.on('session_ended', (data) => {
      setSessions(prev => prev.map(s => 
        s.id === data.sessionId ? { ...s, status: 'ended', endedAt: new Date().toISOString() } : s
      ));
      setSelectedSession((prev): Session | null => (prev && prev.id === data.sessionId ? { ...prev, status: 'ended', endedAt: new Date().toISOString() } : prev));
    });

    setSocket(newSocket);
  };

  const disconnectSocket = () => {
    if (socket) {
      socket.disconnect();
      setSocket(null);
      setConnected(false);
      setPresence([]);
      setLiveCursors(new Map());
    }
  };

  useEffect(() => {
    return () => disconnectSocket();
  }, []);

  // Session handlers
  const handleSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let initialContent: Record<string, any>;
      try {
        initialContent = JSON.parse(sessionForm.initialContent);
      } catch {
        initialContent = {};
      }

      const data = {
        ...sessionForm,
        initialContent,
        settings: sessionForm.settings,
      };
      
      if (editingSession) {
        await apiClient.put(`/api/v1/private/realtime-collaboration/sessions/${editingSession.id}`, data);
      } else {
        await apiClient.post('/api/v1/private/realtime-collaboration/sessions', data);
      }
      setShowSessionModal(false);
      setEditingSession(null);
      resetSessionForm();
      fetchSessions();
    } catch (error) {
      console.error('Failed to save session:', error);
      alert('Failed to save session');
    }
  };

  const resetSessionForm = () => {
    setSessionForm({
      name: '',
      description: '',
      type: 'document',
      resourceId: '',
      resourceType: '',
      initialContent: '{}',
      conflictResolution: 'operational_transform',
      settings: {
        maxParticipants: 50,
        allowAnonymous: false,
        requireApproval: false,
        autoSaveIntervalMs: 30000,
        historyRetentionDays: 90,
        enableCursors: true,
        enableSelection: true,
        enableComments: true,
        enableReactions: true,
        readOnly: false,
      },
    });
  };

  const handleEditSession = (session: Session) => {
    setEditingSession(session);
    setSessionForm({
      name: session.name,
      description: session.description || '',
      type: session.type as typeof SESSION_TYPES[number],
      resourceId: session.resourceId || '',
      resourceType: session.resourceType || '',
      initialContent: JSON.stringify(session.initialContent || {}, null, 2),
      conflictResolution: session.conflictResolution,
      settings: session.settings || {
        maxParticipants: 50,
        allowAnonymous: false,
        requireApproval: false,
        autoSaveIntervalMs: 30000,
        historyRetentionDays: 90,
        enableCursors: true,
        enableSelection: true,
        enableComments: true,
        enableReactions: true,
        readOnly: false,
      },
    });
    setShowSessionModal(true);
  };

  const handleEndSession = async (sessionId: string) => {
    if (!confirm('Are you sure you want to end this session?')) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/end`);
      fetchSessions();
      if (selectedSession?.id === sessionId) {
        setSelectedSession(null);
      }
    } catch (error) {
      console.error('Failed to end session:', error);
      alert('Failed to end session');
    }
  };

  const handleArchiveSession = async (sessionId: string) => {
    if (!confirm('Are you sure you want to archive this session?')) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/archive`);
      fetchSessions();
      if (selectedSession?.id === sessionId) {
        setSelectedSession(null);
      }
    } catch (error) {
      console.error('Failed to archive session:', error);
      alert('Failed to archive session');
    }
  };

  const handleCreateSnapshot = async (sessionId: string) => {
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${sessionId}/snapshots`);
      alert('Snapshot created successfully');
    } catch (error) {
      console.error('Failed to create snapshot:', error);
      alert('Failed to create snapshot');
    }
  };

  // Participant handlers
  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/participants`, {
        ...addParticipantForm,
        userId: addParticipantForm.userId || undefined,
      });
      setShowAddParticipantModal(false);
      resetAddParticipantForm();
      fetchParticipants(selectedSession.id);
    } catch (error) {
      console.error('Failed to add participant:', error);
      alert('Failed to add participant');
    }
  };

  const resetAddParticipantForm = () => {
    setAddParticipantForm({
      userId: '',
      name: '',
      role: 'viewer',
      color: '',
      avatarUrl: '',
    });
  };

  const handleRemoveParticipant = async (userId: string) => {
    if (!selectedSession) return;
    if (!confirm('Are you sure you want to remove this participant?')) return;
    try {
      await apiClient.delete(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/participants/${userId}`);
      fetchParticipants(selectedSession.id);
    } catch (error) {
      console.error('Failed to remove participant:', error);
      alert('Failed to remove participant');
    }
  };

  const handleUpdateRole = async (userId: string, role: typeof PARTICIPANT_ROLES[number]) => {
    if (!selectedSession) return;
    try {
      await apiClient.put(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/participants/${userId}/role`, { role });
      fetchParticipants(selectedSession.id);
    } catch (error) {
      console.error('Failed to update role:', error);
      alert('Failed to update role');
    }
  };

  // Comment handlers
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/comments`, {
        content: commentForm.content,
        parentId: commentForm.parentId || undefined,
      });
      setShowCommentModal(false);
      setCommentForm({ content: '', parentId: '' });
      fetchComments(selectedSession.id);
    } catch (error) {
      console.error('Failed to add comment:', error);
      alert('Failed to add comment');
    }
  };

  const handleResolveComment = async (commentId: string) => {
    if (!selectedSession) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/comments/${commentId}/resolve`);
      fetchComments(selectedSession.id);
    } catch (error) {
      console.error('Failed to resolve comment:', error);
      alert('Failed to resolve comment');
    }
  };

  const handleAddReaction = async (commentId: string, reaction: string) => {
    if (!selectedSession) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/comments/${commentId}/reactions`, { reaction });
      fetchComments(selectedSession.id);
    } catch (error) {
      console.error('Failed to add reaction:', error);
    }
  };

  // Invitation handlers
  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    try {
      await apiClient.post(`/api/v1/private/realtime-collaboration/sessions/${selectedSession.id}/invitations`, invitationForm);
      setShowInvitationModal(false);
      resetInvitationForm();
      fetchInvitations(selectedSession.id);
    } catch (error) {
      console.error('Failed to create invitation:', error);
      alert('Failed to create invitation');
    }
  };

  const resetInvitationForm = () => {
    setInvitationForm({
      email: '',
      name: '',
      role: 'viewer',
      expiresInHours: 72,
    });
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      active: 'bg-green-100 text-green-800',
      paused: 'bg-yellow-100 text-yellow-800',
      ended: 'bg-gray-100 text-gray-800',
      archived: 'bg-purple-100 text-purple-800',
      online: 'bg-green-100 text-green-800',
      away: 'bg-yellow-100 text-yellow-800',
      busy: 'bg-red-100 text-red-800',
      offline: 'bg-gray-100 text-gray-600',
      owner: 'bg-purple-100 text-purple-800',
      editor: 'bg-blue-100 text-blue-800',
      commenter: 'bg-green-100 text-green-800',
      viewer: 'bg-gray-100 text-gray-800',
      pending: 'bg-yellow-100 text-yellow-800',
      accepted: 'bg-green-100 text-green-800',
      expired: 'bg-gray-100 text-gray-600',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const formatDate = (dateStr: string) => {
    try {
      return formatDistanceToNow(new Date(dateStr), { addSuffix: true });
    } catch {
      return dateStr;
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'sessions':
        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">Collaboration Sessions</h2>
              <button
                onClick={() => { resetSessionForm(); setEditingSession(null); setShowSessionModal(true); }}
                className="btn-primary"
              >
                Create Session
              </button>
            </div>

            {sessionsLoading ? (
              <div className="flex justify-center py-12">Loading sessions...</div>
            ) : (
              <div className="space-y-4">
                {sessions.map(session => (
                  <div key={session.id} className="card p-4 hover:shadow-md transition-shadow cursor-pointer"
                    onClick={() => setSelectedSession(session === selectedSession ? null : session)}>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-medium text-lg">{session.name}</h3>
                          <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(session.status)}`}>
                            {session.status}
                          </span>
                          <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800 capitalize">
                            {session.type}
                          </span>
                        </div>
                        {session.description && (
                          <p className="text-sm text-gray-600 mb-2 line-clamp-1">{session.description}</p>
                        )}
                        <div className="flex flex-wrap gap-4 text-sm text-gray-500">
                          <span>Version: <span className="font-medium">{session.currentVersion}</span></span>
                          <span>Conflict: <span className="font-medium">{session.conflictResolution.replace('_', ' ')}</span></span>
                          <span>Updated: <span className="font-medium">{formatDate(session.updatedAt)}</span></span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {session.status === 'active' && (
                          <>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleCreateSnapshot(session.id); }}
                              className="btn-secondary text-sm"
                            >
                              Snapshot
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleEndSession(session.id); }}
                              className="btn-secondary text-sm text-orange-600 border-orange-300 hover:bg-orange-50"
                            >
                              End
                            </button>
                          </>
                        )}
                        {(session.status === 'ended' || session.status === 'paused') && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleArchiveSession(session.id); }}
                            className="btn-secondary text-sm text-purple-600 border-purple-300 hover:bg-purple-50"
                          >
                            Archive
                          </button>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleEditSession(session); }}
                          className="p-2 text-gray-500 hover:text-gray-700"
                          title="Edit"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                      </div>
                    </div>
                    
                    {selectedSession?.id === session.id && (
                      <div className="mt-4 pt-4 border-t">
                        <div className="grid gap-4 md:grid-cols-4">
                          <div className="text-center p-3 bg-gray-50 rounded">
                            <div className="text-2xl font-bold">{session.currentVersion}</div>
                            <div className="text-xs text-gray-500">Current Version</div>
                          </div>
                          <div className="text-center p-3 bg-gray-50 rounded">
                            <div className="text-2xl font-bold">{participants.length}</div>
                            <div className="text-xs text-gray-500">Participants</div>
                          </div>
                          <div className="text-center p-3 bg-gray-50 rounded">
                            <div className="text-2xl font-bold">{comments.length}</div>
                            <div className="text-xs text-gray-500">Comments</div>
                          </div>
                          <div className="text-center p-3 bg-gray-50 rounded">
                            <div className="text-2xl font-bold">{connected ? '🟢' : '🔴'}</div>
                            <div className="text-xs text-gray-500">Realtime</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {sessions.length === 0 && !sessionsLoading && (
              <div className="text-center py-12 text-gray-500">
                No sessions created yet. Click "Create Session" to get started.
              </div>
            )}
          </div>
        );

      case 'participants':
        if (!selectedSession) {
          return (
            <div className="text-center py-12 text-gray-500">
              Select a session to manage participants
            </div>
          );
        }

        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">Participants - {selectedSession.name}</h2>
              <button
                onClick={() => { resetAddParticipantForm(); setShowAddParticipantModal(true); }}
                className="btn-primary"
              >
                Add Participant
              </button>
            </div>

            {participantsLoading ? (
              <div className="flex justify-center py-12">Loading participants...</div>
            ) : (
              <div className="space-y-3">
                {participants.map(participant => (
                  <div key={participant.id} className="card p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div 
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-medium"
                        style={{ backgroundColor: participant.color || '#888' }}
                      >
                        {participant.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium">{participant.name}</div>
                        <div className="text-sm text-gray-500">{participant.userId || 'Anonymous'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(participant.status)}`}>
                        {participant.status}
                      </span>
                      <select
                        value={participant.role}
                        onChange={e => handleUpdateRole(participant.userId || participant.id, e.target.value as typeof PARTICIPANT_ROLES[number])}
                        className="px-2 py-1 text-sm border rounded"
                        disabled={participant.role === 'owner'}
                      >
                        {PARTICIPANT_ROLES.map(role => (
                          <option key={role} value={role}>{role}</option>
                        ))}
                      </select>
                      {participant.role !== 'owner' && (
                        <button
                          onClick={() => handleRemoveParticipant(participant.userId || participant.id)}
                          className="p-2 text-red-500 hover:text-red-700"
                          title="Remove"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {participants.length === 0 && !participantsLoading && (
              <div className="text-center py-12 text-gray-500">
                No participants yet. Click "Add Participant" to invite users.
              </div>
            )}

            {/* Presence indicators */}
            {presence.length > 0 && (
              <div className="card p-4">
                <h3 className="font-medium mb-3">Live Presence</h3>
                <div className="flex flex-wrap gap-3">
                  {presence.map(p => (
                    <div key={p.userId} className="flex items-center gap-2 px-3 py-1 bg-gray-50 rounded">
                      <span 
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: p.status === 'online' ? '#10b981' : p.status === 'away' ? '#f59e0b' : p.status === 'busy' ? '#ef4444' : '#9ca3af' }}
                      ></span>
                      <span className="text-sm">{p.userName || p.userId}</span>
                      {p.customStatus && (
                        <span className="text-xs text-gray-500 ml-1">{p.customStatus}</span>
                      )}
                      {p.activeTool && (
                        <span className="text-xs text-blue-500 ml-1">({p.activeTool})</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case 'comments':
        if (!selectedSession) {
          return (
            <div className="text-center py-12 text-gray-500">
              Select a session to view comments
            </div>
          );
        }

        const renderComments = (commentsToRender: Comment[], depth: number = 0) => (
          <div className={depth > 0 ? 'ml-8 mt-2 border-l-2 border-gray-200 pl-4' : ''}>
            {commentsToRender.map(comment => (
              <div key={comment.id} className="card p-4 mb-3 relative">
                <div className="flex items-start gap-3">
                  <div 
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white font-medium flex-shrink-0"
                    style={{ backgroundColor: '#888' }}
                  >
                    {comment.userName?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{comment.userName || 'Unknown'}</span>
                      <span className="text-xs text-gray-500">{formatDate(comment.createdAt)}</span>
                      {comment.status === 'resolved' && (
                        <span className="px-2 py-0.5 text-xs rounded-full bg-green-100 text-green-800">Resolved</span>
                      )}
                    </div>
                    <p className="text-gray-700">{comment.content}</p>
                    {comment.anchor && (
                      <div className="text-xs text-gray-500 mt-1">
                        Anchor: {JSON.stringify(comment.anchor)}
                      </div>
                    )}
                    <div className="flex items-center gap-3 mt-2">
                      {Object.entries(comment.reactions).map(([reaction, users]) => (
                        <button
                          key={reaction}
                          onClick={() => handleAddReaction(comment.id, reaction)}
                          className="flex items-center gap-1 px-2 py-1 text-sm bg-gray-100 rounded hover:bg-gray-200"
                        >
                          <span>{reaction}</span>
                          <span className="text-xs text-gray-500">{users.length}</span>
                        </button>
                      ))}
                      {comment.status !== 'resolved' && (
                        <button
                          onClick={() => handleResolveComment(comment.id)}
                          className="text-sm text-green-600 hover:text-green-800"
                        >
                          Resolve
                        </button>
                      )}
                      <button
                        onClick={() => { setShowCommentModal(true); setCommentForm({ content: '', parentId: comment.id }); }}
                        className="text-sm text-blue-600 hover:text-blue-800"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                </div>
                {comment.replies && comment.replies.length > 0 && (
                  <div>{renderComments(comment.replies, depth + 1)}</div>
                )}
              </div>
            ))}
          </div>
        );

        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">Comments - {selectedSession.name}</h2>
              <button
                onClick={() => { setCommentForm({ content: '', parentId: '' }); setShowCommentModal(true); }}
                className="btn-primary"
              >
                Add Comment
              </button>
            </div>

            {commentsLoading ? (
              <div className="flex justify-center py-12">Loading comments...</div>
            ) : (
              <div>
                {renderComments(comments.filter(c => !c.parentId))}
              </div>
            )}

            {comments.length === 0 && !commentsLoading && (
              <div className="text-center py-12 text-gray-500">
                No comments yet. Click "Add Comment" to start a discussion.
              </div>
            )}
          </div>
        );

      case 'invitations':
        if (!selectedSession) {
          return (
            <div className="text-center py-12 text-gray-500">
              Select a session to manage invitations
            </div>
          );
        }

        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">Invitations - {selectedSession.name}</h2>
              <button
                onClick={() => { resetInvitationForm(); setShowInvitationModal(true); }}
                className="btn-primary"
              >
                Invite User
              </button>
            </div>

            {invitationsLoading ? (
              <div className="flex justify-center py-12">Loading invitations...</div>
            ) : (
              <div className="space-y-3">
                {invitations.map(invitation => (
                  <div key={invitation.id} className="card p-4 flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <div className="font-medium">{invitation.name || invitation.email}</div>
                        <span className="text-sm text-gray-500">{invitation.email}</span>
                        <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(invitation.status)}`}>
                          {invitation.status}
                        </span>
                        <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800 capitalize">
                          {invitation.role}
                        </span>
                      </div>
                      <div className="text-sm text-gray-500 mt-1">
                        Invited by {invitation.invitedByName || invitation.invitedBy} · Expires {formatDate(invitation.expiresAt)}
                      </div>
                    </div>
                    {invitation.status === 'pending' && (
                      <button
                        onClick={() => { /* Resend logic */ }}
                        className="btn-secondary text-sm"
                      >
                        Resend
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {invitations.length === 0 && !invitationsLoading && (
              <div className="text-center py-12 text-gray-500">
                No invitations sent yet. Click "Invite User" to send invitations.
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Realtime Collaboration Engine</h1>
        <div className="flex items-center gap-3">
          <span className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}></span>
          <span className="text-sm">{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>

      <div className="border-b">
        <nav className="flex gap-4" aria-label="Tabs">
          {[
            { id: 'sessions', label: 'Sessions' },
            { id: 'participants', label: 'Participants' },
            { id: 'comments', label: 'Comments' },
            { id: 'invitations', label: 'Invitations' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
              disabled={!selectedSession && tab.id !== 'sessions'}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {renderTabContent()}

      {/* Session Modal */}
      {showSessionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">{editingSession ? 'Edit Session' : 'Create Session'}</h2>
              <button onClick={() => { setShowSessionModal(false); setEditingSession(null); resetSessionForm(); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSessionSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={sessionForm.name}
                  onChange={e => setSessionForm({...sessionForm, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  value={sessionForm.description}
                  onChange={e => setSessionForm({...sessionForm, description: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Type *</label>
                <select
                  value={sessionForm.type}
                  onChange={e => setSessionForm({...sessionForm, type: e.target.value as typeof SESSION_TYPES[number]})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  {SESSION_TYPES.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Resource ID (optional)</label>
                <input
                  type="text"
                  value={sessionForm.resourceId}
                  onChange={e => setSessionForm({...sessionForm, resourceId: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Resource Type (optional)</label>
                <input
                  type="text"
                  value={sessionForm.resourceType}
                  onChange={e => setSessionForm({...sessionForm, resourceType: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Initial Content (JSON)</label>
                <textarea
                  value={sessionForm.initialContent}
                  onChange={e => setSessionForm({...sessionForm, initialContent: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
                  rows={4}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Conflict Resolution</label>
                <select
                  value={sessionForm.conflictResolution}
                  onChange={e => setSessionForm({...sessionForm, conflictResolution: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="operational_transform">Operational Transform</option>
                  <option value="crdt">CRDT</option>
                  <option value="last_write_wins">Last Write Wins</option>
                  <option value="server_authority">Server Authority</option>
                </select>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Max Participants</label>
                  <input
                    type="number"
                    value={sessionForm.settings.maxParticipants}
                    onChange={e => setSessionForm({...sessionForm, settings: {...sessionForm.settings, maxParticipants: parseInt(e.target.value)}})}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Auto Save Interval (ms)</label>
                  <input
                    type="number"
                    value={sessionForm.settings.autoSaveIntervalMs}
                    onChange={e => setSessionForm({...sessionForm, settings: {...sessionForm.settings, autoSaveIntervalMs: parseInt(e.target.value)}})}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="flex gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sessionForm.settings.enableCursors}
                    onChange={e => setSessionForm({...sessionForm, settings: {...sessionForm.settings, enableCursors: e.target.checked}})}
                    className="rounded"
                  />
                  Enable Cursors
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sessionForm.settings.enableComments}
                    onChange={e => setSessionForm({...sessionForm, settings: {...sessionForm.settings, enableComments: e.target.checked}})}
                    className="rounded"
                  />
                  Enable Comments
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sessionForm.settings.readOnly}
                    onChange={e => setSessionForm({...sessionForm, settings: {...sessionForm.settings, readOnly: e.target.checked}})}
                    className="rounded"
                  />
                  Read Only
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowSessionModal(false); setEditingSession(null); resetSessionForm(); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingSession ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Participant Modal */}
      {showAddParticipantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">Add Participant</h2>
              <button onClick={() => { setShowAddParticipantModal(false); resetAddParticipantForm(); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAddParticipant} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">User ID (optional for anonymous)</label>
                <input
                  type="text"
                  value={addParticipantForm.userId}
                  onChange={e => setAddParticipantForm({...addParticipantForm, userId: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={addParticipantForm.name}
                  onChange={e => setAddParticipantForm({...addParticipantForm, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Role</label>
                <select
                  value={addParticipantForm.role}
                  onChange={e => setAddParticipantForm({...addParticipantForm, role: e.target.value as typeof PARTICIPANT_ROLES[number]})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {PARTICIPANT_ROLES.map(role => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Color (hex)</label>
                <input
                  type="color"
                  value={addParticipantForm.color || '#888888'}
                  onChange={e => setAddParticipantForm({...addParticipantForm, color: e.target.value})}
                  className="w-full h-10 border rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Avatar URL</label>
                <input
                  type="text"
                  value={addParticipantForm.avatarUrl}
                  onChange={e => setAddParticipantForm({...addParticipantForm, avatarUrl: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowAddParticipantModal(false); resetAddParticipantForm(); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Comment Modal */}
      {showCommentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">Add Comment</h2>
              <button onClick={() => { setShowCommentModal(false); setCommentForm({ content: '', parentId: '' }); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAddComment} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Content *</label>
                <textarea
                  value={commentForm.content}
                  onChange={e => setCommentForm({...commentForm, content: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={4}
                  required
                />
              </div>
              {commentForm.parentId && (
                <input
                  type="hidden"
                  value={commentForm.parentId}
                  onChange={e => setCommentForm({...commentForm, parentId: e.target.value})}
                />
              )}
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowCommentModal(false); setCommentForm({ content: '', parentId: '' }); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Add Comment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invitation Modal */}
      {showInvitationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">Invite User</h2>
              <button onClick={() => { setShowInvitationModal(false); resetInvitationForm(); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleCreateInvitation} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Email *</label>
                <input
                  type="email"
                  value={invitationForm.email}
                  onChange={e => setInvitationForm({...invitationForm, email: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Name (optional)</label>
                <input
                  type="text"
                  value={invitationForm.name}
                  onChange={e => setInvitationForm({...invitationForm, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Role</label>
                <select
                  value={invitationForm.role}
                  onChange={e => setInvitationForm({...invitationForm, role: e.target.value as typeof PARTICIPANT_ROLES[number]})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {PARTICIPANT_ROLES.map(role => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Expires In (hours)</label>
                <input
                  type="number"
                  value={invitationForm.expiresInHours}
                  onChange={e => setInvitationForm({...invitationForm, expiresInHours: parseInt(e.target.value)})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  min={1}
                  max={168}
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowInvitationModal(false); resetInvitationForm(); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}