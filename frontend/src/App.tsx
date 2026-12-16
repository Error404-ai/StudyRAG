import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BookOpen, Plus, FileText, Send } from "lucide-react";
import { ask, uploadPdf, type Doc, type Source } from "./api";
import "./App.css";

type Turn = { question: string; answer: string; sources: Source[] };

function App() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState<"upload" | "answer" | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Source | null>(null);

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf") return setError("Choose a PDF file.");
    if (file.size > 20 * 1024 * 1024) return setError("That PDF is over 20 MB.");
    setBusy("upload");
    setError("");
    try {
      setDoc(await uploadPdf(file));
      setTurns([]);
      setOpen(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || !doc || busy) return;
    setQuestion("");
    setError("");
    setBusy("answer");
    setTurns((t) => [...t, { question: q, answer: "", sources: [] }]);
    const update = (fn: (turn: Turn) => Turn) =>
      setTurns((t) => [...t.slice(0, -1), fn(t[t.length - 1])]);
    try {
      await ask(q, doc.docId, {
        sources: (sources) => update((turn) => ({ ...turn, sources })),
        token: (text) => update((turn) => ({ ...turn, answer: turn.answer + text })),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const pick = () => fileRef.current?.click();

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><BookOpen size={21} /></div>
          <span>Study<span className="brand-highlight">RAG</span></span>
        </div>
        <button className="new-chat-button" onClick={() => { setTurns([]); setOpen(null); }} disabled={!!busy}>
          <Plus size={18} /> New conversation
        </button>
        {doc ? (
          <div className="document-item">
            <FileText size={17} /> <span title={doc.name}>{doc.name}</span>
          </div>
        ) : (
          <p className="empty-documents">No documents uploaded yet.</p>
        )}
      </aside>

      <main className="main-content">
        <section className="chat-area">
          <div className="welcome-content">
            {turns.length === 0 && <h1>What would you like to learn today?</h1>}
            <div className="upload-card">
              <div className="upload-text">
                <strong>{doc ? doc.name : "Upload your study material"}</strong>
                <span>
                  {busy === "upload" ? "Reading and indexing…" : doc ? `${doc.pages} pages indexed` : "PDF files up to 20 MB"}
                </span>
              </div>
              <button className="upload-button" onClick={pick} disabled={!!busy}>
                <Plus size={16} /> {doc ? "Change PDF" : "Add PDF"}
              </button>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={handleFile} />
            </div>

            {turns.map((turn, i) => (
              <article key={i} className="turn">
                <h2>{turn.question}</h2>
                <p>{turn.answer || (busy === "answer" && i === turns.length - 1 ? "Thinking…" : "")}</p>
                <div className="citations">
                  {turn.sources.map((s, j) => (
                    <button key={j} onClick={() => setOpen(open === s ? null : s)}>Page {s.page}</button>
                  ))}
                </div>
                {open && turn.sources.includes(open) && <blockquote>{open.text}</blockquote>}
              </article>
            ))}
            {error && <p role="alert" className="error">{error}</p>}
          </div>

          <div className="chat-composer">
            <form className="composer-box" onSubmit={handleAsk}>
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={1000}
                placeholder={doc ? "Ask anything about your notes..." : "Add a PDF first"}
                disabled={!doc}
              />
              <button className="send-button" disabled={!doc || !!busy || !question.trim()} aria-label="Send message">
                <Send size={17} />
              </button>
            </form>
            <p>AI can make mistakes. Check the cited pages.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;