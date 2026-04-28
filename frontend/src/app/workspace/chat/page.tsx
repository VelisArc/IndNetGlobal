"use client";

import { useEffect, useState } from "react";
import { apiFetch, postJson } from "@/lib/api";
import type { Conversation, Message } from "@/lib/types";

export default function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState("");

  useEffect(() => {
    apiFetch<Conversation[]>("/api/v1/chat/conversations").then((result) => {
      if (!result) return;
      setConversations(result);
      if (result.length > 0) {
        setActiveId(result[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!activeId) return;

    apiFetch<Message[]>(`/api/v1/chat/conversations/${activeId}/messages`).then((result) => {
      if (result) setMessages(result);
    });
  }, [activeId]);

  async function sendMessage() {
    if (!newMessage.trim() || !activeId) return;

    await postJson<Message, { conversation_id: string; content: string; message_type: string }>("/api/v1/chat/messages", {
      conversation_id: activeId,
      content: newMessage,
      message_type: "text",
    });

    setNewMessage("");
    const refreshed = await apiFetch<Message[]>(
      `/api/v1/chat/conversations/${activeId}/messages`,
    );
    if (refreshed) setMessages(refreshed);
  }

  const activeConversation = conversations.find((conversation) => conversation.id === activeId);

  return (
    <div className="animate-fade-in">
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 24 }}>Chat and Communication</h1>
      <div style={{ display: "flex", gap: 0, height: "calc(100vh - 220px)", border: "1px solid var(--border-color)", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ width: 300, background: "var(--bg-secondary)", borderRight: "1px solid var(--border-color)", overflowY: "auto" }}>
          <div style={{ padding: 16 }}>
            <input className="input" placeholder="Search conversations..." />
          </div>
          {conversations.map((conversation) => (
            <div
              key={conversation.id}
              onClick={() => setActiveId(conversation.id)}
              style={{
                padding: "14px 16px",
                cursor: "pointer",
                borderBottom: "1px solid var(--border-color)",
                background: activeId === conversation.id ? "rgba(99,102,241,0.1)" : "transparent",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-primary)" }}>
                {conversation.title}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                {conversation.type.replace("_", " ")}
              </div>
            </div>
          ))}
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-color)", background: "var(--bg-surface)" }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{activeConversation?.title || "Select a conversation"}</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {activeConversation?.type.replace("_", " ") || "Conversation room"}
            </div>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            {messages.map((message) => (
              <div
                key={message.id}
                style={{
                  maxWidth: "70%",
                  alignSelf: message.sender_name === "Rajesh Kumar" ? "flex-end" : "flex-start",
                }}
              >
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
                  {message.sender_name}
                </div>
                <div
                  style={{
                    padding: "10px 16px",
                    borderRadius: 12,
                    background:
                      message.sender_name === "Rajesh Kumar" ? "var(--accent-primary)" : "var(--bg-card)",
                    fontSize: 14,
                    lineHeight: 1.5,
                  }}
                >
                  {message.content}
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: 16, borderTop: "1px solid var(--border-color)", display: "flex", gap: 8 }}>
            <input
              className="input"
              value={newMessage}
              onChange={(event) => setNewMessage(event.target.value)}
              placeholder="Type a message..."
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void sendMessage();
                }
              }}
            />
            <button className="btn-primary" onClick={() => void sendMessage()}>
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
