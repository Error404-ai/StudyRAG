import { useCallback, useEffect, useState } from "react";
import { GraduationCap, Menu, MessageSquare } from "lucide-react";
import {
  deleteDoc, getToken, listDocs, me, setToken, setUnauthorizedHandler, uploadPdf,
  type Doc, type User,
} from "./api";
import AuthScreen from "./components/AuthScreen";
import Sidebar from "./components/Sidebar";
import Chat from "./components/Chat";
import Quiz from "./components/Quiz";
import "./App.css";

type Tab = "chat" | "quiz";

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(() => getToken() !== null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("chat");
  const [menuOpen, setMenuOpen] = useState(false);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setDocs([]);
    setSelected(new Set());
  }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  // Restore an existing session on page load.
  useEffect(() => {
    if (!getToken()) return;
    me()
      .then(async ({ user }) => {
        const list = await listDocs();
        setUser(user);
        setDocs(list);
        setSelected(new Set(list.map((d) => d.docId)));
      })
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  async function handleAuth(u: User) {
    setUser(u);
    const list = await listDocs().catch(() => []);
    setDocs(list);
    setSelected(new Set(list.map((d) => d.docId)));
  }

  async function handleUpload(file: File) {
    if (file.type !== "application/pdf") return setError("Choose a PDF file.");
    if (file.size > 20 * 1024 * 1024) return setError("That PDF is over 20 MB.");
    setUploading(true);
    setError("");
    try {
      const doc = await uploadPdf(file);
      setDocs((d) => (d.some((x) => x.docId === doc.docId) ? d : [doc, ...d]));
      setSelected((s) => new Set(s).add(doc.docId));
      setMenuOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: Doc) {
    if (!window.confirm(`Delete "${doc.name}"? This cannot be undone.`)) return;
    try {
      await deleteDoc(doc.docId);
      setDocs((d) => d.filter((x) => x.docId !== doc.docId));
      setSelected((s) => { const n = new Set(s); n.delete(doc.docId); return n; });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const toggle = (docId: string) =>
    setSelected((s) => { const n = new Set(s); if (!n.delete(docId)) n.add(docId); return n; });

  if (booting) return <div className="boot">Loading…</div>;
  if (!user) return <AuthScreen onAuth={(u) => void handleAuth(u)} />;

  const docIds = docs.filter((d) => selected.has(d.docId)).map((d) => d.docId);

  return (
    <div className="app-layout">
      <Sidebar
        user={user}
        docs={docs}
        selected={selected}
        uploading={uploading}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onToggle={toggle}
        onUpload={(f) => void handleUpload(f)}
        onDelete={(d) => void handleDelete(d)}
        onLogout={logout}
      />
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <nav className="tabs" aria-label="Mode">
            <button className={tab === "chat" ? "tab active" : "tab"} onClick={() => setTab("chat")}>
              <MessageSquare size={15} /> Ask
            </button>
            <button className={tab === "quiz" ? "tab active" : "tab"} onClick={() => setTab("quiz")}>
              <GraduationCap size={16} /> Quiz
            </button>
          </nav>
          <span className="scope muted">
            {docs.length === 0 ? "" : `Searching ${docIds.length} of ${docs.length} document${docs.length === 1 ? "" : "s"}`}
          </span>
        </header>

        {error && (
          <p role="alert" className="error banner">
            {error} <button className="link-button" onClick={() => setError("")}>Dismiss</button>
          </p>
        )}

        {/* Both stay mounted so switching tabs does not lose the conversation or the quiz. */}
        <div className="tab-panel" hidden={tab !== "chat"}><Chat docIds={docIds} hasDocs={docs.length > 0} /></div>
        <div className="tab-panel" hidden={tab !== "quiz"}><Quiz docIds={docIds} hasDocs={docs.length > 0} /></div>
      </main>
    </div>
  );
}

export default App;
