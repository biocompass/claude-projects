/**
 * Webflow CMS Service
 *
 * Fetches case studies from the Webflow CMS API (v2).
 * Docs: https://developers.webflow.com/data/reference/cms/collection-items/list-items
 *
 * Setup:
 *  1. In Webflow Dashboard > Settings > Integrations > API Access, generate a token
 *  2. Find your Site ID and Collection ID (the collection holding your case studies)
 *  3. Set WEBFLOW_API_TOKEN, WEBFLOW_SITE_ID, WEBFLOW_COLLECTION_ID in .env
 *
 * Field mapping: This service maps common Webflow CMS field slugs to CaseStudy.
 * Adjust the FIELD_MAP below to match your actual collection field slugs.
 */

import dotenv from "dotenv";
import type { CaseStudy } from "../types/index.js";

dotenv.config();

const WEBFLOW_API_TOKEN = process.env.WEBFLOW_API_TOKEN || "";
const WEBFLOW_COLLECTION_ID = process.env.WEBFLOW_COLLECTION_ID || "";

// Adjust these to match your Webflow CMS collection's field slugs
const FIELD_MAP = {
  name: "name",
  slug: "slug",
  industry: "industry",
  challenge: "challenge",
  solution: "solution",
  results: "results",
  tags: "tags",
  clientName: "client-name",
  thumbnailUrl: "thumbnail",
  caseStudyUrl: "case-study-url",
  budget: "budget",
  timeline: "timeline",
  services: "services",
} as const;

interface WebflowItem {
  id: string;
  fieldData: Record<string, unknown>;
}

interface WebflowListResponse {
  items: WebflowItem[];
  pagination?: {
    total: number;
    limit: number;
    offset: number;
  };
}

// In-memory cache: refresh every 10 minutes
let cachedStudies: CaseStudy[] | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 10 * 60 * 1000;

export async function getCaseStudies(forceRefresh = false): Promise<CaseStudy[]> {
  if (!forceRefresh && cachedStudies && Date.now() < cacheExpiry) {
    return cachedStudies;
  }

  if (!WEBFLOW_API_TOKEN || !WEBFLOW_COLLECTION_ID) {
    console.warn(
      "[Webflow] Missing API credentials. Using mock case studies. Set WEBFLOW_API_TOKEN and WEBFLOW_COLLECTION_ID in .env"
    );
    return getMockCaseStudies();
  }

  try {
    const studies = await fetchAllPages();
    cachedStudies = studies;
    cacheExpiry = Date.now() + CACHE_TTL_MS;
    return studies;
  } catch (err) {
    console.error("[Webflow] Failed to fetch case studies:", err);
    // Fall back to mock data so the agent still works
    return getMockCaseStudies();
  }
}

async function fetchAllPages(): Promise<CaseStudy[]> {
  const allItems: WebflowItem[] = [];
  const limit = 100;
  let offset = 0;
  let total = Infinity;

  while (offset < total) {
    const url = `https://api.webflow.com/v2/collections/${WEBFLOW_COLLECTION_ID}/items?limit=${limit}&offset=${offset}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${WEBFLOW_API_TOKEN}`,
        "accept-version": "2.0.0",
      },
    });

    if (!res.ok) {
      throw new Error(`Webflow API error: ${res.status} ${await res.text()}`);
    }

    const data = (await res.json()) as WebflowListResponse;
    allItems.push(...data.items);
    total = data.pagination?.total ?? data.items.length;
    offset += data.items.length;

    if (data.items.length < limit) break;
  }

  return allItems.map(mapItemToCaseStudy).filter(Boolean) as CaseStudy[];
}

function str(val: unknown): string {
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return val.join(", ");
  return "";
}

function arr(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === "string") return val.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

function mapItemToCaseStudy(item: WebflowItem): CaseStudy | null {
  const f = item.fieldData;
  const name = str(f[FIELD_MAP.name]);
  if (!name) return null;

  const thumbnailRaw = f[FIELD_MAP.thumbnailUrl];
  let thumbnailUrl: string | undefined;
  if (typeof thumbnailRaw === "object" && thumbnailRaw !== null && "url" in thumbnailRaw) {
    thumbnailUrl = (thumbnailRaw as { url: string }).url;
  } else if (typeof thumbnailRaw === "string") {
    thumbnailUrl = thumbnailRaw;
  }

  return {
    id: item.id,
    slug: str(f[FIELD_MAP.slug]),
    name,
    industry: str(f[FIELD_MAP.industry]),
    challenge: str(f[FIELD_MAP.challenge]),
    solution: str(f[FIELD_MAP.solution]),
    results: str(f[FIELD_MAP.results]),
    tags: arr(f[FIELD_MAP.tags]),
    clientName: str(f[FIELD_MAP.clientName]) || undefined,
    thumbnailUrl,
    caseStudyUrl: str(f[FIELD_MAP.caseStudyUrl]) || undefined,
    budget: str(f[FIELD_MAP.budget]) || undefined,
    timeline: str(f[FIELD_MAP.timeline]) || undefined,
    services: arr(f[FIELD_MAP.services]),
  };
}

// --- Mock Data (used when Webflow credentials are not configured) ---

export function getMockCaseStudies(): CaseStudy[] {
  return [
    {
      id: "cs-001",
      slug: "saas-platform-growth",
      name: "SaaS Platform Growth Engine",
      industry: "Technology / SaaS",
      challenge: "A B2B SaaS startup struggled with 8% monthly churn and stagnating MRR growth despite strong product-market fit.",
      solution: "We redesigned the onboarding journey, implemented AI-powered feature discovery, and built a customer health scoring dashboard for the success team.",
      results: "Reduced churn from 8% to 2.1% in 6 months. MRR grew 340%. NPS jumped from 23 to 67.",
      tags: ["SaaS", "Product Design", "Onboarding", "Retention", "AI"],
      clientName: "Acme Cloud",
      thumbnailUrl: "https://placehold.co/600x400/4F46E5/white?text=SaaS+Growth",
      caseStudyUrl: "#saas-growth",
      budget: "$50k–$150k",
      timeline: "6 months",
      services: ["UX Design", "Product Strategy", "AI Integration"],
    },
    {
      id: "cs-002",
      slug: "ecommerce-conversion",
      name: "E-Commerce Conversion Transformation",
      industry: "E-Commerce / Retail",
      challenge: "An online fashion retailer had a 1.2% conversion rate and high cart abandonment (78%) on mobile.",
      solution: "Complete mobile-first redesign, AI-driven product recommendations, streamlined 1-tap checkout, and personalized email recovery flows.",
      results: "Conversion rate increased 4x to 4.8%. Cart abandonment dropped to 41%. Revenue up $2.3M in Q1.",
      tags: ["E-Commerce", "Mobile", "Conversion", "AI", "Personalization"],
      clientName: "StyleHub",
      thumbnailUrl: "https://placehold.co/600x400/06B6D4/white?text=E-Commerce",
      caseStudyUrl: "#ecommerce-conversion",
      budget: "$25k–$75k",
      timeline: "3 months",
      services: ["UX Design", "Mobile Development", "AI Recommendations"],
    },
    {
      id: "cs-003",
      slug: "healthcare-patient-portal",
      name: "Healthcare Patient Portal Redesign",
      industry: "Healthcare",
      challenge: "A regional hospital network had a patient portal with 12% adoption rate. Patients couldn't find test results, book appointments, or communicate with doctors easily.",
      solution: "HIPAA-compliant portal redesign with natural language search, smart appointment booking, and integrated telehealth features.",
      results: "Portal adoption reached 71% within 4 months. 35% reduction in call center volume. Patient satisfaction scores up 44%.",
      tags: ["Healthcare", "HIPAA", "Portal", "Accessibility", "Telehealth"],
      clientName: "MedCare Network",
      thumbnailUrl: "https://placehold.co/600x400/10B981/white?text=Healthcare",
      caseStudyUrl: "#healthcare-portal",
      budget: "$100k–$250k",
      timeline: "9 months",
      services: ["UX Research", "Portal Design", "HIPAA Compliance", "Development"],
    },
    {
      id: "cs-004",
      slug: "fintech-app-launch",
      name: "FinTech App Zero-to-Launch",
      industry: "Financial Services / FinTech",
      challenge: "A fintech startup needed to go from concept to App Store launch in 90 days for a Series A fundraise, with a complex investment tracking feature set.",
      solution: "Rapid MVP design sprint, native iOS/Android development, Open Banking API integrations, and a design system built for scale.",
      results: "Launched on time. 50,000 downloads in first 30 days. Featured in App Store 'New Apps We Love'. Raised $8M Series A.",
      tags: ["FinTech", "Mobile App", "MVP", "iOS", "Android", "Open Banking"],
      clientName: "InvestFlow",
      thumbnailUrl: "https://placehold.co/600x400/F59E0B/white?text=FinTech",
      caseStudyUrl: "#fintech-launch",
      budget: "$75k–$200k",
      timeline: "3 months",
      services: ["Product Design", "iOS Development", "Android Development", "API Integration"],
    },
    {
      id: "cs-005",
      slug: "b2b-lead-generation",
      name: "B2B Lead Generation Machine",
      industry: "Professional Services / Consulting",
      challenge: "A management consultancy's website generated 3 qualified leads per month. Their brand positioning was unclear and their case studies weren't surfaced effectively.",
      solution: "Brand positioning workshop, content strategy overhaul, interactive case study explorer, and ABM campaign framework with LinkedIn automation.",
      results: "Monthly qualified leads grew from 3 to 47. Average deal size increased 60%. Pipeline value up $4.2M in 6 months.",
      tags: ["B2B", "Lead Generation", "Content Strategy", "ABM", "Consulting"],
      clientName: "Apex Consulting",
      thumbnailUrl: "https://placehold.co/600x400/8B5CF6/white?text=B2B+Leads",
      caseStudyUrl: "#b2b-leads",
      budget: "$30k–$80k",
      timeline: "4 months",
      services: ["Brand Strategy", "Content", "Web Design", "ABM"],
    },
    {
      id: "cs-006",
      slug: "logistics-dashboard",
      name: "Real-Time Logistics Operations Dashboard",
      industry: "Logistics / Supply Chain",
      challenge: "A regional logistics company managed 500+ daily shipments across 12 warehouse locations with no centralized visibility. Operations managers were firefighting daily.",
      solution: "Real-time operations dashboard with predictive delay alerts, driver performance tracking, and automated dispatch optimization using route ML.",
      results: "On-time delivery improved from 67% to 94%. Operations team headcount reduced by 30% through automation. $1.8M annual cost savings.",
      tags: ["Logistics", "Dashboard", "Real-Time", "ML", "Supply Chain"],
      clientName: "SwiftRoute",
      thumbnailUrl: "https://placehold.co/600x400/EF4444/white?text=Logistics",
      caseStudyUrl: "#logistics-dashboard",
      budget: "$150k–$400k",
      timeline: "12 months",
      services: ["Data Engineering", "Dashboard Design", "ML", "DevOps"],
    },
    {
      id: "cs-007",
      slug: "edtech-engagement",
      name: "EdTech Student Engagement Platform",
      industry: "Education Technology",
      challenge: "An online learning platform had 22% course completion rates and high refund requests in the first 14 days of enrollment.",
      solution: "Gamified learning paths, AI-powered study buddy chatbot, peer accountability groups, and micro-commitment onboarding flow.",
      results: "Course completion rate climbed to 68%. Refund requests dropped 73%. 4.8/5 average course rating.",
      tags: ["EdTech", "Gamification", "AI", "Engagement", "LMS"],
      clientName: "LearnSpark",
      thumbnailUrl: "https://placehold.co/600x400/F97316/white?text=EdTech",
      caseStudyUrl: "#edtech-engagement",
      budget: "$40k–$100k",
      timeline: "5 months",
      services: ["Product Design", "AI Chatbot", "Gamification", "Analytics"],
    },
    {
      id: "cs-008",
      slug: "nonprofit-digital-transformation",
      name: "Nonprofit Digital Transformation",
      industry: "Non-Profit",
      challenge: "A national nonprofit ran 14 disconnected donor databases and relied on manual spreadsheets for grant tracking. Staff spent 60% of time on admin tasks.",
      solution: "Unified CRM implementation, automated grant reporting, donor self-service portal, and AI-driven donor segmentation for targeted campaigns.",
      results: "Admin time cut by 55%. Online donations increased 280%. Grant application success rate improved from 34% to 61%.",
      tags: ["Nonprofit", "CRM", "Fundraising", "Automation", "Digital Transformation"],
      clientName: "HopeFirst Foundation",
      thumbnailUrl: "https://placehold.co/600x400/14B8A6/white?text=Nonprofit",
      caseStudyUrl: "#nonprofit-digital",
      budget: "$20k–$60k",
      timeline: "6 months",
      services: ["CRM Implementation", "Process Design", "Automation", "Training"],
    },
  ];
}

export function formatStudiesForPrompt(studies: CaseStudy[]): string {
  return studies
    .map(
      (s, i) => `
[${i + 1}] ID: ${s.id}
Title: ${s.name}
Industry: ${s.industry}
Client: ${s.clientName || "Confidential"}
Challenge: ${s.challenge}
Solution: ${s.solution}
Results: ${s.results}
Tags: ${s.tags.join(", ")}
Budget Range: ${s.budget || "Contact us"}
Timeline: ${s.timeline || "Varies"}
Services: ${s.services?.join(", ") || "Various"}
URL: ${s.caseStudyUrl || "#"}
`
    )
    .join("\n---\n");
}
