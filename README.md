# Aria: voice support agent for Aura Skincare

Aria answers support calls for Aura Skincare, a mock brand. Open the app in Chrome, click **Start Call** and talk to her in English, Hindi or Hinglish. You don't need to log in or use a phone number.

The support manager can change how Aria sounds and check what happened on past calls.

## How it works

```mermaid
flowchart LR
    User["Customer in Chrome"] <-->|"Voice + controls"| App["Next.js app (page.tsx)"]
    App -->|"1. Ask for a session"| API["/api/live-session (server)"]
    API -->|"Uses GEMINI_API_KEY"| Gemini["Gemini Live (gemini-live-1)"]
    Gemini -->|"2. Temporary auth_token"| API
    API -->|"3. WebSocket URL"| App
    App <-->|"4. Audio, transcripts, tool calls"| Gemini
    App --> Tools["tools.ts (order rules)"]
    App --> Scorer["quality-scorer.ts (call score)"]
```

1. **Start Call** asks the server for a new session.
2. The server uses the API key to get a temporary token. The key never reaches the browser.
3. The browser connects to Gemini Live over WebSocket and streams audio both ways.
4. Order lookups and cancellations run through `tools.ts`, which checks the rules in code.
5. After the call, the app scores it and saves the record in `localStorage`.

## My extra feature: call quality score (Option C)

This is for a support manager who can't listen to every call. Each call gets a score out of 100 based on rule checks for verification, policy and tool use. When marks are lost, it quotes the line responsible. I chose it because I wanted an easy way to spot Aria's mistakes.

## Features

**Calls**
- Talk naturally without pressing a button for each turn, and interrupt at any time.
- Aria checks in if you go quiet.

**Manager controls**
- Speed (0.7x to 1.3x), tone and reply length can be changed during a call.
- Voice (Fola or Kore, with previews), language and custom instructions apply from the next call.
- Settings survive a page refresh and can be reset. Custom instructions are not allowed to override brand policy.

**Order tools**
- `get_order_details` needs the order ID and the last 4 digits of the phone number.
- `cancel_order` only cancels orders that are still Processing.
- `transfer_to_human` shows a handoff summary on screen (the handoff is simulated).

**Records and testing**
- Live transcript with response times, saved call history and a structured record for each call.
- Sample orders, a **Reset demo data** button and on-screen errors for microphone or API problems.

## Code guide

| File | What it does |
|---|---|
| `src/app/api/live-session/route.ts` | Creates the session and temporary token |
| `src/app/page.tsx` | Call screen, WebSocket, silence timer, history |
| `src/lib/audio.ts` | Microphone, playback, speed and interruptions |
| `src/lib/tools.ts` | The three tools and their rules |
| `src/lib/prompts.ts` | Aria's instructions and brand policies |
| `src/lib/quality-scorer.ts` | Call scoring |
| `src/components/` | Control panel and call records |

## Run it locally

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and add your key: `GEMINI_API_KEY=your_key`
3. Run `npm run dev`.
4. Open https://aura-voice-agent-gamma.vercel.app/ in Chrome and allow microphone access.

Don't commit `.env.local`, and don't prefix the key with `NEXT_PUBLIC_`.

## Trade-offs

- **WebSocket instead of WebRTC:** playing the raw audio through Web Audio lets me change speed mid-call. The downside is weaker handling of poor networks.
- **No database:** orders and history stay in your browser. This keeps testing simple, but data isn't shared between users.
