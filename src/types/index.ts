export interface CaseStudy {
  id: string;
  slug: string;
  name: string;
  industry: string;
  challenge: string;
  solution: string;
  results: string;
  tags: string[];
  clientName?: string;
  thumbnailUrl?: string;
  caseStudyUrl?: string;
  budget?: string;
  timeline?: string;
  services?: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface Session {
  id: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  discoveryStage: DiscoveryStage;
  discoveryData: Partial<DiscoveryData>;
  matchedStudyIds: string[];
}

export type DiscoveryStage =
  | "chatting"
  | "ask_industry"
  | "ask_challenge"
  | "ask_budget"
  | "ask_timeline"
  | "ask_goals"
  | "matched"
  | "complete";

export interface DiscoveryData {
  industry: string;
  challenge: string;
  budget: string;
  timeline: string;
  goals: string;
  name?: string;
  email?: string;
  company?: string;
}

export interface SearchEvent {
  sessionId: string;
  query: string;
  matchedStudyIds: string[];
  timestamp: number;
  stage: DiscoveryStage;
}

export interface DiscoveryStep {
  sessionId: string;
  field: keyof DiscoveryData;
  value: string;
  timestamp: number;
}

export interface ChatRequest {
  sessionId: string;
  message: string;
  history: ChatMessage[];
}

export interface DiscoveryRequest {
  sessionId: string;
  field: keyof DiscoveryData;
  value: string;
}

export interface AnalyticsData {
  session: Session | undefined;
  searchEvents: SearchEvent[];
  discoverySteps: DiscoveryStep[];
  topMatches: string[];
}
