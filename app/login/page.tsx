"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  MessageSquare,
  ChartNoAxesCombined,
  Zap,
  PlayCircle,
  Cloud,
  Headset,
  Sparkles,
  X,
  ChevronRight,
} from "lucide-react";
import { SoftLineLogo } from "@/components/login/SoftLineLogo";
import { LoginCard } from "@/components/login/LoginCard";
import type { PointerCoords } from "@/components/login/HolographicBrain3D";

const HolographicBrain3D = dynamic(
  () => import("@/components/login/HolographicBrain3D").then((m) => m.HolographicBrain3D),
  { ssr: false }
);

interface FeatureItem {
  icon: typeof MessageSquare;
  title: string;
  subtitle: string;
}

const FEATURES: FeatureItem[] = [
  { icon: MessageSquare, title: "Consultas", subtitle: "Inteligentes" },
  { icon: ChartNoAxesCombined, title: "Relatórios", subtitle: "Instantâneos" },
  { icon: Zap, title: "Decisões", subtitle: "Mais Rápidas" },
  { icon: ShieldCheck, title: "Segurança", subtitle: "Total" },
];

type ModalMode = "about" | "forgot" | null;

export default function LoginPage() {
  const prefersReduced = useReducedMotion() ?? false;
  const pointer = useRef<PointerCoords>({ x: 0, y: 0 });
  const [parallax, setParallax] = useState<PointerCoords>({ x: 0, y: 0 });
  const [isCompact, setIsCompact] = useState(false);
  const [modal, setModal] = useState<ModalMode>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1199px)");
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || isCompact) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.current.x = nx;
    pointer.current.y = ny;
    setParallax({ x: nx, y: ny });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="relative flex min-h-[700px] w-full flex-col overflow-x-hidden bg-[#03091B] text-white lg:h-screen lg:overflow-hidden"
    >
      {/* Fundo universo profundo com o cérebro holográfico completo e distante */}
      <motion.div
        aria-hidden="true"
        animate={prefersReduced ? undefined : { scale: [0.84, 0.87, 0.84] }}
        transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center"
      >
        <img
          src="/images/lia-hero-bg.jpg"
          alt=""
          className="h-full w-full max-w-[1600px] object-contain object-[48%_52%] opacity-90"
          style={{
            transform: prefersReduced || isCompact
              ? undefined
              : `translate3d(${parallax.x * -8}px, ${parallax.y * -5}px, 0)`,
            transition: "transform 0.3s ease-out",
            WebkitMaskImage:
              "radial-gradient(ellipse 68% 72% at 50% 50%, #000 50%, rgba(0,0,0,0.45) 75%, transparent 100%)",
            maskImage:
              "radial-gradient(ellipse 68% 72% at 50% 50%, #000 50%, rgba(0,0,0,0.45) 75%, transparent 100%)",
          }}
        />
      </motion.div>

      {/* Profundidade cósmica / nebulosa sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 40% 42% at 49% 46%, rgba(0,175,255,0.08), transparent 70%), radial-gradient(ellipse 50% 55% at 88% 25%, rgba(150,59,255,0.16), transparent 70%), radial-gradient(ellipse 48% 50% at 10% 80%, rgba(8,123,255,0.16), transparent 70%), radial-gradient(circle at 50% 50%, transparent 40%, rgba(2,5,15,0.72) 100%)",
        }}
      />

      {/* Camada Three.js real em overlay (anéis orbitais, sinapses pulsantes e partículas reativas ao mouse) */}
      <div className="pointer-events-none fixed inset-0 z-[1] mix-blend-screen">
        <HolographicBrain3D
          pointer={pointer}
          simplified={isCompact}
          reducedMotion={prefersReduced}
        />
      </div>

      {/* Header */}
      <header className="relative z-20 flex h-[86px] shrink-0 items-center justify-between px-6 lg:h-[96px] lg:px-12">
        <motion.div
          initial={prefersReduced ? undefined : { opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
        >
          <SoftLineLogo size={42} />
        </motion.div>

        <motion.div
          initial={prefersReduced ? undefined : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="hidden items-center gap-2 text-[12.5px] font-medium text-[#E6EEFF]/90 sm:inline-flex"
        >
          <ShieldCheck size={15} className="text-[#00C8FF] drop-shadow-[0_0_8px_rgba(0,200,255,0.8)]" />
          Tecnologia que impulsiona o seu negócio
        </motion.div>
      </header>

      {/* Área principal: Desktop 3 colunas | Tablet 2 colunas | Mobile vertical */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1520px] flex-1 flex-col justify-center gap-8 px-6 py-4 md:grid md:grid-cols-2 md:items-center md:gap-6 lg:grid-cols-[34%_35%_31%] lg:gap-0 lg:px-10 xl:px-14">
        {/* Coluna 1: Hero */}
        <motion.section
          initial={prefersReduced ? undefined : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="order-1 max-w-[470px] md:order-1"
        >
          <h1
            className="m-0 text-[38px] font-bold leading-[1.07] tracking-[-0.03em] text-white sm:text-[44px] xl:text-[52px]"
            style={{ textShadow: "0 4px 24px rgba(3,9,27,0.8)" }}
          >
            Conheça a{" "}
            <span className="bg-gradient-to-r from-[#00C8FF] to-[#8B42FF] bg-clip-text text-transparent">
              Lia
            </span>
            ,
            <br />a IA do seu ERP.
          </h1>

          <p className="mt-5 border-l-2 border-[#782BFF] pl-4 text-[14.5px] leading-relaxed text-[#D8E5FA] xl:text-[15.5px]">
            Pergunte em linguagem natural sobre vendas, propostas, estoque, clientes e DRE. Respostas instantâneas,
            seguras e <span className="font-semibold text-[#00C8FF]">100% confiáveis</span>.
          </p>

          {/* Features (tablet/desktop) */}
          <div className="mt-7 hidden grid-cols-4 gap-2.5 md:grid xl:gap-3">
            {FEATURES.map(({ icon: Icon, title, subtitle }, idx) => (
              <motion.div
                key={title}
                initial={prefersReduced ? undefined : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 + idx * 0.08 }}
                className="flex flex-col items-center rounded-2xl border border-[rgba(90,160,255,0.28)] bg-[#081530]/55 px-2 py-3 text-center backdrop-blur-md transition hover:border-[#00C8FF]/60 hover:bg-[#0A1D42]/80"
              >
                <div className="mb-2 grid size-10 place-items-center rounded-xl border border-[#00C8FF]/35 bg-gradient-to-br from-[#087BFF]/40 to-[#782BFF]/40 text-[#00C8FF] shadow-[0_0_18px_-4px_rgba(0,200,255,0.6)]">
                  <Icon size={18} />
                </div>
                <span className="text-[11px] font-semibold leading-tight text-white">{title}</span>
                <span className="text-[10.5px] leading-tight text-[#B8C8E5]">{subtitle}</span>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={prefersReduced ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.4 }}
            className="mt-7 hidden md:block"
          >
            <button
              type="button"
              onClick={() => setModal("about")}
              className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#00BFFF] to-[#842BFF] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_0_32px_-4px_rgba(0,191,255,0.8)] transition hover:scale-[1.03] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C8FF] active:scale-[0.98]"
            >
              <PlayCircle size={19} />
              <span>Descubra o poder da IA</span>
              <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </motion.div>
        </motion.section>

        {/* Coluna 2: Emblema LIA central sobre o cérebro holográfico */}
        <section
          aria-label="Visualização 3D holográfica da inteligência artificial Lia"
          className="relative order-3 hidden h-[440px] w-full items-center justify-center lg:order-2 lg:flex xl:h-[520px]"
        >
          {/* Emblema LIA com o L diferenciado do IA e alto contraste */}
          <motion.div
            aria-hidden="true"
            animate={prefersReduced ? undefined : { y: [0, -5, 0] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
            style={{
              transform: prefersReduced || isCompact
                ? undefined
                : `translate3d(${parallax.x * 8}px, ${parallax.y * 5}px, 0)`,
            }}
            className="pointer-events-none relative flex select-none items-center justify-center pb-14"
          >
            {/* Halo escuro suave para destacar as letras sobre o brilho do cérebro */}
            <div
              className="absolute -inset-x-10 -inset-y-4 rounded-full blur-2xl"
              style={{ background: "radial-gradient(ellipse, rgba(3,9,27,0.82) 0%, rgba(3,9,27,0.45) 55%, transparent 100%)" }}
            />
            <div className="relative flex items-baseline">
              <span
                className="font-display text-[72px] font-light tracking-[0.02em] text-white xl:text-[84px]"
                style={{
                  textShadow:
                    "0 2px 12px rgba(3,9,27,0.95), 0 0 22px rgba(255,255,255,0.85), 0 0 40px rgba(0,200,255,0.5)",
                }}
              >
                L
              </span>
              <span
                className="font-display text-[74px] font-extrabold tracking-[0.06em] text-[#7CEBFF] xl:text-[86px]"
                style={{
                  textShadow:
                    "0 2px 14px rgba(3,9,27,0.95), 0 0 18px rgba(0,229,255,0.95), 0 0 42px rgba(8,123,255,0.9), 0 0 70px rgba(150,59,255,0.75)",
                }}
              >
                IA
              </span>
            </div>
          </motion.div>
        </section>

        {/* Coluna 3: Glass Login Card */}
        <section className="order-2 flex w-full justify-center md:order-2 lg:order-3 lg:justify-end">
          <LoginCard
            onForgotPassword={() => setModal("forgot")}
            reducedMotion={prefersReduced}
          />
        </section>

        {/* Features mobile */}
        <div className="order-4 grid grid-cols-2 gap-2.5 md:hidden">
          {FEATURES.map(({ icon: Icon, title, subtitle }) => (
            <div
              key={title}
              className="flex flex-col items-center rounded-2xl border border-[rgba(90,160,255,0.28)] bg-[#081530]/60 px-2 py-3 text-center backdrop-blur-md"
            >
              <div className="mb-1.5 grid size-9 place-items-center rounded-xl border border-[#00C8FF]/35 bg-gradient-to-br from-[#087BFF]/40 to-[#782BFF]/40 text-[#00C8FF]">
                <Icon size={17} />
              </div>
              <span className="text-[11px] font-semibold leading-tight text-white">{title}</span>
              <span className="text-[10.5px] leading-tight text-[#B8C8E5]">{subtitle}</span>
            </div>
          ))}
        </div>
      </main>

      {/* Footer institucional */}
      <footer className="relative z-20 shrink-0 border-t border-[rgba(90,160,255,0.24)] bg-[#040B1F]/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-[12.5px] text-[#E6EEFF] lg:h-[78px] lg:px-12 lg:py-0">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
            <span className="inline-flex items-center gap-2">
              <Cloud size={16} className="text-[#00C8FF]" /> 100% em Nuvem
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={16} className="text-[#00C8FF]" /> Dados Protegidos
            </span>
            <span className="inline-flex items-center gap-2">
              <Headset size={16} className="text-[#00C8FF]" /> Suporte Especializado
            </span>
            <span className="inline-flex items-center gap-2">
              <Zap size={16} className="text-[#00C8FF]" /> Performance Superior
            </span>
          </div>
          <span className="hidden border-l border-[rgba(90,160,255,0.25)] pl-6 italic text-[#B8C8E5] sm:inline">
            Soft Line Sistemas • Inovação em cada detalhe
          </span>
        </div>
      </footer>

      {/* Modal: Apresentação da Lia / Recuperação de senha */}
      <AnimatePresence>
        {modal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label={modal === "about" ? "Conheça a Lia" : "Recuperação de senha"}
            className="fixed inset-0 z-50 grid place-items-center bg-[#03091B]/80 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={prefersReduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-[rgba(110,170,255,0.4)] bg-[#0B1736]/95 p-6 text-[#E6EEFF] shadow-[0_0_60px_-10px_rgba(0,180,255,0.35)]"
            >
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Fechar janela"
                className="absolute right-4 top-4 rounded-lg p-1.5 text-[#B8C8E5] transition hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>

              {modal === "about" ? (
                <>
                  <h3 className="m-0 flex items-center gap-2 text-xl font-bold text-white">
                    <Sparkles size={20} className="text-[#00C8FF]" /> Descubra o poder da Lia
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#B8C8E5]">
                    A <strong className="text-white">Lia</strong> é a inteligência artificial integrada ao{" "}
                    <strong className="text-white">Enterprise ERP</strong> da Soft Line Sistemas. Ela responde em
                    português sobre:
                  </p>
                  <ul className="mt-3 space-y-1.5 text-sm text-[#E6EEFF]">
                    <li>• Propostas abertas e pedidos com itens</li>
                    <li>• Saldo de estoque (negativos, zerados e críticos)</li>
                    <li>• Faturamento por dia da semana, período ou cliente</li>
                    <li>• DRE consolidado, contas a receber, pagar e caixa</li>
                  </ul>
                  <p className="mt-3 text-xs text-[#00E5A0]">
                    100% somente leitura · Dados isolados por empresa · Auditoria de segurança
                  </p>
                </>
              ) : (
                <>
                  <h3 className="m-0 flex items-center gap-2 text-xl font-bold text-white">
                    <ShieldCheck size={20} className="text-[#00C8FF]" /> Recuperar acesso
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#B8C8E5]">
                    Por segurança corporativa, a redefinição de senha deve ser solicitada diretamente ao{" "}
                    <strong className="text-white">administrador da sua empresa</strong> ou ao suporte da{" "}
                    <strong className="text-white">Soft Line Sistemas</strong>.
                  </p>
                </>
              )}

              <button
                type="button"
                onClick={() => setModal(null)}
                className="mt-5 h-11 w-full rounded-xl bg-gradient-to-r from-[#00BFFF] to-[#7432FF] text-sm font-semibold text-white transition hover:brightness-110"
              >
                Entendi
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
