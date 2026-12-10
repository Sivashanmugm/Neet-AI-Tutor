
"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { useState, useRef, useEffect } from "react";

const subjects = [
  { name: "Biology", icon: "🧬" },
  { name: "Physics", icon: "⚡" },
  { name: "Chemistry", icon: "🧪" },
];

const suggestions = [
  "Explain photosynthesis with an example",
  "What is Newton's second law?",
  "Explain chemical bonding",
  "Difference between mitosis and meiosis",
];

// API configuration
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

// Centralized API connection handler
async function apiFetch(endpoint, options = {}) {
  try {
    return await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    console.error("API connection error:", error);

    throw new Error(
      `Cannot connect to the backend at ${API_URL}. Make sure the backend server is running on port 5000.`
    );
  }
}

export default function Home() {
  // Main navigation
  const [activePage, setActivePage] = useState("chat");
  const [menuOpen, setMenuOpen] = useState(false);

  // Chat states
  const [subject, setSubject] = useState("Biology");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const chatEndRef = useRef(null);

  // Test states
  const [tests, setTests] = useState([]);
  const [testsLoading, setTestsLoading] = useState(false);
  const [testError, setTestError] = useState("");
  const [selectedTest, setSelectedTest] = useState(null);
  const [testQuestions, setTestQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [testStarted, setTestStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [questionReview, setQuestionReview] = useState([]);
  const [generatingSubject, setGeneratingSubject] = useState("");
  const [testFilter, setTestFilter] = useState("All");

  // Performance dashboard states
  const [performance, setPerformance] = useState(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [performanceError, setPerformanceError] = useState("");

  // Scroll chat to latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  // Load saved conversations
  async function loadConversations() {
    try {
      const response = await apiFetch(
        "/api/chat/conversations"
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load conversations."
        );
      }

      setConversations(data.conversations || []);
    } catch (err) {
      console.error("Conversation loading error:", err);
      setError(err.message || "Unable to load conversations.");
    }
  }

  useEffect(() => {
    loadConversations();
  }, []);

  // Load available tests
  async function loadTests() {
    setTestsLoading(true);
    setTestError("");

    try {
      const response = await apiFetch("/api/tests");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load tests.");
      }

      setTests(data.tests || []);
    } catch (err) {
      setTestError(err.message || "Unable to load tests.");
    } finally {
      setTestsLoading(false);
    }
  }

  // Generate a new 30-question Medium NEET test
  async function generateNewTest(subjectName) {
    if (generatingSubject) return;

    setGeneratingSubject(subjectName);
    setTestError("");

    try {
      const response = await apiFetch(
        "/api/tests/generate",
        {
          method: "POST",
          body: JSON.stringify({
            subject: subjectName,
            topic: "General NEET syllabus",
            questionCount: 30,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.test) {
        throw new Error(
          data.error ||
            data.message ||
            "Test generation failed."
        );
      }

      await loadTests();
      await startTest(data.test);
    } catch (err) {
      setTestError(
        err.message || "Unable to generate test."
      );
    } finally {
      setGeneratingSubject("");
    }
  }

  // Load performance dashboard data
  async function loadPerformance() {
    setPerformanceLoading(true);
    setPerformanceError("");

    try {
      const response = await apiFetch("/api/performance");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load performance data."
        );
      }

      setPerformance(data);
    } catch (err) {
      setPerformanceError(
        err.message || "Unable to load performance data."
      );
    } finally {
      setPerformanceLoading(false);
    }
  }

  // Open the Performance dashboard
  function openPerformancePage() {
    setActivePage("performance");
    setMenuOpen(false);
    loadPerformance();
  }

  // Open the Daily NEET Tests page
  function openTestsPage() {
    setActivePage("tests");
    setMenuOpen(false);
    setSelectedTest(null);
    setTestStarted(false);
    setTestResult(null);
    setQuestionReview([]);
    loadTests();
  }

  // Start a new conversation
  function newChat() {
    setMessages([]);
    setConversationId(null);
    setError("");
    setQuestion("");
    setMenuOpen(false);
    setActivePage("chat");
  }

  // Open an existing conversation
  async function openConversation(id) {
    if (loading || loadingHistory) return;

    setLoadingHistory(true);
    setError("");

    try {
      const response = await apiFetch(
        `/api/chat/conversations/${id}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to open conversation."
        );
      }

      setConversationId(data.conversation.id);
      setSubject(data.conversation.subject);

      setMessages(
        data.messages.map((message) => ({
          role: message.role,
          content: message.content,
        }))
      );

      setQuestion("");
      setActivePage("chat");
      setMenuOpen(false);
    } catch (err) {
      setError(
        err.message || "Unable to open conversation."
      );
    } finally {
      setLoadingHistory(false);
    }
  }

  // Send message to AI
  async function sendMessage(e) {
    e?.preventDefault();

    const currentQuestion = question.trim();

    if (!currentQuestion || loading || loadingHistory) return;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: currentQuestion },
    ]);

    setQuestion("");
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          question: currentQuestion,
          subject,
          conversationId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || data.error || "Request failed."
        );
      }

      setConversationId(data.conversationId);

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer },
      ]);

      await loadConversations();
    } catch (err) {
      setError(err.message || "Something went wrong.");

      if (conversationId) {
        try {
          const savedResponse = await apiFetch(
            `/api/chat/conversations/${conversationId}`
          );

          const savedData = await savedResponse.json();

          if (savedResponse.ok && savedData.success) {
            setMessages(
              savedData.messages.map((message) => ({
                role: message.role,
                content: message.content,
              }))
            );
          }
        } catch (reloadError) {
          console.error("Message recovery failed:", reloadError);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  // Change subject
  function selectSubject(name) {
    if (name !== subject) {
      setSubject(name);
      setMessages([]);
      setConversationId(null);
      setQuestion("");
      setError("");
    }

    setMenuOpen(false);
  }

  // =====================================================
  // START A SELECTED TEST
  // =====================================================

  async function startTest(test) {
    setTestError("");
    setTestsLoading(true);

    try {
      const response = await apiFetch(
        `/api/tests/${test.id}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to open test."
        );
      }

      if (
        !data.questions ||
        data.questions.length !== 30
      ) {
        throw new Error(
          "This test does not contain exactly 30 questions."
        );
      }

      setSelectedTest(data.test);
      setTestQuestions(data.questions);
      setAnswers({});
      setCurrentQuestion(0);

      setTimeLeft(
        (data.test.duration_minutes || 30) * 60
      );

      setTestResult(null);
      setQuestionReview([]);
      setTestStarted(true);
      setActivePage("tests");
    } catch (err) {
      setTestError(
        err.message || "Unable to start test."
      );
    } finally {
      setTestsLoading(false);
    }
  }

  // =====================================================
  // COUNTDOWN TIMER
  // =====================================================

  useEffect(() => {
    if (!testStarted || testResult || submitting) {
      return;
    }

    if (timeLeft <= 0) {
      submitTest(true);
      return;
    }

    const timer = setTimeout(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [testStarted, timeLeft, testResult, submitting]);

  // =====================================================
  // FORMAT TIMER
  // =====================================================

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  // =====================================================
  // SELECT AN ANSWER
  // =====================================================

  function selectAnswer(questionId, option) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: option,
    }));
  }

  // =====================================================
  // SUBMIT TEST AND RECEIVE DETAILED REVIEW
  // =====================================================

  async function submitTest(autoSubmit = false) {
    if (!selectedTest || submitting || testResult) {
      return;
    }

    if (
      !autoSubmit &&
      !window.confirm(
        "Are you sure you want to submit your test?"
      )
    ) {
      return;
    }

    setSubmitting(true);
    setTestError("");

    try {
      const response = await apiFetch(
        `/api/tests/${selectedTest.id}/submit`,
        {
          method: "POST",
          body: JSON.stringify({
            answers,
            autoSubmit,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            data.error ||
            "Test submission failed. Please try again."
        );
      }

      if (
        !data.result ||
        !Array.isArray(data.review)
      ) {
        throw new Error(
          "The server did not return the complete test review. Check the backend submitTest function."
        );
      }

      setTestResult(data.result);
      setQuestionReview(data.review);
      setTestStarted(false);

      // Refresh performance data after completing a test
      setPerformance(null);
    } catch (err) {
      setTestError(
        err.message || "Unable to submit test."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // =====================================================
  // EXIT TEST
  // =====================================================

  function exitTest() {
    if (
      !window.confirm(
        "Are you sure you want to exit? Your current answers may be lost."
      )
    ) {
      return;
    }

    setTestStarted(false);
    setSelectedTest(null);
    setTestQuestions([]);
    setAnswers({});
    setTestResult(null);
    setQuestionReview([]);
    setCurrentQuestion(0);
    setActivePage("tests");

    loadTests();
  }

  // =====================================================
  // RESET AFTER VIEWING RESULT
  // =====================================================

  function backToTests() {
    setTestResult(null);
    setQuestionReview([]);
    setSelectedTest(null);
    setTestQuestions([]);
    setAnswers({});
    setTestStarted(false);
    setCurrentQuestion(0);
    setActivePage("tests");

    loadTests();
  }

  // =====================================================
  // TEST STATISTICS
  // =====================================================

  const answeredCount = Object.keys(answers).length;

  const unansweredCount =
    testQuestions.length - answeredCount;

  const filteredTests =
    testFilter === "All"
      ? tests
      : tests.filter(
          (test) => test.subject === testFilter
        );

  // =====================================================
  // MAIN USER INTERFACE
  // =====================================================

  return (
    <main className="min-h-screen bg-[#090D18] text-slate-100 flex overflow-hidden">

      {/* MOBILE SIDEBAR OVERLAY */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-50
          w-[270px] shrink-0
          bg-[#0D1322] border-r border-white/[0.07]
          flex flex-col p-5
          transform transition-transform duration-300
          ${
            menuOpen
              ? "translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }
        `}
      >
        {/* LOGO */}
        <div className="flex items-center justify-between mb-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center text-xl shadow-lg shadow-violet-900/40">
              ✦
            </div>

            <div>
              <h1 className="font-bold text-lg tracking-tight">
                NEET<span className="text-violet-400">.AI</span>
              </h1>

              <p className="text-[10px] text-slate-500 tracking-widest uppercase">
                Personal tutor
              </p>
            </div>
          </div>

          <button
            onClick={() => setMenuOpen(false)}
            className="md:hidden text-slate-400 text-xl"
            aria-label="Close navigation"
          >
            ×
          </button>
        </div>

        {/* NEW CHAT */}
        <button
          onClick={newChat}
          className="w-full rounded-xl bg-violet-600 hover:bg-violet-500 transition p-3 text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-violet-950/40"
        >
          <span className="text-lg">＋</span>
          New conversation
        </button>

        {/* SUBJECTS */}
        <div className="mt-10">
          <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-500 mb-4">
            Learning subjects
          </p>

          <div className="space-y-2">
            {subjects.map((item) => (
              <button
                key={item.name}
                onClick={() => selectSubject(item.name)}
                className={`
                  w-full flex items-center gap-3 p-3 rounded-xl
                  text-sm transition
                  ${
                    subject === item.name
                      ? "bg-violet-500/15 text-white border border-violet-500/20"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-white border border-transparent"
                  }
                `}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="font-medium">{item.name}</span>

                {subject === item.name && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-violet-400" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* SAVED CONVERSATIONS */}
        <div className="mt-10 flex-1 min-h-0 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-500">
              Recent conversations
            </p>

            {loadingHistory && (
              <span className="text-[10px] text-violet-400">
                Loading...
              </span>
            )}
          </div>

          <div className="space-y-1">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-600 px-2">
                No conversations yet
              </p>
            ) : (
              conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  onClick={() =>
                    openConversation(conversation.id)
                  }
                  className={`w-full text-left p-3 rounded-lg text-xs truncate transition ${
                    conversationId === conversation.id
                      ? "bg-violet-500/15 text-violet-300"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <span className="block truncate">
                    {conversation.title || "New conversation"}
                  </span>

                  <span className="text-[10px] text-slate-600 mt-1 block">
                    {conversation.subject}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* STUDY TOOLS */}
        <div className="mt-6 pt-6 border-t border-white/[0.07]">
          <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-500 mb-4">
            Study tools
          </p>

          <button
            onClick={openTestsPage}
            className={`w-full flex items-center gap-3 p-3 rounded-xl text-sm transition ${
              activePage === "tests"
                ? "bg-violet-500/15 text-white border border-violet-500/20"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-white border border-transparent"
            }`}
          >
            <span className="text-lg">📝</span>
            <span className="font-medium">Daily NEET tests</span>

            <span className="ml-auto text-[9px] rounded-full px-2 py-1 border border-violet-500/30 text-violet-300">
              LIVE
            </span>
          </button>

          <button
            onClick={openPerformancePage}
            className={`w-full flex items-center gap-3 p-3 rounded-xl text-sm transition mt-2 ${
              activePage === "performance"
                ? "bg-violet-500/15 text-white border border-violet-500/20"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-white border border-transparent"
            }`}
          >
            <span className="text-lg">📊</span>
            <span className="font-medium">Performance</span>

            <span className="ml-auto text-[9px] rounded-full px-2 py-1 border border-emerald-500/30 text-emerald-300">
              LIVE
            </span>
          </button>
        </div>

        {/* SIDEBAR FOOTER */}
        <div className="mt-5 pt-4 border-t border-white/[0.07]">
          <p className="text-[10px] text-slate-600 text-center">
            NEET.AI · Personal learning assistant
          </p>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <section className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">

        {/* TOP HEADER */}
        <header className="h-[72px] shrink-0 border-b border-white/[0.07] bg-[#0D1322] flex items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMenuOpen(true)}
              className="md:hidden text-slate-300 text-xl p-2"
              aria-label="Open navigation"
            >
              ☰
            </button>

            <div>
              <p className="text-sm font-semibold">
                {activePage === "chat"
                  ? "AI Learning Assistant"
                  : activePage === "tests"
                    ? "Daily NEET Tests"
                    : "Performance"}
              </p>

              <p className="text-[10px] text-slate-500 mt-1">
                {activePage === "chat"
                  ? `${subject} learning mode`
                  : activePage === "tests"
                    ? "Practice and improve"
                    : "Your learning analytics"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-[10px] text-slate-400">
              AI tutor online
            </span>
          </div>
        </header>
                    {/* CHAT PAGE */}
                    {activePage === "chat" && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* CHAT MESSAGES */}
                <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
                  <div className="max-w-4xl mx-auto">
                    {messages.length === 0 ? (
                      <div className="min-h-[55vh] flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 rounded-2xl bg-violet-600/15 border border-violet-500/20 flex items-center justify-center text-3xl mb-6">
                          ✦
                        </div>

                        <p className="text-xs uppercase tracking-widest text-violet-400">
                          Your personal NEET tutor
                        </p>

                        <h1 className="text-2xl md:text-3xl font-bold mt-3">
                          What are we learning today?
                        </h1>

                        <p className="text-sm text-slate-400 mt-3 max-w-md leading-6">
                          Ask any NEET Physics, Chemistry or Biology question.
                          Get clear explanations with examples and practice questions.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-8 w-full max-w-2xl">
                          {suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              onClick={() => setQuestion(suggestion)}
                              className="text-left p-4 rounded-xl bg-[#111827] border border-white/[0.07] hover:border-violet-500/40 text-xs text-slate-300 transition"
                            >
                              {suggestion}
                              <span className="block text-violet-400 mt-3">
                                Ask tutor →
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {messages.map((message, index) => (
                          <div
                            key={`${index}-${message.role}`}
                            className={`flex gap-3 ${
                              message.role === "user"
                                ? "justify-end"
                                : "justify-start"
                            }`}
                          >
                            {message.role === "assistant" && (
                              <div className="w-9 h-9 shrink-0 rounded-xl bg-violet-600/20 border border-violet-500/20 flex items-center justify-center">
                                ✦
                              </div>
                            )}

                            <div
                              className={`max-w-[85%] rounded-2xl p-4 md:p-5 ${
                                message.role === "user"
                                  ? "bg-violet-600 text-white rounded-tr-sm"
                                  : "bg-[#111827] border border-white/[0.07] text-slate-200 rounded-tl-sm"
                              }`}
                            >
                              {message.role === "assistant" ? (
                                <div className="prose prose-invert prose-sm max-w-none prose-headings:text-violet-300 prose-a:text-violet-400 prose-code:text-violet-300">
                                  <ReactMarkdown
                                    remarkPlugins={[remarkGfm, remarkMath]}
                                    rehypePlugins={[rehypeKatex]}
                                  >
                                    {message.content}
                                  </ReactMarkdown>
                                </div>
                              ) : (
                                <p className="text-sm leading-7 whitespace-pre-wrap">
                                  {message.content}
                                </p>
                              )}
                            </div>

                            {message.role === "user" && (
                              <div className="w-9 h-9 shrink-0 rounded-xl bg-slate-700 flex items-center justify-center text-sm">
                                S
                              </div>
                            )}
                          </div>
                        ))}

                        {loading && (
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-violet-600/20 flex items-center justify-center">
                              ✦
                            </div>
                            <div className="bg-[#111827] border border-white/[0.07] rounded-xl px-5 py-4 text-xs text-slate-400">
                              Thinking...
                              <span className="inline-block animate-pulse ml-1">
                                ●
                              </span>
                            </div>
                          </div>
                        )}

                        <div ref={chatEndRef} />
                      </div>
                    )}

                    {error && (
                      <div className="mt-5 rounded-xl bg-red-500/10 border border-red-500/20 p-4 text-sm text-red-300">
                        {error}
                      </div>
                    )}
                  </div>
                </div>

                {/* CHAT INPUT */}
                <div className="shrink-0 border-t border-white/[0.07] bg-[#0D1322] px-4 md:px-8 py-4">
                  <form
                    onSubmit={sendMessage}
                    className="max-w-4xl mx-auto"
                  >
                    <div className="flex items-end gap-3 bg-[#111827] border border-white/10 focus-within:border-violet-500/50 rounded-2xl p-2">
                      <textarea
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            !e.shiftKey
                          ) {
                            e.preventDefault();
                            sendMessage();
                          }
                        }}
                        placeholder={`Ask your ${subject} question...`}
                        rows={1}
                        className="flex-1 bg-transparent resize-none outline-none text-sm text-white placeholder:text-slate-600 px-3 py-3 max-h-32"
                      />

                      <button
                        type="submit"
                        disabled={!question.trim() || loading || loadingHistory}
                        className="w-11 h-11 shrink-0 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-lg transition"
                      >
                        ↑
                      </button>
                    </div>

                    <p className="text-[10px] text-slate-600 text-center mt-3">
                      Verify important answers with your NCERT textbook.
                    </p>
                  </form>
                </div>
              </div>
            )}

            {/* DAILY NEET TESTS - TEST LIST */}
            {activePage === "tests" && !testStarted && !testResult && (
              <div className="flex-1 overflow-y-auto px-4 md:px-8 py-8">
                <div className="max-w-6xl mx-auto">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                    <div>
                      <p className="text-violet-400 text-xs uppercase tracking-widest mb-2">
                        Practice arena
                      </p>

                      <h1 className="text-2xl md:text-3xl font-bold">
                        Daily NEET Tests
                      </h1>

                      <p className="text-sm text-slate-400 mt-2">
                        Practice with NEET-level questions at a manageable difficulty.
                      </p>
                    </div>

                    <button
                      onClick={loadTests}
                      disabled={testsLoading}
                      className="px-4 py-2 rounded-xl border border-white/10 text-sm text-slate-300 hover:border-violet-500/50"
                    >
                      ↻ Refresh tests
                    </button>
                  </div>

                  {/* TEST STATISTICS */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
                    {[
                      ["30", "Questions per test"],
                      ["30 min", "Test duration"],
                      ["120", "Maximum marks"],
                    ].map(([value, label]) => (
                      <div
                        key={label}
                        className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5"
                      >
                        <h3 className="text-2xl font-bold text-violet-300">
                          {value}
                        </h3>
                        <p className="text-xs text-slate-500 mt-2">
                          {label}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* GENERATE A NEW TEST */}
                  <div className="mb-8">
                    <h2 className="text-lg font-semibold mb-2">
                      Generate a new test
                    </h2>

                    <p className="text-sm text-slate-400 mb-5">
                      Generate 30 medium-difficulty NEET questions for any subject.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {subjects.map((item) => (
                        <button
                          key={item.name}
                          onClick={() => generateNewTest(item.name)}
                          disabled={Boolean(generatingSubject) || testsLoading}
                          className="rounded-xl border border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20 p-4 text-left transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <div className="text-2xl mb-3">{item.icon}</div>

                          <p className="font-semibold text-sm">
                            {item.name}
                          </p>

                          <p className="text-xs text-slate-400 mt-1">
                            {generatingSubject === item.name
                              ? "Generating questions..."
                              : "Generate 30 questions →"}
                          </p>
                        </button>
                      ))}
                    </div>

                    {generatingSubject && (
                      <div className="mt-4 rounded-xl border border-violet-500/20 bg-violet-500/10 p-4 text-sm text-violet-300">
                        Generating your {generatingSubject} NEET test at medium difficulty. This may take a little time.
                      </div>
                    )}
                  </div>

                  {/* SUBJECT FILTERS */}
                  <div className="flex flex-wrap gap-2 mb-6">
                    {["All", "Biology", "Physics", "Chemistry"].map((name) => (
                      <button
                        key={name}
                        onClick={() => setTestFilter(name)}
                        className={`px-4 py-2 rounded-full text-xs border transition ${
                          testFilter === name
                            ? "bg-violet-600 border-violet-500 text-white"
                            : "border-white/10 text-slate-400 hover:border-violet-500/40"
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>

                  {testError && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-sm text-red-300 mb-5">
                      {testError}
                    </div>
                  )}

                  {testsLoading ? (
                    <div className="text-center py-16 text-slate-400">
                      Loading tests...
                    </div>
                  ) : filteredTests.length === 0 ? (
                    <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-10 text-center">
                      <div className="text-4xl mb-4">📝</div>

                      <h3 className="font-semibold text-lg">
                        No tests available
                      </h3>

                      <p className="text-sm text-slate-500 mt-2">
                        No {testFilter === "All" ? "" : `${testFilter} `}tests available. Generate a new test above.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredTests.map((test) => (
                        <div
                          key={test.id}
                          className="bg-[#111827] border border-white/[0.07] hover:border-violet-500/40 rounded-2xl p-5 transition"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs px-3 py-1 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/20">
                              {test.subject}
                            </span>

                            <span className="text-xs text-amber-300">
                              MEDIUM
                            </span>
                          </div>

                          <h3 className="font-semibold text-lg mt-5">
                            {test.title}
                          </h3>

                          <div className="flex gap-5 text-xs text-slate-500 mt-4">
                            <span>📝 {test.total_questions} questions</span>
                            <span>⏱ {test.duration_minutes} minutes</span>
                          </div>

                          <button
                            onClick={() => startTest(test)}
                            disabled={
                              testsLoading || test.total_questions !== 30
                            }
                            className="w-full mt-6 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl py-3 text-sm font-semibold transition"
                          >
                            {test.total_questions === 30
                              ? "Start test →"
                              : "Unavailable · 30 questions required"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TEST TAKING PAGE */}
            {activePage === "tests" && testStarted && !testResult && (
              <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
                <div className="max-w-5xl mx-auto">
                  <div className="flex flex-col sm:flex-row justify-between gap-4 mb-6">
                    <div>
                      <p className="text-xs text-violet-400 uppercase tracking-widest">
                        {selectedTest?.subject} · Medium
                      </p>

                      <h1 className="text-xl md:text-2xl font-bold mt-2">
                        {selectedTest?.title}
                      </h1>
                    </div>

                    <div
                      className={`self-start rounded-xl border px-5 py-3 ${
                        timeLeft < 300
                          ? "border-red-500/40 bg-red-500/10 text-red-300"
                          : "border-violet-500/30 bg-violet-500/10 text-violet-300"
                      }`}
                    >
                      <p className="text-[10px] uppercase tracking-widest">
                        Time remaining
                      </p>

                      <p className="text-2xl font-bold tabular-nums">
                        {formatTime(timeLeft)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-5">
                    {/* QUESTION */}
                    <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 md:p-7">
                      <div className="flex items-center justify-between mb-6">
                        <span className="text-sm font-semibold text-violet-300">
                          Question {currentQuestion + 1} of{" "}
                          {testQuestions.length}
                        </span>

                        <span className="text-xs text-slate-500">
                          +{testQuestions[currentQuestion]?.marks || 4} / −
                          {testQuestions[currentQuestion]?.negative_marks || 1}
                        </span>
                      </div>

                      {/* QUESTION PROGRESS */}
                      <div className="h-1.5 bg-white/5 rounded-full mb-7 overflow-hidden">
                        <div
                          className="h-full bg-violet-500 transition-all"
                          style={{
                            width: `${
                              ((currentQuestion + 1) /
                                testQuestions.length) *
                              100
                            }%`,
                          }}
                        />
                      </div>

                      {/* QUESTION TEXT */}
                      <p className="text-base md:text-lg leading-8 font-medium text-slate-100 whitespace-pre-wrap">
                        {testQuestions[currentQuestion]?.question_text}
                      </p>

                      {/* ANSWER OPTIONS */}
                      <div className="space-y-3 mt-8">
                        {["A", "B", "C", "D"].map((option) => {
                          const current = testQuestions[currentQuestion];

                          const selected =
                            current && answers[current.id] === option;

                          return (
                            <button
                              key={option}
                              onClick={() =>
                                current &&
                                selectAnswer(current.id, option)
                              }
                              className={`w-full text-left flex gap-4 items-start p-4 rounded-xl border transition ${
                                selected
                                  ? "bg-violet-500/15 border-violet-500/60 text-white"
                                  : "bg-[#0D1322] border-white/10 text-slate-300 hover:border-violet-500/40"
                              }`}
                            >
                              <span
                                className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold ${
                                  selected
                                    ? "bg-violet-600 text-white"
                                    : "bg-white/5 text-slate-400"
                                }`}
                              >
                                {option}
                              </span>

                              <span className="text-sm leading-6 pt-1">
                                {current?.options?.[option]}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* QUESTION NAVIGATION */}
                      <div className="flex flex-wrap justify-between gap-3 mt-8">
                        <button
                          onClick={() =>
                            setCurrentQuestion((prev) =>
                              Math.max(0, prev - 1)
                            )
                          }
                          disabled={currentQuestion === 0}
                          className="px-5 py-3 rounded-xl border border-white/10 text-sm disabled:opacity-30 hover:border-white/30"
                        >
                          ← Previous
                        </button>

                        {currentQuestion < testQuestions.length - 1 ? (
                          <button
                            onClick={() =>
                              setCurrentQuestion((prev) =>
                                Math.min(
                                  testQuestions.length - 1,
                                  prev + 1
                                )
                              )
                            }
                            className="px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold"
                          >
                            Next question →
                          </button>
                        ) : (
                          <button
                            onClick={() => submitTest(false)}
                            disabled={submitting}
                            className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold disabled:opacity-50"
                          >
                            {submitting ? "Submitting..." : "Submit test"}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* QUESTION PALETTE */}
                    <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 h-fit">
                      <h3 className="font-semibold text-sm mb-4">
                        Question palette
                      </h3>

                      <div className="grid grid-cols-5 gap-2">
                        {testQuestions.map((item, index) => {
                          const answered = Boolean(answers[item.id]);
                          const active = currentQuestion === index;

                          return (
                            <button
                              key={item.id}
                              onClick={() => setCurrentQuestion(index)}
                              className={`aspect-square rounded-lg text-xs font-semibold border transition ${
                                active
                                  ? "bg-violet-600 border-violet-400 text-white"
                                  : answered
                                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                                    : "bg-[#0D1322] border-white/10 text-slate-400 hover:border-violet-500/40"
                              }`}
                            >
                              {index + 1}
                            </button>
                          );
                        })}
                      </div>

                      {/* ANSWER COUNTS */}
                      <div className="space-y-3 mt-6 text-xs text-slate-400">
                        <div className="flex justify-between">
                          <span>Answered</span>

                          <span className="text-emerald-400">
                            {answeredCount}
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span>Unanswered</span>

                          <span className="text-slate-300">
                            {unansweredCount}
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span>Total</span>

                          <span>{testQuestions.length}</span>
                        </div>
                      </div>

                      {/* SUBMIT */}
                      <button
                        onClick={() => submitTest(false)}
                        disabled={submitting}
                        className="w-full mt-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold disabled:opacity-50"
                      >
                        {submitting ? "Submitting..." : "Submit test"}
                      </button>

                      {/* EXIT */}
                      <button
                        onClick={exitTest}
                        className="w-full mt-3 py-2 text-xs text-slate-500 hover:text-red-400"
                      >
                        Exit test
                      </button>
                    </div>
                  </div>

                  {/* TEST ERROR */}
                  {testError && (
                    <div className="mt-5 bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-sm text-red-300">
                      {testError}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TEST RESULT AND QUESTION REVIEW */}
            {activePage === "tests" && testResult && (
              <div className="flex-1 overflow-y-auto px-4 md:px-8 py-10">
                <div className="max-w-4xl mx-auto">

                  {/* OVERALL RESULT */}
                  <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-6 md:p-8">
                    <div className="text-center">
                      <div className="text-5xl mb-4">🎯</div>

                      <p className="text-xs uppercase tracking-widest text-violet-400">
                        NEET examination report
                      </p>

                      <h1 className="text-2xl md:text-3xl font-bold mt-3">
                        Test completed!
                      </h1>

                      <p className="text-sm text-slate-400 mt-2">
                        {selectedTest?.title}
                      </p>
                    </div>

                    <div className="text-center mt-8">
                      <p className="text-xs uppercase tracking-widest text-slate-500">
                        Final score
                      </p>

                      <h2 className="text-5xl font-bold text-violet-300 mt-3">
                        {testResult.score}
                        <span className="text-xl text-slate-500">
                          {" "}/ {testResult.maximum_marks}
                        </span>
                      </h2>

                      <p className="text-sm text-slate-400 mt-3">
                        {testResult.percentage}% score
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-5 text-center">
                        <p className="text-3xl font-bold text-emerald-400">
                          {testResult.correct_count}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">
                          Correct answers
                        </p>
                      </div>

                      <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-5 text-center">
                        <p className="text-3xl font-bold text-red-400">
                          {testResult.incorrect_count}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">
                          Incorrect answers
                        </p>
                      </div>

                      <div className="bg-slate-500/10 border border-white/10 rounded-xl p-5 text-center">
                        <p className="text-3xl font-bold text-slate-300">
                          {testResult.unanswered_count}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">
                          Unanswered
                        </p>
                      </div>
                    </div>

                    <div className="mt-8 border-t border-white/[0.07] pt-6">
                      <div className="flex justify-between text-sm mb-3">
                        <span className="text-slate-400">Total questions</span>
                        <span className="font-semibold">
                          {testResult.total_questions}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm mb-3">
                        <span className="text-slate-400">Maximum marks</span>
                        <span className="font-semibold">
                          {testResult.maximum_marks}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Marks obtained</span>
                        <span className="font-semibold text-violet-300">
                          {testResult.score}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* QUESTION REVIEW HEADER */}
                  <div className="mt-10 mb-6">
                    <p className="text-xs text-violet-400 uppercase tracking-widest">
                      Detailed analysis
                    </p>

                    <h2 className="text-xl md:text-2xl font-bold mt-2">
                      Question-by-question review
                    </h2>

                    <p className="text-sm text-slate-400 mt-2">
                      Review every answer, identify mistakes and understand
                      the correct concepts.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-4 mb-6 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                      <span className="text-slate-400">Correct answer</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm bg-red-500" />
                      <span className="text-slate-400">
                        Your incorrect answer
                      </span>
                    </div>
                  </div>

                  {questionReview.length === 0 ? (
                    <div className="bg-[#111827] border border-white/10 rounded-xl p-6 text-center">
                      <p className="text-slate-300">
                        Question review is unavailable for this attempt.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {questionReview.map((item, index) => (
                        <div
                          key={item.question_id}
                          className={`rounded-2xl border p-5 md:p-6 ${
                            item.status === "correct"
                              ? "bg-emerald-500/[0.04] border-emerald-500/30"
                              : item.status === "incorrect"
                                ? "bg-red-500/[0.04] border-red-500/30"
                                : "bg-[#111827] border-white/10"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                            <span className="text-sm font-semibold text-slate-300">
                              Question {index + 1}
                            </span>

                            <span
                              className={`text-xs font-semibold px-3 py-1.5 rounded-full ${
                                item.status === "correct"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : item.status === "incorrect"
                                    ? "bg-red-500/15 text-red-400"
                                    : "bg-slate-500/15 text-slate-400"
                              }`}
                            >
                              {item.status === "correct"
                                ? "✓ Correct"
                                : item.status === "incorrect"
                                  ? "✕ Incorrect"
                                  : "Not attempted"}
                            </span>
                          </div>

                          <div className="text-sm md:text-base font-medium text-white leading-8 whitespace-pre-wrap">
                            {item.question_text}
                          </div>

                          <div className="space-y-3 mt-6">
                            {["A", "B", "C", "D"].map((option) => {
                              const isCorrectOption =
                                item.correct_answer === option;

                              const isSelectedOption =
                                item.selected_answer === option;

                              let optionStyle =
                                "bg-[#0D1322] border-white/[0.06] text-slate-400";

                              if (isCorrectOption) {
                                optionStyle =
                                  "bg-emerald-500/10 border-emerald-500/40 text-emerald-300";
                              } else if (isSelectedOption) {
                                optionStyle =
                                  "bg-red-500/10 border-red-500/40 text-red-300";
                              }

                              return (
                                <div
                                  key={option}
                                  className={`p-3 md:p-4 rounded-xl border flex gap-3 items-start text-sm ${optionStyle}`}
                                >
                                  <span className="font-bold shrink-0">
                                    {option}.
                                  </span>

                                  <span className="flex-1 leading-6">
                                    {item.options?.[option]}
                                  </span>

                                  {isCorrectOption && (
                                    <span className="text-xs font-semibold shrink-0">
                                      ✓ Correct
                                    </span>
                                  )}

                                  {isSelectedOption && !isCorrectOption && (
                                    <span className="text-xs font-semibold shrink-0">
                                      Your answer
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="bg-[#0D1322] border border-white/[0.06] rounded-xl p-4">
                              <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-2">
                                Your answer
                              </p>

                              <p
                                className={`text-sm font-semibold ${
                                  item.status === "correct"
                                    ? "text-emerald-400"
                                    : item.status === "incorrect"
                                      ? "text-red-400"
                                      : "text-slate-400"
                                }`}
                              >
                                {item.selected_answer
                                  ? `${item.selected_answer}. ${item.selected_answer_text}`
                                  : "Not attempted"}
                              </p>
                            </div>

                            <div className="bg-[#0D1322] border border-white/[0.06] rounded-xl p-4">
                              <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-2">
                                Correct answer
                              </p>

                              <p className="text-sm font-semibold text-emerald-400">
                                {item.correct_answer}. {item.correct_answer_text}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5 rounded-xl bg-[#0D1322] border border-violet-500/20 p-4 md:p-5">
                            <div className="flex items-center gap-2 mb-3">
                              <span>💡</span>
                              <p className="text-xs uppercase tracking-widest text-violet-400 font-semibold">
                                Explanation
                              </p>
                            </div>

                            <div className="text-sm leading-7 text-slate-300 whitespace-pre-wrap">
                              {item.explanation ||
                                "No explanation available for this question."}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 mt-5">
                            <span className="text-xs text-slate-500">
                              Topic:{" "}
                              <span className="text-slate-300">
                                {item.topic || "General"}
                              </span>
                            </span>

                            <span
                              className={`text-xs font-semibold ${
                                Number(item.marks_awarded) > 0
                                  ? "text-emerald-400"
                                  : Number(item.marks_awarded) < 0
                                    ? "text-red-400"
                                    : "text-slate-400"
                              }`}
                            >
                              Marks awarded: {item.marks_awarded}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* RESULT NAVIGATION */}
                  <div className="mt-10 space-y-3">
                    <button
                      onClick={backToTests}
                      className="w-full py-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold transition"
                    >
                      Back to Daily NEET Tests
                    </button>

                    <button
                      onClick={() => {
                        setActivePage("chat");
                        setTestResult(null);
                        setQuestionReview([]);
                      }}
                      className="w-full py-3 rounded-xl border border-white/10 hover:border-violet-500/40 text-sm text-slate-300 transition"
                    >
                      Return to AI Tutor
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PERFORMANCE DASHBOARD */}
            {activePage === "performance" && (
              <div className="flex-1 overflow-y-auto px-4 md:px-8 py-8">
                <div className="max-w-6xl mx-auto">

                  {/* PAGE HEADER */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                    <div>
                      <p className="text-violet-400 text-xs uppercase tracking-widest mb-2">
                        Your learning analytics
                      </p>

                      <h1 className="text-2xl md:text-3xl font-bold">
                        Performance overview
                      </h1>

                      <p className="text-sm text-slate-400 mt-2">
                        Track your test results and identify topics that need improvement.
                      </p>
                    </div>

                    <button
                      onClick={loadPerformance}
                      disabled={performanceLoading}
                      className="px-4 py-2 rounded-xl border border-white/10 text-sm text-slate-300 hover:border-violet-500/50 disabled:opacity-50"
                    >
                      {performanceLoading ? "Refreshing..." : "↻ Refresh"}
                    </button>
                  </div>

                  {/* ERROR */}
                  {performanceError && (
                    <div className="mb-6 bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-sm text-red-300">
                      {performanceError}
                    </div>
                  )}

                  {/* LOADING AND DASHBOARD */}
                  {performanceLoading && !performance ? (
                    <div className="text-center py-20 text-slate-400">
                      Loading your performance...
                    </div>
                  ) : performance ? (
                    <>
                      {/* OVERALL STATISTICS */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
                        {[
                          {
                            label: "Tests completed",
                            value:
                              performance.overall?.tests_completed ?? 0,
                            icon: "📝",
                            suffix: "",
                          },
                          {
                            label: "Average score",
                            value: Number(
                              performance.overall?.average_score ?? 0
                            ).toFixed(2),
                            icon: "📈",
                            suffix: "%",
                          },
                          {
                            label: "Accuracy",
                            value: Number(
                              performance.overall?.accuracy ?? 0
                            ).toFixed(2),
                            icon: "🎯",
                            suffix: "%",
                          },
                          {
                            label: "Best score",
                            value: Number(
                              performance.overall?.best_score ?? 0
                            ).toFixed(2),
                            icon: "🏆",
                            suffix: "%",
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5"
                          >
                            <div className="flex items-center justify-between">
                              <p className="text-xs text-slate-400">
                                {item.label}
                              </p>
                              <span className="text-xl">{item.icon}</span>
                            </div>

                            <p className="text-2xl md:text-3xl font-bold text-violet-300 mt-4 tabular-nums">
                              {item.value}
                              {item.suffix}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* ANSWER SUMMARY */}
                      <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 md:p-6 mb-8">
                        <h2 className="font-semibold text-lg">
                          Answer summary
                        </h2>

                        <p className="text-xs text-slate-500 mt-1">
                          Totals across all completed tests
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-4">
                            <p className="text-2xl font-bold text-emerald-400">
                              {performance.overall?.total_correct ?? 0}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                              Correct answers
                            </p>
                          </div>

                          <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4">
                            <p className="text-2xl font-bold text-red-400">
                              {performance.overall?.total_incorrect ?? 0}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                              Incorrect answers
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-500/10 border border-white/10 p-4">
                            <p className="text-2xl font-bold text-slate-300">
                              {performance.overall?.total_unanswered ?? 0}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                              Unanswered
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* SUBJECT-WISE PERFORMANCE */}
                      <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 md:p-6 mb-8">
                        <h2 className="font-semibold text-lg">
                          Subject-wise performance
                        </h2>

                        <p className="text-xs text-slate-500 mt-1">
                          Average score and accuracy for each subject
                        </p>

                        {(!performance.subject_performance ||
                          performance.subject_performance.length === 0) ? (
                          <p className="text-sm text-slate-500 mt-6">
                            Complete a test to see subject-wise performance.
                          </p>
                        ) : (
                          <div className="space-y-6 mt-6">
                            {["Biology", "Physics", "Chemistry"].map(
                              (name) => {
                                const item =
                                  performance.subject_performance.find(
                                    (subjectItem) =>
                                      subjectItem.subject === name
                                  );

                                if (!item) {
                                  return (
                                    <div key={name}>
                                      <div className="flex justify-between items-center mb-2">
                                        <span className="text-sm font-medium">
                                          {name}
                                        </span>

                                        <span className="text-xs text-slate-500">
                                          No tests yet
                                        </span>
                                      </div>

                                      <div className="h-2 rounded-full bg-white/5" />
                                    </div>
                                  );
                                }

                                const score = Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    Number(item.average_score) || 0
                                  )
                                );

                                return (
                                  <div key={name}>
                                    <div className="flex flex-wrap justify-between gap-2 mb-2">
                                      <span className="text-sm font-medium">
                                        {name}
                                      </span>

                                      <span className="text-xs text-slate-400">
                                        {score.toFixed(2)}% average ·{" "}
                                        {Number(item.accuracy).toFixed(2)}%
                                        accuracy · {item.tests_completed} tests
                                      </span>
                                    </div>

                                    <div className="h-2.5 rounded-full bg-white/5 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-violet-500 transition-all"
                                        style={{
                                          width: `${score}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                );
                              }
                            )}
                          </div>
                        )}
                      </div>

                      {/* TOPICS TO IMPROVE */}
                      <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 md:p-6 mb-8">
                        <h2 className="font-semibold text-lg">
                          Topics to improve
                        </h2>

                        <p className="text-xs text-slate-500 mt-1">
                          Topics with lower accuracy based on attempted questions
                        </p>

                        {(!performance.weak_topics ||
                          performance.weak_topics.length === 0) ? (
                          <p className="text-sm text-slate-500 mt-6">
                            Not enough attempted questions to identify weak topics yet.
                          </p>
                        ) : (
                          <div className="space-y-3 mt-6">
                            {performance.weak_topics.map((item, index) => (
                              <div
                                key={`${item.subject}-${item.topic}-${index}`}
                                className="rounded-xl bg-[#0D1322] border border-white/[0.06] p-4"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] uppercase tracking-wider text-violet-400">
                                      {item.subject}
                                    </span>

                                    <h3 className="text-sm font-medium text-slate-200 mt-1">
                                      {item.topic}
                                    </h3>
                                  </div>

                                  <div className="text-left sm:text-right">
                                    <p className="text-sm font-semibold text-red-300">
                                      {Number(item.accuracy).toFixed(1)}%
                                      accuracy
                                    </p>

                                    <p className="text-[11px] text-slate-500 mt-1">
                                      {item.correct_answers} correct ·{" "}
                                      {item.incorrect_answers} incorrect ·{" "}
                                      {item.questions_attempted} attempted
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* RECENT TEST HISTORY */}
                      <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-5 md:p-6">
                        <h2 className="font-semibold text-lg">
                          Recent test history
                        </h2>

                        <p className="text-xs text-slate-500 mt-1">
                          Your latest 20 completed attempts
                        </p>

                        {(!performance.recent_tests ||
                          performance.recent_tests.length === 0) ? (
                          <p className="text-sm text-slate-500 mt-6">
                            No completed tests yet.
                          </p>
                        ) : (
                          <div className="overflow-x-auto mt-5">
                            <table className="w-full text-left min-w-[620px]">
                              <thead>
                                <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-white/10">
                                  <th className="py-3 pr-4">Test</th>
                                  <th className="py-3 px-3">Subject</th>
                                  <th className="py-3 px-3">Score</th>
                                  <th className="py-3 px-3">Percentage</th>
                                  <th className="py-3 pl-3">Date</th>
                                </tr>
                              </thead>

                              <tbody>
                                {performance.recent_tests.map((item) => (
                                  <tr
                                    key={item.attempt_id}
                                    className="border-b border-white/[0.05] last:border-0 text-xs"
                                  >
                                    <td className="py-4 pr-4">
                                      <p className="font-medium text-slate-200">
                                        {item.title}
                                      </p>

                                      <p className="text-[10px] text-slate-500 mt-1">
                                        {item.correct_count} correct ·{" "}
                                        {item.incorrect_count} incorrect ·{" "}
                                        {item.unanswered_count} unanswered
                                      </p>
                                    </td>

                                    <td className="py-4 px-3 text-slate-400">
                                      {item.subject}
                                    </td>

                                    <td className="py-4 px-3 text-slate-200 font-semibold tabular-nums">
                                      {item.score}/
                                      {Number(item.total_questions) * 4}
                                    </td>

                                    <td className="py-4 px-3 text-violet-300 tabular-nums">
                                      {Number(item.percentage).toFixed(2)}%
                                    </td>

                                    <td className="py-4 pl-3 text-slate-500">
                                      {item.completed_at
                                        ? new Date(
                                            item.completed_at
                                          ).toLocaleDateString()
                                        : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="bg-[#111827] border border-white/[0.07] rounded-2xl p-8 text-center">
                      <p className="text-slate-400 text-sm">
                        Performance data is not available yet.
                      </p>

                      <button
                        onClick={loadPerformance}
                        className="mt-4 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm"
                      >
                        Try again
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

          </section>
        </main>
      );
}

