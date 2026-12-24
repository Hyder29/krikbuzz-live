
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const API = "https://krikbuzz-live-fjsk.onrender.com/api";;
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
    <main className="min-h-screen bg-[#080d19] text-white">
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
        <section className="overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#14263b] to-[#102b30] p-6 shadow-2xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="rounded-md bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-400">
                ● LIVE MATCH
              </span>

              <h3 className="mt-4 text-2xl font-bold">
                {score?.title || "India vs Australia"}
              </h3>

              <p className="mt-1 text-sm text-slate-400">
                T20 Demo Match · 20 Overs
              </p>
            </div>

            <p className="text-sm text-slate-400">
              Match ID <strong className="text-white">demo</strong>
            </p>
          </div>

          {loading ? (
            <div className="py-20 text-center text-slate-400">
              Loading live score...
            </div>
          ) : score ? (
            <>
              <div className="my-12 grid items-center gap-8 md:grid-cols-[1fr_auto_1fr]">
                <div>
                  <p className="text-sm font-bold tracking-widest text-slate-300">
                    {score.battingTeam?.toUpperCase()}
                  </p>

                  <p className="mt-2 text-sm text-slate-400">
                    {score.inningsLabel}
                  </p>

                  <p className="mt-3 text-6xl font-black sm:text-7xl">
                    {score.runs}
                    <span className="text-3xl text-slate-400">
                      /{score.wickets}
                    </span>
                  </p>

                  <p className="mt-2 text-sm text-slate-400">
                    {score.overs} Overs · RR{" "}
                    {Number(score.runRate).toFixed(2)}
                  </p>
                </div>

                <div className="hidden h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-white/5 font-black text-slate-400 md:flex">
                  VS
                </div>

                <div className="md:text-right">
                  <p className="text-sm font-bold tracking-widest text-slate-300">
                    {score.battingTeam === "India"
                      ? "AUSTRALIA"
                      : "INDIA"}
                  </p>

                  <p className="mt-2 text-sm text-slate-400">
                    Other innings
                  </p>

                  <p className="mt-3 text-4xl font-black text-slate-500">
                    —
                  </p>

                  <p className="mt-2 text-sm text-slate-400">
                    Current over: {currentOver}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-5 text-center">
                <p className="font-bold text-emerald-400">
                  {score.inningsLabel} · {score.battingTeam} batting
                </p>

                <p className="mt-2 text-sm text-slate-400">
                  Live score updates automatically.
                </p>
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-red-300">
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
                      Innings {ball.innings} · {ball.over}.{ball.ballInOver}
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
