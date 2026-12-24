
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const API = "https://krikbuzz-live-fjsk.onrender.com/api";
const MATCH_ID = "demo";

type Score = {
  matchId: string;
  title: string;
  battingTeam: string;
  innings: number;
  inningsLabel: string;
  runs: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
};

type Ball = {
  id: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  runs: number;
  isWicket: boolean;
  isLegal: boolean;
  commentary?: string | null;
};

type ChatMessage = {
  id: string;
  text: string;
  user?: { name?: string };
  createdAt?: string;
};

type LeaderboardEntry = {
  userId?: string;
  name?: string;
  points?: number;
  rank?: number;
};

export default function Home() {
  const [score, setScore] = useState<Score | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [token, setToken] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("fan2026@example.com");
  const [password, setPassword] = useState("");

  const [activeTab, setActiveTab] = useState("Overview");
  const [prediction, setPrediction] = useState("SIX_TO_TEN");
  const [chatText, setChatText] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");

  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState(false);
  const [notice, setNotice] = useState("");
  const [loginError, setLoginError] = useState("");

  const lastSeqRef = useRef(0);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const fetchScore = useCallback(async () => {
    try {
      const response = await fetch(`${API}/matches/${MATCH_ID}/score`);

      if (!response.ok) throw new Error("Score request failed");

      const data = await response.json();
      setScore(data.score);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBalls = useCallback(async () => {
    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/balls?since=0`
      );

      if (!response.ok) return;

      const data = await response.json();
      const recentBalls: Ball[] = (data.balls || []).slice(-30);

      setBalls(recentBalls);

      if (recentBalls.length) {
        lastSeqRef.current = Math.max(
          lastSeqRef.current,
          ...recentBalls.map((ball) => ball.seq)
        );
      }
    } catch {
      console.error("Unable to fetch balls");
    }
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/leaderboard`
      );

      if (!response.ok) return;

      const data = await response.json();

      setLeaderboard(
        Array.isArray(data)
          ? data
          : data.leaderboard || data.entries || []
      );
    } catch {
      console.error("Unable to fetch leaderboard");
    }
  }, []);

  const fetchChat = useCallback(async () => {
    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/chat`
      );

      if (!response.ok) return;

      const data = await response.json();
      setMessages(data.messages || []);
    } catch {
      console.error("Unable to fetch chat");
    }
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem("krikbuzz_token");
    const savedName = localStorage.getItem("krikbuzz_name");

    if (savedToken) setToken(savedToken);
    if (savedName) setUserName(savedName);
  }, []);

  useEffect(() => {
    fetchScore();
    fetchLeaderboard();
    fetchChat();

    const timer = window.setInterval(() => {
      fetchScore();
      fetchLeaderboard();
      fetchChat();
    }, 5000);

    return () => window.clearInterval(timer);
  }, [fetchScore, fetchBalls, fetchLeaderboard, fetchChat]);

  // WebSocket: load history first, then connect and replay from the latest seq.
  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let historyLoaded = false;
    let connecting = false;

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        void connect();
      }, 2500);
    };

    const connect = async () => {
      if (cancelled || connecting) return;
      connecting = true;

      try {
        // Do not open the socket with since=0 while the initial history is loading.
        if (!historyLoaded) {
          await fetchBalls();
          historyLoaded = true;
        }

        if (cancelled) return;

        const currentSocket = new WebSocket(
         `wss://krikbuzz-live-fjsk.onrender.com/ws?matchId=${MATCH_ID}&since=${lastSeqRef.current}`
        );
        socket = currentSocket;

        currentSocket.onopen = () => {
          console.log(
            `Krikbuzz WebSocket connected (replay after seq ${lastSeqRef.current})`
          );
        };

        currentSocket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);

            if (payload.type === "ball") {
              const incoming = payload.data as Ball;
              if (!incoming || typeof incoming.seq !== "number") return;

              lastSeqRef.current = Math.max(lastSeqRef.current, incoming.seq);

              setBalls((previous) => {
                if (previous.some((ball) => ball.seq === incoming.seq)) {
                  return previous;
                }
                return [...previous, incoming].slice(-30);
              });

              void fetchScore();
            }

            if (payload.type === "commentary") {
              setBalls((previous) =>
                previous.map((ball) =>
                  ball.id === payload.data.ballId
                    ? { ...ball, commentary: payload.data.commentary }
                    : ball
                )
              );
            }

            if (payload.type === "chat") {
              void fetchChat();
            }
          } catch {
            console.error("Unable to process WebSocket message");
          }
        };

        currentSocket.onclose = () => {
          if (socket === currentSocket) socket = null;
          scheduleReconnect();
        };

        currentSocket.onerror = () => {
          // onclose owns reconnection; avoid starting a second connection here.
          currentSocket.close();
        };
      } catch (error) {
        console.error("WebSocket connection setup failed:", error);
        scheduleReconnect();
      } finally {
        connecting = false;
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      const activeSocket = socket;
      socket = null;
      if (activeSocket && activeSocket.readyState < WebSocket.CLOSING) {
        activeSocket.close();
      }
    };
  }, [fetchBalls, fetchScore, fetchChat]);

  // LOGIN
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setNotice("");

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      localStorage.setItem("krikbuzz_token", data.token);
      localStorage.setItem("krikbuzz_name", data.user.name);

      setToken(data.token);
      setUserName(data.user.name);
      setPassword("");
      setNotice("Successfully logged in!");
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : "Login failed"
      );
    }
  }

  // LOGOUT
  function logout() {
    localStorage.removeItem("krikbuzz_token");
    localStorage.removeItem("krikbuzz_name");

    setToken("");
    setUserName("");
    setNotice("You have logged out.");
  }

  // PREDICTIONS - FIXED INNINGS AND OVER CALCULATION
  async function submitPrediction(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!token || !score) {
      setNotice("Please log in before submitting a prediction.");
      return;
    }

    const inningsFinished =
      score.legalBalls >= 120 || score.wickets >= 10;

    const nextInnings = inningsFinished
      ? score.innings === 1
        ? 2
        : 1
      : score.innings;

    const nextOver = inningsFinished
      ? 1
      : Math.floor(score.legalBalls / 6) + 1;

    if (nextOver > 20) {
      setNotice("This innings has finished. Waiting for the next innings.");
      return;
    }

    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/predictions`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            innings: nextInnings,
            over: nextOver,
            bucket: prediction,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Prediction failed");
      }

      setNotice(
        `Prediction submitted for Innings ${nextInnings}, Over ${nextOver}!`
      );

      fetchLeaderboard();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Prediction failed"
      );
    }
  }

  // CHAT
  async function sendChat(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token) {
      setNotice("Please log in to send a message.");
      return;
    }

    if (!chatText.trim()) return;

    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/chat`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ text: chatText.trim() }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Message failed");
      }

      setChatText("");
      setNotice("Message sent successfully!");
      fetchChat();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Message failed"
      );
    }
  }

  // ASK MATCH
  async function askMatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token) {
      setNotice("Please log in to use Ask the Match.");
      return;
    }

    if (!question.trim()) return;

    setAnswer("Thinking...");

    try {
      const response = await fetch(
        `${API}/matches/${MATCH_ID}/ask`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ question: question.trim() }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to answer right now");
      }

      setAnswer(data.answer || "No answer was returned.");
    } catch (error) {
      setAnswer(
        error instanceof Error
          ? error.message
          : "Unable to answer right now."
      );
    }
  }

  const tabs = [
    "Overview",
    "Commentary",
    "Predictions",
    "Leaderboard",
    "Fan Zone",
    "Ask Match",
  ];

  const currentOver = score
    ? `${Math.floor(score.legalBalls / 6)}.${score.legalBalls % 6}`
    : "0.0";

  return (
    <main className="krikbuzz-shell min-h-screen bg-[#080d19] text-white">
      <style>{`
        .krikbuzz-shell {
          min-height: 100vh;
          background:
            radial-gradient(ellipse at 12% 0%, rgba(16,185,129,.13), transparent 34%),
            radial-gradient(ellipse at 92% 12%, rgba(14,165,233,.09), transparent 30%),
            #070b14;
          color: #f8fafc;
        }
        .krikbuzz-shell > header {
          position: sticky; top: 0; z-index: 50;
          background: rgba(7,11,20,.82);
          border-bottom: 1px solid rgba(148,163,184,.14);
          backdrop-filter: blur(18px);
        }
        .krikbuzz-shell > header > div { min-height: 76px; }
        .krikbuzz-shell > header h1 { letter-spacing: -.045em; }
        .krikbuzz-shell > header h1 + p { font-size: 9px; }
        .krikbuzz-shell > header div div:first-child > div:first-child {
          border-radius: 15px;
          background: linear-gradient(145deg,#6ee7b7,#10b981 58%,#0f766e);
          box-shadow: 0 8px 28px rgba(16,185,129,.2);
        }
        .krikbuzz-shell > div { padding-top: 42px; }
        .krikbuzz-shell h2 { letter-spacing: -.055em; line-height: 1.04; }
        .krikbuzz-shell h2 + p { max-width: 620px; line-height: 1.7; }
        .krikbuzz-shell section {
          border-color: rgba(148,163,184,.15) !important;
          box-shadow: 0 18px 55px rgba(0,0,0,.16);
        }
        .krikbuzz-shell section:not(:first-of-type) > div,
        .krikbuzz-shell section > div.rounded-2xl {
          border-color: rgba(148,163,184,.13);
        }
        .krikbuzz-shell section h3 { letter-spacing: -.025em; }
        .krikbuzz-shell nav {
          position: sticky; top: 76px; z-index: 35;
          padding: 12px 0 14px;
          background: linear-gradient(180deg,rgba(7,11,20,.97),rgba(7,11,20,.88));
          backdrop-filter: blur(14px);
          border-color: rgba(148,163,184,.14);
          overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none;
        }
        .krikbuzz-shell nav::-webkit-scrollbar { display:none; }
        .krikbuzz-shell nav button { flex: 0 0 auto; border: 1px solid rgba(148,163,184,.12); }
        .krikbuzz-shell button { transition: transform .18s ease, filter .18s ease, background .18s ease; }
        .krikbuzz-shell button:hover { filter: brightness(1.08); }
        .krikbuzz-shell button:active { transform: scale(.98); }
        .krikbuzz-shell input, .krikbuzz-shell textarea, .krikbuzz-shell select {
          min-height: 46px; border-color: rgba(148,163,184,.2) !important;
          background-color: rgba(2,6,23,.58) !important;
          color: #f8fafc; transition: border-color .18s ease, box-shadow .18s ease;
        }
        .krikbuzz-shell textarea { min-height: 110px; }
        .krikbuzz-shell input:focus, .krikbuzz-shell textarea:focus, .krikbuzz-shell select:focus {
          border-color: rgba(52,211,153,.75) !important;
          box-shadow: 0 0 0 3px rgba(16,185,129,.11); outline: none;
        }
        .krikbuzz-shell footer { border-top: 1px solid rgba(148,163,184,.1); }
        @media (max-width: 640px) {
          .krikbuzz-shell > div { padding-top: 30px; }
          .krikbuzz-shell h2 { font-size: 2.55rem; }
          .krikbuzz-shell section:first-of-type { border-radius: 24px; }
          .krikbuzz-shell nav { top: 76px; margin-left: -1.25rem; margin-right: -1.25rem; padding-left: 1.25rem; padding-right: 1.25rem; }
          .krikbuzz-shell .match-scoreboard { padding: 1.1rem; }
          .krikbuzz-shell .match-scoreboard > div.relative.my-6 { margin-top: 1.1rem; margin-bottom: 1.1rem; }
        }
      `}</style>
      {/* HEADER */}
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-400 text-2xl font-black text-slate-950">
              K
            </div>

            <div>
              <h1 className="text-xl font-black">
                KRIKBUZZ <span className="text-emerald-400">LIVE</span>
              </h1>
              <p className="text-[10px] tracking-[0.3em] text-slate-400">
                CRICKET. CONNECTED.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full border px-3 py-2 text-xs font-bold ${
                apiOnline
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                  : "border-red-400/30 bg-red-400/10 text-red-300"
              }`}
            >
              ● {apiOnline ? "LIVE API CONNECTED" : "API OFFLINE"}
            </span>

            {token ? (
              <button
                onClick={logout}
                className="rounded-full bg-slate-700 px-4 py-2 text-sm"
              >
                {userName} · Logout
              </button>
            ) : (
              <span className="rounded-full bg-slate-700 px-4 py-2 text-sm">
                Guest
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-9">
        {/* INTRO */}
        <div className="mb-8">
          <p className="mb-3 text-xs font-bold tracking-[0.3em] text-emerald-400">
            MATCH CENTRE / DEMO
          </p>

          <h2 className="text-4xl font-black sm:text-5xl">
            The Live Arena<span className="text-emerald-400">.</span>
          </h2>

          <p className="mt-3 text-slate-400">
            Every ball. Every moment. All in one place.
          </p>
        </div>

        {/* SCOREBOARD */}
        <section className="match-scoreboard relative overflow-hidden rounded-3xl border border-emerald-300/15 bg-gradient-to-br from-[#13283c] via-[#102638] to-[#0d302f] p-5 shadow-2xl sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-400/10 px-3 py-1.5 text-[11px] font-extrabold tracking-wide text-rose-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" /> LIVE MATCH
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-300">T20 · 20 OVERS</span>
              </div>
              <h3 className="mt-3 text-xl font-extrabold tracking-tight sm:text-2xl">
                {score?.title || "India vs Australia"}
              </h3>
              <p className="mt-1 text-xs text-slate-400">Live demo match centre</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/20 px-4 py-2 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Match ID</p>
              <p className="mt-0.5 text-sm font-bold text-slate-100">demo</p>
            </div>
          </div>

          {loading ? (
            <div className="relative py-16 text-center text-sm text-slate-400">
              <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-400 align-[-3px]" />
              Loading live score...
            </div>
          ) : score ? (
            <>
              <div className="relative my-6 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr] md:gap-4">
                <div className="rounded-2xl border border-emerald-300/20 bg-slate-950/25 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-extrabold tracking-[0.16em] text-emerald-200">{score.battingTeam?.toUpperCase()}</p>
                    <span className="rounded-full bg-emerald-300/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">BATTING</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{score.inningsLabel}</p>
                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className="text-6xl font-black leading-none tracking-[-0.07em] text-white sm:text-7xl">{score.runs}</span>
                    <span className="text-3xl font-bold text-slate-400">/{score.wickets}</span>
                  </div>
                  <p className="mt-3 text-xs font-medium text-slate-400">{score.overs} overs completed</p>
                </div>

                <div className="flex items-center justify-center py-1 md:px-1">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-xs font-black tracking-widest text-slate-300 shadow-inner">VS</div>
                </div>

                <div className="flex flex-col justify-center rounded-2xl border border-white/10 bg-slate-950/15 p-5 sm:p-6 md:items-end md:text-right">
                  <p className="text-xs font-extrabold tracking-[0.16em] text-slate-300">{score.battingTeam === "India" ? "AUSTRALIA" : "INDIA"}</p>
                  <p className="mt-2 text-xs text-slate-500">Opposition</p>
                  <p className="mt-3 text-4xl font-black tracking-tight text-slate-500">—</p>
                  <p className="mt-2 text-xs text-slate-400">Waiting for innings</p>
                </div>
              </div>

              <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-slate-950/25 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Overs</p>
                  <p className="mt-1 text-lg font-extrabold text-white">{score.overs}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/25 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Run rate</p>
                  <p className="mt-1 text-lg font-extrabold text-white">{Number(score.runRate).toFixed(2)}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/25 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Current over</p>
                  <p className="mt-1 text-lg font-extrabold text-white">{currentOver}</p>
                </div>
                <div className="rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300/70">Innings</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-300">{score.inningsLabel}</p>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/10 bg-emerald-300/[0.06] px-4 py-3">
                <p className="text-xs font-semibold text-emerald-200">{score.inningsLabel} · {score.battingTeam} batting</p>
                <p className="text-[11px] text-slate-400">Score refreshes automatically</p>
              </div>
            </>
          ) : (
            <p className="relative py-16 text-center text-sm text-red-300">
              Unable to load score. Check your backend.
            </p>
          )}
        </section>

        {/* NOTICE */}
        {notice && (
          <div className="mt-5 flex justify-between rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
            {notice}
            <button onClick={() => setNotice("")}>✕</button>
          </div>
        )}

        {/* NAVIGATION */}
        <nav className="mt-8 flex flex-wrap gap-2 border-b border-white/10 pb-4">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-3 text-sm font-semibold transition ${
                activeTab === tab
                  ? "bg-emerald-400 text-slate-950"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>

        {/* OVERVIEW */}
        {activeTab === "Overview" && (
          <section className="mt-7 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="mb-5 text-xl font-bold">
                Recent Deliveries
              </h3>

              <div className="flex flex-wrap gap-2">
                {[...balls].slice(-12).reverse().map((ball) => (
                  <span
                    key={ball.seq}
                    className={`flex h-11 min-w-11 items-center justify-center rounded-lg px-3 font-bold ${
                      ball.isWicket
                        ? "bg-rose-500 text-white"
                        : ball.runs === 4 || ball.runs === 6
                          ? "bg-emerald-400 text-slate-950"
                          : "bg-slate-700 text-white"
                    }`}
                  >
                    {ball.isWicket ? "W" : ball.runs}
                  </span>
                ))}

                {!balls.length && (
                  <p className="text-slate-400">
                    Waiting for deliveries...
                  </p>
                )}
              </div>

              <p className="mt-5 text-xs text-slate-500">
                Latest deliveries first · Green = boundary · Red = wicket
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="mb-5 text-xl font-bold">
                Match Information
              </h3>

              <div className="space-y-4 text-sm text-slate-300">
                <p className="flex justify-between">
                  <span>Match ID</span>
                  <strong>demo</strong>
                </p>

                <p className="flex justify-between">
                  <span>Innings</span>
                  <strong>{score?.innings ?? "—"}</strong>
                </p>

                <p className="flex justify-between">
                  <span>Overs</span>
                  <strong>{score?.overs ?? "—"}</strong>
                </p>

                <p className="flex justify-between">
                  <span>Run Rate</span>
                  <strong>
                    {score ? Number(score.runRate).toFixed(2) : "—"}
                  </strong>
                </p>

                <p className="flex justify-between">
                  <span>Latest Ball Sequence</span>
                  <strong>{lastSeqRef.current || "—"}</strong>
                </p>
              </div>
            </div>
          </section>
        )}

        {/* COMMENTARY */}
        {activeTab === "Commentary" && (
          <section className="mt-7 rounded-2xl border border-white/10 bg-[#101a2b] p-6">
            <h3 className="mb-5 text-xl font-bold">
              AI Ball-by-Ball Commentary
            </h3>

            <div className="space-y-3">
              {[...balls].reverse().map((ball) => (
                <div
                  key={ball.seq}
                  className="rounded-xl border border-white/5 bg-slate-900/70 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-emerald-300">
                    <span>
  Innings {((ball.innings - 1) % 2) + 1} · {ball.over}.{ball.ballInOver}
</span>

                    <strong>
                      {ball.isWicket
                        ? "WICKET"
                        : `${ball.runs} RUN${ball.runs === 1 ? "" : "S"}`}
                    </strong>
                  </div>

                  <p className="mt-3 text-sm leading-6 text-slate-200">
                    {ball.commentary ||
                      "AI commentary is being generated..."}
                  </p>
                </div>
              ))}

              {!balls.length && (
                <p className="text-slate-400">
                  No deliveries available.
                </p>
              )}
            </div>
          </section>
        )}

        {/* PREDICTIONS */}
        {activeTab === "Predictions" && (
          <section className="mt-7 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="text-xl font-bold">
                Predict the Next Over
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                Select the total runs you expect in the next available over.
              </p>

              <form
                onSubmit={submitPrediction}
                className="mt-6 space-y-4"
              >
                <select
                  value={prediction}
                  onChange={(event) => setPrediction(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-white"
                >
                  <option value="ZERO_TO_FIVE">0–5 Runs</option>
                  <option value="SIX_TO_TEN">6–10 Runs</option>
                  <option value="ELEVEN_PLUS">11+ Runs</option>
                </select>

                <button className="w-full rounded-xl bg-emerald-400 px-5 py-3 font-bold text-slate-950 hover:bg-emerald-300">
                  Submit Prediction
                </button>
              </form>

              <p className="mt-3 text-xs text-slate-500">
                Login required · One prediction per over.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="text-xl font-bold">Scoring System</h3>

              <div className="mt-6 space-y-5 text-sm text-slate-300">
                <p className="flex justify-between">
                  <span>Exact bucket</span>
                  <strong className="text-emerald-400">10 Points</strong>
                </p>

                <p className="flex justify-between">
                  <span>Adjacent bucket</span>
                  <strong className="text-emerald-400">3 Points</strong>
                </p>

                <p className="flex justify-between">
                  <span>Incorrect bucket</span>
                  <strong>0 Points</strong>
                </p>
              </div>
            </div>
          </section>
        )}

        {/* LEADERBOARD */}
        {activeTab === "Leaderboard" && (
          <section className="mt-7 rounded-2xl border border-white/10 bg-[#101a2b] p-6">
            <h3 className="mb-6 text-xl font-bold">
              Fan Leaderboard
            </h3>

            {leaderboard.length ? (
              <div className="space-y-3">
                {leaderboard.map((entry, index) => (
                  <div
                    key={entry.userId || index}
                    className="flex items-center justify-between rounded-xl bg-slate-900/70 p-4"
                  >
                    <span>
                      <strong className="mr-3 text-emerald-400">
                        #{entry.rank || index + 1}
                      </strong>
                      {entry.name || "Fan"}
                    </span>

                    <strong>{entry.points ?? 0} pts</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">
                No leaderboard points yet.
              </p>
            )}
          </section>
        )}

        {/* FAN ZONE */}
        {activeTab === "Fan Zone" && (
          <section className="mt-7 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="mb-5 text-xl font-bold">Fan Chat</h3>

              <div className="mb-5 max-h-80 space-y-3 overflow-y-auto">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className="rounded-xl bg-slate-900/70 p-3"
                  >
                    <p className="text-xs font-bold text-emerald-300">
                      {message.user?.name || "Fan"}
                    </p>

                    <p className="mt-2 text-sm text-slate-200">
                      {message.text}
                    </p>
                  </div>
                ))}

                {!messages.length && (
                  <p className="text-sm text-slate-400">
                    No messages yet. Start the conversation!
                  </p>
                )}
              </div>

              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  value={chatText}
                  onChange={(event) => setChatText(event.target.value)}
                  maxLength={500}
                  placeholder="Share your thoughts..."
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-emerald-400"
                />

                <button className="rounded-xl bg-emerald-400 px-4 font-bold text-slate-950">
                  Send
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#101a2b] p-6">
              <h3 className="mb-4 text-xl font-bold">
                Welcome to the Fan Zone
              </h3>

              <p className="text-sm leading-7 text-slate-400">
                Share your match reactions, discuss every delivery and
                connect with other cricket fans.
              </p>

              <p className="mt-5 text-sm text-emerald-300">
                {token
                  ? `Logged in as ${userName}`
                  : "Log in to join the conversation."}
              </p>
            </div>
          </section>
        )}

        {/* ASK MATCH */}
        {activeTab === "Ask Match" && (
          <section className="mt-7 max-w-3xl rounded-2xl border border-white/10 bg-[#101a2b] p-6">
            <h3 className="text-xl font-bold">Ask the Match</h3>

            <p className="mt-2 text-sm text-slate-400">
              Ask questions about the current match data.
            </p>

            <form
              onSubmit={askMatch}
              className="mt-6 flex flex-col gap-3 sm:flex-row"
            >
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="What is the current score?"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-emerald-400"
              />

              <button className="rounded-xl bg-emerald-400 px-6 py-3 font-bold text-slate-950">
                Ask AI
              </button>
            </form>

            {answer && (
              <div className="mt-6 rounded-xl bg-slate-900 p-5 text-sm leading-7 text-slate-200">
                {answer}
              </div>
            )}

            <p className="mt-4 text-xs text-slate-500">
              AI responses depend on Gemini API availability and quota.
            </p>
          </section>
        )}

        {/* LOGIN / ACCOUNT */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#101a2b] p-6">
          <h3 className="text-xl font-bold">
            {token ? "Your Account" : "Fan Login"}
          </h3>

          {token ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-emerald-300">
                Welcome back, {userName}!
              </p>

              <button
                onClick={logout}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/10"
              >
                Logout
              </button>
            </div>
          ) : (
            <form
              onSubmit={login}
              className="mt-5 grid gap-3 sm:grid-cols-3"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email"
                className="rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-emerald-400"
              />

              <input
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                className="rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-emerald-400"
              />

              <button className="rounded-xl bg-emerald-400 px-5 py-3 font-bold text-slate-950">
                Login
              </button>
            </form>
          )}

          {loginError && (
            <p className="mt-3 text-sm text-rose-300">
              {loginError}
            </p>
          )}

          {!token && (
            <p className="mt-3 text-xs text-slate-500">
              Use your registered fan account.
            </p>
          )}
        </section>

        {/* FOOTER */}
        <footer className="py-12 text-center text-xs tracking-widest text-slate-500">
          KRIKBUZZ LIVE · BUILT FOR EVERY CRICKET MOMENT
        </footer>
      </div>
    </main>
  );
}
