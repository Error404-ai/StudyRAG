import { useRef, useState, type DragEvent } from "react";
import { BookOpen, FileText, Loader2, LogOut, Plus, Trash2, UploadCloud, X } from "lucide-react";
import type { Doc, User } from "../api";

type Props = {
  user: User;
  docs: Doc[];
  selected: Set<string>;
  uploading: boolean;
  open: boolean;
  onClose: () => void;
  onToggle: (docId: string) => void;
  onUpload: (file: File) => void;
  onDelete: (doc: Doc) => void;
  onLogout: () => void;
};

export default function Sidebar({ user, docs, selected, uploading, open, onClose, onToggle, onUpload, onDelete, onLogout }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  }

  return (
    <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Documents">
      <div className="brand">
        <div className="brand-icon"><BookOpen size={21} /></div>
        <span>Study<span className="brand-highlight">RAG</span></span>
        <button className="icon-button sidebar-close" onClick={onClose} aria-label="Close menu"><X size={18} /></button>
      </div>

      <div
        className={`dropzone ${dragging ? "dragging" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <button className="primary-button" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <><Loader2 size={16} className="spin" /> Indexing…</> : <><Plus size={16} /> Add PDF</>}
        </button>
        <span className="muted"><UploadCloud size={13} /> or drop a file here (max 20 MB)</span>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onUpload(file);
          }}
        />
      </div>

      <h2 className="section-heading">YOUR DOCUMENTS</h2>
      {docs.length === 0 ? (
        <p className="empty-documents">No documents yet.</p>
      ) : (
        <ul className="doc-list">
          {docs.map((d) => (
            <li key={d.docId} className={selected.has(d.docId) ? "doc selected" : "doc"}>
              <label title={d.name}>
                <input type="checkbox" checked={selected.has(d.docId)} onChange={() => onToggle(d.docId)} />
                <FileText size={16} />
                <span className="doc-name">{d.name}</span>
              </label>
              <span className="doc-meta">{d.pages} p</span>
              <button className="icon-button danger" onClick={() => onDelete(d)} aria-label={`Delete ${d.name}`}>
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {docs.length > 1 && <p className="hint">Tick the documents to search.</p>}

      <div className="sidebar-bottom">
        <span className="user-email" title={user.email}>{user.email}</span>
        <button className="icon-button" onClick={onLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
      </div>
    </aside>
  );
}
