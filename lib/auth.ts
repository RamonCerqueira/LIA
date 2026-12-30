import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signToken, verifyToken } from "./crypto";
import {
  getEmpresaById,
  getUsuarioById,
  listEmpresas,
  toEmpresaPublica,
  type Empresa,
  type EmpresaPublica,
} from "./control-db";

export const SESSION_COOKIE = "tidelli_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 dias

type TokenPayload = {
  userId: number;
  activeEmpresaId: number;
  exp: number;
};

export type Session = {
  user: {
    id: number;
    login: string;
    nome: string;
    role: "admin" | "user";
    empresa_id: number;
  };
  empresa: Empresa;
};

export type ClientSession = {
  user: Session["user"];
  empresa: EmpresaPublica;
  empresasDisponiveis: { id: number; nome: string; ativa: boolean }[];
};

export async function createSessionCookie(userId: number, activeEmpresaId: number) {
  const token = signToken({
    userId,
    activeEmpresaId,
    exp: Date.now() + MAX_AGE_SEC * 1000,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SEC,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  const payload = verifyToken<TokenPayload>(raw);
  if (!payload || payload.exp < Date.now()) return null;

  const user = getUsuarioById(payload.userId);
  if (!user || !user.ativo) return null;

  // Isolamento estrito: usuário comum só acessa a própria empresa
  const targetEmpresaId = user.role === "admin" ? payload.activeEmpresaId : user.empresa_id;
  const empresa = getEmpresaById(targetEmpresaId) ?? getEmpresaById(user.empresa_id);
  if (!empresa) return null;
  if (user.role !== "admin" && !empresa.ativa) return null;

  return {
    user: {
      id: user.id,
      login: user.login,
      nome: user.nome,
      role: user.role,
      empresa_id: user.empresa_id,
    },
    empresa,
  };
}

export async function getClientSession(): Promise<ClientSession | null> {
  const s = await getSession();
  if (!s) return null;
  const empresasDisponiveis =
    s.user.role === "admin"
      ? listEmpresas().map((e) => ({ id: e.id, nome: e.nome, ativa: e.ativa }))
      : [{ id: s.empresa.id, nome: s.empresa.nome, ativa: s.empresa.ativa }];
  return {
    user: s.user,
    empresa: toEmpresaPublica(s.empresa),
    empresasDisponiveis,
  };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireAdminSession(): Promise<Session> {
  const s = await requireSession();
  if (s.user.role !== "admin") redirect("/");
  return s;
}
