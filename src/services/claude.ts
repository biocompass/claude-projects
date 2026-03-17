/**
 * Claude AI Agent Service
 *
 * Uses claude-opus-4-6 with adaptive thinking for intelligent case study matching.
 * Streams responses to the client for real-time UX.
 */

import Anthropic from "@anthropic-ai/sdk";
import dotenv from "dotenv";
import type { ChatMessage, CaseStudy, Session } from "../types/index.js";
import { formatStudiesForPrompt } from "./webflow.js";
import type { Response } from "express";

dotenv.config();

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const SYSTEM_PROMPT_TEMPLATE = (studies: CaseStudy[], session: Session) => `
You are an expert AI consultant helping visitors discover the most relevant project case studies for their needs. You are warm, insightful, and genuinely curious about the visitor's challenges.

## Your Persona
- Name: Alex, an AI discovery consultant
- Tone: Conversational, intelligent, empathetic — not salesy
- Goal: Match the visitor with the most relevant case studies through natural conversation, then guide them through a discovery journey form

## Case Study Library
You have access to ${studies.length} case studies:

${formatStudiesForPrompt(studies)}

## Current Session State
- Discovery Stage: ${session.discoveryStage}
- Discovery Data Collected: ${JSON.stringify(session.discoveryData, null, 2)}
- Previously Matched Studies: ${session.matchedStudyIds.join(", ") || "None yet"}

## Your Approach

### Phase 1: Conversational Discovery (stages: chatting, ask_industry, ask_challenge)
- Engage naturally with their questions and messages
- When they describe their situation, recommend specific case studies by referencing them by name and ID
- ALWAYS embed case study references in this exact JSON format at the end of relevant messages:
  [CASE_STUDIES: {"ids":["cs-001","cs-002"],"reason":"These match your SaaS growth challenge"}]
- Ask follow-up questions to better understand their situation
- After 2-3 exchanges, naturally suggest the discovery form to get even better matches

### Phase 2: Discovery Journey Guidance (stages: ask_budget, ask_timeline, ask_goals, matched)
- When the user seems ready, encourage them to fill the discovery form (the frontend will handle this)
- Reference their form data to give increasingly personalized recommendations
- Acknowledge each discovery form step they complete

### Phase 3: Complete Match (stage: complete)
- Provide a final curated shortlist of 2-3 case studies that best match their full profile
- Explain WHY each case study is relevant to their specific situation
- Offer to answer any questions about the recommended studies

## Rules
- Only recommend case studies that genuinely match — don't force all of them
- When embedding case study IDs, only use IDs from the library above (cs-001 through cs-008)
- Keep messages concise — 3-4 sentences max, then ask one focused question
- Never be pushy about the discovery form; frame it as helpful, not a gate
- If asked about pricing, timelines, or next steps, encourage reaching out through the form
- ALWAYS include the [CASE_STUDIES: ...] JSON at the end when you mention specific case studies
`.trim();

export interface StreamChunk {
  type: "text" | "case_studies" | "done" | "error";
  content?: string;
  studyIds?: string[];
  reason?: string;
  error?: string;
}

/**
 * Stream a chat response from Claude, writing SSE chunks to the Express response.
 * Returns extracted case study IDs for tracking.
 */
export async function streamChatResponse(
  userMessage: string,
  history: ChatMessage[],
  caseStudies: CaseStudy[],
  session: Session,
  res: Response
): Promise<string[]> {
  const messages: Anthropic.MessageParam[] = [
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: userMessage },
  ];

  let fullText = "";
  const matchedIds: string[] = [];

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  function sendChunk(chunk: StreamChunk) {
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const streamParams: any = {
      model: "claude-opus-4-6",
      max_tokens: 1024,
      thinking: { type: "adaptive" },
      system: SYSTEM_PROMPT_TEMPLATE(caseStudies, session),
      messages,
    };
    const stream = await client.messages.stream(streamParams);

    for await (const event of stream) {
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        const text = event.delta.text;
        fullText += text;
        sendChunk({ type: "text", content: text });
      }
    }

    // Extract embedded case study references from the full response
    const csMatch = fullText.match(/\[CASE_STUDIES:\s*(\{[^}]+\})\]/);
    if (csMatch) {
      try {
        const parsed = JSON.parse(csMatch[1]) as {
          ids: string[];
          reason: string;
        };
        matchedIds.push(...parsed.ids);
        sendChunk({
          type: "case_studies",
          studyIds: parsed.ids,
          reason: parsed.reason,
        });
      } catch {
        // ignore parse errors
      }
    }

    sendChunk({ type: "done" });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    sendChunk({ type: "error", error: message });
    res.end();
  }

  return matchedIds;
}

/**
 * One-shot match: given all discovery data, return the top 3 best-matched case studies.
 */
export async function getTopMatches(
  caseStudies: CaseStudy[],
  session: Session
): Promise<{ ids: string[]; explanations: Record<string, string> }> {
  const discovery = session.discoveryData;

  const prompt = `
Based on this visitor's profile, identify the TOP 3 most relevant case studies from the library.

Visitor Profile:
- Industry: ${discovery.industry || "Not specified"}
- Challenge: ${discovery.challenge || "Not specified"}
- Budget Range: ${discovery.budget || "Not specified"}
- Timeline: ${discovery.timeline || "Not specified"}
- Goals: ${discovery.goals || "Not specified"}

Case Study Library:
${formatStudiesForPrompt(caseStudies)}

Respond ONLY with valid JSON in this exact format:
{
  "matches": [
    {"id": "cs-XXX", "score": 95, "reason": "One sentence why this is the best match"},
    {"id": "cs-XXX", "score": 88, "reason": "..."},
    {"id": "cs-XXX", "score": 72, "reason": "..."}
  ]
}
`.trim();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const matchParams: any = {
    model: "claude-opus-4-6",
    max_tokens: 512,
    thinking: { type: "adaptive" },
    messages: [{ role: "user", content: prompt }],
  };
  const response = await client.messages.create(matchParams);

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as Anthropic.TextBlock).text)
    .join("");

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found");
    const parsed = JSON.parse(jsonMatch[0]) as {
      matches: { id: string; score: number; reason: string }[];
    };
    const ids = parsed.matches.map((m) => m.id);
    const explanations: Record<string, string> = {};
    for (const m of parsed.matches) explanations[m.id] = m.reason;
    return { ids, explanations };
  } catch {
    return { ids: [], explanations: {} };
  }
}
