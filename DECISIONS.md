# DECISIONS.md

## Who this is built for
- **Aura Skincare customers** calling about orders, cancellations, shipping, or returns in English, Hindi, or Hinglish — without creating an account or logging in.
- **The support manager** who controls how Aria sounds and reviews past calls (plus the Option C quality score) to make sure she stays within brand rules.

## Three choices I made (and what I skipped)

### 1. Gemini Live API (`gemini-live-1`, `v1beta`) with a temporary `auth_token`
- **What I skipped:** Browser Web Speech API (which I used before in another project called LocoGro) and calling Gemini directly with my API key in the frontend.
- **Why:** Web Speech API sounds robotic, struggles when people switch between Hindi and English mid-sentence, and can't handle real interruptions or tool calling. Creating a short-lived `auth_token` in `/api/live-session` lets the browser talk straight to Gemini without exposing `GEMINI_API_KEY` in DevTools.

### 2. WebSocket + Web Audio API instead of WebRTC
- **What I skipped:** Streaming audio straight through a WebRTC `<audio>` element.
- **Why:** In Chrome, live WebRTC `<audio>` doesn't cleanly support changing playback speed (`0.7x–1.3x`) while someone is talking. Over WebSocket, Gemini sends raw 24 kHz PCM chunks that I play using Web Audio `AudioBufferSourceNode`. That makes the speed slider actually work mid-call and lets me cut off audio instantly when the user interrupts Aria (`output.interrupted`). The downside is that WebSocket (TCP) is less forgiving on spotty networks than WebRTC.

### 3. Order rules in TypeScript + simple rule-based quality scoring
- **What I skipped:** Trusting the system prompt alone to stop bad cancellations, and making a second LLM call after every call just to score it.
- **Why:** A clever user can sometimes talk an AI into ignoring a prompt rule. Checking verification, confirmation, and `status === "Processing"` directly inside `cancel_order()` in `src/lib/tools.ts` means the app *cannot* cancel a shipped order even if the model tries. For Option C, a rule-based scorer (`src/lib/quality-scorer.ts`) runs instantly, costs zero extra API credits, and quotes the exact line that lost marks.

## What went wrong (and how I caught it)
- **No audio even though `/api/live-session` returned 200:** My first live test connected with zero errors on the backend, yet Aria stayed completely silent and the preview button did nothing. Checking the `@google/genai` SDK source (`dist/web/index.mjs`) showed why: after opening the raw WebSocket, I forgot to send the `{ event_type: "interaction.connect", id: interactionId }` handshake message. Adding that handshake (and unlocking `AudioContext` inside the button click so Chrome wouldn't mute playback) fixed both calls and previews.
- **Almost put my API key in `.env.example`:** During setup I accidentally pasted my real key into `.env.example`, which is tracked by Git. I caught it before committing, moved the key into `.env.local` (gitignored), and restored `.env.example` to a safe placeholder.
- **First production build failed on a strict TypeScript error:** `npm run build` flagged `Float32Array<ArrayBufferLike>` passed into `AudioBuffer.copyToChannel()`. Fixing the return type to allocate an explicit `ArrayBuffer` made the build pass cleanly.

## What would break first with 50 calls at once
1. **Gemini free-tier limits:** `gemini-live-1` free tier caps out at 5 RPM / 5 concurrent sessions / 20 RPD, so 50 simultaneous calls would hit rate-limit errors immediately. To scale, I'd upgrade to a paid tier and add clear queue/retry handling.
2. **Browser-only `localStorage`:** Orders and call history live per browser right now. With 50 callers at once, changes wouldn't sync across users and the manager wouldn't see one shared dashboard. I'd move orders and call records to PostgreSQL/Supabase.
3. **No rate limiting on `/api/live-session`:** Right now anyone hitting that endpoint can mint ephemeral tokens, which would burn through API quota fast during a spike. I'd add IP rate limiting (and basic bot protection) before launching publicly.
