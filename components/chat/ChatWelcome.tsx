"use client";

import { SUGESTOES } from "./types";

interface ChatWelcomeProps {
  onSelect: (question: string) => void;
}

export function ChatWelcome({ onSelect }: ChatWelcomeProps) {
  return (
    <div className="pb-6 pt-8 sm:pt-14">
      <div className="mx-auto max-w-[680px] text-center">
        <img
          src="/brand/lia-icon.png"
          alt="Lia · Soft Line IA"
          width={56}
          height={56}
          style={{ width: 56, height: 56 }}
          className="mx-auto mb-5 block rounded-2xl object-cover ring-1 ring-white/15 shadow-[0_8px_28px_-6px_rgba(0,200,255,0.4)]"
        />
        <h2 className="m-0 font-display text-[28px] font-semibold leading-tight tracking-[-0.03em] text-[#e5edf8] sm:text-[32px]">
          Olá! Eu sou a <span className="text-[#60a5fa]">Lia</span>.
        </h2>
        <p className="mx-auto mt-2.5 max-w-[520px] text-[14.5px] leading-relaxed text-[#8fa2be]">
          Consulte propostas, vendas, estoque, clientes, DRE e fluxo de caixa em tempo real direto do seu Enterprise ERP.
        </p>
      </div>

      <div className="mt-9 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SUGESTOES.map(({ icon: Icon, title, sub, q }) => (
          <button
            key={q}
            type="button"
            onClick={() => onSelect(q)}
            className="group flex flex-col items-start gap-2.5 rounded-2xl border border-[#1f2c44] bg-[#111a2b] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#3080ff]/50 hover:bg-[#162238]"
          >
            <span className="grid size-8 place-items-center rounded-xl border border-[#24344f] bg-[#162238] text-[#93c5fd] transition-colors group-hover:border-[#3080ff]/40 group-hover:bg-[#1b2d4d] group-hover:text-white">
              <Icon size={16} strokeWidth={1.9} />
            </span>
            <div>
              <div className="text-[13.5px] font-semibold tracking-tight text-[#e5edf8]">{title}</div>
              <div className="mt-0.5 text-[12px] leading-snug text-[#8fa2be]">{sub}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
