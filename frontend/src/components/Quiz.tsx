import { useState, type FormEvent } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { makeQuiz, type QuizQuestion } from "../api";

export default function Quiz({ docIds, hasDocs }: { docIds: string[]; hasDocs: boolean }) {
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate(e?: FormEvent) {
    e?.preventDefault();
    if (docIds.length === 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const { questions } = await makeQuiz(docIds, topic, count);
      setQuestions(questions);
      setAnswers(questions.map(() => null));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const answered = answers.filter((a) => a !== null).length;
  const score = questions ? questions.filter((q, i) => answers[i] === q.answerIndex).length : 0;
  const finished = questions !== null && answered === questions.length;

  return (
    <section className="chat-area">
      <div className="thread">
        <div className="welcome quiz-head">
          <h1>Test yourself</h1>
          <p className="muted">
            {hasDocs ? "Generate multiple-choice questions from your notes." : "Add a PDF in the sidebar to get started."}
          </p>
          <form className="quiz-form" onSubmit={generate}>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={200}
              placeholder="Topic (optional), e.g. indexing"
              aria-label="Quiz topic"
              disabled={docIds.length === 0}
            />
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of questions" disabled={docIds.length === 0}>
              {[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n} questions</option>)}
            </select>
            <button className="primary-button" disabled={docIds.length === 0 || busy}>
              {busy ? <><Loader2 size={16} className="spin" /> Generating…</> : questions ? <><RotateCcw size={15} /> New quiz</> : "Generate quiz"}
            </button>
          </form>
        </div>

        {error && <p role="alert" className="error">{error}</p>}

        {questions?.map((q, i) => {
          const picked = answers[i];
          return (
            <article key={i} className="turn quiz-card">
              <h2 className="question">{i + 1}. {q.question}</h2>
              <div className="options" role="radiogroup" aria-label={`Question ${i + 1}`}>
                {q.options.map((opt, j) => {
                  const state = picked === null ? "" : j === q.answerIndex ? "correct" : j === picked ? "wrong" : "dim";
                  return (
                    <button
                      key={j}
                      role="radio"
                      aria-checked={picked === j}
                      className={`option ${state}`}
                      disabled={picked !== null}
                      onClick={() => setAnswers((a) => a.map((v, k) => (k === i ? j : v)))}
                    >
                      <span className="option-letter">{"ABCD"[j]}</span> {opt}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <p className="explanation">
                  <strong>{picked === q.answerIndex ? "Correct. " : "Not quite. "}</strong>
                  {q.explanation} {q.page && <span className="muted">(page {q.page})</span>}
                </p>
              )}
            </article>
          );
        })}

        {finished && (
          <p className="score" role="status">
            You scored {score} / {questions.length}
            {score === questions.length ? " 🎉" : ""}
          </p>
        )}
      </div>
    </section>
  );
}
