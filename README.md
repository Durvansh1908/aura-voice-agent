# Aria — Aura Skincare AI Voice Agent

Browser-based real-time AI voice customer support agent built for the **Datastraw Full Stack AI Developer Intern** assessment. One agent (**Aria**) handles calls from any customer in **English, Hindi, or Hinglish**, paired with a live **Voice Control Panel** for support managers and an automated **Call Quality Score** engine.

## Architecture

```mermaid
flowchart LR
    Browser["Browser (Next.js UI + Web Audio)"] -- "POST /api/live-session" --> API["Next.js Server Route"]
    API -- "GEMINI_API_KEY (server only)" --> GeminiREST["Gemini Live API (v1beta)"]
    GeminiREST -- "Ephemeral auth_token" --> API
    API -- "wsUrl with auth_token" --> Browser
    Browser <-->|"WSS 16kHz PCM in / 24kHz PCM out + transcripts + tool calls"| GeminiWS["Gemini Live (gemini-live-1)"]
    Browser --> Tools["Code-Enforced Tools (tools.ts)"]
    Browser --> Store["localStorage (settings, orders, history)"]
    Browser --> Scorer["Option C: Call Quality Score (quality-scorer.ts)"]
```

## Option C — Call Quality Score

**Who it helps:** Aura Skincare's support manager, who needs to audit whether Aria followed policy without reading every transcript line-by-line.

**Why I chose it:** I wanted to directly tackle AI hallucinations and policy drift on live calls. Every finished call is scored out of 100 on verification, policy compliance, accuracy, guardrails, and tool usage — and every deduction **quotes the exact transcript line that lost marks**, making QA reviews fast and concrete.

## Features Implemented

1. **Real-Time Voice Conversation (`gemini-live-1`):** Continuous voice flow (no push-to-talk), barge-in interruption flush, silence check-in & polite hangup, English/Hindi/Hinglish.
2. **Voice Control Panel:** Speed slider (`0.7x–1.3x`, live mid-call), Tone (`Friendly` / `Formal` / `Empathetic`, live next reply), Voice (`Fola` / `Kore` with preview button), Language (`Auto-detect` / `English` / `Hindi` / `Hinglish`), Reply length (`Short` / `Detailed`), and Custom instructions (policy always wins). Settings persist across refresh with a Reset button.
3. **Brand Knowledge & Guardrails:** Strictly follows Section 5 Aura Skincare policies, refuses opened-item returns, redirects off-topic questions, refuses medical advice, and never guesses.
4. **Code-Enforced Tool Calling:** `get_order_details`, `cancel_order` (hard-enforced in code: requires verification, explicit confirmation, and `Processing` status), and `transfer_to_human` (renders simulated handoff card).
5. **Call Record & History:** Full timestamped transcript, response times, tool calls, structured JSON record, and persisted call history across refresh.
6. **Testing UI:** Start/End Call, Mute, clear `Listening` / `Thinking` / `Speaking` status, Test Helper with all 6 sample orders, `Reset demo data`, and clear error messages.
7. **Option C — Call Quality Score:** Instant deterministic QA score with quoted lines for any violation.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Add your Gemini API key to `.env.local`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   > **Security note:** Never commit `.env.local` and never prefix the key with `NEXT_PUBLIC_`.
3. Run the dev server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in Chrome, allow microphone access, and click **Start Call**.

## Known Trade-offs / What Applies Next Call

- **Voice**, **Language**, and **Custom instructions** apply from the next call because ephemeral-token Gemini Live sessions do not permit mid-session `interaction.update`. **Speed** applies immediately via Web Audio `playbackRate`, and **Tone / Reply length** apply from Aria's next reply via a queued steering message.
- Demo orders and call history are stored in `localStorage` so evaluators can test and reset data with zero database setup.
