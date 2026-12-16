const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export type Source = { page: number; score: number; text: string };
export type Doc = { docId: string; name: string; pages: number; chunks: number };

export async function uploadPdf(file: File): Promise<Doc> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${API}/api/documents`, { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data;
}

export async function ask(
  question: string,
  docId: string,
  on: { sources: (s: Source[]) => void; token: (t: string) => void },
) {
  const res = await fetch(`${API}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, docId }),
  });
  if (!res.ok || !res.body) throw new Error("Could not answer. Try again.");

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
      if (event === "sources") on.sources(data);
      if (event === "token") on.token(data.text);
      if (event === "error") throw new Error(data.message);
      if (event === "done") return;
    }
  }
  throw new Error("The answer was cut off. Try again.");
}