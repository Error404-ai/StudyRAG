const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const TOKEN_KEY = "studyrag_token";

export type User = { id: string; email: string };
export type Doc = { docId: string; name: string; pages: number; chunks: number; createdAt?: string; duplicate?: boolean };
export type Source = { docId: string; docName: string; page: number; score: number; text: string };
export type Timing = { retrievalMs?: number; firstTokenMs?: number | null; totalMs?: number };
export type HistoryItem = { role: "user" | "assistant"; text: string };
export type QuizQuestion = { question: string; options: string[]; answerIndex: number; explanation: string; page: number | null };

// ---- session ----
export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setToken = (token: string | null) => {
  try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new Error("Cannot reach the server. Check your connection and try again.", { cause: err });
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

// ---- auth ----
export type AuthResult = { token: string; user: User };
export const register = (email: string, password: string) =>
  request<AuthResult>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password }) });
export const login = (email: string, password: string) =>
  request<AuthResult>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const me = () => request<{ user: User }>("/api/auth/me");

// ---- documents ----
export const listDocs = () => request<Doc[]>("/api/documents");
export const deleteDoc = (docId: string) => request<void>(`/api/documents/${docId}`, { method: "DELETE" });
export function uploadPdf(file: File): Promise<Doc> {
  const body = new FormData();
  body.append("file", file);
  return request<Doc>("/api/documents", { method: "POST", body });
}

// ---- quiz ----
export const makeQuiz = (docIds: string[], topic: string, count: number) =>
  request<{ questions: QuizQuestion[] }>("/api/quiz", {
    method: "POST",
    body: JSON.stringify({ docIds, topic: topic.trim() || undefined, count }),
  });

// ---- ask (streamed over SSE) ----
type AskHandlers = {
  query?: (rewritten: string) => void;
  sources: (s: Source[]) => void;
  token: (t: string) => void;
};

export async function ask(
  question: string,
  docIds: string[],
  history: HistoryItem[],
  on: AskHandlers,
  signal?: AbortSignal,
): Promise<Timing> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API}/api/ask`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ question, docIds, history }),
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new Error("Cannot reach the server. Check your connection and try again.", { cause: err });
  }
  if (res.status === 401) { onUnauthorized(); throw new Error("Session expired. Sign in again."); }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Could not answer. Try again.");
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const event = block.match(/^event: (.*)$/m)?.[1];
      const data = JSON.parse(block.match(/^data: (.*)$/m)?.[1] ?? "null");
      if (event === "query") on.query?.(data.text);
      if (event === "sources") on.sources(data);
      if (event === "token") on.token(data.text);
      if (event === "error") throw new Error(data.message);
      if (event === "done") return data ?? {};
    }
  }
  throw new Error("The answer was cut off. Try again.");
}
