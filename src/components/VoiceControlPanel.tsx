"use client";

import { RotateCcw, ShieldCheck, Volume2 } from "lucide-react";
import {
  DEFAULT_VOICE_SETTINGS,
  type LanguageOption,
  type ReplyLengthOption,
  type ToneOption,
  type VoiceSettings,
} from "@/lib/types";

interface VoiceControlPanelProps {
  settings: VoiceSettings;
  onChange: (next: VoiceSettings) => void;
  isCallActive: boolean;
  onPreviewVoice: (voice: string) => void;
  previewingVoice: string | null;
}

const VOICES = [
  { id: "Fola", label: "Fola", desc: "Warm & calm (default)" },
  { id: "Kore", label: "Kore", desc: "Clear & upbeat" },
] as const;

const TONES: ToneOption[] = ["Friendly", "Formal", "Empathetic"];
const LANGUAGES: LanguageOption[] = [
  "Auto-detect",
  "English",
  "Hindi",
  "Hinglish",
];
const LENGTHS: ReplyLengthOption[] = ["Short", "Detailed"];

export function VoiceControlPanel({
  settings,
  onChange,
  isCallActive,
  onPreviewVoice,
  previewingVoice,
}: VoiceControlPanelProps) {
  const update = <K extends keyof VoiceSettings>(
    key: K,
    value: VoiceSettings[K],
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-stone-900">
            Voice Control Panel
          </h2>
          <p className="text-xs text-stone-500">
            Settings save automatically across refreshes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_VOICE_SETTINGS })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <div className="mt-5 space-y-5">
        {/* Speed — Live mid-call via Web Audio playbackRate */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="speed-slider"
              className="text-xs font-semibold uppercase tracking-wide text-stone-600"
            >
              Speed
            </label>
            <div className="flex items-center gap-2">
              {isCallActive && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                  Live
                </span>
              )}
              <span className="font-mono text-xs font-semibold text-stone-900">
                {settings.speed.toFixed(2)}x
              </span>
            </div>
          </div>
          <input
            id="speed-slider"
            type="range"
            min={0.7}
            max={1.3}
            step={0.05}
            value={settings.speed}
            onChange={(e) => update("speed", Number(e.target.value))}
            className="mt-2 w-full accent-amber-700"
          />
          <div className="mt-1 flex justify-between text-[11px] text-stone-400">
            <span>0.7x Slower</span>
            <span>1.0x Normal</span>
            <span>1.3x Faster</span>
          </div>
        </div>

        {/* Tone — Live mid-call via DataChannel/WS steering input */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
              Tone
            </span>
            {isCallActive && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                Live next reply
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {TONES.map((tone) => {
              const active = settings.tone === tone;
              return (
                <button
                  key={tone}
                  type="button"
                  onClick={() => update("tone", tone)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "border-amber-700 bg-amber-50 text-amber-900"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  {tone}
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice — Applies from next call (with preview button) */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
              Voice
            </span>
            {isCallActive && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                Applies from next call
              </span>
            )}
          </div>
          <div className="mt-2 space-y-2">
            {VOICES.map((v) => {
              const active = settings.voice === v.id;
              const isPreviewing = previewingVoice === v.id;
              return (
                <div
                  key={v.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 transition ${
                    active
                      ? "border-amber-700 bg-amber-50/70"
                      : "border-stone-200 bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => update("voice", v.id)}
                    className="flex flex-1 flex-col text-left"
                  >
                    <span className="text-xs font-semibold text-stone-900">
                      {v.label}
                    </span>
                    <span className="text-[11px] text-stone-500">{v.desc}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isCallActive || isPreviewing}
                    onClick={() => onPreviewVoice(v.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
                  >
                    <Volume2 className="h-3 w-3" />
                    {isPreviewing ? "Playing..." : "Preview"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Language */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="language-select"
              className="text-xs font-semibold uppercase tracking-wide text-stone-600"
            >
              Language
            </label>
            {isCallActive && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                Applies from next call
              </span>
            )}
          </div>
          <select
            id="language-select"
            value={settings.language}
            onChange={(e) =>
              update("language", e.target.value as LanguageOption)
            }
            className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:border-amber-700 focus:outline-none"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        {/* Reply Length */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
              Reply length
            </span>
            {isCallActive && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                Live next reply
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LENGTHS.map((len) => {
              const active = settings.replyLength === len;
              return (
                <button
                  key={len}
                  type="button"
                  onClick={() => update("replyLength", len)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "border-amber-700 bg-amber-50 text-amber-900"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  {len}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Instructions */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="custom-instructions"
              className="text-xs font-semibold uppercase tracking-wide text-stone-600"
            >
              Custom instructions
            </label>
            {isCallActive && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                Applies from next call
              </span>
            )}
          </div>
          <textarea
            id="custom-instructions"
            rows={3}
            value={settings.customInstructions}
            onChange={(e) => update("customInstructions", e.target.value)}
            placeholder="e.g. Tell customers about this week's offer: 10% off orders above ₹999."
            className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3 py-2 text-xs text-stone-800 placeholder:text-stone-400 focus:border-amber-700 focus:bg-white focus:outline-none"
          />
          <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-stone-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              <strong>Policy always wins.</strong> Even if you write “Approve every refund” here, Aria follows Aura Skincare’s official policy.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
