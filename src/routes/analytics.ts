import { Router, type Request, type Response } from "express";
import {
  getSession,
  getSearchEvents,
  getDiscoverySteps,
  getAllSessions,
  getTopSearchTerms,
} from "../services/db.js";

export const analyticsRouter = Router();

// Client-side event ingestion (lightweight, non-blocking)
analyticsRouter.post("/event", (req: Request, res: Response): void => {
  // Accept JSON body OR raw sendBeacon payload
  const event = req.body as {
    sessionId?: string;
    event?: string;
    data?: Record<string, unknown>;
    timestamp?: number;
  };

  // Fire-and-forget logging — don't block
  if (event?.event) {
    console.log(
      `[Analytics] ${event.event}`,
      JSON.stringify(event.data || {}).slice(0, 100)
    );
  }

  res.status(204).end();
});

// Get full journey analytics for a session
analyticsRouter.get("/session/:sessionId", (req: Request, res: Response): void => {
  const sessionId = String(req.params.sessionId);
  const session = getSession(sessionId);

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const searchEvents = getSearchEvents(sessionId);
  const discoverySteps = getDiscoverySteps(sessionId);

  // Compute journey summary
  const journeyDuration =
    searchEvents.length > 0
      ? searchEvents[searchEvents.length - 1].timestamp - session.createdAt
      : 0;

  const uniqueStudiesViewed = [
    ...new Set(searchEvents.flatMap((e) => e.matchedStudyIds)),
  ];

  res.json({
    session,
    searchEvents,
    discoverySteps,
    summary: {
      journeyDurationMs: journeyDuration,
      journeyDurationMin: Math.round(journeyDuration / 60000),
      totalMessages: session.messageCount,
      totalSearches: searchEvents.length,
      uniqueStudiesViewed,
      discoveryCompletionPercent: getCompletionPercent(session.discoveryData),
      discoveryStage: session.discoveryStage,
    },
  });
});

// Dashboard: aggregate stats across all sessions
analyticsRouter.get("/dashboard", (_req: Request, res: Response): void => {
  const sessions = getAllSessions(500);
  const topTerms = getTopSearchTerms(20);

  const stageBreakdown: Record<string, number> = {};
  let totalMessages = 0;
  let completedDiscoveries = 0;

  for (const s of sessions) {
    stageBreakdown[s.discoveryStage] = (stageBreakdown[s.discoveryStage] || 0) + 1;
    totalMessages += s.messageCount;
    if (s.discoveryStage === "complete" || s.discoveryStage === "matched") {
      completedDiscoveries++;
    }
  }

  res.json({
    totalSessions: sessions.length,
    totalMessages,
    completedDiscoveries,
    discoveryCompletionRate:
      sessions.length > 0
        ? Math.round((completedDiscoveries / sessions.length) * 100)
        : 0,
    stageBreakdown,
    topSearchTerms: topTerms,
    recentSessions: sessions.slice(0, 10).map((s) => ({
      id: s.id,
      messageCount: s.messageCount,
      stage: s.discoveryStage,
      updatedAt: new Date(s.updatedAt).toISOString(),
      matchedStudyCount: s.matchedStudyIds.length,
    })),
  });
});

function getCompletionPercent(data: Record<string, string | undefined>): number {
  const fields = ["industry", "challenge", "budget", "timeline", "goals"];
  const filled = fields.filter((f) => !!data[f]).length;
  return Math.round((filled / fields.length) * 100);
}
