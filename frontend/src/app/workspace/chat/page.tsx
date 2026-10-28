'use client';

import React, { useEffect, useState, useRef, useMemo } from 'react';
import { 
  MessageSquare, 
  Send, 
  Users, 
  Search, 
  Paperclip, 
  ChevronDown, 
  ChevronRight, 
  Hash, 
  MessageCircle, 
  Building2, 
  ShieldCheck, 
  MoreVertical, 
  Plus,
  Info,
  Lock,
  Unlock,
  X,
  ArrowLeft,
  KeyRound,
  Copy,
  RotateCcw,
  Check,
} from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { getRealtimeSocket } from '@/lib/realtime';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { formatTime, formatDate, getAvatarGradient } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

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

export default function ChatPage() {
  const { user } = useAuthStore();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const messagesRef = useRef<any[]>([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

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

  // E2EE States
  const [e2eePassphrase, setE2eePassphrase] = useState('');

  // ECDH Keypair & Fingerprint States
  const [myPrivateKey, setMyPrivateKey] = useState<CryptoKey | null>(null);
  const [myPublicKey, setMyPublicKey] = useState<CryptoKey | null>(null);
  const [myPublicKeyHex, setMyPublicKeyHex] = useState<string>('');
  const [partnerPublicKeyHex, setPartnerPublicKeyHex] = useState<string | null>(null);
  const [ecdhDerivedKey, setEcdhDerivedKey] = useState<CryptoKey | null>(null);
  const [myFingerprint, setMyFingerprint] = useState<string>('');
  const [partnerFingerprint, setPartnerFingerprint] = useState<string>('');

  // SCM E2EE Backup Recovery Key input
  const [backupKeyInput, setBackupKeyInput] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  // Redesigned messenger UI state
  const [listTab, setListTab] = useState<'chats' | 'contacts'>('chats');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [atBottom, setAtBottom] = useState(true);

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

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  // --- CRYPTO API HELPERS FOR CLIENT-SIDE E2EE ---

  // Convert Hex string to Uint8Array
  const hexToBytes = (hex: string): Uint8Array => {
    const cleanHex = hex.trim();
    if (!cleanHex) return new Uint8Array(0);
    const matches = cleanHex.match(/.{1,2}/g);
    if (!matches) return new Uint8Array(0);
    return new Uint8Array(matches.map(byte => parseInt(byte, 16)));
  };

  // Convert Uint8Array to Hex string
  const bytesToHex = (bytes: Uint8Array): string => {
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  };

  // Derive a CryptoKey (AES-GCM 256-bit) from the passphrase and conversation ID
  const getCryptoKey = async (passphrase: string, conversationId: string): Promise<CryptoKey> => {
    const encoder = new TextEncoder();
    const rawKey = encoder.encode(passphrase + conversationId);
    
    // Hash the combination using SHA-256 to get a consistent 256-bit raw key
    const keyHash = await window.crypto.subtle.digest('SHA-256', rawKey as any);
    
    return window.crypto.subtle.importKey(
      'raw',
      keyHash,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  };

  // Export public key SPKI as hex
  const exportPublicKeyHex = async (key: CryptoKey): Promise<string> => {
    const exported = await window.crypto.subtle.exportKey('spki', key);
    return bytesToHex(new Uint8Array(exported));
  };

  // Import public key SPKI from hex
  const importPublicKeyHex = async (hex: string): Promise<CryptoKey> => {
    const bytes = hexToBytes(hex);
    return window.crypto.subtle.importKey(
      'spki',
      bytes as any,
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      []
    );
  };

  // Import private key PKCS8 from hex (legacy key support)
  const importPrivateKeyHex = async (hex: string): Promise<CryptoKey> => {
    const bytes = hexToBytes(hex);
    return window.crypto.subtle.importKey(
      'pkcs8',
      bytes as any,
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey', 'deriveBits']
    );
  };

  // Get safety fingerprint of a public key hex
  const getFingerprint = async (pubKeyHex: string): Promise<string> => {
    try {
      const bytes = hexToBytes(pubKeyHex);
      const hash = await window.crypto.subtle.digest('SHA-256', bytes as any);
      const hashArray = Array.from(new Uint8Array(hash));
      const hex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      const chunks = hex.match(/.{1,4}/g);
      return chunks ? chunks.slice(0, 6).join('-') : hex.slice(0, 24);
    } catch {
      return 'UNKNOWN-FINGERPRINT';
    }
  };

  // Derive ECDH key for a generic conversation and partner
  const getEcdhKeyForConversation = async (conversationId: string, partnerId: string): Promise<CryptoKey | null> => {
    if (!myPrivateKey) return null;
    try {
      const cachedPubHex = localStorage.getItem(`indnet_e2ee_pubkey_${partnerId}`);
      if (!cachedPubHex) return null;
      
      const partnerPubKey = await importPublicKeyHex(cachedPubHex);
      return await window.crypto.subtle.deriveKey(
        { name: 'ECDH', public: partnerPubKey },
        myPrivateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    } catch {
      return null;
    }
  };

  // Encrypt plaintext locally using AES-GCM and a prefix
  const encryptText = async (text: string, key: CryptoKey, prefix: string): Promise<string> => {
    const encoder = new TextEncoder();
    const rawPlaintext = encoder.encode(text);
    
    // Generate a random 12-byte IV for AES-GCM
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    
    const ciphertextBuffer = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv as any
      },
      key,
      rawPlaintext as any
    );
    
    // Convert IV and Ciphertext buffer to hex strings
    const ivHex = bytesToHex(iv);
    const ciphertextHex = bytesToHex(new Uint8Array(ciphertextBuffer));
    
    return `${prefix} iv:${ivHex} cipher:${ciphertextHex}`;
  };

  // Decrypt ciphertext locally using AES-GCM with ecdh/passphrase support
  const decryptText = async (encryptedText: string, ecdhKey: CryptoKey | null, passphraseKey: CryptoKey): Promise<string> => {
    const isEcdh = encryptedText.startsWith('[E2EE-AES-GCM-ECDH]');
    const isPassphrase = encryptedText.startsWith('[E2EE-AES-GCM-PBKDF2]') || encryptedText.startsWith('[E2EE-AES-GCM]');
    
    if (!isEcdh && !isPassphrase) return encryptedText;
    
    try {
      const match = encryptedText.match(/iv:([0-9a-f]+) cipher:([0-9a-f]+)/);
      if (!match) return '[🔒 Decryption failed: invalid format]';
      
      const ivHex = match[1];
      const cipherHex = match[2];
      
      const iv = hexToBytes(ivHex);
      const ciphertext = hexToBytes(cipherHex);
      
      let keyToUse = passphraseKey;
      if (isEcdh) {
        if (!ecdhKey) {
          return '[🔒 Decryption failed: ECDH key handshake pending]';
        }
        keyToUse = ecdhKey;
      }
      
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: iv as any
        },
        keyToUse,
        ciphertext as any
      );
      
      const decoder = new TextDecoder();
      return decoder.decode(decryptedBuffer);
    } catch {
      return '[🔒 Decryption failed: key mismatch]';
    }
  };

  // Decrypt a list of messages in bulk
  const decryptMessagesList = async (msgList: any[], conversationId: string, currentEcdhKey: CryptoKey | null) => {
    try {
      const passKey = await getCryptoKey(e2eePassphrase, conversationId);
      const decrypted = await Promise.all(msgList.map(async (msg) => {
        if (msg.content && (msg.content.startsWith('[E2EE-AES-GCM-ECDH]') || msg.content.startsWith('[E2EE-AES-GCM-PBKDF2]') || msg.content.startsWith('[E2EE-AES-GCM]'))) {
          const decryptedContent = await decryptText(msg.content, currentEcdhKey, passKey);
          return { ...msg, content: decryptedContent };
        }
        return msg;
      }));
      return decrypted;
    } catch {
      return msgList;
    }
  };

  // Initialize passphrase and ECDH keys from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedPassphrase = localStorage.getItem('indnet_scm_e2ee_passphrase');
      if (savedPassphrase) {
        setE2eePassphrase(savedPassphrase);
      } else {
        const generated = Array.from(window.crypto.getRandomValues(new Uint8Array(16)))
          .map(b => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem('indnet_scm_e2ee_passphrase', generated);
        setE2eePassphrase(generated);
      }
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    
    const initKeys = async () => {
      try {
        let pubHex = localStorage.getItem(`indnet_e2ee_pubkey_self_${user.id}`);
        let privStored = localStorage.getItem(`indnet_e2ee_privkey_self_${user.id}`);
        
        let myPrivKey: CryptoKey;
        let myPubKey: CryptoKey;
        
        if (pubHex && privStored) {
          try {
            // Check if it's base64 JWK or legacy Hex PKCS8
            if (privStored.startsWith('{') || !/^[0-9a-fA-F]+$/.test(privStored)) {
              let jwkObj;
              if (privStored.startsWith('{')) {
                jwkObj = JSON.parse(privStored);
              } else {
                jwkObj = JSON.parse(atob(privStored));
              }
              myPrivKey = await window.crypto.subtle.importKey(
                'jwk',
                jwkObj,
                { name: 'ECDH', namedCurve: 'P-256' },
                true,
                ['deriveKey', 'deriveBits']
              );
              myPubKey = await importPublicKeyHex(pubHex);
            } else {
              // Legacy Hex PKCS8 format
              myPrivKey = await importPrivateKeyHex(privStored);
              myPubKey = await importPublicKeyHex(pubHex);
            }
          } catch (e) {
            logger.error('Failed to load existing keys, regenerating', e);
            const keyPair = await window.crypto.subtle.generateKey(
              { name: 'ECDH', namedCurve: 'P-256' },
              true,
              ['deriveKey', 'deriveBits']
            );
            myPrivKey = keyPair.privateKey;
            myPubKey = keyPair.publicKey;
            pubHex = await exportPublicKeyHex(myPubKey);
            const privJwk = await window.crypto.subtle.exportKey('jwk', myPrivKey);
            privStored = btoa(JSON.stringify(privJwk));
            localStorage.setItem(`indnet_e2ee_pubkey_self_${user.id}`, pubHex);
            localStorage.setItem(`indnet_e2ee_privkey_self_${user.id}`, privStored);
          }
        } else {
          // Generate new ECDH P-256 keypair
          const keyPair = await window.crypto.subtle.generateKey(
            { name: 'ECDH', namedCurve: 'P-256' },
            true,
            ['deriveKey', 'deriveBits']
          );
          myPrivKey = keyPair.privateKey;
          myPubKey = keyPair.publicKey;
          pubHex = await exportPublicKeyHex(myPubKey);
          const privJwk = await window.crypto.subtle.exportKey('jwk', myPrivKey);
          privStored = btoa(JSON.stringify(privJwk));
          localStorage.setItem(`indnet_e2ee_pubkey_self_${user.id}`, pubHex);
          localStorage.setItem(`indnet_e2ee_privkey_self_${user.id}`, privStored);
        }
        
        setMyPrivateKey(myPrivKey);
        setMyPublicKey(myPubKey);
        setMyPublicKeyHex(pubHex);
      } catch (err) {
        logger.error('Failed to initialize ECDH keys', err);
        toast.error('ECDH key generation failed. Falling back to passphrase encryption.');
      }
    };
    
    initKeys();
  }, [user]);

  // Compute fingerprints
  useEffect(() => {
    if (myPublicKeyHex) {
      getFingerprint(myPublicKeyHex).then(setMyFingerprint);
    } else {
      setMyFingerprint('');
    }
  }, [myPublicKeyHex]);

  useEffect(() => {
    if (partnerPublicKeyHex) {
      getFingerprint(partnerPublicKeyHex).then(setPartnerFingerprint);
    } else {
      setPartnerFingerprint('');
    }
  }, [partnerPublicKeyHex]);

  // Derive active chat's ECDH key reactively
  useEffect(() => {
    const deriveSharedKey = async () => {
      if (!myPrivateKey || !partnerPublicKeyHex) {
        setEcdhDerivedKey(null);
        return;
      }
      try {
        const partnerPubKey = await importPublicKeyHex(partnerPublicKeyHex);
        const derived = await window.crypto.subtle.deriveKey(
          { name: 'ECDH', public: partnerPubKey },
          myPrivateKey,
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt']
        );
        setEcdhDerivedKey(derived);
      } catch (err) {
        logger.error('Failed to derive ECDH shared key', err);
        setEcdhDerivedKey(null);
      }
    };
    deriveSharedKey();
  }, [myPrivateKey, partnerPublicKeyHex]);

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
    try {
      // 1. Get participant list
      const participantsList = await apiGet<any[]>('/private/chat/conversations');
      const formattedConvs: any[] = [];

      // 2. The API returns sidebar details, latest message and safe participant
      // profiles in batches, avoiding one network round trip per conversation.
      for (const p of participantsList) {
        if (p.conversation) {
          try {
            const fullConv = p.conversation;
            
            // Decrypt the last message preview for the sidebar
            if (fullConv.last_message?.content) {
              const content = fullConv.last_message.content;
              // Key-exchange control messages are not conversation content;
              // never leak the raw advertisement into the thread preview.
              if (content.startsWith('[E2EE-ECDH-PUBKEY]')) {
                fullConv.last_message.content = 'Secure channel established';
              }
              const isEcdh = content.startsWith('[E2EE-AES-GCM-ECDH]');
              const isPassphrase = content.startsWith('[E2EE-AES-GCM-PBKDF2]') || content.startsWith('[E2EE-AES-GCM]');
              
              if (isEcdh) {
                const otherPart = fullConv.participants?.find((part: any) => part.user_id !== user?.id);
                if (otherPart?.user_id) {
                  const ecdhKey = await getEcdhKeyForConversation(fullConv.id, otherPart.user_id);
                  const passKey = await getCryptoKey(e2eePassphrase, fullConv.id);
                  fullConv.last_message.content = await decryptText(content, ecdhKey, passKey);
                } else {
                  fullConv.last_message.content = '[🔒 Secure message]';
                }
              } else if (isPassphrase) {
                const passKey = await getCryptoKey(e2eePassphrase, fullConv.id);
                fullConv.last_message.content = await decryptText(content, null, passKey);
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
      setUnreadCount(unreadData?.total ?? unreadData?.unread_count ?? 0);

    } catch (err) {
      logger.error('Failed to load SCM conversations', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const loadConversationsSilent = () => loadConversations(true);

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
    loadConversations();
    fetchSourcingContacts();
  }, [e2eePassphrase, myPrivateKey]); // Reload previews if key or passphrase changes

  // Fetch and decrypt messages when conversation selection changes
  useEffect(() => {
    if (selected) {
      // 1. Identify partner user ID
      const otherParticipant = selected.participants?.find((p: any) => p.user_id !== user?.id);
      const partnerId = otherParticipant?.user_id;
      
      // 2. Load cached partner public key if it exists
      if (partnerId) {
        const cachedPubHex = localStorage.getItem(`indnet_e2ee_pubkey_${partnerId}`);
        setPartnerPublicKeyHex(cachedPubHex);
      } else {
        setPartnerPublicKeyHex(null);
      }

      // 3. Fetch messages
      apiGet<any[]>(`/private/chat/conversations/${selected.id}/messages`)
        .then(async (data) => {
          const rawMessages = Array.isArray(data) ? data.reverse() : [];
          
          // 4. Scan messages for key advertisements
          let foundPartnerPubHex = null;
          let foundSelfPub = false;
          
          rawMessages.forEach(msg => {
            if (msg.content && msg.content.startsWith('[E2EE-ECDH-PUBKEY]')) {
              const match = msg.content.match(/key:([0-9a-f]+)/);
              if (match) {
                if (msg.sender_id === partnerId) {
                  foundPartnerPubHex = match[1];
                } else if (msg.sender_id === user?.id) {
                  foundSelfPub = true;
                }
              }
            }
          });

          // 5. Update partner public key and cache if found
          let currentEcdhKey: CryptoKey | null = null;
          if (foundPartnerPubHex) {
            localStorage.setItem(`indnet_e2ee_pubkey_${partnerId}`, foundPartnerPubHex);
            setPartnerPublicKeyHex(foundPartnerPubHex);
            
            if (myPrivateKey) {
              try {
                const partnerPubKey = await importPublicKeyHex(foundPartnerPubHex);
                currentEcdhKey = await window.crypto.subtle.deriveKey(
                  { name: 'ECDH', public: partnerPubKey },
                  myPrivateKey,
                  { name: 'AES-GCM', length: 256 },
                  false,
                  ['encrypt', 'decrypt']
                );
              } catch (err) {
                logger.error(err);
              }
            }
          } else {
            const cachedPubHex = partnerId ? localStorage.getItem(`indnet_e2ee_pubkey_${partnerId}`) : null;
            if (cachedPubHex && myPrivateKey) {
              try {
                const partnerPubKey = await importPublicKeyHex(cachedPubHex);
                currentEcdhKey = await window.crypto.subtle.deriveKey(
                  { name: 'ECDH', public: partnerPubKey },
                  myPrivateKey,
                  { name: 'AES-GCM', length: 256 },
                  false,
                  ['encrypt', 'decrypt']
                );
              } catch (err) {
                logger.error(err);
              }
            }
          }

          // 6. Decrypt messages
          const decrypted = await decryptMessagesList(rawMessages, selected.id, currentEcdhKey);
          setMessages(decrypted);
          
          // 7. Auto-advertise our own public key once per conversation. The
          // localStorage guard is now read (it used to be written only), so a
          // history reload no longer posts a duplicate advert each time.
          let advertisedConvs: string[] = [];
          try {
            advertisedConvs = JSON.parse(
              localStorage.getItem(`indnet_e2ee_advertised_convs_${user?.id}`) || '[]',
            );
          } catch {
            advertisedConvs = [];
          }
          if (
            !foundSelfPub &&
            myPublicKeyHex &&
            !advertisedConvs.includes(selected.id)
          ) {
            apiPost(`/private/chat/conversations/${selected.id}/messages`, {
              content: `[E2EE-ECDH-PUBKEY] key:${myPublicKeyHex}`,
              message_type: 'text'
            }).then(() => {
              if (!advertisedConvs.includes(selected.id)) {
                advertisedConvs.push(selected.id);
                localStorage.setItem(`indnet_e2ee_advertised_convs_${user?.id}`, JSON.stringify(advertisedConvs));
              }
            }).catch(e => logger.error('Failed to post public key advertisement', e));
          }

          // 8. Mark conversation messages as read
          apiPost(`/private/chat/conversations/${selected.id}/messages/read`)
            .then(() => {
              apiGet<any>('/private/chat/unread').then(d => setUnreadCount(d?.total ?? d?.unread_count ?? 0));
            })
            .catch(() => {});
        })
        .catch(() => {
          toast.error('Failed to load message history');
        });
    } else {
      setMessages([]);
      setPartnerPublicKeyHex(null);
    }
  }, [selected, e2eePassphrase, myPrivateKey, myPublicKeyHex]);

  // A freshly opened thread always starts at the latest message.
  useEffect(() => {
    setAtBottom(true);
  }, [selected?.id]);

  // Scroll to bottom when messages load/change, unless the reader scrolled up.
  useEffect(() => {
    if (!atBottom) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, atBottom]);

  // Pull down only messages the UI has not seen yet (skips re-decrypting
  // known ones). Shared by the fallback poll and realtime push triggers.
  const refreshNewMessages = React.useCallback(async () => {
    if (!selected) return;

    {
      const otherParticipant = selected.participants?.find((p: any) => p.user_id !== user?.id);
      const partnerId = otherParticipant?.user_id;
      const knownMessageIds = new Set(messagesRef.current.map((m: any) => m.id));

      apiGet<any[]>(`/private/chat/conversations/${selected.id}/messages?limit=50`)
        .then(async (data) => {
          const loadedMsg = Array.isArray(data) ? data.reverse() : [];
          const newMessages = loadedMsg.filter((m: any) => !knownMessageIds.has(m.id));
          if (newMessages.length === 0) return;

          // Scan for partner public key
          let foundPartnerPubHex = null;
          newMessages.forEach(msg => {
            if (msg.content && msg.content.startsWith('[E2EE-ECDH-PUBKEY]') && msg.sender_id === partnerId) {
              const match = msg.content.match(/key:([0-9a-f]+)/);
              if (match) {
                foundPartnerPubHex = match[1];
              }
            }
          });

          let currentEcdhKey = ecdhDerivedKey;
          if (foundPartnerPubHex && foundPartnerPubHex !== partnerPublicKeyHex) {
            localStorage.setItem(`indnet_e2ee_pubkey_${partnerId}`, foundPartnerPubHex);
            setPartnerPublicKeyHex(foundPartnerPubHex);
            if (myPrivateKey) {
              const partnerPubKey = await importPublicKeyHex(foundPartnerPubHex);
              currentEcdhKey = await window.crypto.subtle.deriveKey(
                { name: 'ECDH', public: partnerPubKey },
                myPrivateKey,
                { name: 'AES-GCM', length: 256 },
                false,
                ['encrypt', 'decrypt']
              );
            }
          }

          const decrypted = await decryptMessagesList(newMessages, selected.id, currentEcdhKey);
          setMessages(prev => [...prev, ...decrypted]);
        })
        .catch(() => {});
    }
  }, [selected, user?.id, myPrivateKey, ecdhDerivedKey, partnerPublicKeyHex]);

  // Fallback poll. Realtime pushes now trigger the same refresh within
  // milliseconds, so the safety-net interval can relax from 5s to 15s.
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
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('user:online', onUserOnline);
    socket.on('user:offline', onUserOffline);

    return () => {
      socket.off('connect', join);
      socket.off('message:new', onMessageNew);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('user:online', onUserOnline);
      socket.off('user:offline', onUserOffline);
      window.clearTimeout(typingResetTimerRef.current);
      socket.emit('conversation:leave', { conversation_id: selected.id });
      setPartnerTyping(false);
      setPartnerOnline(false);
    };
  }, [selected, user?.id, refreshNewMessages]);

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
        toast.success('Started DM session!');
        await loadConversations();
        setSelected(await hydrateDmConversation(dmConv, contactUserId));
      }
    } catch {
      toast.error('Failed to start chat session with partner');
    }
  };

  /**
   * `POST /chat/dm/:userId` returns the bare conversation row without
   * participants. Selecting it left the E2EE handshake without a partner id,
   * so messages were encrypted with an unsendable PBKDF2 fallback. Load the
   * conversation detail (which includes participants) and merge the target
   * user as a safety net.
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
          toast.success('Secure E2EE DM Session established');
        }
      }
      
      // Clean query parameters from address bar silently
      if (typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch (err) {
      logger.error('Failed to resolve E2EE DM session from params', err);
      toast.error('Failed to start secure chat session');
      // Clean query parameters from address bar silently
      if (typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  }

  // Hook to listen to query string parameters for automated DM resolution
  useEffect(() => {
    if (typeof window !== 'undefined' && user?.id && myPrivateKey) {
      const params = new URLSearchParams(window.location.search);
      const userId = params.get('user');
      const orgId = params.get('org');
      if (userId || orgId) {
        resolveChatFromParams(userId, orgId);
      }
    }
  }, [user, myPrivateKey]);

  // Send encrypted message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim() || !selected) return;

    const content = messageText.trim();
    setMessageText(''); // Clear input box instantly

    try {
      let encryptedContent: string;
      if (ecdhDerivedKey) {
        encryptedContent = await encryptText(content, ecdhDerivedKey, '[E2EE-AES-GCM-ECDH]');
      } else {
        const key = await getCryptoKey(e2eePassphrase, selected.id);
        encryptedContent = await encryptText(content, key, '[E2EE-AES-GCM-PBKDF2]');
      }

      // Transmit ciphertext
      const newMsg = await apiPost<any>(`/private/chat/conversations/${selected.id}/messages`, {
        content: encryptedContent,
        message_type: 'text'
      });
      
      const decryptedMsg = { ...newMsg, content };
      setMessages(prev => [...prev, decryptedMsg]);

      // Stop the peer's typing indicator: the answer has arrived.
      getRealtimeSocket()?.emit('typing:stop', { conversation_id: selected.id });
      window.clearTimeout(typingStopTimerRef.current);
      lastTypingSentRef.current = 0;

      loadConversationsSilent();
    } catch {
      // Restore the draft so a failed send never loses the user's message.
      setMessageText(content);
      toast.error('Failed to send SCM message');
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
  }, [conversations, searchQuery, userCache, user]);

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
    if (conv.name) return conv.name;
    if (conv.subject) return conv.subject;

    if (conv.type === 'direct' && conv.participants) {
      const otherParticipant = conv.participants.find((p: any) => p.user_id !== user?.id);
      if (otherParticipant) {
        return getUserFullName(otherParticipant.user_id);
      }
    }

    return `Direct Chat (${conv.id?.slice(0, 8)})`;
  };

  // Date Divider group computation
  const messageGroups = useMemo(() => {
    const groups: { [key: string]: any[] } = {};
    messages.forEach(msg => {
      // Filter out public key exchange advertisements from the chat interface
      if (msg.content && msg.content.startsWith('[E2EE-ECDH-PUBKEY]')) {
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

  // Export private key backup
  const handleExportPrivateKey = async () => {
    if (!myPrivateKey) {
      toast.error('No private key available to export.');
      return;
    }
    try {
      const jwk = await window.crypto.subtle.exportKey('jwk', myPrivateKey);
      const b64 = btoa(JSON.stringify(jwk));
      await navigator.clipboard.writeText(b64);
      toast.success('Your E2EE Private Recovery Key has been copied to the clipboard! Store it securely.');
    } catch (err) {
      logger.error(err);
      toast.error('Failed to export private key.');
    }
  };

  // Import private key backup
  const handleImportPrivateKey = async () => {
    if (!backupKeyInput.trim()) {
      toast.error('Please enter a recovery key.');
      return;
    }
    try {
      const decoded = atob(backupKeyInput.trim());
      const jwkPriv = JSON.parse(decoded);
      
      const privKey = await window.crypto.subtle.importKey(
        'jwk',
        jwkPriv,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey', 'deriveBits']
      );
      
      const jwkPub = { ...jwkPriv };
      delete jwkPub.d;
      const pubKey = await window.crypto.subtle.importKey(
        'jwk',
        jwkPub,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        []
      );
      
      const pubHex = await exportPublicKeyHex(pubKey);
      
      localStorage.setItem(`indnet_e2ee_pubkey_self_${user?.id}`, pubHex);
      localStorage.setItem(`indnet_e2ee_privkey_self_${user?.id}`, backupKeyInput.trim());
      
      // Clear advertised list to re-advertise imported key
      localStorage.removeItem(`indnet_e2ee_advertised_convs_${user?.id}`);
      
      setMyPrivateKey(privKey);
      setMyPublicKey(pubKey);
      setMyPublicKeyHex(pubHex);
      
      setBackupKeyInput('');
      toast.success('Successfully imported and restored E2EE security keys!');
    } catch (err) {
      logger.error(err);
      toast.error('Invalid recovery key format. Please make sure the key is correct.');
    }
  };

  // Reset Identity Key
  const handleResetIdentityKey = async () => {
    if (!window.confirm('Are you sure you want to reset your identity key? This will generate a new key pair. You will not be able to read previous ECDH messages in this browser unless you have backed up your current private key.')) {
      return;
    }
    try {
      const keyPair = await window.crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey', 'deriveBits']
      );
      const pubHex = await exportPublicKeyHex(keyPair.publicKey);
      const privJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
      const privB64 = btoa(JSON.stringify(privJwk));
      
      localStorage.setItem(`indnet_e2ee_pubkey_self_${user?.id}`, pubHex);
      localStorage.setItem(`indnet_e2ee_privkey_self_${user?.id}`, privB64);
      
      localStorage.removeItem(`indnet_e2ee_advertised_convs_${user?.id}`);
      
      setMyPrivateKey(keyPair.privateKey);
      setMyPublicKey(keyPair.publicKey);
      setMyPublicKeyHex(pubHex);
      
      toast.success('Generated new security keys! Re-advertising to conversations.');
    } catch (err) {
      logger.error(err);
      toast.error('Failed to reset identity key.');
    }
  };

  return (
    <div className="relative flex [font-family:var(--font-inter),ui-sans-serif,system-ui,sans-serif] [&_svg]:[stroke-width:1.75] h-[calc(100%+0.75rem)] lg:h-[calc(100%+2.5rem)] -mx-3 -mb-3 lg:-mt-6 lg:-mx-4 lg:-mb-4 overflow-hidden bg-[#f3f6fb]">
      <Toaster position="top-right" />

      {/* ================= CONVERSATION LIST ================= */}
      <aside
        className={`${mobileChatOpen && selected ? 'hidden md:flex' : 'flex'} w-full md:w-[340px] shrink-0 flex-col border-r border-slate-200/70 bg-[#f8f9fb]`}
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm shadow-slate-900/10">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate [font-family:var(--font-outfit)] text-[16px] font-medium tracking-tight text-slate-900">
                SCM Messenger
              </h1>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] font-normal text-slate-400">
                <ShieldCheck className="h-3 w-3 text-emerald-500" />
                {user?.organization_name || 'Secure B2B workspace'}
              </p>
            </div>
          </div>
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
              className="h-10 w-full rounded-xl border border-transparent bg-white pl-9 pr-8 text-[12.5px] font-normal text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-slate-300 focus:bg-white focus:ring-4 focus:ring-slate-900/5"
              placeholder={listTab === 'chats' ? 'Search conversations…' : 'Search partners or people…'}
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
                  listTab === key ? 'bg-slate-900/5 text-slate-700' : 'bg-slate-100/80 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {listTab === 'chats' ? (
            loading ? (
              <div className="space-y-1 p-1">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl p-2.5">
                    <Skeleton className="h-10 w-10 rounded-full bg-slate-100" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-1/2 bg-slate-100" />
                      <Skeleton className="h-2.5 w-3/4 bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="mx-auto mt-8 max-w-[220px] text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-slate-600">
                  {searchQuery ? 'No matching conversations' : 'No conversations yet'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  {searchQuery
                    ? 'Try a different name or clear the search.'
                    : 'Open Sourcing contacts and message a partner to start.'}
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
                      className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-all ${
                        isSelected
                          ? 'bg-white shadow-sm ring-1 ring-inset ring-slate-200/80'
                          : 'hover:bg-white/70'
                      }`}
                    >
                      <div
                        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold shadow-sm ${getAvatarGradient(title)}`}
                      >
                        {c.type === 'direct' ? (title[0] || '?').toUpperCase() : <Hash className="h-4 w-4" />}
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
                            <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-slate-900 px-1 text-[9px] font-medium text-white">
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
                <div key={i} className="h-11 w-full rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredPartners.length === 0 ? (
            <div className="mx-auto mt-8 max-w-[230px] text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Building2 className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-slate-600">
                {searchQuery ? 'No matching partners' : 'No connected partners'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Send a connection invite from Connections, then start a secure chat here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredPartners.map((partner) => {
                const isExpanded = !!expandedPartners[partner.id];
                return (
                  <div key={partner.id} className="rounded-xl">
                    <button
                      onClick={() => togglePartnerExpand(partner.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                        isExpanded ? 'bg-slate-50' : 'hover:bg-white/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-slate-700">{partner.name}</p>
                          <p className="truncate text-[11px] font-normal text-slate-400">
                            {partner.type || 'Partner'}
                            {partner.verification_status === 'verified' ? ' · Verified' : ''}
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
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarGradient(empName)}`}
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
            <Lock className="h-3 w-3 text-emerald-500" />
            Messages are end-to-end encrypted in this browser
          </p>
        </div>
      </aside>

      {/* ================= ACTIVE CONVERSATION ================= */}
      <section
        className={`${mobileChatOpen && selected ? 'flex' : 'hidden md:flex'} relative min-w-0 flex-1 flex-col bg-[#f8fafc]`}
      >
        {!selected ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-900 text-white shadow-lg shadow-slate-900/10">
                <MessageSquare className="h-7 w-7" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Your sourcing command centre</h2>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                Pick a thread on the left, or open <span className="font-semibold text-slate-700">Sourcing contacts</span>{' '}
                and hit <span className="font-semibold text-slate-700">+</span> next to a partner&apos;s team member
                to start a secure, real-time conversation.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200">
                  <Lock className="h-3 w-3 text-emerald-500" /> E2EE by default
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200">
                  <Building2 className="h-3 w-3 text-primary-600" /> Partner-only threads
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <header className="flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  className="-ml-1 flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-4.5 w-4.5" />
                </button>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold shadow-sm ${getAvatarGradient(getConversationTitle(selected))}`}
                >
                  {selected.type === 'direct' ? (
                    (getConversationTitle(selected)[0] || '?').toUpperCase()
                  ) : (
                    <Hash className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold leading-tight text-slate-900">
                    {getConversationTitle(selected)}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-normal text-slate-400">
                    {partnerTyping ? (
                      <span className="flex items-center gap-1 font-medium text-slate-600">
                        <span className="flex gap-0.5">
                          <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400" />
                          <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                          <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                        </span>
                        typing…
                      </span>
                    ) : selected.type === 'direct' && partnerOnline ? (
                      <span className="flex items-center gap-1 font-medium text-emerald-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> online now
                      </span>
                    ) : (
                      <span>{selected.type === 'direct' ? 'Direct message' : 'Group thread'}</span>
                    )}
                    {selected.participants && (
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" /> {selected.participants.length} members
                      </span>
                    )}
                    <span className="flex items-center gap-1 font-medium text-emerald-600/90">
                      <Lock className="h-3 w-3" /> Encrypted
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowDetails((value) => !value)}
                  title="Conversation details & encryption"
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                    showDetails ? 'bg-slate-100 text-slate-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  <Info className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  title="Report this conversation"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div
              onScroll={(event) => {
                const element = event.currentTarget;
                const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
                setAtBottom(distance < 80);
              }}
              className="relative flex-1 overflow-y-auto overscroll-contain px-4 py-5 [background-image:radial-gradient(rgba(148,163,184,0.09)_1px,transparent_1px)] [background-size:22px_22px] lg:px-8"
            >
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-medium text-slate-600">No messages yet</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Say hello — your first message starts the secure thread.
                    </p>
                  </div>
                </div>
              ) : (
                Object.keys(messageGroups).map((dateStr) => (
                  <div key={dateStr} className="mb-6 last:mb-0">
                    <div className="mb-5 flex items-center gap-3">
                      <span className="h-px flex-1 bg-slate-200/60" />
                      <span className="rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-medium text-slate-400 ring-1 ring-slate-200/60">{dateStr}</span>
                      <span className="h-px flex-1 bg-slate-200/60" />
                    </div>

                    {messageGroups[dateStr].map((m: any, index: number) => {
                      const isMine = m.sender_id === user?.id;
                      const senderName = getUserFullName(m.sender_id);
                      const isDecrypted = !String(m.content).startsWith('[🔒 Decryption failed');
                      const previous = index > 0 ? messageGroups[dateStr][index - 1] : null;
                      const sameSender = previous && previous.sender_id === m.sender_id;
                      const closeInTime =
                        previous &&
                        Math.abs(
                          new Date(m.created_at).getTime() - new Date(previous.created_at).getTime(),
                        ) < 5 * 60 * 1000;
                      const grouped = !!sameSender && !!closeInTime;

                      return (
                        <div
                          key={m.id}
                          className={`flex w-full items-end gap-2.5 ${isMine ? 'justify-end' : 'justify-start'} ${
                            grouped ? 'mt-1' : 'mt-4 first:mt-0'
                          }`}
                        >
                          {!isMine && (
                            <div className="w-8 shrink-0">
                              {!grouped && (
                                <div
                                  className={`flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-semibold shadow-sm ${getAvatarGradient(senderName)}`}
                                >
                                  {(senderName[0] || 'U').toUpperCase()}
                                </div>
                              )}
                            </div>
                          )}

                          <div className={`flex max-w-[78%] flex-col ${isMine ? 'items-end' : 'items-start'} lg:max-w-[68%]`}>
                            {!isMine && !grouped && (
                              <span className="mb-1 ml-1.5 text-[11px] font-medium text-slate-500">
                                {senderName}
                              </span>
                            )}
                            <div
                              className={`break-words px-4 py-2.5 text-[13.5px] font-normal leading-[1.65] ${
                                isMine
                                  ? 'rounded-2xl rounded-br-lg bg-slate-900 text-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.12)]'
                                  : 'rounded-2xl rounded-bl-lg bg-white text-slate-700 ring-1 ring-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{m.content}</p>
                            </div>
                            <div
                              className={`mt-1 flex items-center gap-1 text-[10px] font-normal ${
                                isMine ? 'mr-1 text-slate-400' : 'ml-1 text-slate-400'
                              }`}
                            >
                              <span
                                title={
                                  isDecrypted
                                    ? 'E2EE AES-GCM decrypted'
                                    : 'Decryption key mismatch'
                                }
                              >
                                {isDecrypted ? (
                                  <Lock className="h-2.5 w-2.5 text-emerald-500" />
                                ) : (
                                  <Unlock className="h-2.5 w-2.5 text-rose-500" />
                                )}
                              </span>
                              <span>{formatTime(m.created_at)}</span>
                              
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}

              {partnerTyping && (
                <div className="mt-2 flex items-end gap-2.5">
                  <div className="w-8 shrink-0" />
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-lg bg-white px-4 py-3 ring-1 ring-slate-200/70">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {!atBottom && messages.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToBottom()}
                className="absolute bottom-24 right-5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-slate-200 transition-transform hover:scale-105"
                aria-label="Scroll to latest message"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            )}

            <form
              onSubmit={handleSendMessage}
              className="shrink-0 border-t border-slate-200/80 bg-white/95 px-3 py-3 backdrop-blur-md lg:px-4"
            >
              <div className="flex items-end gap-2 rounded-[18px] border border-slate-200 bg-white p-1.5 pl-2 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-all focus-within:border-slate-300 focus-within:ring-4 focus-within:ring-slate-900/5">
                <button
                  type="button"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                  onClick={() => toast.info('File attachments are qualified through product inquiries and blueprints')}
                  aria-label="Attachments"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <textarea
                  ref={composerRef}
                  rows={1}
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    notifyTyping();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (messageText.trim()) void handleSendMessage();
                    }
                  }}
                  placeholder={`Message ${getConversationTitle(selected)}…`}
                  className="max-h-[140px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[13.5px] font-normal leading-relaxed text-slate-800 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!messageText.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-1">
                <p className="text-[9.5px] font-medium text-slate-400">
                  Enter to send · Shift + Enter for a new line
                </p>
                <p className="hidden items-center gap-1 text-[10px] font-medium text-emerald-600/90 sm:flex">
                  <ShieldCheck className="h-3 w-3" /> End-to-end encrypted
                </p>
              </div>
            </form>
          </>
        )}
      </section>

      {/* ================= DETAILS / ENCRYPTION PANE ================= */}
      {selected && showDetails && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] xl:hidden"
            onClick={() => setShowDetails(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-[330px] max-w-[90vw] flex-col overflow-y-auto border-l border-slate-200 bg-[#fcfdfe] shadow-2xl xl:static xl:z-auto xl:shadow-none">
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
                className={`flex h-16 w-16 items-center justify-center rounded-full text-xl font-semibold shadow-md ${getAvatarGradient(getConversationTitle(selected))}`}
              >
                {selected.type === 'direct' ? (
                  (getConversationTitle(selected)[0] || '?').toUpperCase()
                ) : (
                  <Hash className="h-6 w-6" />
                )}
              </div>
              <h4 className="mt-3 text-sm font-semibold text-slate-900">{getConversationTitle(selected)}</h4>
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                {selected.type === 'direct' ? 'Direct sourcing conversation' : `${selected.type} thread`}
              </p>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                <Lock className="h-3 w-3" /> E2EE secured
              </span>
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
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarGradient(name)}`}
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
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <p className="text-[11.5px] font-medium text-slate-800">Encryption keys</p>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  Messages are encrypted in this browser with AES-GCM. Compare fingerprints with your
                  partner over a trusted channel to verify the handshake.
                </p>
                <div className="mt-2.5 space-y-1.5">
                  <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200/70">
                    <p className="text-[9.5px] font-medium text-slate-400">Your fingerprint</p>
                    <p className="mt-0.5 break-all font-mono text-[10.5px] font-normal text-slate-600">
                      {myFingerprint || 'Initialising…'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200/70">
                    <p className="text-[9.5px] font-medium text-slate-400">Partner fingerprint</p>
                    <p className="mt-0.5 break-all font-mono text-[10.5px] font-normal text-slate-600">
                      {partnerFingerprint || 'Awaiting key exchange'}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleExportPrivateKey()}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1.5 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 hover:text-slate-800"
                  >
                    <Copy className="h-3 w-3" /> Copy recovery key
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetIdentityKey()}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1.5 text-[10px] font-medium text-rose-600 ring-1 ring-rose-100 transition-colors hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset identity
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-primary-600" />
                  <p className="text-[11.5px] font-medium text-slate-800">Restore a recovery key</p>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  Paste a previously exported key to read older messages on this device.
                </p>
                <textarea
                  value={backupKeyInput}
                  onChange={(e) => setBackupKeyInput(e.target.value)}
                  rows={2}
                  placeholder="Paste recovery key…"
                  className="mt-2 w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[10px] text-slate-700 outline-none focus:border-primary-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => void handleImportPrivateKey()}
                  disabled={!backupKeyInput.trim()}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-40"
                >
                  <Check className="h-3 w-3" /> Import key
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowDetails(false);
                  setReportOpen(true);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50"
              >
                <MoreVertical className="h-3.5 w-3.5" /> Report this conversation
              </button>
            </div>
          </aside>
        </>
      )}

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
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
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-primary-500 focus:bg-white"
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
                  className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-primary-500 focus:bg-white"
                />
              </label>
              <p className="text-[10px] leading-relaxed text-slate-400">
                Reports are stored securely and reviewed by the platform trust &amp; safety team.
                Message contents stay end-to-end encrypted.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setReportOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => void submitReport()}
                isLoading={reportSubmitting}
                className="rounded-xl bg-rose-600 text-white hover:bg-rose-700"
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
