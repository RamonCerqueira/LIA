import type { UIMessage } from "ai";

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: UIMessage[];
};

const KEY = "tidelli:conversations:v1";
const EVENT = "tidelli:conversations-change";

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAll(list: Conversation[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
    window.dispatchEvent(new CustomEvent(EVENT));
  } catch {
    // ignore quota errors
  }
}

export function upsertConversation(id: string, messages: UIMessage[]) {
  if (!messages.length) return;
  const firstUser = messages.find((m) => m.role === "user");
  const firstText =
    firstUser?.parts
      ?.filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
      .map((p) => p.text)
      .join(" ")
      .trim() || "Nova conversa";
  const title = firstText.length > 42 ? firstText.slice(0, 42) + "…" : firstText;

  const list = loadConversations().filter((c) => c.id !== id);
  list.unshift({ id, title, updatedAt: Date.now(), messages });
  saveAll(list);
}

export function deleteConversation(id: string) {
  saveAll(loadConversations().filter((c) => c.id !== id));
}

export function subscribeConversations(fn: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export function emitSelectConversation(id: string | null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("tidelli:select-conversation", { detail: id }));
}

export function subscribeSelectConversation(fn: (id: string | null) => void) {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => fn((e as CustomEvent<string | null>).detail);
  window.addEventListener("tidelli:select-conversation", handler);
  return () => window.removeEventListener("tidelli:select-conversation", handler);
}
