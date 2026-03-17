import { Router, type Request, type Response } from "express";
import { getCaseStudies } from "../services/webflow.js";
import { getTopMatches } from "../services/claude.js";
import { getSession } from "../services/db.js";

export const caseStudiesRouter = Router();

// Get all case studies
caseStudiesRouter.get("/", async (_req: Request, res: Response): Promise<void> => {
  try {
    const studies = await getCaseStudies();
    res.json({ studies });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch case studies" });
  }
});

// Get specific case studies by IDs
caseStudiesRouter.post("/by-ids", async (req: Request, res: Response): Promise<void> => {
  const { ids } = req.body as { ids: string[] };
  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "ids must be an array" });
    return;
  }

  try {
    const allStudies = await getCaseStudies();
    const matched = allStudies.filter((s) => ids.includes(s.id));
    res.json({ studies: matched });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch case studies" });
  }
});

// AI-powered match: get top 3 case studies for a session's discovery data
caseStudiesRouter.post("/match", async (req: Request, res: Response): Promise<void> => {
  const { sessionId } = req.body as { sessionId: string };
  if (!sessionId) {
    res.status(400).json({ error: "sessionId is required" });
    return;
  }

  const session = getSession(sessionId);
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  try {
    const allStudies = await getCaseStudies();
    const { ids, explanations } = await getTopMatches(allStudies, session);
    const matchedStudies = allStudies.filter((s) => ids.includes(s.id));

    res.json({
      studies: matchedStudies,
      explanations,
      sessionId,
    });
  } catch (err) {
    res.status(500).json({ error: "Matching failed" });
  }
});

// Force refresh Webflow cache
caseStudiesRouter.post("/refresh", async (_req: Request, res: Response): Promise<void> => {
  try {
    const studies = await getCaseStudies(true);
    res.json({ count: studies.length, message: "Cache refreshed" });
  } catch (err) {
    res.status(500).json({ error: "Refresh failed" });
  }
});
