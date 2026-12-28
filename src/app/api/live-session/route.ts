import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { buildAriaSystemPrompt } from "@/lib/prompts";
import { ARIA_TOOL_DECLARATIONS } from "@/lib/tools";
import { DEFAULT_VOICE_SETTINGS, type VoiceSettings } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Server-side route that creates a Gemini Live interaction and mints a
 * short-lived, interaction-scoped ephemeral auth token.
 *
 * SECURITY: GEMINI_API_KEY NEVER leaves this server route.
 */
export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        error: "MISSING_API_KEY",
        message:
          "GEMINI_API_KEY is not configured on the server. Copy .env.example to .env.local and add your Gemini API key.",
      },
      { status: 500 },
    );
  }

  let settings: VoiceSettings = DEFAULT_VOICE_SETTINGS;
  try {
    const body = (await req.json()) as { settings?: Partial<VoiceSettings> };
    if (body?.settings) {
      settings = {
        ...DEFAULT_VOICE_SETTINGS,
        ...body.settings,
      };
    }
  } catch {
    // Fallback to defaults if empty or malformed JSON
  }

  const languageTag =
    settings.language === "Hindi"
      ? "hi-IN"
      : settings.language === "English"
        ? "en-IN"
        : "en-IN";

  try {
    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });

    const interaction = await ai.interactions.create({
      model: "gemini-live-1",
      store: false,
      system_instruction: buildAriaSystemPrompt(settings),
      tools: [...ARIA_TOOL_DECLARATIONS] as unknown as Array<Record<string, unknown>>,
      generation_config: {
        thinking_level: "minimal",
        speech_config: [
          {
            voice: settings.voice || "Fola",
            language: languageTag,
          },
        ],
      },
      api_version: "v1beta",
    } as unknown as Parameters<typeof ai.interactions.create>[0]);

    const interactionId = (interaction as { id?: string }).id;
    if (!interactionId) {
      return NextResponse.json(
        {
          error: "NO_INTERACTION_ID",
          message: "Gemini Live did not return an interaction ID.",
        },
        { status: 502 },
      );
    }

    const tokenRes = await ai.interactions.authTokens.create(interactionId, {
      api_version: "v1beta",
    } as unknown as Parameters<typeof ai.interactions.authTokens.create>[1]);

    const authToken = (tokenRes as { auth_token?: string }).auth_token;
    if (!authToken) {
      return NextResponse.json(
        {
          error: "NO_AUTH_TOKEN",
          message: "Gemini Live did not return an ephemeral auth token.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      interactionId,
      authToken,
      wsUrl: `wss://generativelanguage.googleapis.com/v1beta/interactions/live?auth_token=${encodeURIComponent(authToken)}`,
      voice: settings.voice || "Fola",
      model: "gemini-live-1",
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Failed to initialize Gemini Live session.";
    return NextResponse.json(
      {
        error: "PROVIDER_ERROR",
        message: msg,
      },
      { status: 502 },
    );
  }
}
