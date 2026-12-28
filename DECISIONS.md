# DECISIONS.md

> Draft template based on the architecture we built together — **rewrite any sections in your own words before submitting** so you can explain every line comfortably in the interview!

## 1. Who Uses This
- **Aura Skincare Customers:** Shoppers calling in with quick questions (*"Where is my order?"*, *"Cancel ORD-103"*, *"Can I return an opened cream?"*) in English, Hindi, or Hinglish — no login required.
- **Aura Skincare Support Manager:** Configures how Aria speaks via the Voice Control Panel, audits call history, and checks **Option C Call Quality Scores** to catch policy or verification slips fast.

## 2. Three Choices I Made (and What I Rejected)

1. **Gemini Live API (`gemini-live-1`, `v1beta`) with server-minted ephemeral tokens**
   - *What I rejected:* Browser **Web Speech API** (which I previously used in my LocoGro Voice POS project) and putting `GEMINI_API_KEY` in client code.
   - *Why:* Web Speech API sounds robotic, handles Hinglish switching poorly, and has no real barge-in or tool calling. Using a server route (`/api/live-session`) to mint short-lived ephemeral `auth_tokens` keeps `GEMINI_API_KEY` strictly off the browser while letting the client stream audio directly.

2. **WebSocket + Web Audio API PCM playback instead of WebRTC**
   - *What I rejected:* WebRTC `<audio>` playback.
   - *Why:* Live WebRTC `<audio>` streams in Chrome do not cleanly support live `playbackRate` changes (`0.7x–1.3x`). Decoding Gemini's 24 kHz PCM chunks through Web Audio `AudioBufferSourceNode` makes the Speed slider work smoothly mid-call and lets us flush queued audio instantaneously when the customer talks over Aria (`output.interrupted`).

3. **Business rules enforced in TypeScript (`src/lib/tools.ts`) + deterministic Call Quality Score (`src/lib/quality-scorer.ts`)**
   - *What I rejected:* Relying on system prompts alone to stop bad cancellations or unverified order lookups, and paying a second LLM call to score every finished call.
   - *Why:* Prompts can be talked around. Putting verification, confirmation, and `status === "Processing"` checks directly inside `cancel_order()` guarantees bad cancellations fail in code. Deterministic QA scoring runs instantly at zero extra API cost and quotes the exact line that lost marks.

## 3. One Thing the AI Got Wrong (and How I Caught It)
- *Fill this in with your real experience while testing! Examples you may already notice:*
  - Early in planning, I almost assumed context drift / hallucination was a "context window" problem and planned a vague Option E. Catching that a 3-minute call is only ~1–2k tokens (far below `gemini-live-1`'s 131k input window) led me to enforce state in code and switch to **Option C (Call Quality Score)**.
  - Also during the first `npm run build`, TypeScript strict mode (`TS2345`) rejected `Float32Array<ArrayBufferLike>` passed into `AudioBuffer.copyToChannel()` — caught by running the production build and fixed by allocating an explicit `ArrayBuffer`.

## 4. What Would Break First With 50 Calls at Once
1. **Gemini API Free Tier rate limits:** `gemini-live-1` free tier allows only `5` RPM / `5` concurrent sessions / `20` RPD. At 50 simultaneous calls, requests would immediately fail with `rate_limit_exceeded` / `quota_exceeded`. Fix: upgrade to a paid tier (Tier 1 supports 100 concurrent sessions), add clear retry/queue messaging, and monitor usage.
2. **Client-side `localStorage` persistence:** Right now orders, cancellations, and call history live in each browser's `localStorage`. With 50 callers at once, two people cancelling/viewing the same order would see inconsistent state and the manager would not have a shared history. Fix: move orders and call records to PostgreSQL/Supabase with row-level locking on cancellations.
3. **Ephemeral session abuse / lack of auth & rate limiting on `/api/live-session`:** Without IP rate limiting or CAPTCHA/turnstile on the token-minting endpoint, a spike or bot could burn through API credits quickly.
