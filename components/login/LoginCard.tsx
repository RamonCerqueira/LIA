"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ChevronRight,
  Check,
  Loader2,
} from "lucide-react";

interface LoginCardProps {
  onForgotPassword: () => void;
  reducedMotion?: boolean;
}

interface LoginApiResponse {
  ok?: boolean;
  error?: string;
}

export function LoginCard({ onForgotPassword, reducedMotion = false }: LoginCardProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lia:last-login");
      if (saved) setUsername(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError("Informe seu login e senha para continuar.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: trimmedUser, password }),
      });
      const data = (await res.json()) as LoginApiResponse;
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Login ou senha inválidos.");
        setLoading(false);
        return;
      }

      try {
        if (remember) window.localStorage.setItem("lia:last-login", trimmedUser);
        else window.localStorage.removeItem("lia:last-login");
      } catch {
        // ignore storage errors
      }
      window.location.href = "/";
    } catch {
      setError("Falha de comunicação com o servidor.");
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={reducedMotion ? undefined : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: "easeOut", delay: 0.1 }}
      className="relative w-full max-w-[420px]"
    >
      <div
        className="rounded-[26px] border border-[rgba(110,170,255,0.4)] p-7 sm:p-8"
        style={{
          background: "rgba(20,35,75,0.65)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          boxShadow: "0 0 50px rgba(0,100,255,0.18), inset 0 1px 0 rgba(255,255,255,0.12)",
        }}
      >
        {/* Header */}
        <div className="mb-6">
          <h2 className="m-0 flex items-center gap-2.5 text-[28px] font-bold tracking-[-0.02em] text-white">
            <Sparkles size={24} className="text-[#00C8FF] drop-shadow-[0_0_10px_rgba(0,200,255,0.8)]" />
            <span>
              Acessar a{" "}
              <span className="bg-gradient-to-r from-[#00C8FF] to-[#963BFF] bg-clip-text text-transparent">
                Lia
              </span>
            </span>
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#B8C8E5]">
            Use suas credenciais de sua empresa para acessar o Enterprise ERP.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Usuário */}
          <div>
            <label
              htmlFor="lia-username"
              className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-[#E6EEFF]"
            >
              <User size={14} className="text-[#00C8FF]" />
              Usuário
            </label>
            <input
              id="lia-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Digite seu login"
              className="h-[48px] w-full rounded-xl border border-[rgba(90,160,255,0.28)] bg-[#0A1633]/65 px-4 text-[14px] text-white outline-none transition placeholder:text-[#7E96BF] focus:border-[#00C8FF] focus:bg-[#0D1E46]/80 focus:ring-2 focus:ring-[#00C8FF]/25"
            />
          </div>

          {/* Senha */}
          <div>
            <label
              htmlFor="lia-password"
              className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-[#E6EEFF]"
            >
              <Lock size={14} className="text-[#00C8FF]" />
              Senha
            </label>
            <div className="relative">
              <input
                id="lia-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="h-[48px] w-full rounded-xl border border-[rgba(90,160,255,0.28)] bg-[#0A1633]/65 py-2 pl-4 pr-11 text-[14px] text-white outline-none transition placeholder:text-[#7E96BF] focus:border-[#00C8FF] focus:bg-[#0D1E46]/80 focus:ring-2 focus:ring-[#00C8FF]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#B8C8E5] transition hover:text-[#00C8FF] focus-visible:outline-2 focus-visible:outline-[#00C8FF]"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-100"
            >
              {error}
            </div>
          )}

          {/* Botão principal */}
          <motion.button
            type="submit"
            disabled={loading}
            whileHover={reducedMotion || loading ? undefined : { scale: 1.02 }}
            whileTap={reducedMotion || loading ? undefined : { scale: 0.99 }}
            className="group relative mt-2 flex h-[58px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#00BFFF] to-[#7432FF] px-5 text-[15px] font-semibold text-white shadow-[0_0_32px_-4px_rgba(0,191,255,0.75)] transition hover:shadow-[0_0_42px_-2px_rgba(116,50,255,0.85)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C8FF] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Autenticando…</span>
              </>
            ) : (
              <>
                <LogIn size={18} />
                <span>Acessar Enterprise IA</span>
                <ChevronRight size={18} className="transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </motion.button>

          {/* Opções */}
          <div className="flex items-center justify-between pt-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setRemember((prev) => !prev)}
              aria-pressed={remember}
              className="inline-flex items-center gap-2 text-[#B8C8E5] transition hover:text-white focus-visible:outline-2 focus-visible:outline-[#00C8FF]"
            >
              <span
                className={`grid size-4 place-items-center rounded border transition ${
                  remember
                    ? "border-[#00C8FF] bg-[#00C8FF] text-[#03091B]"
                    : "border-[rgba(110,170,255,0.45)] bg-transparent"
                }`}
              >
                {remember && <Check size={11} strokeWidth={3} />}
              </span>
              Lembrar meu acesso
            </button>
            <button
              type="button"
              onClick={onForgotPassword}
              className="font-medium text-[#00C8FF] transition hover:text-cyan-200 hover:underline focus-visible:outline-2 focus-visible:outline-[#00C8FF]"
            >
              Esqueci minha senha
            </button>
          </div>
        </form>

        {/* Status de segurança */}
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-[rgba(90,160,255,0.2)] pt-4 text-[12px] text-[#B8C8E5]">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#00E5A0] opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-[#00E5A0]" />
          </span>
          <span>Lia online. Pronta para consultas</span>
        </div>
      </div>
    </motion.div>
  );
}
