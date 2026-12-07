import { useCallback, useEffect, useRef, useState } from "react";
import {
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
} from "lucide-react";

const API_URL = (
  import.meta.env.VITE_API_URL || "/api"
).replace(/\/$/, "");

const timeLabel = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const sameDay =
    date.toDateString() === now.toDateString();

  return sameDay
    ? date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
      });
};

const initialsFor = (name) =>
  String(name || "AgriConnect")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

export default function MessagesPage({ user }) {
  const myId = String(user?._id || user?.id || "");

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const bottomRef = useRef(null);
  const activeRef = useRef("");
  activeRef.current = activeId;

  const token = () => localStorage.getItem("agriconnect_token");

  const loadConversations = useCallback(async () => {
    const authToken = token();

    if (!authToken) {
      setLoadingList(false);
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/conversations`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            "Could not load conversations."
        );
      }

      const list = Array.isArray(data.conversations)
        ? data.conversations
        : [];

      setConversations(list);
      setActiveId((prev) =>
        prev ? prev : list[0]?._id || ""
      );
    } catch (err) {
      console.error("Load conversations error:", err);
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadMessages = useCallback(
    async (conversationId, { silent = false } = {}) => {
      const authToken = token();

      if (!conversationId || !authToken) return;

      if (!silent) setLoadingThread(true);

      try {
        const response = await fetch(
          `${API_URL}/conversations/${conversationId}/messages`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Could not load messages."
          );
        }

        if (activeRef.current !== conversationId) return;

        setMessages(
          Array.isArray(data.messages)
            ? data.messages
            : []
        );
      } catch (err) {
        if (!silent) {
          console.error("Load messages error:", err);
          setError(err.message);
        }
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    []
  );

  useEffect(() => {
    const openKey = localStorage.getItem(
      "agriconnect_open_conversation"
    );

    if (openKey) {
      localStorage.removeItem(
        "agriconnect_open_conversation"
      );
      setActiveId(openKey);
    }

    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return undefined;
    }

    setError("");
    setNotice("");
    loadMessages(activeId);

    const interval = setInterval(() => {
      if (!document.hidden) {
        loadMessages(activeId, { silent: true });
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  const activeConversation =
    conversations.find((item) => item._id === activeId) ||
    null;

  const counterparty = activeConversation
    ? (activeConversation.participants || []).find(
        (participant) =>
          String(participant?._id || participant) !==
          myId
      )
    : null;

  const sendMessage = async (event) => {
    event?.preventDefault();

    const text = draft.trim();

    if (!text || !activeId || sending) return;

    const authToken = token();

    if (!authToken) {
      setError(
        "Your session has expired. Please login again."
      );
      return;
    }

    setSending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `${API_URL}/conversations/${activeId}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ text }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Could not send message."
        );
      }

      setMessages((prev) => [...prev, data.message]);
      setDraft("");
      loadConversations();
    } catch (err) {
      console.error("Send message error:", err);
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const suggestReply = async () => {
    if (!activeId || suggesting) return;

    const authToken = token();

    if (!authToken) {
      setError(
        "Your session has expired. Please login again."
      );
      return;
    }

    setSuggesting(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `${API_URL}/conversations/${activeId}/assistant`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            instruction: draft.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            "Could not generate a suggestion."
        );
      }

      if (data.draft) {
        setDraft(data.draft);
        setNotice(
          "AI draft ready — review it before sending."
        );
      } else {
        setNotice(
          "The AI had no suggestion. Add a note and try again."
        );
      }
    } catch (err) {
      console.error("Suggest reply error:", err);
      setError(err.message);
    } finally {
      setSuggesting(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="mx-auto max-w-[1450px] space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Messages
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Chat with buyers and farmers without leaving
          AgriConnect.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* CONVERSATION LIST */}
        <div className="rounded-3xl border border-slate-200 bg-white p-2 shadow-sm">
          <div className="px-3 py-3">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">
              Conversations
            </p>
          </div>

          <div className="max-h-[calc(100vh-260px)] space-y-1 overflow-y-auto">
            {loadingList && (
              <div className="flex items-center justify-center py-10 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}

            {!loadingList &&
              conversations.length === 0 && (
                <div className="px-3 py-8 text-center text-sm text-slate-500">
                  No conversations yet. Open a match in
                  your AI Agent and tap
                  <span className="font-semibold text-slate-700">
                    {" "}
                    Open in-app chat
                  </span>
                  .
                </div>
              )}

            {conversations.map((conversation) => {
              const other = (
                conversation.participants || []
              ).find(
                (participant) =>
                  String(
                    participant?._id || participant
                  ) !== myId
              );

              const isActive =
                conversation._id === activeId;

              return (
                <button
                  key={conversation._id}
                  onClick={() => setActiveId(conversation._id)}
                  className={`flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left transition ${
                    isActive
                      ? "bg-emerald-50"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    {initialsFor(other?.name)}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {other?.name || "AgriConnect user"}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {timeLabel(
                          conversation.lastMessageAt
                        )}
                      </span>
                    </span>

                    <span className="mt-0.5 flex items-center gap-2">
                      <span className="truncate text-xs text-slate-500">
                        {conversation.lastMessage ||
                          conversation.subject ||
                          "No messages yet"}
                      </span>

                      {conversation.unread > 0 && (
                        <span className="ml-auto shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {conversation.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* THREAD */}
        <div className="flex min-h-[60vh] flex-col rounded-3xl border border-slate-200 bg-white shadow-sm">
          {!activeConversation && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center text-slate-500">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                <MessageSquare className="h-7 w-7" />
              </span>
              <p className="text-sm font-semibold text-slate-700">
                Select a conversation
              </p>
              <p className="max-w-sm text-sm">
                Your chats with farmers and buyers will
                appear here.
              </p>
            </div>
          )}

          {activeConversation && (
            <>
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {initialsFor(counterparty?.name)}
                </span>

                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {counterparty?.name ||
                      "AgriConnect user"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {counterparty?.role
                      ? `${counterparty.role} • `
                      : ""}
                    {activeConversation.subject ||
                      "AgriConnect deal"}
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5 sm:px-6">
                {loadingThread && (
                  <div className="flex justify-center py-6 text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                )}

                {!loadingThread &&
                  messages.length === 0 && (
                    <div className="mx-auto max-w-md rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                      No messages yet. Say hello or ask
                      the AI to draft the first message.
                    </div>
                  )}

                {messages.map((message) => {
                  const mine =
                    String(message.sender || "") ===
                    myId;
                  const assistant =
                    message.senderRole === "assistant";

                  if (assistant) {
                    return (
                      <div
                        key={message._id}
                        className="mx-auto max-w-lg rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                      >
                        <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-600">
                          <Sparkles className="h-3.5 w-3.5" />
                          AI draft
                        </span>
                        {message.text}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={message._id}
                      className={`flex ${
                        mine
                          ? "justify-end"
                          : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-6 shadow-sm ${
                          mine
                            ? "rounded-br-md bg-emerald-600 text-white"
                            : "rounded-bl-md bg-slate-100 text-slate-800"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">
                          {message.text}
                        </p>
                        <p
                          className={`mt-1 text-right text-[10px] ${
                            mine
                              ? "text-emerald-100"
                              : "text-slate-400"
                          }`}
                        >
                          {timeLabel(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}

                <div ref={bottomRef} />
              </div>

              <div className="border-t border-slate-100 px-4 py-4 sm:px-6">
                {error && (
                  <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                    {error}
                  </p>
                )}

                {notice && (
                  <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                    {notice}
                  </p>
                )}

                <form
                  onSubmit={sendMessage}
                  className="flex items-end gap-2"
                >
                  <textarea
                    value={draft}
                    onChange={(event) =>
                      setDraft(event.target.value)
                    }
                    onKeyDown={handleKeyDown}
                    rows={2}
                    placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
                    className="max-h-40 min-h-[52px] flex-1 resize-y rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  />

                  <button
                    type="button"
                    onClick={suggestReply}
                    disabled={suggesting}
                    title="Ask the AI to draft a reply"
                    className="grid h-[52px] w-[52px] place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {suggesting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Sparkles className="h-5 w-5" />
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="grid h-[52px] w-[52px] place-items-center rounded-2xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Send className="h-5 w-5" />
                    )}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
