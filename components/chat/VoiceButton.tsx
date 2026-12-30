"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechWindow {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

interface VoiceButtonProps {
  baseText: string;
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onStop?: () => void;
}

export function VoiceButton({ baseText, disabled = false, onTranscript, onStop }: VoiceButtonProps) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const w = window as unknown as SpeechWindow;
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!supported) return null;

  const toggle = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as SpeechWindow;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = "pt-BR";
    rec.continuous = false;
    rec.interimResults = true;
    const prefix = baseText.trim();

    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0]?.transcript ?? "";
      }
      const clean = transcript.trim();
      onTranscript(prefix ? `${prefix} ${clean}` : clean);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      onStop?.();
    };

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      title={listening ? "Parar gravação" : "Falar pergunta por voz (pt-BR)"}
      aria-label={listening ? "Parar gravação de voz" : "Ativar entrada por voz"}
      className={`grid size-8 shrink-0 place-items-center rounded-xl border transition disabled:opacity-40 ${
        listening
          ? "animate-pulse border-red-400/60 bg-red-500/20 text-red-300"
          : "border-[#24344f] bg-[#162238] text-[#b9c7dc] hover:border-[#3080ff]/60 hover:text-white"
      }`}
    >
      {listening ? <MicOff size={15} /> : <Mic size={15} />}
    </button>
  );
}
