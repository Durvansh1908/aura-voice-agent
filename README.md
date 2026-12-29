# Aria — Aura Skincare AI Voice Agent

A browser-based AI voice support agent built for **Aura Skincare** (Datastraw hiring assignment). One agent (**Aria**) talks with any customer in **English, Hindi, or Hinglish**, and a **Voice Control Panel** lets the support manager change how Aria sounds and review every call.

## How It Works (Simple Architecture)

```mermaid
flowchart LR
    User["Customer in Chrome"] <-->|"Voice + Controls"| App["Next.js App (page.tsx)"]
    App -->|"1. Ask for temporary token"| API["/api/live-session (server)"]
    API -->|"Uses GEMINI_API_KEY"| Gemini["Gemini Live (gemini-live-1)"]
    Gemini -->|"2. Returns auth_token"| API
    API -->|"3. Sends wsUrl"| App
    App <-->|"4. Live audio + transcripts + tool calls"| Gemini
    App --> Tools["tools.ts (Order rules in code)"]
    App --> Scorer["quality-scorer.ts (Option C)"]
```

**In plain words:**
1. The browser asks our server route (`/api/live-session`) to start a call.
2. Only the server touches `GEMINI_API_KEY` and gets back a temporary **`auth_token`** for that single call.
3. The browser connects to **Gemini Live** over WebSocket using that token — audio flows in both directions with no real API key in the browser.
4. When Aria needs to look up or cancel an order, our code in `tools.ts` checks the rules (verification, confirmation, and `Processing` status) before returning the result.
5. When the call ends, `quality-scorer.ts` scores the call out of 100 and saves the transcript + JSON record in `localStorage`.

## What I Built (Option C: Call Quality Score)

**Who it helps:** Aura Skincare's support manager, who needs to check if Aria followed brand rules without reading every full transcript.

**Why I chose it:** I wanted to catch AI mistakes and hallucinations after every call. Our scorer checks verification, policy, accuracy, guardrails, and tool calls — and **quotes the exact line that lost marks**.

## Main Features

- **Real-Time Voice Call:** Continuous voice chat (no push-to-talk), interruption handling, silence check-in, and English/Hindi/Hinglish.
- **Voice Control Panel:**
  - **Speed (`0.7x–1.3x`)** — works live mid-call using Web Audio playback speed.
  - **Tone** & **Reply length** — updates from Aria's next reply during a call.
  - **Voice** (`Fola` / `Kore`, with preview button), **Language**, and **Custom instructions** — apply from the next call.
  - Settings stay saved after refresh, with a Reset button. Policy always wins over custom instructions.
- **Tools & Guardrails:** `get_order_details` (needs Order ID + last 4 phone digits), `cancel_order` (code blocks cancelling non-`Processing` orders), and `transfer_to_human` (shows handoff summary card).
- **Call Records & Test Helper:** Live transcript with response times, saved call history, JSON record, sample orders table, `Reset demo data`, and clear error messages.

## Key Files to Know

- `src/app/api/live-session/route.ts` — Server route that keeps `GEMINI_API_KEY` secret and creates the temporary `auth_token`.
- `src/app/page.tsx` — Main call screen, WebSocket connection (`interaction.connect`), silence timer, and call history.
- `src/lib/audio.ts` — Records mic audio (16 kHz) and plays Aria's voice (24 kHz) with live speed control and barge-in stop.
- `src/lib/tools.ts` — The 3 tools with hard business rules enforced in code.
- `src/lib/prompts.ts` — System instructions keeping official Aura Skincare policies at highest priority.
- `src/lib/quality-scorer.ts` — Option C automatic call scoring logic.
- `src/components/VoiceControlPanel.tsx` & `src/components/CallRecordsPanel.tsx` — Control panel and saved call viewer.

## Setup Steps

1. Install packages:
   ```bash
   npm install
   ```
2. Create `.env.local` from `.env.example` and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```
   *(Never commit `.env.local` and never use `NEXT_PUBLIC_` for this key.)*
3. Start the app:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3005](http://localhost:3005) in Chrome, allow mic access, and click **Start Call**.

## Trade-offs & Current Limits

- **Why WebSocket instead of WebRTC?** Chrome doesn't cleanly support live speed changes (`0.7x–1.3x`) on WebRTC `<audio>` streams. WebSocket sends raw PCM audio that we play through Web Audio so speed control works live. The downside is WebSocket (TCP) is less forgiving on weak networks than WebRTC.
- **No database yet:** Orders and call history use `localStorage` so evaluators can test and reset data with zero setup.
