/**
 * Discovery Journey Form Routes
 *
 * Handles the multi-step discovery funnel:
 * Step 1: Industry
 * Step 2: Challenge
 * Step 3: Budget
 * Step 4: Timeline
 * Step 5: Goals
 * Step 6: Contact (name, email, company)
 */

import { Router, type Request, type Response } from "express";
import {
  getSession,
  createSession,
  updateSessionStage,
  recordDiscoveryStep,
} from "../services/db.js";
import type { DiscoveryRequest, DiscoveryStage, DiscoveryData } from "../types/index.js";
import { v4 as uuidv4 } from "uuid";

export const discoveryRouter = Router();

const STAGE_ORDER: DiscoveryStage[] = [
  "chatting",
  "ask_industry",
  "ask_challenge",
  "ask_budget",
  "ask_timeline",
  "ask_goals",
  "matched",
  "complete",
];

function nextStage(current: DiscoveryStage): DiscoveryStage {
  const idx = STAGE_ORDER.indexOf(current);
  if (idx === -1 || idx >= STAGE_ORDER.length - 1) return "complete";
  return STAGE_ORDER[idx + 1];
}

// Submit a single discovery form field
discoveryRouter.post("/step", (req: Request, res: Response): void => {
  const { sessionId, field, value } = req.body as DiscoveryRequest & {
    sessionId: string;
  };

  if (!sessionId || !field || !value) {
    res.status(400).json({ error: "sessionId, field, and value are required" });
    return;
  }

  let session = getSession(sessionId);
  if (!session) {
    session = createSession(sessionId);
  }

  // Record the step
  recordDiscoveryStep({
    sessionId,
    field: field as keyof DiscoveryData,
    value,
    timestamp: Date.now(),
  });

  // Determine the next stage based on which field was just filled
  const fieldToStageMap: Record<string, DiscoveryStage> = {
    industry: "ask_challenge",
    challenge: "ask_budget",
    budget: "ask_timeline",
    timeline: "ask_goals",
    goals: "matched",
    email: "complete",
  };

  const newStage: DiscoveryStage = fieldToStageMap[field] ?? session.discoveryStage;
  const newData = { [field]: value } as Partial<DiscoveryData>;

  updateSessionStage(sessionId, newStage, newData);

  const updated = getSession(sessionId);
  res.json({
    success: true,
    sessionId,
    stage: newStage,
    discoveryData: updated?.discoveryData,
    isComplete: newStage === "complete" || newStage === "matched",
  });
});

// Submit all discovery form fields at once
discoveryRouter.post("/complete", (req: Request, res: Response): void => {
  const { sessionId, data } = req.body as {
    sessionId: string;
    data: Partial<DiscoveryData>;
  };

  if (!sessionId || !data) {
    res.status(400).json({ error: "sessionId and data are required" });
    return;
  }

  let session = getSession(sessionId);
  if (!session) {
    session = createSession(sessionId);
  }

  // Record all steps
  const fields = Object.keys(data) as (keyof DiscoveryData)[];
  for (const field of fields) {
    const value = data[field];
    if (value) {
      recordDiscoveryStep({
        sessionId,
        field,
        value,
        timestamp: Date.now(),
      });
    }
  }

  const stage: DiscoveryStage = data.email ? "complete" : "matched";
  updateSessionStage(sessionId, stage, data);

  res.json({
    success: true,
    sessionId,
    stage,
    isComplete: true,
  });
});

// Get the current discovery state for a session
discoveryRouter.get("/:sessionId", (req: Request, res: Response): void => {
  const sessionId = String(req.params.sessionId);
  const session = getSession(sessionId);

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  res.json({
    sessionId,
    stage: session.discoveryStage,
    discoveryData: session.discoveryData,
    matchedStudyIds: session.matchedStudyIds,
  });
});
