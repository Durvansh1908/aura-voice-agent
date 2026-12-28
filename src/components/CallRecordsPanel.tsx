"use client";

import { AlertTriangle, CheckCircle2, Clock, Wrench } from "lucide-react";
import type { CallRecord } from "@/lib/types";

interface CallRecordsPanelProps {
  history: CallRecord[];
  selectedId: string | null;
  onSelect: (callId: string) => void;
}

export function CallRecordsPanel({
  history,
  selectedId,
  onSelect,
}: CallRecordsPanelProps) {
  const selected =
    history.find((c) => c.call_id === selectedId) ?? history[0] ?? null;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-stone-900">
            Call Records & Quality Score
          </h2>
          <p className="text-xs text-stone-500">
            Past calls stay saved across page refreshes.
          </p>
        </div>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">
          {history.length} {history.length === 1 ? "call" : "calls"}
        </span>
      </div>

      {history.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-4 py-10 text-center">
          <p className="text-sm font-medium text-stone-700">No calls yet</p>
          <p className="mt-1 text-xs text-stone-500">
            Click <strong>Start Call</strong> above, speak with Aria, and end the call to see the transcript, tool logs, JSON record, and Call Quality Score.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* History List */}
          <div className="space-y-2 lg:col-span-4">
            {history.map((call) => {
              const active = selected?.call_id === call.call_id;
              const q = call.quality_report;
              return (
                <button
                  key={call.call_id}
                  type="button"
                  onClick={() => onSelect(call.call_id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-amber-700 bg-amber-50/70"
                      : "border-stone-200 bg-white hover:bg-stone-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-stone-900">
                      {call.call_id}
                    </span>
                    {q && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          q.verdict === "Pass"
                            ? "bg-emerald-100 text-emerald-800"
                            : q.verdict === "Needs Review"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {q.score}/100
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-stone-700">
                    {call.customer_intent}
                    {call.order_id ? ` · ${call.order_id}` : ""}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-400">
                    <Clock className="h-3 w-3" />
                    {new Date(call.ended_at).toLocaleString()}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Call Details */}
          {selected && (
            <div className="space-y-4 lg:col-span-8">
              {/* Option C: Call Quality Score */}
              {selected.quality_report && (
                <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                        Option C · Call Quality Score
                      </p>
                      <p className="mt-1 text-xs text-stone-600">
                        {selected.quality_report.summary}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-stone-900">
                        {selected.quality_report.score}
                        <span className="text-sm font-normal text-stone-400">
                          /100
                        </span>
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          selected.quality_report.verdict === "Pass"
                            ? "text-emerald-700"
                            : selected.quality_report.verdict === "Needs Review"
                              ? "text-amber-700"
                              : "text-red-700"
                        }`}
                      >
                        {selected.quality_report.verdict === "Pass" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {selected.quality_report.verdict}
                      </span>
                    </div>
                  </div>

                  {selected.quality_report.deductions.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {selected.quality_report.deductions.map((d, i) => (
                        <div
                          key={`${d.category}-${i}`}
                          className="rounded-lg border border-red-200 bg-white p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between font-semibold text-red-800">
                            <span>{d.category}</span>
                            <span>-{d.pointsLost} pts</span>
                          </div>
                          <p className="mt-1 text-stone-700">{d.reason}</p>
                          <blockquote className="mt-1.5 border-l-2 border-red-300 pl-2 italic text-stone-600">
                            “{d.quotedLine}”
                          </blockquote>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tools Used */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
                  <Wrench className="h-3.5 w-3.5" />
                  Tools used:
                </span>
                {selected.tools_used.length === 0 ? (
                  <span className="text-xs text-stone-400">None</span>
                ) : (
                  selected.tools_used.map((t, i) => (
                    <span
                      key={`${t}-${i}`}
                      className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-900"
                    >
                      {t}
                    </span>
                  ))
                )}
              </div>

              {/* Transcript */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Timestamped Transcript
                </h3>
                <div className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/50 p-3">
                  {selected.transcript.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      No transcript lines recorded.
                    </p>
                  ) : (
                    selected.transcript.map((entry) => (
                      <div key={entry.id} className="text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              entry.speaker === "aria"
                                ? "text-amber-800"
                                : entry.speaker === "customer"
                                  ? "text-stone-900"
                                  : "text-stone-500"
                            }`}
                          >
                            {entry.speaker === "aria"
                              ? "Aria"
                              : entry.speaker === "customer"
                                ? "Customer"
                                : "System"}
                          </span>
                          <span className="font-mono text-[10px] text-stone-400">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                          {entry.responseTimeMs !== undefined && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700">
                              {entry.responseTimeMs} ms
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-stone-700">{entry.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Structured JSON Record */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Structured Call Record (JSON)
                </h3>
                <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-stone-900 p-3 font-mono text-[11px] leading-relaxed text-stone-100">
                  {JSON.stringify(
                    {
                      call_id: selected.call_id,
                      customer_intent: selected.customer_intent,
                      order_id: selected.order_id,
                      customer_verified: selected.customer_verified,
                      resolution_status: selected.resolution_status,
                      tools_used: selected.tools_used,
                      handed_off_to_human: selected.handed_off_to_human,
                      language: selected.language,
                      customer_sentiment: selected.customer_sentiment,
                      voice_settings: selected.voice_settings,
                      call_summary: selected.call_summary,
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
