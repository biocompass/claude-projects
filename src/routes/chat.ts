import { Router, type Request, type Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { streamChatResponse } from "../services/claude.js";
import { getCaseStudies } from "../services/webflow.js";
import {
  getSession,
  createSession,
  incrementMessageCount,
  recordSearchEvent,
  updateSessionStage,
} from "../services/db.js";
import type { ChatRequest } from "../types/index.js";

export const chatRouter = Router();

chatRouter.post("/", async (req: Request, res: Response): Promise<void> => {
  const { sessionId, message, history = [] } = req.body as ChatRequest;

  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  // Ensure session exists
  const sid = sessionId || uuidv4();
  let session = getSession(sid);
  if (!session) {
    session = createSession(sid);
  }

  // Fetch case studies (cached)
  const caseStudies = await getCaseStudies();

  // Stream the response — this sets SSE headers and writes chunks
  const matchedIds = await streamChatResponse(
    message,
    history,
    caseStudies,
    session,
    res
  );

  // After streaming completes, record analytics (fire-and-forget)
  try {
    incrementMessageCount(sid);

    if (message.length > 3) {
      recordSearchEvent({
        sessionId: sid,
        query: message,
        matchedStudyIds: matchedIds,
        stage: session.discoveryStage,
        timestamp: Date.now(),
      });
    }

    if (matchedIds.length > 0) {
      updateSessionStage(sid, session.discoveryStage, {}, [
        ...new Set([...session.matchedStudyIds, ...matchedIds]),
      ]);
    }
  } catch (err) {
    console.error("[Chat] Analytics recording failed:", err);
  }
});

// Create or retrieve a session
chatRouter.post("/session", (req: Request, res: Response): void => {
  const { sessionId } = req.body as { sessionId?: string };
  const sid = sessionId || uuidv4();

  let session = getSession(sid);
  if (!session) {
    session = createSession(sid);
  }

  res.json({ sessionId: sid, session });
});
