"use client";

import {
  AlertCircle,
  Headset,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CallRecordsPanel } from "@/components/CallRecordsPanel";
import { VoiceControlPanel } from "@/components/VoiceControlPanel";
import { getInitialOrders } from "@/lib/aura-data";
import { MicPcmCapture, PcmAudioPlayer } from "@/lib/audio";
import { scoreCallQuality } from "@/lib/quality-scorer";
import { executeAriaTool } from "@/lib/tools";
import {
  DEFAULT_VOICE_SETTINGS,
  type CallRecord,
  type HandoffSummary,
  type OrderRecord,
  type ToolCallLog,
  type TranscriptEntry,
  type VoiceSettings,
} from "@/lib/types";

type CallStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

const STORAGE_KEYS = {
  settings: "aura_aria_voice_settings_v1",
  orders: "aura_aria_orders_v1",
  history: "aura_aria_call_history_v1",
};

function inferIntent(transcript: TranscriptEntry[], toolLogs: ToolCallLog[]): string {
  if (toolLogs.some((t) => t.name === "cancel_order")) return "CANCEL_ORDER";
  if (toolLogs.some((t) => t.name === "transfer_to_human")) return "HUMAN_HANDOFF";
  if (toolLogs.some((t) => t.name === "get_order_details")) return "ORDER_STATUS";
  const allCustomer = transcript
    .filter((t) => t.speaker === "customer")
    .map((t) => t.text.toLowerCase())
    .join(" ");
  if (/cancel|radd/.test(allCustomer)) return "CANCEL_ORDER";
  if (/return|refund|exchange/.test(allCustomer)) return "RETURN_QUERY";
  if (/damaged|broken|cracked|leaking|defective/.test(allCustomer))
    return "DAMAGED_ITEM";
  if (/shipping|delivery|cod|cash on delivery/.test(allCustomer))
    return "POLICY_QUERY";
  return "GENERAL_INQUIRY";
}

function inferLanguage(
  transcript: TranscriptEntry[],
  setting: VoiceSettings["language"],
): string {
  if (setting !== "Auto-detect") return setting;
  const text = transcript.map((t) => t.text).join(" ");
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasHinglish = /\b(mera|meri|karo|nahi|hai|kya|order|please|bhai|ji|karna|cancel)\b/i.test(
    text,
  );
  if (hasDevanagari && /[a-zA-Z]{3,}/.test(text)) return "Hinglish";
  if (hasDevanagari) return "Hindi";
  if (hasHinglish) return "Hinglish";
  return "English";
}

function inferSentiment(transcript: TranscriptEntry[]): CallRecord["customer_sentiment"] {
  const customerText = transcript
    .filter((t) => t.speaker === "customer")
    .map((t) => t.text.toLowerCase())
    .join(" ");
  if (/(angry|frustrated|worst|terrible|damaged|broken|useless|bad)/.test(customerText)) {
    return "NEGATIVE";
  }
  if (/(thank|great|awesome|helpful|nice|shukriya|dhanyavad)/.test(customerText)) {
    return "POSITIVE";
  }
  return "NEUTRAL";
}

export default function HomePage() {
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_VOICE_SETTINGS);
  const [orders, setOrders] = useState<OrderRecord[]>(() => getInitialOrders());
  const [history, setHistory] = useState<CallRecord[]>([]);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [status, setStatus] = useState<CallStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [toolLogs, setToolLogs] = useState<ToolCallLog[]>([]);
  const [handoff, setHandoff] = useState<HandoffSummary | null>(null);

  // Refs for real-time audio / WebSocket lifecycle
  const wsRef = useRef<WebSocket | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const micRef = useRef<MicPcmCapture | null>(null);
  const mutedRef = useRef(false);
  const ordersRef = useRef<OrderRecord[]>(orders);
  const settingsRef = useRef<VoiceSettings>(settings);
  const callActiveRef = useRef(false);
  const wsConnectedRef = useRef(false);
  const callStartedAtRef = useRef<string | null>(null);
  const verifiedOrderIdsRef = useRef<Set<string>>(new Set());
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const toolLogsRef = useRef<ToolCallLog[]>([]);
  const handoffRef = useRef<HandoffSummary | null>(null);
  const lastUserFinishedMsRef = useRef<number | null>(null);
  const awaitingFirstAudioRef = useRef(false);
  const lastActivityMsRef = useRef<number>(Date.now());
  const silenceStageRef = useRef<0 | 1 | 2>(0);
  const silenceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Track partial transcript buffers by transcript_id
  const partialBuffersRef = useRef<Map<string, { speaker: "customer" | "aria"; text: string }>>(
    new Map(),
  );

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    settingsRef.current = settings;
    playerRef.current?.setSpeed(settings.speed);
  }, [settings]);

  useEffect(() => {
    mutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    toolLogsRef.current = toolLogs;
  }, [toolLogs]);

  useEffect(() => {
    handoffRef.current = handoff;
  }, [handoff]);

  // Hydrate persisted state from localStorage
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(STORAGE_KEYS.settings);
      if (savedSettings) {
        setSettings({ ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(savedSettings) });
      }
      const savedOrders = localStorage.getItem(STORAGE_KEYS.orders);
      if (savedOrders) {
        const parsed = JSON.parse(savedOrders) as OrderRecord[];
        if (Array.isArray(parsed) && parsed.length > 0) setOrders(parsed);
      }
      const savedHistory = localStorage.getItem(STORAGE_KEYS.history);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory) as CallRecord[];
        if (Array.isArray(parsed)) {
          setHistory(parsed);
          if (parsed[0]) setSelectedCallId(parsed[0].call_id);
        }
      }
    } catch {
      // Ignore corrupt localStorage entries
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
  }, [orders, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
  }, [history, hydrated]);

  const appendTranscript = useCallback(
    (entry: Omit<TranscriptEntry, "id" | "timestamp">) => {
      const item: TranscriptEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        ...entry,
      };
      setTranscript((prev) => [...prev, item]);
      return item;
    },
    [],
  );

  // Mid-call live updates for Speed, Tone, and Reply Length
  const handleSettingsChange = useCallback((next: VoiceSettings) => {
    const prev = settingsRef.current;
    setSettings(next);

    if (next.speed !== prev.speed) {
      playerRef.current?.setSpeed(next.speed);
    }

    if (
      callActiveRef.current &&
      wsRef.current?.readyState === WebSocket.OPEN &&
      (next.tone !== prev.tone || next.replyLength !== prev.replyLength)
    ) {
      const instruction = `[LIVE VOICE UPDATE — do not acknowledge this note out loud; apply starting from your NEXT reply] New Tone: ${next.tone}. New Reply length: ${next.replyLength}. Official Aura Skincare policies still ALWAYS win.`;
      wsRef.current.send(
        JSON.stringify({
          event_type: "input",
          content: [{ type: "text", text: instruction }],
          mode: "queue",
        }),
      );
    }
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    silenceStageRef.current = 0;
  }, []);

  const endCall = useCallback(
    (reason?: string) => {
      clearSilenceTimer();
      const wasActive = callActiveRef.current;
      callActiveRef.current = false;
      wsConnectedRef.current = false;

      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ event_type: "interaction.complete" }));
          }
          wsRef.current.close();
        } catch {
          // Ignore close errors
        }
        wsRef.current = null;
      }

      micRef.current?.stop();
      micRef.current = null;
      playerRef.current?.destroy();
      playerRef.current = null;

      setStatus("idle");
      setIsMuted(false);

      if (wasActive && callStartedAtRef.current) {
        const finalTranscript = [...transcriptRef.current];
        if (reason) {
          finalTranscript.push({
            id: `sys-${Date.now()}`,
            speaker: "system",
            text: reason,
            timestamp: new Date().toISOString(),
          });
          setTranscript(finalTranscript);
        }

        const finalTools = [...toolLogsRef.current];
        const verifiedIds = Array.from(verifiedOrderIdsRef.current);
        const verifiedFromTools = finalTools.some(
          (t) =>
            t.name === "get_order_details" &&
            !t.isError &&
            t.result.verified === true,
        );
        const orderId =
          verifiedIds[0] ??
          (finalTools.find((t) => t.name === "get_order_details" && !t.isError)
            ?.result?.order as { order_id?: string } | undefined)?.order_id ??
          null;
        const intent = inferIntent(finalTranscript, finalTools);
        const handedOff = Boolean(handoffRef.current);
        const cancelled = finalTools.some(
          (t) => t.name === "cancel_order" && !t.isError,
        );

        const nextCallNumber = history.length + 1;
        const callId = `CALL-${String(nextCallNumber).padStart(4, "0")}`;

        const recordBase: CallRecord = {
          call_id: callId,
          started_at: callStartedAtRef.current,
          ended_at: new Date().toISOString(),
          customer_intent: intent,
          order_id: orderId,
          customer_verified: verifiedIds.length > 0 || verifiedFromTools,
          resolution_status: handedOff
            ? "HANDED_OFF"
            : cancelled || verifiedIds.length > 0 || verifiedFromTools
              ? "RESOLVED"
              : "UNRESOLVED",
          tools_used: finalTools.map((t) => t.name),
          handed_off_to_human: handedOff,
          handoff_summary: handoffRef.current,
          language: inferLanguage(finalTranscript, settingsRef.current.language),
          customer_sentiment: inferSentiment(finalTranscript),
          voice_settings: {
            speed: settingsRef.current.speed,
            tone: settingsRef.current.tone,
            reply_length: settingsRef.current.replyLength,
            voice: settingsRef.current.voice,
            language: settingsRef.current.language,
          },
          call_summary: handedOff
            ? `Escalated to human: ${handoffRef.current?.reason}. ${handoffRef.current?.summary}`
            : cancelled && orderId
              ? `Customer verified and cancelled ${orderId}.`
              : orderId
                ? `Customer verified and checked ${orderId}.`
                : finalTranscript.length > 0
                  ? "General support call handled by Aria."
                  : "Call ended before conversation started.",
          transcript: finalTranscript,
          tool_logs: finalTools,
        };

        const quality_report = scoreCallQuality(recordBase);
        const fullRecord: CallRecord = { ...recordBase, quality_report };

        setHistory((prev) => [fullRecord, ...prev]);
        setSelectedCallId(fullRecord.call_id);
        callStartedAtRef.current = null;
      }
    },
    [clearSilenceTimer, history.length],
  );

  const startCall = useCallback(async () => {
    setErrorMsg(null);
    setTranscript([]);
    setToolLogs([]);
    setHandoff(null);
    verifiedOrderIdsRef.current = new Set();
    partialBuffersRef.current.clear();
    lastUserFinishedMsRef.current = null;
    awaitingFirstAudioRef.current = false;
    callStartedAtRef.current = new Date().toISOString();
    wsConnectedRef.current = false;
    setStatus("connecting");

    // Unlock Web Audio playback immediately inside the user click gesture (Chrome autoplay policy)
    const player = new PcmAudioPlayer((speaking) => {
      if (!callActiveRef.current) return;
      if (speaking) {
        setStatus("speaking");
      } else {
        setStatus("listening");
        lastActivityMsRef.current = Date.now();
      }
    });
    player.setSpeed(settingsRef.current.speed);
    playerRef.current = player;

    try {
      // 1. Acquire microphone first so blocked mic fails fast & cleanly
      const mic = new MicPcmCapture();
      micRef.current = mic;
      await mic.start((pcm16kBase64) => {
        if (mutedRef.current || !wsConnectedRef.current) return;
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              event_type: "input.audio.append",
              data: pcm16kBase64,
            }),
          );
        }
      });
    } catch (err) {
      micRef.current?.stop();
      micRef.current = null;
      playerRef.current?.destroy();
      playerRef.current = null;
      const msg =
        err instanceof Error && /denied|permission/i.test(err.message)
          ? "Microphone access was blocked. Please allow microphone permission in Chrome and click Start Call again."
          : "Could not access your microphone. Check that a mic is connected and not used by another app.";
      setErrorMsg(msg);
      setStatus("error");
      callStartedAtRef.current = null;
      return;
    }

    // 2. Request server-minted ephemeral token (API key stays strictly server-side)
    let wsUrl: string;
    let interactionId: string;
    try {
      const res = await fetch("/api/live-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: settingsRef.current }),
      });
      const data = (await res.json()) as {
        wsUrl?: string;
        interactionId?: string;
        message?: string;
      };
      if (!res.ok || !data.wsUrl || !data.interactionId) {
        throw new Error(data.message || "Could not start Gemini Live session.");
      }
      wsUrl = data.wsUrl;
      interactionId = data.interactionId;
    } catch (err) {
      micRef.current?.stop();
      micRef.current = null;
      playerRef.current?.destroy();
      playerRef.current = null;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Voice provider is unavailable right now. Please check your API key and try again.",
      );
      setStatus("error");
      callStartedAtRef.current = null;
      return;
    }

    // 3. Open WebSocket to Gemini Live Interactions API
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onopen = () => {
      // CRITICAL: Send interaction.connect handshake with the interactionId!
      ws.send(
        JSON.stringify({
          event_type: "interaction.connect",
          id: interactionId,
        }),
      );
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        const raw =
          event.data instanceof ArrayBuffer
            ? new TextDecoder().decode(event.data)
            : String(event.data);
        msg = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.event_type as string | undefined;
      if (!type) return;

      if (type === "interaction.connected") {
        wsConnectedRef.current = true;
        callActiveRef.current = true;
        lastActivityMsRef.current = Date.now();
        silenceStageRef.current = 0;
        setStatus("listening");
        appendTranscript({
          speaker: "system",
          text: `Connected to Aria (${settingsRef.current.voice} · ${settingsRef.current.tone} · ${settingsRef.current.speed.toFixed(2)}x). Start speaking!`,
        });

        // Warm opening greeting so the user immediately hears Aria
        ws.send(
          JSON.stringify({
            event_type: "input",
            content: [
              {
                type: "text",
                text: "Greet the customer warmly in 1 short sentence as Aria from Aura Skincare and ask how you can help today.",
              },
            ],
            mode: "queue",
          }),
        );

        // Silence check-in monitor: check in once at 18s, politely end after 36s total quiet
        silenceTimerRef.current = setInterval(() => {
          if (!callActiveRef.current || ws.readyState !== WebSocket.OPEN) return;
          const idleMs = Date.now() - lastActivityMsRef.current;
          if (silenceStageRef.current === 0 && idleMs > 18000) {
            silenceStageRef.current = 1;
            ws.send(
              JSON.stringify({
                event_type: "input",
                content: [
                  {
                    type: "text",
                    text: "The customer has been quiet. Briefly and warmly check in once (e.g., 'Hello, are you still there?').",
                  },
                ],
                mode: "queue",
              }),
            );
          } else if (silenceStageRef.current === 1 && idleMs > 36000) {
            silenceStageRef.current = 2;
            ws.send(
              JSON.stringify({
                event_type: "input",
                content: [
                  {
                    type: "text",
                    text: "The customer is still silent. Say a brief, polite goodbye and thank them for calling Aura Skincare.",
                  },
                ],
                mode: "queue",
              }),
            );
            setTimeout(() => {
              if (callActiveRef.current) {
                endCall("Call ended politely after inactivity.");
              }
            }, 4000);
          }
        }, 2000);
        return;
      }

      if (type === "output.audio.append" && typeof msg.data === "string") {
        lastActivityMsRef.current = Date.now();
        silenceStageRef.current = 0;
        player.enqueue(msg.data);
        if (awaitingFirstAudioRef.current && lastUserFinishedMsRef.current) {
          awaitingFirstAudioRef.current = false;
        }
        return;
      }

      if (type === "output.interrupted") {
        // User talked over Aria — flush buffered audio immediately!
        player.flush();
        setStatus("listening");
        lastActivityMsRef.current = Date.now();
        return;
      }

      if (
        type === "output.transcript.start" ||
        type === "output.transcript.delta" ||
        type === "output.transcript.stop"
      ) {
        const transcriptId = String(msg.transcript_id || "default");
        const source = msg.source === "user" ? "customer" : "aria";
        const deltaText = typeof msg.text === "string" ? msg.text : "";

        if (type === "output.transcript.start") {
          partialBuffersRef.current.set(transcriptId, {
            speaker: source,
            text: deltaText,
          });
          if (source === "customer") {
            lastActivityMsRef.current = Date.now();
            silenceStageRef.current = 0;
          }
        } else if (type === "output.transcript.delta") {
          const existing = partialBuffersRef.current.get(transcriptId) ?? {
            speaker: source,
            text: "",
          };
          existing.text += deltaText;
          partialBuffersRef.current.set(transcriptId, existing);
        } else if (type === "output.transcript.stop") {
          const buf = partialBuffersRef.current.get(transcriptId);
          partialBuffersRef.current.delete(transcriptId);
          const finalText = (deltaText || buf?.text || "").trim();
          if (!finalText) return;

          if (source === "customer") {
            lastUserFinishedMsRef.current = Date.now();
            awaitingFirstAudioRef.current = true;
            setStatus("thinking");
            appendTranscript({ speaker: "customer", text: finalText });
          } else {
            const responseTimeMs = lastUserFinishedMsRef.current
              ? Math.max(0, Date.now() - lastUserFinishedMsRef.current)
              : undefined;
            lastUserFinishedMsRef.current = null;
            appendTranscript({
              speaker: "aria",
              text: finalText,
              responseTimeMs,
            });
          }
        }
        return;
      }

      if (type === "function_call") {
        setStatus("thinking");
        const callId = String(msg.call_id || "");
        const name = String(msg.name || "");
        const args =
          (msg.arguments as Record<string, unknown> | undefined) ?? {};

        const { result, isError } = executeAriaTool(name, args, {
          orders: ordersRef.current,
          verifiedOrderIds: verifiedOrderIdsRef.current,
          onOrdersChange: (nextOrders) => {
            ordersRef.current = nextOrders;
            setOrders(nextOrders);
          },
          onHandoff: (h) => {
            handoffRef.current = h;
            setHandoff(h);
          },
        });

        const logEntry: ToolCallLog = {
          id: callId || `tool-${Date.now()}`,
          name: name as ToolCallLog["name"],
          args,
          result,
          isError,
          timestamp: new Date().toISOString(),
        };
        setToolLogs((prev) => [...prev, logEntry]);

        ws.send(
          JSON.stringify({
            event_type: "function_result",
            call_id: callId,
            name,
            is_error: isError,
            result,
          }),
        );
        return;
      }

      if (type === "error") {
        const errObj = msg.error as { message?: string; code?: string } | undefined;
        setErrorMsg(
          errObj?.message ||
            "Gemini Live reported an error. Check your API quota and try again.",
        );
        endCall("Call ended due to provider error.");
      }
    };

    ws.onerror = () => {
      setErrorMsg(
        "Lost connection to Gemini Live WebSocket. Check your internet connection or API key.",
      );
      if (callActiveRef.current) {
        endCall("Connection lost.");
      } else {
        setStatus("error");
      }
    };

    ws.onclose = () => {
      if (callActiveRef.current) {
        endCall();
      }
    };
  }, [appendTranscript, endCall]);

  // Voice preview: opens a tiny ephemeral preview using the exact Gemini voice selected
  const handlePreviewVoice = useCallback(async (voice: string) => {
    setErrorMsg(null);
    setPreviewingVoice(voice);
    let tempWs: WebSocket | null = null;
    // Unlock AudioContext inside click gesture before awaiting fetch
    const tempPlayer = new PcmAudioPlayer();
    tempPlayer.setSpeed(settingsRef.current.speed);

    try {
      const res = await fetch("/api/live-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: { ...settingsRef.current, voice, replyLength: "Short" },
        }),
      });
      const data = (await res.json()) as {
        wsUrl?: string;
        interactionId?: string;
        message?: string;
      };
      if (!res.ok || !data.wsUrl || !data.interactionId) {
        throw new Error(data.message || "Preview unavailable.");
      }

      const interactionId = data.interactionId;
      tempWs = new WebSocket(data.wsUrl);
      tempWs.binaryType = "arraybuffer";

      tempWs.onopen = () => {
        tempWs?.send(
          JSON.stringify({
            event_type: "interaction.connect",
            id: interactionId,
          }),
        );
      };

      tempWs.onmessage = (ev) => {
        try {
          const raw =
            ev.data instanceof ArrayBuffer
              ? new TextDecoder().decode(ev.data)
              : String(ev.data);
          const msg = JSON.parse(raw) as Record<string, unknown>;

          if (msg.event_type === "interaction.connected") {
            tempWs?.send(
              JSON.stringify({
                event_type: "input",
                content: [
                  {
                    type: "text",
                    text: `Say one short warm sentence: "Hi, I'm Aria from Aura Skincare, here to help with your order."`,
                  },
                ],
                mode: "queue",
              }),
            );
          }

          if (msg.event_type === "output.audio.append" && typeof msg.data === "string") {
            tempPlayer.enqueue(msg.data);
          }

          if (
            msg.event_type === "interaction.status_update" &&
            msg.status === "idle"
          ) {
            setTimeout(() => {
              tempWs?.close();
              tempPlayer.destroy();
              setPreviewingVoice(null);
            }, 3500);
          }

          if (msg.event_type === "error") {
            tempWs?.close();
            tempPlayer.destroy();
            setPreviewingVoice(null);
            setErrorMsg("Could not play voice preview. Check your Gemini API quota.");
          }
        } catch {
          // ignore
        }
      };

      tempWs.onerror = () => {
        tempPlayer.destroy();
        setPreviewingVoice(null);
        setErrorMsg("Could not play voice preview. Check your Gemini API key.");
      };
    } catch (err) {
      tempPlayer.destroy();
      setPreviewingVoice(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Could not play voice preview.",
      );
    }
  }, []);

  const handleResetDemoData = () => {
    const fresh = getInitialOrders();
    setOrders(fresh);
    ordersRef.current = fresh;
    verifiedOrderIdsRef.current.clear();
  };

  const isCallActive =
    status === "connecting" ||
    status === "listening" ||
    status === "thinking" ||
    status === "speaking";

  const statusMeta: Record<CallStatus, { label: string; color: string }> = {
    idle: { label: "Ready to call", color: "bg-stone-100 text-stone-700" },
    connecting: {
      label: "Connecting…",
      color: "bg-amber-100 text-amber-800 animate-pulse",
    },
    listening: {
      label: "Listening",
      color: "bg-emerald-100 text-emerald-800",
    },
    thinking: {
      label: "Thinking",
      color: "bg-sky-100 text-sky-800 animate-pulse",
    },
    speaking: {
      label: "Speaking",
      color: "bg-amber-100 text-amber-900",
    },
    error: { label: "Error", color: "bg-red-100 text-red-800" },
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col gap-3 border-b border-stone-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
            Aura Skincare · AI Support Console
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-900">
            Aria — Real-Time AI Voice Agent
          </h1>
          <p className="mt-0.5 text-sm text-stone-600">
            Speak naturally in English, Hindi, or Hinglish. One agent handles every customer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${statusMeta[status].color}`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            {statusMeta[status].label}
          </span>
        </div>
      </header>

      {/* Clear Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <p className="font-medium">Something went wrong</p>
            <p className="mt-0.5 text-xs text-red-700">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Live Call + Transcript + Handoff + Test Helper */}
        <div className="space-y-6 lg:col-span-8">
          {/* Call Controls Card */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                  <Headset className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-stone-900">
                    Talk to Aria
                  </h2>
                  <p className="text-xs text-stone-500">
                    Ask about order status, cancellations, shipping, returns, or speak Hinglish.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isCallActive && (
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                      isMuted
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    {isMuted ? (
                      <>
                        <MicOff className="h-4 w-4" />
                        Muted
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" />
                        Mute
                      </>
                    )}
                  </button>
                )}

                {!isCallActive ? (
                  <button
                    type="button"
                    onClick={startCall}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-800"
                  >
                    <Phone className="h-4 w-4" />
                    Start Call
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => endCall("Call ended by user.")}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
                  >
                    <PhoneOff className="h-4 w-4" />
                    End Call
                  </button>
                )}
              </div>
            </div>

            {/* Simulated Human Handoff Banner */}
            {handoff && (
              <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-indigo-800">
                  <UserCheck className="h-4 w-4" />
                  Simulated Human Handoff Ready
                </div>
                <dl className="mt-2 grid gap-2 text-xs text-indigo-950 sm:grid-cols-3">
                  <div>
                    <dt className="text-indigo-600">Customer</dt>
                    <dd className="font-semibold">{handoff.customerName}</dd>
                  </div>
                  <div>
                    <dt className="text-indigo-600">Order</dt>
                    <dd className="font-mono font-semibold">
                      {handoff.orderId ?? "N/A"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-indigo-600">Reason</dt>
                    <dd className="font-semibold">{handoff.reason}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs text-indigo-900">
                  <strong>Summary:</strong> {handoff.summary}
                </p>
              </div>
            )}

            {/* Live Transcript */}
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Live Transcript
                </h3>
                {toolLogs.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <Wrench className="h-3 w-3" />
                    {toolLogs.length} tool {toolLogs.length === 1 ? "call" : "calls"}
                  </span>
                )}
              </div>

              <div className="mt-2 min-h-[180px] max-h-[340px] space-y-2.5 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                {transcript.length === 0 ? (
                  <p className="py-12 text-center text-xs text-stone-400">
                    Click <strong>Start Call</strong> and try: “Hi, can you check order ORD-103?”
                  </p>
                ) : (
                  transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl px-3 py-2 text-xs ${
                        entry.speaker === "aria"
                          ? "bg-amber-50/90 text-stone-900"
                          : entry.speaker === "customer"
                            ? "bg-white text-stone-900 border border-stone-200"
                            : "bg-stone-100 text-stone-500 italic"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {entry.speaker === "aria"
                            ? "Aria"
                            : entry.speaker === "customer"
                              ? "Customer"
                              : "System"}
                        </span>
                        <div className="flex items-center gap-2">
                          {entry.responseTimeMs !== undefined && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                              {entry.responseTimeMs} ms
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-stone-400">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 leading-relaxed">{entry.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Feature 6: Test Helper Box */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  Test Helper — Sample Orders
                </h2>
                <p className="text-xs text-stone-500">
                  Use these IDs & last-4 phone digits during your test call. Live cancellations update right here.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetDemoData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset demo data
              </button>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wide text-stone-500">
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Phone</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {orders.map((o) => (
                    <tr key={o.orderId}>
                      <td className="py-2 pr-3 font-mono font-semibold text-stone-900">
                        {o.orderId}
                      </td>
                      <td className="py-2 pr-3 text-stone-700">{o.customer}</td>
                      <td className="py-2 pr-3 font-mono text-stone-600">
                        {o.phoneLast4}
                      </td>
                      <td className="py-2 pr-3 text-stone-600">{o.item}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            o.status === "Processing"
                              ? "bg-amber-100 text-amber-800"
                              : o.status === "Cancelled"
                                ? "bg-red-100 text-red-800"
                                : o.status === "Delivered"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Feature 5 & Option C: Call Records & History */}
          <CallRecordsPanel
            history={history}
            selectedId={selectedCallId}
            onSelect={setSelectedCallId}
          />
        </div>

        {/* Right: Feature 2 Voice Control Panel */}
        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-6">
            <VoiceControlPanel
              settings={settings}
              onChange={handleSettingsChange}
              isCallActive={isCallActive}
              onPreviewVoice={handlePreviewVoice}
              previewingVoice={previewingVoice}
            />
          </div>
        </aside>
      </div>
    </main>
  );
}
