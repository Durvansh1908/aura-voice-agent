# Aria — Aura Skincare AI Voice Agent

I built **Aria**, a browser-based AI voice agent for a mock skincare brand (**Aura Skincare**) as part of the Datastraw hiring assignment. You open the page in Chrome, hit **Start Call**, and talk to her naturally in **English, Hindi, or Hinglish** — no login, no phone number needed.

There is also a **Voice Control Panel** for the support manager to change how Aria sounds and a call history panel to review what happened after each call.

## How it works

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

Quick walkthrough:
1. When you click **Start Call**, the browser asks my server route (`/api/live-session`) to start a session.
2. Only the server reads `GEMINI_API_KEY` and gets a short-lived **`auth_token`** for that single call. The real API key never reaches the browser.
3. The browser connects to **Gemini Live** over WebSocket using that token, so audio goes both ways in real time.
4. Whenever Aria checks or cancels an order, my TypeScript functions in `tools.ts` enforce the rules directly in code (verification, confirmation, and `Processing` status check).
5. When the call ends, `quality-scorer.ts` checks the transcript, gives it a score out of 100, and saves everything in `localStorage`.

## Extra feature I picked: Option C (Call Quality Score)

**Who it helps:** The support manager at Aura Skincare, who wants to know if Aria followed the rules without listening to or reading every full call.

**Why I picked it:** I wanted a practical way to catch AI mistakes and hallucinations. After every call, the scorer checks verification, policy rules, accuracy, guardrails, and tool calls — and if Aria slips up, it **quotes the exact line that lost marks**.

## What's included

- **Live voice call:** Just talk back and forth (no button per turn), interrupt her anytime, silence check-in if you go quiet, and English/Hindi/Hinglish switching.
- **Voice Control Panel:**
  - **Speed (`0.7x–1.3x`)** changes live mid-call using Web Audio playback speed.
  - **Tone** (`Friendly` / `Formal` / `Empathetic`) and **Reply length** (`Short` / `Detailed`) update from Aria's next reply.
  - **Voice** (`Fola` / `Kore`, each with a preview button), **Language**, and **Custom instructions** apply from the next call.
  - Everything saves across page refreshes, with a Reset button. Brand policy always wins over custom instructions.
- **Tools & guardrails:** `get_order_details` (needs Order ID + last 4 phone digits), `cancel_order` (code blocks cancelling shipped/delivered orders), and `transfer_to_human` (shows a handoff summary card).
- **Call records & test helper:** Live transcript with response times, saved past calls, structured JSON record, sample orders table, **Reset demo data** button, and clear errors if mic access is blocked or the API fails.

## Where to find things in the code

- `src/app/api/live-session/route.ts` — server route that keeps `GEMINI_API_KEY` secret and returns the temporary `auth_token`
- `src/app/page.tsx` — main call screen, WebSocket setup (`interaction.connect`), silence timer, and call history
- `src/lib/audio.ts` — mic capture (16 kHz) and speaker playback (24 kHz) with live speed control and barge-in stop
- `src/lib/tools.ts` — the 3 tool functions with business rules enforced in code
- `src/lib/prompts.ts` — system prompt with Aura Skincare policies at highest priority
- `src/lib/quality-scorer.ts` — Option C call quality scorer
- `src/components/VoiceControlPanel.tsx` & `src/components/CallRecordsPanel.tsx` — UI panels

## Running it locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```
   *(Never commit `.env.local` or put `NEXT_PUBLIC_` in front of this key.)*
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3005](http://localhost:3005) in Chrome, allow microphone access, and click **Start Call**.

## Trade-offs worth knowing

- **WebSocket instead of WebRTC:** Live WebRTC `<audio>` in Chrome doesn't let you cleanly change `playbackRate` (`0.7x–1.3x`) mid-call. With WebSocket, I get raw PCM chunks and play them through Web Audio so the speed slider actually works. The trade-off is that WebSocket (TCP) doesn't handle weak networks quite as gracefully as WebRTC.
- **No database yet:** Demo orders and call history stay in `localStorage` so anyone testing the app can play around and hit **Reset demo data** with zero setup.
