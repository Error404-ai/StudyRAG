import { useEffect, useRef, useState, type FormEvent } from "react";
import Markdown from "react-markdown";
import { Check, Copy, Send, Square } from "lucide-react";
import { ask, type Source, type Timing } from "../api";

type Turn = { question: string; answer: string; sources: Source[]; searchedFor?: string; timing?: Timing };

const SUGGESTIONS = [
  "Summarize the key ideas in these notes",
  "List the important definitions and terms",
  "What should I focus on for an exam?",
];

export default function Chat({ docIds, hasDocs }: { docIds: string[]; hasDocs: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openSource, setOpenSource] = useState<Source | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);
  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(raw: string) {
    const q = raw.trim();
    if (!q || busy || docIds.length === 0) return;
    const history = turns
      .filter((t) => t.answer)
      .flatMap((t) => [{ role: "user" as const, text: t.question }, { role: "assistant" as const, text: t.answer }]);

    setQuestion("");
    setError("");
    setOpenSource(null);
    setBusy(true);
    setTurns((t) => [...t, { question: q, answer: "", sources: [] }]);
    const update = (fn: (turn: Turn) => Turn) => setTurns((t) => [...t.slice(0, -1), fn(t[t.length - 1])]);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const timing = await ask(q, docIds, history, {
        query: (searchedFor) => update((turn) => ({ ...turn, searchedFor })),
        sources: (sources) => update((turn) => ({ ...turn, sources })),
        token: (text) => update((turn) => ({ ...turn, answer: turn.answer + text })),
      }, controller.signal);
      update((turn) => ({ ...turn, timing }));
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(question);
  }

  async function copy(i: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch { /* clipboard blocked */ }
  }

  const multiDoc = new Set(turns.flatMap((t) => t.sources.map((s) => s.docId))).size > 1;

  return (
    <section className="chat-area">
      <div className="thread" aria-live="polite">
        {turns.length === 0 && (
          <div className="welcome">
            <h1>What would you like to learn today?</h1>
            <p className="muted">
              {hasDocs ? "Ask a question about your notes, or start with one of these." : "Add a PDF in the sidebar to get started."}
            </p>
            {docIds.length > 0 && (
              <div className="suggestion-grid">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="suggestion" onClick={() => void send(s)}>{s}</button>
                ))}
              </div>
            )}
          </div>
        )}

        {turns.map((turn, i) => {
          const last = i === turns.length - 1;
          return (
            <article key={i} className="turn">
              <h2 className="question">{turn.question}</h2>
              {turn.searchedFor && <p className="searched-for">Searched for: “{turn.searchedFor}”</p>}
              <div className="answer">
                {turn.answer ? <Markdown>{turn.answer}</Markdown> : busy && last ? <p className="muted">Thinking…</p> : null}
              </div>

              {turn.sources.length > 0 && (
                <div className="citations">
                  {turn.sources.map((s, j) => (
                    <button
                      key={j}
                      className={openSource === s ? "chip active" : "chip"}
                      onClick={() => setOpenSource(openSource === s ? null : s)}
                      title={`Relevance ${(s.score * 100).toFixed(0)}%`}
                    >
                      {multiDoc && <span className="chip-doc">{s.docName} · </span>}Page {s.page}
                      <span className="chip-score">{Math.round(s.score * 100)}%</span>
                    </button>
                  ))}
                </div>
              )}
              {openSource && turn.sources.includes(openSource) && (
                <blockquote className="source-text">
                  <strong>{openSource.docName}, page {openSource.page}</strong>
                  {openSource.text}
                </blockquote>
              )}

              {turn.answer && !(busy && last) && (
                <div className="turn-footer">
                  <button className="text-button" onClick={() => void copy(i, turn.answer)}>
                    {copied === i ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                  </button>
                  {turn.timing?.totalMs && <span className="muted">{(turn.timing.totalMs / 1000).toFixed(1)}s</span>}
                </div>
              )}
            </article>
          );
        })}
        {error && <p role="alert" className="error">{error}</p>}
        <div ref={endRef} />
      </div>

      <div className="chat-composer">
        <form className="composer-box" onSubmit={submit}>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={1000}
            placeholder={docIds.length ? "Ask anything about your notes…" : hasDocs ? "Select a document to search" : "Add a PDF first"}
            disabled={docIds.length === 0}
            aria-label="Your question"
          />
          {busy ? (
            <button type="button" className="send-button stop" onClick={() => abortRef.current?.abort()} aria-label="Stop generating">
              <Square size={15} />
            </button>
          ) : (
            <button className="send-button" disabled={docIds.length === 0 || !question.trim()} aria-label="Send message">
              <Send size={17} />
            </button>
          )}
        </form>
        <p>AI can make mistakes. Check the cited pages.</p>
      </div>
    </section>
  );
}
