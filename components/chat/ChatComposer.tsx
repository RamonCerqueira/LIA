"use client";

import { ArrowUp, Cpu, Plus, Zap } from "lucide-react";
import { VoiceButton } from "./VoiceButton";

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onReset: () => void;
  busy: boolean;
  modoIA: boolean;
  motorLabel?: string;
  showReset: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onReset,
  busy,
  modoIA,
  motorLabel,
  showReset,
  textareaRef,
}: ChatComposerProps) {
  return (
    <div className="px-4 pb-5 pt-2 sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-[1000px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSend(value);
          }}
          className="rounded-2xl border border-[#24344f] bg-[#111a2b] p-2.5 shadow-[0_6px_28px_-10px_rgba(0,0,0,0.65)] transition focus-within:border-[#3080ff]/70"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend(value);
              }
            }}
            placeholder="Pergunte à Lia sobre propostas, vendas, estoque, clientes, DRE…"
            autoFocus
            className="no-scrollbar max-h-40 w-full resize-none border-0 bg-transparent px-2 py-1 text-[14.5px] leading-relaxed text-[#e5edf8] outline-none placeholder:text-[#647896]"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#1f2c44] pt-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-[11.5px] font-medium text-[#b9c7dc]">
                {modoIA ? (
                  <>
                    <Cpu size={12} className="text-[#60a5fa]" /> {motorLabel || "Motor IA"}
                  </>
                ) : (
                  <>
                    <Zap size={12} className="text-amber-400" /> {motorLabel || "Consulta direta ao banco"}
                  </>
                )}
              </span>
              {showReset && (
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[#8fa2be] transition hover:bg-[#162238] hover:text-white"
                >
                  <Plus size={12} /> Nova conversa
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <VoiceButton
                baseText={value}
                disabled={busy}
                onTranscript={onChange}
                onStop={() => textareaRef.current?.focus()}
              />
              <button
                type="submit"
                disabled={busy || !value.trim()}
                aria-label="Enviar"
                className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#2151a1] text-white transition hover:bg-[#3080ff] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#1c2a42] disabled:text-[#556987]"
              >
                <ArrowUp size={16} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </form>
        <div className="mt-2 text-center text-[11.5px] text-[#647896]">
          Acesso exclusivamente somente leitura · Enter para enviar, Shift + Enter para nova linha
        </div>
      </div>
    </div>
  );
}
