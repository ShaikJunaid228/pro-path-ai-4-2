// frontend/src/components/ChatNLP.jsx
import React, { useState, useRef, useEffect } from "react";
import nlp from "compromise";

/**
 * ChatNLP component
 * - Local NLP: compromise.js
 * - Calls backend /api/intent (BERT) for robust intent detection
 * - Local KB lookup first
 * - Falls back to /api/generate (Gemini) if KB misses
 *
 * Usage: <ChatNLP />
 */

const localKnowledgeBase = [
  {
    id: "kb-react-hooks",
    keywords: ["useState", "useEffect", "hooks", "state", "effect", "useeffect"],
    answer:
      "React hooks let you manage state and lifecycle in functional components. useState is for local state, useEffect is for side-effects like fetching. Example:\n\n\nconst [count, setCount] = useState(0);\nuseEffect(() => { console.log(count); }, [count]);\n",
  },
  {
    id: "kb-js-async",
    keywords: ["async", "await", "promise", "then", "callback", "promise.all"],
    answer:
      "Async/await lets you write asynchronous code that looks synchronous. async marks a function and await pauses until a Promise resolves. Example:\n\n\nasync function fetchData(){ const res = await fetch(url); const data = await res.json(); }\n",
  },
  {
    id: "kb-nlp-basic",
    keywords: ["nlp", "intent", "entities", "natural", "language", "ner"],
    answer:
      "NLP (Natural Language Processing) includes tasks like tokenization, entity extraction, intent detection, and text classification.",
  },
];

function analyzeTextLocal(userText) {
  const doc = nlp(userText || "");
  const nouns = doc.nouns().out("array");
  const verbs = doc.verbs().out("array");
  const lower = (userText || "").trim().toLowerCase();

  let intent = "statement";
  if (/^\s*(who|what|when|where|why|how)\b/.test(lower) || lower.endsWith("?")) {
    intent = "question";
  } else if (/\b(explain|teach|show|demo|example)\b/.test(lower)) {
    intent = "request_explanation";
  } else if (/\b(help|error|issue|problem|fix)\b/.test(lower)) {
    intent = "help_request";
  }

  return { originalText: userText || "", nouns, verbs, intent };
}

function tryLocalKnowledgeBase(analysis) {
  const tokens = (analysis.originalText || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let best = { entry: null, score: 0 };
  for (const entry of localKnowledgeBase) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (tokens.includes(kw.toLowerCase())) score++;
    }
    if (score > best.score) best = { entry, score };
  }
  if (best.entry && best.score >= 1) return best.entry.answer;
  return null;
}

export default function ChatNLP() {
  const [userInput, setUserInput] = useState("");
  const [conversation, setConversation] = useState([]); // {role: 'user'|'bot', text}
  const [isThinking, setIsThinking] = useState(false);
  const messagesRef = useRef(null);

  useEffect(() => {
    // scroll to bottom on new message
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [conversation]);

  async function analyzeTextWithBert(userText) {
    try {
      const res = await fetch("/api/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: userText }),
      });
      if (!res.ok) throw new Error("BERT intent API error");
      const data = await res.json(); // { intent: "question" }
      const base = analyzeTextLocal(userText);
      return { ...base, intent: data.intent || base.intent, bert_raw: data };
    } catch (err) {
      // fallback to local analysis
      console.warn("BERT call failed, using local analysis:", err);
      return analyzeTextLocal(userText);
    }
  }

  async function generateWithGemini(prompt) {
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      if (!res.ok) {
        const errText = await res.text();
      }
      const data = await res.json(); // { text: "..." }
      return data.text || "LLM returned no text.";
    } catch (err) {
    }
  }

  async function handleSendMessage() {
    if (!userInput.trim()) return;
    const msg = userInput.trim();
    setConversation((c) => [...c, { role: "user", text: msg }]);
    setUserInput("");
    setIsThinking(true);

    // 1. local + BERT
    const analysis = await analyzeTextWithBert(msg);

    // 2. try KB
    const kbAnswer = tryLocalKnowledgeBase(analysis);
    if (kbAnswer) {
      setConversation((c) => [...c, { role: "bot", text: kbAnswer }]);
      setIsThinking(false);
      return;
    }

    // 3. fallback to Gemini
    const llmAnswer = await generateWithGemini(llmPrompt);
    setConversation((c) => [...c, { role: "bot", text: llmAnswer }]);
    setIsThinking(false);
  }

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", fontFamily: "Inter, Arial, sans-serif" }}>
      <h3 style={{ fontSize: 20 }}>ChatNLP — ask a programming question</h3>

      <div
        ref={messagesRef}
        style={{
          border: "1px solid #eee",
          padding: 12,
          height: 340,
          overflowY: "auto",
          marginBottom: 10,
          background: "#fafafa",
          borderRadius: 8,
        }}
      >
        {conversation.length === 0 && <div style={{ color: "#666" }}>Try: "Explain useEffect with an example".</div>}
        {conversation.map((m, i) => (
          <div key={i} style={{ margin: "10px 0" }}>
            <div style={{ fontSize: 12, color: "#666" }}>{m.role === "user" ? "You" : "Assistant"}</div>
            <div
              style={{
                marginTop: 6,
                padding: 12,
                borderRadius: 8,
                border: "1px solid #eee",
                background: m.role === "user" ? "#e6f7ff" : "#fff",
                whiteSpace: "pre-wrap",
              }}
            >
              {m.text}
            </div>
          </div>
        ))}
        {isThinking && (
          <div style={{ marginTop: 8, fontStyle: "italic", color: "#444" }}>Assistant is thinking...</div>
        )}
      </div>

      <textarea
        value={userInput}
        onChange={(e) => setUserInput(e.target.value)}
        rows={4}
        placeholder="Type your question here..."
        style={{ width: "100%", padding: 10, fontSize: 14, boxSizing: "border-box", borderRadius: 6 }}
      />

      <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
        <button onClick={handleSendMessage} disabled={isThinking} style={{ padding: "8px 14px" }}>
          {isThinking ? "Thinking..." : "Send"}
        </button>
        <button
          onClick={() => {
            setConversation([]);
            setUserInput("");
          }}
          style={{ padding: "8px 14px" }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}