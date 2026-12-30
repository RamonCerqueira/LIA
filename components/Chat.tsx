"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  loadConversations,
  upsertConversation,
  subscribeSelectConversation,
} from "@/lib/conversations";
import { ChatWelcome } from "@/components/chat/ChatWelcome";
import { ChatMessageList } from "@/components/chat/ChatMessageList";
import { ChatComposer } from "@/components/chat/ChatComposer";

const friendly = (m: string) =>
  /fetch|500|API key|AI_API_KEY|quota|401|403/i.test(m)
    ? "Não foi possível obter resposta da IA. Verifique a chave, o provedor e o modelo configurados no servidor."
    : m;

const newId = () => `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

interface ChatProps {
  modoIA: boolean;
  motorLabel?: string;
}

export function Chat({ modoIA, motorLabel }: ChatProps) {
  const { messages, setMessages, sendMessage, status, error, stop } = useChat();
  const [input, setInput] = useState("");
  const [convId, setConvId] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  useEffect(() => {
    if (messages.length > 0 && status === "ready") {
      const id = convId || newId();
      if (!convId) setConvId(id);
      upsertConversation(id, messages);
    }
  }, [convId, messages, status]);

  useEffect(() => {
    return subscribeSelectConversation((id) => {
      stop();
      if (!id) {
        setConvId("");
        setMessages([]);
        setInput("");
        textareaRef.current?.focus();
        return;
      }
      const found = loadConversations().find((c) => c.id === id);
      if (found) {
        setConvId(found.id);
        setMessages(found.messages);
      }
    });
  }, [setMessages, stop]);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text });
    setInput("");
  };

  const resetChat = () => {
    stop();
    setConvId("");
    setMessages([]);
    setInput("");
    textareaRef.current?.focus();
  };

  return (
    <div className="tile-bg flex h-full flex-col">
      <div className="no-scrollbar flex-1 overflow-y-auto px-4 pb-8 pt-6 sm:px-6 lg:px-10">
        <div className="mx-auto w-full max-w-[1000px]">
          {messages.length === 0 ? (
            <ChatWelcome onSelect={send} />
          ) : (
            <ChatMessageList
              messages={messages}
              busy={busy}
              errorMessage={error ? friendly(error.message) : undefined}
            />
          )}
          <div ref={endRef} />
        </div>
      </div>

      <ChatComposer
        value={input}
        onChange={setInput}
        onSend={send}
        onReset={resetChat}
        busy={busy}
        modoIA={modoIA}
        motorLabel={motorLabel}
        showReset={messages.length > 0}
        textareaRef={textareaRef}
      />
    </div>
  );
}
