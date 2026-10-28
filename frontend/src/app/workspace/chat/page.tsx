'use client';

import React, { useEffect, useState, useRef, useMemo } from 'react';
import { 
  MessageSquare, 
  Send, 
  Users, 
  Pin, 
  Search, 
  Paperclip, 
  ChevronDown, 
  ChevronRight, 
  Hash, 
  MessageCircle, 
  ArrowLeftRight, 
  Building2, 
  ShieldCheck, 
  MoreVertical, 
  User,
  Plus,
  Key,
  Info,
  Lock,
  Unlock,
  X
} from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { getRealtimeSocket } from '@/lib/realtime';
import { logger } from '@/lib/logger';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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

  // Scroll to bottom when messages load/change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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
    <div className="flex h-[calc(100vh-4rem)] lg:h-[calc(100vh-4.5rem)] -mx-3 -mb-3 lg:-mt-6 lg:-mx-4 lg:-mb-4 bg-transparent overflow-hidden relative">
      <Toaster position="top-right" />

      {/* LEFT SIDEBAR PANEL: PREMIUM REDESIGN */}
      <div className="w-80 shrink-0 border-r border-slate-200 rounded-none bg-white/70 backdrop-blur-md text-slate-800 flex flex-col p-0 shadow-none z-10">
        
        {/* Workspace SCM Header */}
        <div className="p-4 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center border border-blue-100 shadow-sm">
              <MessageSquare className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">SCM Messenger</h2>
              <p className="text-[10px] text-slate-400 font-bold truncate max-w-[150px] uppercase mt-0.5 tracking-wider">
                {user?.organization_name || 'B2B Hub'}
              </p>
            </div>
          </div>
          {unreadCount > 0 && (
            <Badge className="bg-red-500 hover:bg-red-600 text-white font-extrabold h-5 px-2 text-[10px] flex items-center justify-center rounded-full animate-bounce">
              {unreadCount}
            </Badge>
          )}
        </div>

        {/* Filter Search Input */}
        <div className="p-3 border-b border-slate-100 bg-slate-50/20">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 focus:border-blue-500 rounded-xl outline-none text-slate-800 focus:ring-2 focus:ring-blue-500/10 transition-all placeholder-slate-400"
              placeholder="Search chat or contact..." 
            />
          </div>
        </div>

        {/* Scrollable Listings */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          
          {/* Active Conversations Section */}
          <div className="p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider px-1">
              <span>Active Threads</span>
              <MessageCircle className="w-3.5 h-3.5 text-slate-400" />
            </div>

            {loading ? (
              <div className="space-y-2 py-2">
                {[1, 2].map(i => (
                  <div key={i} className="flex items-center gap-2.5 p-2">
                    <Skeleton className="h-9 w-9 rounded-full bg-slate-200 animate-pulse" />
                    <div className="flex-1 space-y-1">
                      <Skeleton className="h-3.5 w-1/2 bg-slate-200 animate-pulse" />
                      <Skeleton className="h-2.5 w-3/4 bg-slate-200 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 italic">
                No active conversations
              </div>
            ) : (
              <div className="space-y-1">
                {filteredConversations.map((c) => {
                  const isSelected = selected?.id === c.id;
                  const title = getConversationTitle(c);
                  
                  return (
                    <button 
                      key={c.id} 
                      onClick={() => setSelected(c)} 
                      className={`w-full text-left p-3 rounded-xl transition-all flex items-center gap-3 border ${
                        isSelected 
                          ? 'bg-blue-50/70 text-slate-950 border-blue-100 shadow-[0_2px_8px_rgba(37,99,235,0.06)]' 
                          : 'hover:bg-slate-200/40 text-slate-700 border-transparent'
                      }`}
                    >
                      {/* Avatar represent */}
                      <div className={`h-9 w-9 rounded-full flex items-center justify-center text-xs shrink-0 font-extrabold border ${
                        isSelected ? 'bg-blue-600 border-blue-500 text-white' : getAvatarGradient(title)
                      }`}>
                        {c.type === 'direct' ? title[0] : <Hash className="w-4 h-4" />}
                      </div>

                      {/* Info preview */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className={`text-xs truncate ${isSelected ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>{title}</span>
                          <span className={`text-[9px] font-medium shrink-0 ml-1 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`}>
                            {c.updated_at ? formatTime(c.updated_at) : ''}
                          </span>
                        </div>
                        <p className={`text-[11px] truncate mt-0.5 leading-snug ${isSelected ? 'text-slate-700 font-medium' : 'text-slate-500 font-normal'}`}>
                          {c.last_message?.content || 'No messages yet'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Connected SCM Sourcing Partners Quick-Start */}
          <div className="p-3 space-y-2">
            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider px-1 flex items-center justify-between">
              <span>SCM Sourcing Contacts</span>
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" />
            </div>

            {loadingContacts ? (
              <div className="space-y-2 py-2">
                {[1, 2].map(i => (
                  <div key={i} className="h-8 w-full bg-slate-250/50 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : partners.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 italic bg-white rounded-xl border border-slate-100 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.01)]">
                No connected partners. Send a connection invite in the Connections tab to start chats!
              </div>
            ) : (
              <div className="space-y-1 pt-1">
                {partners.map((partner) => {
                  const isExpanded = expandedPartners[partner.id];
                  
                  return (
                    <div key={partner.id} className="space-y-1">
                      {/* Organization Accordion Header */}
                      <button
                        onClick={() => togglePartnerExpand(partner.id)}
                        className="w-full text-left flex items-center justify-between text-xs font-bold p-2 rounded-xl hover:bg-slate-200/50 text-slate-700"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                          <span className="truncate">{partner.name}</span>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Employees List */}
                      {isExpanded && (
                        <div className="pl-5 space-y-1.5 animate-slide-down">
                          {partner.users && partner.users.length > 0 ? (
                            partner.users.map((employee) => {
                              const empName = `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.email;
                              
                              return (
                                <button
                                  key={employee.id}
                                  onClick={() => handleStartDM(employee.id)}
                                  className="w-full text-left flex items-center justify-between text-[11px] p-2 rounded-lg hover:bg-slate-200/50 text-slate-500 hover:text-slate-900 transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-sm" />
                                    <span className="truncate font-semibold">{empName}</span>
                                  </div>
                                  <Plus className="w-3.5 h-3.5 text-slate-400 hover:text-blue-600 transition-colors" />
                                </button>
                              );
                            })
                          ) : (
                            <p className="text-[10px] text-slate-400 italic pl-3.5 py-1">No employees published</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </div>

      {/* RIGHT MAIN CHAT SCREEN */}
      <div className="flex-1 flex flex-col rounded-none border-none p-0 shadow-none bg-transparent animate-fadeIn relative">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center p-8 bg-transparent">
            <div className="text-center max-w-sm">
              <div className="h-16 w-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-blue-150 shadow-[0_4px_12px_rgba(37,99,235,0.06)]">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">SCM Collaboration Hub</h3>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed font-medium">
                Select a sourcing thread from the sidebar or click the "plus" icon next to any connected SCM partner employee to start a secure, real-time B2B collaboration.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Active Conversation Header */}
            <div className="p-4 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-full text-white flex items-center justify-center font-extrabold text-sm border ${getAvatarGradient(getConversationTitle(selected))}`}>
                  {selected.type === 'direct' ? getConversationTitle(selected)[0] : <Hash className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-950 leading-none">
                    {getConversationTitle(selected)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                    <span className="px-2 py-0.5 bg-slate-100 border border-slate-200/80 rounded-md text-slate-600 font-bold">
                      {selected.type === 'direct' ? 'Direct Sourcing DM' : `${selected.type} Thread`}
                    </span>
                    {selected.participants && (
                      <span className="flex items-center gap-1">
                        • <Users className="w-3.5 h-3.5" /> {selected.participants.length} Participants
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-emerald-600 font-bold normal-case">
                      • <Lock className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500/10 stroke-[2.5]" /> End-to-End Encrypted
                    </span>
                    {partnerTyping ? (
                      <span className="flex items-center gap-1 text-blue-600 font-bold normal-case animate-pulse">
                        • typing…
                      </span>
                    ) : (
                      selected.type === 'direct' && partnerOnline && (
                        <span className="flex items-center gap-1 text-emerald-600 font-bold normal-case">
                          • <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block" /> online now
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setReportOpen(true)}
                  title="Report this conversation"
                  className="p-2 hover:bg-rose-50 rounded-xl text-slate-400 hover:text-rose-600 transition-colors"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Messages viewport */}
            {/* TODO: Add virtual scrolling (react-window) for large message lists */}
            <div className="flex-grow overflow-y-auto p-5 space-y-6 bg-transparent">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <p className="text-xs text-slate-400 font-medium italic">No message history yet. Type below to kick off collaboration.</p>
                </div>
              ) : (
                Object.keys(messageGroups).map(dateStr => (
                  <div key={dateStr} className="space-y-5">
                    {/* Date Divider */}
                    <div className="flex items-center justify-center my-8">
                      <div className="border-t border-slate-200/80 flex-grow" />
                      <span className="mx-4 text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200/50 shadow-[0_1px_2px_rgba(15,23,42,0.01)]">
                        {dateStr}
                      </span>
                      <div className="border-t border-slate-200/80 flex-grow" />
                    </div>

                    {messageGroups[dateStr].map((m: any) => {
                      const isMine = m.sender_id === user?.id;
                      const senderName = getUserFullName(m.sender_id);
                      const isDecrypted = !m.content.startsWith('[🔒 Decryption failed');
                      
                      return (
                        <div key={m.id} className={`w-full flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div className={`flex gap-3 max-w-[70%] ${isMine ? 'flex-row-reverse' : 'flex-row'} items-end`}>
                            
                            {/* Sender Avatar */}
                            <div className={`h-8 w-8 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center shrink-0 border border-slate-100 shadow-sm ${
                              isMine ? 'bg-blue-600 border-blue-500' : getAvatarGradient(senderName)
                            }`}>
                              {senderName[0] || 'U'}
                            </div>

                            <div className="flex flex-col">
                              {/* Sender Name metadata */}
                              {!isMine && (
                                <span className="text-[10px] font-bold text-slate-500 ml-1 mb-1 block">
                                  {senderName}
                                </span>
                              )}

                              {/* Message text bubble */}
                              <div className={`p-3.5 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-[13px] leading-relaxed break-words max-w-md ${
                                isMine 
                                  ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-br-none' 
                                  : 'bg-white border border-slate-200 text-slate-900 rounded-bl-none font-medium'
                              }`}>
                                <p className="whitespace-pre-wrap">{m.content}</p>
                              </div>
                              
                              {/* Relative time + encryption lock indicator */}
                              <div className={`flex items-center gap-1.5 mt-1.5 text-[9px] text-slate-400 font-bold tracking-wide ${
                                isMine ? 'justify-end mr-1' : 'justify-start ml-1'
                              }`}>
                                <span title={isDecrypted ? "E2EE AES-GCM Decrypted" : "Decryption Key Mismatch"}>
                                  {isDecrypted ? (
                                    <Lock className="w-3 h-3 text-emerald-500 fill-emerald-500/10" />
                                  ) : (
                                    <Unlock className="w-3 h-3 text-red-500" />
                                  )}
                                </span>
                                <span>{formatTime(m.created_at)}</span>
                              </div>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input area */}
            <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-slate-200 flex items-center gap-3 shadow-[0_-1px_3px_rgba(15,23,42,0.015)]">
              <button 
                type="button"
                className="p-2.5 text-slate-405 hover:text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-xl transition-all shadow-inner"
                onClick={() => toast.info('File attachments are qualified through product inquiries and blueprints')}
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <input 
                value={messageText} 
                onChange={e => { setMessageText(e.target.value); notifyTyping(); }} 
                placeholder={`Message ${getConversationTitle(selected)}...`} 
                className="flex-grow px-4 py-3 text-xs bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/10 text-slate-800 transition-all placeholder-slate-400 font-semibold" 
              />

              <Button 
                type="submit" 
                size="md" 
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 px-5 rounded-xl shrink-0 transition-all shadow-button flex items-center gap-2" 
                disabled={!messageText.trim()}
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </Button>
            </form>
          </>
        )}
      </div>

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Report conversation</h3>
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
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Reason
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                >
                  <option value="harassment">Harassment or threats</option>
                  <option value="spam">Spam or unsolicited promotion</option>
                  <option value="fraud">Fraud or payment scam</option>
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="impersonation">Impersonation</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Details (optional)
                <textarea
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Describe what happened. Do not include passwords or secrets."
                  className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
              </label>
              <p className="text-[10px] leading-relaxed text-slate-400">
                Reports are stored securely and reviewed by the platform trust &amp; safety team.
                Message contents stay end-to-end encrypted.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReportOpen(false)}
                className="rounded-xl"
              >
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
