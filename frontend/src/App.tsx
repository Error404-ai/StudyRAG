
import { useRef, useState, type ChangeEvent } from "react";
import {
  BookOpen,
  Plus,
  FileText,
  FileUp,
  MessageSquare,
  Settings,
  PanelLeftClose,
  Sparkles,
  Send,
  Paperclip,
  GraduationCap,
  Clock3,
  MoreHorizontal,
  X,
} from "lucide-react";
import "./App.css";

function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (file && file.type === "application/pdf") {
      setSelectedFile(file);
    } else if (file) {
      alert("Please select a PDF file.");
    }
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={21} />
          </div>
          <span>Study<span className="brand-highlight">RAG</span></span>
          <button className="icon-button sidebar-toggle" aria-label="Close sidebar">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <button className="new-chat-button">
          <Plus size={18} />
          New conversation
        </button>

        <div className="sidebar-section">
          <div className="section-heading">
            <span>WORKSPACE</span>
            <MoreHorizontal size={17} />
          </div>

          <button className="sidebar-link active">
            <MessageSquare size={17} />
            Chat with notes
          </button>

          <button className="sidebar-link">
            <FileText size={17} />
            My documents
          </button>

          <button className="sidebar-link">
            <GraduationCap size={17} />
            My quizzes
          </button>
        </div>

        <div className="sidebar-section documents-section">
          <div className="section-heading">
            <span>RECENT DOCUMENTS</span>
            <button
              className="small-icon-button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Add document"
            >
              <Plus size={16} />
            </button>
          </div>

          {selectedFile ? (
            <div className="document-item">
              <FileText size={17} />
              <span title={selectedFile.name}>{selectedFile.name}</span>
              <button
                className="small-icon-button"
                onClick={() => setSelectedFile(null)}
                aria-label="Remove selected file"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <p className="empty-documents">No documents uploaded yet.</p>
          )}
        </div>

        <div className="sidebar-bottom">
          <button className="sidebar-link">
            <Settings size={17} />
            Settings
          </button>
          <div className="profile">
            <div className="avatar">S</div>
            <div className="profile-info">
              <strong>My Workspace</strong>
              <span>Personal account</span>
            </div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Chat with notes</strong>
          </div>

          <div className="topbar-right">
            <span className="status-indicator">
              <span className="status-dot" />
              AI Assistant
            </span>
            <button className="icon-button" aria-label="More options">
              <MoreHorizontal size={20} />
            </button>
          </div>
        </header>

        <section className="chat-area">
          <div className="welcome-content">
            <div className="welcome-icon">
              <Sparkles size={27} />
            </div>

            <span className="eyebrow">YOUR AI STUDY COMPANION</span>
            <h1>What would you like<br />to learn today?</h1>
            <p>
              Upload your notes, ask questions, and get accurate answers
              backed by citations from your own documents.
            </p>

            <div className="upload-card">
              <div className="upload-icon">
                <FileUp size={23} />
              </div>

              <div className="upload-text">
                <strong>Upload your study material</strong>
                <span>PDF files up to 20 MB</span>
              </div>

              <button
                className="upload-button"
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus size={16} />
                Add PDF
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                onChange={handleFileChange}
              />
            </div>

            {selectedFile && (
              <div className="selected-file">
                <FileText size={17} />
                <span>{selectedFile.name}</span>
                <button
                  onClick={() => setSelectedFile(null)}
                  aria-label="Remove selected file"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="suggestions-heading">
              <span>TRY ASKING</span>
              <Clock3 size={14} />
            </div>

            <div className="suggestion-grid">
              <button className="suggestion-card">
                <span>Explain a difficult concept</span>
                <span className="suggestion-arrow">↗</span>
              </button>
              <button className="suggestion-card">
                <span>Summarize my notes</span>
                <span className="suggestion-arrow">↗</span>
              </button>
              <button className="suggestion-card">
                <span>Find important topics</span>
                <span className="suggestion-arrow">↗</span>
              </button>
              <button className="suggestion-card">
                <span>Prepare for my exam</span>
                <span className="suggestion-arrow">↗</span>
              </button>
            </div>

            <button className="quiz-button">
              <GraduationCap size={19} />
              <span>
                <strong>Generate a quiz from your notes</strong>
                <small>Test your knowledge with AI-generated questions</small>
              </span>
              <span className="quiz-arrow">→</span>
            </button>
          </div>

          <div className="chat-composer">
            <div className="composer-box">
              <button className="icon-button" aria-label="Attach a document">
                <Paperclip size={19} />
              </button>
              <input
                type="text"
                placeholder="Ask anything about your notes..."
                disabled
              />
              <button className="send-button" disabled aria-label="Send message">
                <Send size={17} />
              </button>
            </div>
            <p>AI can make mistakes. Verify important information with your source documents.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
