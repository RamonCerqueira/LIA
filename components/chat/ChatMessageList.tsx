"use client";

import { useRef } from "react";
import type { UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { DreTable } from "@/components/DreTable";
import { ClientesTable } from "@/components/ClientesTable";
import type { LinhaDRE } from "@/lib/dre";
import type { ClienteRelatorio } from "@/lib/clientes";
import { CopyButton } from "./CopyButton";
import { ExportPdfButton } from "./ExportPdfButton";
import { ExportExcelButton } from "./ExportExcelButton";

interface ChatMessageListProps {
  messages: UIMessage[];
  busy: boolean;
  errorMessage?: string;
}

function LiaAvatar() {
  return (
    <img
      src="/brand/lia-icon.png"
      alt="Lia"
      width={32}
      height={32}
      style={{ width: 32, height: 32 }}
      className="mt-0.5 shrink-0 rounded-xl object-cover ring-1 ring-white/15 shadow-xs"
    />
  );
}

function BotMessageItem({ message }: { message: UIMessage }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const fullText = message.parts
    .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
    .map((p) => p.text)
    .join("\n");

  return (
    <div className="flex items-start gap-3.5">
      <LiaAvatar />
      <div className="min-w-0 flex-1">
        <div ref={contentRef} className="md">
          {message.parts.map((p, i) => {
            if (p.type === "text") {
              return (
                <ReactMarkdown key={i} remarkPlugins={[remarkGfm]}>
                  {p.text}
                </ReactMarkdown>
              );
            }
            if (p.type === "tool-dre" && p.state === "output-available") {
              return (
                <div key={i} className="card-elevated my-3.5 overflow-hidden">
                  <DreTable dre={p.output as LinhaDRE[]} />
                </div>
              );
            }
            if (p.type === "tool-relatorio_clientes" && p.state === "output-available") {
              return (
                <div key={i} className="my-3.5">
                  <ClientesTable rows={p.output as ClienteRelatorio[]} compact />
                </div>
              );
            }
            return null;
          })}
        </div>
        <div className="flex items-center gap-1">
          <CopyButton text={fullText} />
          <ExportPdfButton containerRef={contentRef} />
          <ExportExcelButton containerRef={contentRef} />
        </div>
      </div>
    </div>
  );
}

export function ChatMessageList({ messages, busy, errorMessage }: ChatMessageListProps) {
  return (
    <div className="space-y-7 pt-2">
      {messages.map((m) => {
        if (m.role === "user") {
          const text = m.parts
            .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
            .map((p) => p.text)
            .join("\n");
          return (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[78%] rounded-2xl rounded-br-md border border-[#294b85] bg-[#1a3361] px-4 py-3 text-[14px] leading-relaxed text-[#eef4ff]">
                {text}
              </div>
            </div>
          );
        }

        return <BotMessageItem key={m.id} message={m} />;
      })}

      {busy && (
        <div className="flex items-start gap-3.5">
          <LiaAvatar />
          <div className="flex items-center gap-1.5 pt-3">
            <span className="size-1.5 animate-pulse rounded-full bg-[#647896]" />
            <span className="size-1.5 animate-pulse rounded-full bg-[#647896] [animation-delay:150ms]" />
            <span className="size-1.5 animate-pulse rounded-full bg-[#647896] [animation-delay:300ms]" />
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="ml-11 rounded-xl border border-red-500/35 bg-[#31151b] px-4 py-3 text-[13px] text-red-200">
          {errorMessage}
        </div>
      )}
    </div>
  );
}
