const GEMINI_MODEL = "gemini-2.5-flash";

const RECOMMENDATION_QUALITY_BLOCK = `Recommendation quality bar (critical — follow exactly):
- Every recommendation MUST cite specific numbers, URLs, queries, page paths, or audit keys from the dataset. Never invent data.
- Never write vague advice ("improve SEO", "optimize performance") without naming the affected asset and measured value.
- Each "issue" is one precise sentence: what is wrong, the exact metric, and why it hurts business outcomes.
- Each "task" is 4-6 sentences: (1) root-cause diagnosis from the data, (2) exact code/content/tracking change, (3) verification step in GA4/GSC/Lighthouse, (4) suggested owner (developer, content, SEO, or marketing).
- Each "expectedImpact" quantifies realistic lift with a range tied to the cited metric.
- Each "predictedScoreGain" estimates measurable lift using module-appropriate units (GA4: engagement %, GSC: CTR/clicks %, PageSpeed: Lighthouse pts).
- Reference mobile vs desktop, top pages vs site average, trend direction, and striking-distance queries when data allows.
- Include at least one quick-win (under 1 day) and one strategic fix (1-4 weeks) when the data supports both.
- Do NOT duplicate recommendations with different wording; each title must address a distinct root cause.
- Prioritize by revenue/traffic impact: fix what affects the most sessions, clicks, or impressions first.`;

const reportingResponseSchema = {
  properties: {
    conclusion: {
      type: "STRING",
    },
    executiveSummary: {
      type: "STRING",
    },
    healthScore: {
      type: "NUMBER",
    },
    issues: {
      items: {
        properties: {
          detail: {
            type: "STRING",
          },
          label: {
            type: "STRING",
          },
          priority: {
            enum: ["High", "Medium", "Low"],
            type: "STRING",
          },
          source: {
            type: "STRING",
          },
        },
        propertyOrdering: ["label", "detail", "priority", "source"],
        type: "OBJECT",
      },
      type: "ARRAY",
    },
    nextSteps: {
      items: {
        type: "STRING",
      },
      type: "ARRAY",
    },
    recommendations: {
      items: {
        properties: {
          area: {
            type: "STRING",
          },
          expectedImpact: {
            type: "STRING",
          },
          issue: {
            type: "STRING",
          },
          priority: {
            enum: ["High", "Medium", "Low"],
            type: "STRING",
          },
          predictedScoreGain: {
            type: "STRING",
          },
          task: {
            type: "STRING",
          },
          title: {
            type: "STRING",
          },
        },
        propertyOrdering: [
          "area",
          "title",
          "issue",
          "task",
          "expectedImpact",
          "predictedScoreGain",
          "priority",
        ],
        type: "OBJECT",
      },
      type: "ARRAY",
    },
    sections: {
      items: {
        properties: {
          detail: {
            type: "STRING",
          },
          title: {
            type: "STRING",
          },
          value: {
            type: "STRING",
          },
        },
        propertyOrdering: ["title", "value", "detail"],
        type: "OBJECT",
      },
      type: "ARRAY",
    },
  },
  propertyOrdering: [
    "executiveSummary",
    "conclusion",
    "healthScore",
    "issues",
    "recommendations",
    "sections",
    "nextSteps",
  ],
  required: [
    "executiveSummary",
    "conclusion",
    "healthScore",
    "issues",
    "recommendations",
    "sections",
    "nextSteps",
  ],
  type: "OBJECT",
};

function parseJsonResponse(text) {
  const cleaned = text
    .trim()
    .replace(/^```json/i, "")
    .replace(/^```/, "")
    .replace(/```$/, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const jsonStart = cleaned.indexOf("{");
    const jsonEnd = cleaned.lastIndexOf("}");
    const jsonText =
      jsonStart >= 0 && jsonEnd > jsonStart
        ? cleaned.slice(jsonStart, jsonEnd + 1)
        : cleaned;
    const repaired = jsonText.replace(/,\s*([}\]])/g, "$1");

    try {
      return JSON.parse(repaired);
    } catch {
      console.error("Gemini reporting JSON parse error:", {
        error: error.message,
        preview: cleaned.slice(0, 1000),
      });
      throw new Error("AI returned invalid JSON. Please try again.");
    }
  }
}

function deriveGa4Signals(analytics) {
  const {
    countries = [],
    overview = {},
    pageDetails = [],
    topPages = [],
    trend = [],
  } = analytics || {};
  const eventsPerSession =
    overview.sessions > 0 ? overview.eventCount / overview.sessions : 0;
  const pagesPerSession =
    overview.sessions > 0 ? overview.pageViews / overview.sessions : 0;
  const newUserShare =
    overview.activeUsers > 0 ? overview.newUsers / overview.activeUsers : 0;
  const trendChange =
    trend.length >= 2
      ? {
          activeUsersChangePct:
            trend[0].activeUsers > 0
              ? Number(
                  (
                    ((trend[trend.length - 1].activeUsers - trend[0].activeUsers) /
                      trend[0].activeUsers) *
                    100
                  ).toFixed(1)
                )
              : null,
          activeUsersEnd: trend[trend.length - 1].activeUsers,
          activeUsersStart: trend[0].activeUsers,
          direction:
            trend[trend.length - 1].activeUsers >= trend[0].activeUsers
              ? "up"
              : "down",
          sessionsEnd: trend[trend.length - 1].sessions,
          sessionsStart: trend[0].sessions,
        }
      : null;
  const lowEngagementCountries = countries
    .filter(
      (country) =>
        overview.engagementRate > 0 &&
        country.engagementRate < overview.engagementRate * 0.7 &&
        country.sessions >= 20
    )
    .slice(0, 6)
    .map((country) => ({
      country: country.country,
      engagementRate: country.engagementRate,
      sessions: country.sessions,
    }));
  const topPageConcentration =
    overview.pageViews > 0 && topPages[0]
      ? Number((topPages[0].pageViews / overview.pageViews).toFixed(3))
      : null;
  const highTrafficPages = topPages.slice(0, 6).map((page) => ({
    pagePath: page.pagePath || page.path,
    pageTitle: page.pageTitle,
    pageViews: page.pageViews,
    sessions: page.sessions,
    activeUsers: page.activeUsers,
  }));
  const shallowPageDetails = pageDetails
    .filter((page) => page.sessions >= 10)
    .slice(0, 6)
    .map((page) => ({
      pageTitle: page.pageTitle,
      screenClass: page.screenClass,
      sessions: page.sessions,
      pageViews: page.pageViews,
    }));

  return {
    eventsPerSession: Number(eventsPerSession.toFixed(2)),
    flags: {
      decliningUsers:
        trendChange?.direction === "down" &&
        (trendChange.activeUsersChangePct || 0) < -10,
      highBounce: overview.bounceRate > 0.55,
      lowEngagement: overview.engagementRate < 0.45,
      shallowEvents: eventsPerSession < 3,
      shortSessions: overview.averageSessionDuration < 60,
      singlePageDominance: (topPageConcentration || 0) > 0.4,
    },
    highTrafficPages,
    lowEngagementCountries,
    newUserShare: Number(newUserShare.toFixed(3)),
    pagesPerSession: Number(pagesPerSession.toFixed(2)),
    shallowPageDetails,
    topPageConcentration,
    trendChange,
  };
}

function deriveSearchConsoleSignals(searchConsole) {
  const {
    countries = [],
    devices = [],
    overview = {},
    topPages = [],
    topQueries = [],
    trend = [],
  } = searchConsole || {};
  const avgPosition = overview.averagePosition || overview.position || 0;
  const strikingDistanceQueries = topQueries
    .filter(
      (query) =>
        query.position >= 8 && query.position <= 20 && query.impressions >= 50
    )
    .slice(0, 10)
    .map((query) => ({
      clicks: query.clicks,
      ctr: query.ctr,
      impressions: query.impressions,
      position: query.position,
      query: query.query,
    }));
  const lowCtrPages = topPages
    .filter(
      (page) =>
        page.impressions >= 100 &&
        page.ctr < Math.max(overview.ctr * 0.7, 0.01)
    )
    .slice(0, 8)
    .map((page) => ({
      clicks: page.clicks,
      ctr: page.ctr,
      impressions: page.impressions,
      page: page.page,
      position: page.position,
    }));
  const highImpressionLowClickQueries = topQueries
    .filter(
      (query) => query.impressions >= 200 && query.clicks < query.impressions * 0.01
    )
    .slice(0, 8)
    .map((query) => ({
      clicks: query.clicks,
      ctr: query.ctr,
      impressions: query.impressions,
      position: query.position,
      query: query.query,
    }));
  const mobileDevice = devices.find(
    (device) => device.device?.toLowerCase() === "mobile"
  );
  const desktopDevice = devices.find(
    (device) => device.device?.toLowerCase() === "desktop"
  );
  const clickTrend =
    trend.length >= 2
      ? {
          clicksEnd: trend[trend.length - 1].clicks,
          clicksStart: trend[0].clicks,
          direction:
            trend[trend.length - 1].clicks >= trend[0].clicks ? "up" : "down",
          impressionsEnd: trend[trend.length - 1].impressions,
          impressionsStart: trend[0].impressions,
        }
      : null;
  const weakCountries = countries
    .filter(
      (country) =>
        country.impressions >= 100 &&
        overview.ctr > 0 &&
        country.ctr < overview.ctr * 0.6
    )
    .slice(0, 5);

  return {
    avgPosition,
    clickEfficiency:
      overview.impressions > 0
        ? Number((overview.clicks / overview.impressions).toFixed(4))
        : 0,
    clickTrend,
    deviceCtrGap:
      mobileDevice && desktopDevice
        ? Number(Math.abs(mobileDevice.ctr - desktopDevice.ctr).toFixed(4))
        : null,
    flags: {
      decliningClicks:
        clickTrend?.direction === "down" &&
        clickTrend.clicksStart > 50 &&
        clickTrend.clicksEnd < clickTrend.clicksStart * 0.85,
      lowCtr: overview.ctr > 0 && overview.ctr < 0.02,
      poorPosition: avgPosition > 20,
      zeroClicksHighImpressions:
        overview.clicks === 0 && overview.impressions > 200,
    },
    highImpressionLowClickQueries,
    lowCtrPages,
    strikingDistanceQueries,
    weakCountries,
    weakerDevice:
      mobileDevice && desktopDevice
        ? mobileDevice.ctr < desktopDevice.ctr
          ? "mobile"
          : "desktop"
        : null,
  };
}

function derivePageSpeedSignals(page) {
  const mobile = page?.mobile;
  const desktop = page?.desktop;
  const mobilePerf = mobile?.scores?.performance;
  const desktopPerf = desktop?.scores?.performance;
  const collectFailed = (result, strategy) =>
    (result?.audits || [])
      .filter((audit) => audit.score !== null && audit.score < 90)
      .slice(0, 10)
      .map((audit) => ({
        displayValue: audit.displayValue,
        key: audit.key,
        label: audit.label,
        score: audit.score,
        strategy,
      }));

  const failedAudits = [
    ...collectFailed(mobile, "mobile"),
    ...collectFailed(desktop, "desktop"),
  ];
  const opportunities = [
    ...(mobile?.opportunities || []).slice(0, 8).map((item) => ({
      ...item,
      strategy: "mobile",
    })),
    ...(desktop?.opportunities || []).slice(0, 8).map((item) => ({
      ...item,
      strategy: "desktop",
    })),
  ];

  return {
    failedAudits,
    flags: {
      largeMobileDesktopGap:
        typeof mobilePerf === "number" &&
        typeof desktopPerf === "number" &&
        Math.abs(mobilePerf - desktopPerf) >= 15,
      lowPerformance:
        (typeof mobilePerf === "number" && mobilePerf < 70) ||
        (typeof desktopPerf === "number" && desktopPerf < 70),
      weakMobile:
        typeof mobilePerf === "number" &&
        typeof desktopPerf === "number" &&
        mobilePerf < desktopPerf,
    },
    mobileScores: mobile?.scores || {},
    desktopScores: desktop?.scores || {},
    opportunities,
    performanceGap:
      typeof mobilePerf === "number" && typeof desktopPerf === "number"
        ? Math.abs(mobilePerf - desktopPerf)
        : null,
    weakerStrategy:
      typeof mobilePerf === "number" &&
      typeof desktopPerf === "number" &&
      mobilePerf < desktopPerf
        ? "mobile"
        : "desktop",
  };
}

function compactGa4Payload(analytics, projectName) {
  return {
    countries: (analytics?.countries || []).slice(0, 12).map((country) => ({
      activeUsers: country.activeUsers,
      country: country.country,
      engagementRate: country.engagementRate,
      pageViews: country.pageViews,
      sessions: country.sessions,
    })),
    dateRange: analytics?.dateRange || null,
    derivedSignals: deriveGa4Signals(analytics),
    overview: analytics?.overview || {},
    pageDetails: (analytics?.pageDetails || []).slice(0, 12).map((page) => ({
      activeUsers: page.activeUsers,
      pageTitle: page.pageTitle,
      pageViews: page.pageViews,
      screenClass: page.screenClass,
      sessions: page.sessions,
    })),
    projectName,
    topPages: (analytics?.topPages || []).slice(0, 15).map((page) => ({
      activeUsers: page.activeUsers,
      eventCount: page.eventCount,
      pagePath: page.pagePath || page.path,
      pageTitle: page.pageTitle,
      pageViews: page.pageViews,
      sessions: page.sessions,
    })),
    trend: (analytics?.trend || []).slice(-21),
  };
}

function compactSearchConsolePayload(searchConsole, projectName) {
  return {
    countries: (searchConsole?.countries || []).slice(0, 12).map((country) => ({
      clicks: country.clicks,
      country: country.country,
      ctr: country.ctr,
      impressions: country.impressions,
      position: country.position,
    })),
    dateRange: searchConsole?.dateRange || null,
    derivedSignals: deriveSearchConsoleSignals(searchConsole),
    devices: (searchConsole?.devices || []).slice(0, 4).map((device) => ({
      clicks: device.clicks,
      ctr: device.ctr,
      device: device.device,
      impressions: device.impressions,
      position: device.position,
    })),
    overview: searchConsole?.overview || {},
    projectName,
    siteUrl: searchConsole?.siteUrl || "",
    topPages: (searchConsole?.topPages || []).slice(0, 15).map((page) => ({
      clicks: page.clicks,
      ctr: page.ctr,
      impressions: page.impressions,
      page: page.page,
      position: page.position,
    })),
    topQueries: (searchConsole?.topQueries || []).slice(0, 15).map((query) => ({
      clicks: query.clicks,
      ctr: query.ctr,
      impressions: query.impressions,
      position: query.position,
      query: query.query,
    })),
    trend: (searchConsole?.trend || []).slice(-21),
  };
}

function compactPageSpeedPayload(page, projectName) {
  const compactResult = (result) => {
    if (!result) {
      return null;
    }

    return {
      audits: (result.audits || [])
        .filter((audit) => audit.score !== null && audit.score < 0.92)
        .slice(0, 18)
        .map((audit) => ({
          description: audit.description,
          displayValue: audit.displayValue,
          key: audit.key,
          label: audit.label,
          score: audit.score,
        })),
      fieldData: result.fieldData || null,
      opportunities: (result.opportunities || []).slice(0, 12).map((item) => ({
        description: item.description,
        displayValue: item.displayValue,
        score: item.score,
        title: item.title,
      })),
      scores: result.scores || {},
    };
  };

  return {
    derivedSignals: derivePageSpeedSignals(page),
    desktop: compactResult(page.desktop),
    mobile: compactResult(page.mobile),
    path: page.path,
    projectName,
    topPageStats: page.topPageStats || null,
    url: page.url,
  };
}

function buildGa4Prompt(payload) {
  return `You are a principal web analytics consultant and GA4 implementation specialist with 15+ years of experience auditing client properties for Fortune 500 and high-growth SaaS companies.

Your job: analyze the GA4 dataset below and produce a production-grade audit that a developer or growth lead can execute this week.

Analysis framework (follow internally before writing JSON):
1. Scan overview metrics against benchmarks: bounce rate >55% is poor, engagement <45% is weak, session duration <60s is shallow, events/session <3 limits funnel analysis.
2. Inspect trend direction for activeUsers and sessions — flag declines >10%.
3. Review topPages for traffic concentration risk and engagement gaps on high-traffic URLs.
4. Compare countries with lowEngagementCountries against site average.
5. Check eventsPerSession and pagesPerSession for tracking depth and content depth.
6. Rank issues by sessions affected × severity. High priority = large traffic + clear metric failure.

${RECOMMENDATION_QUALITY_BLOCK}

GA4-specific requirements:
- predictedScoreGain format examples: "Engagement +8-14% · Bounce -6-10%", "Sessions +5-12% · Event depth +15-20%".
- Reference exact pagePath, pageTitle, or country names from the data.
- Review bounce rate, engagement rate, session duration, events per session, pages per session, top pages, traffic trend, country performance, new-user share, and pageDetails.
- healthScore: integer 0-100. Penalize heavily for bounce >60%, engagement <35%, declining users >15%, events/session <2. Reward engagement >55%, bounce <40%, upward trend.
- issues: 6-10 High-priority only, each with label, detail, priority, source "GA4".
- recommendations: 12-18 distinct items where data supports them. Cover engagement, tracking, content, retention, traffic distribution, and trend recovery.
- sections: exactly 6 insight panels with short value headlines under 40 chars.
- nextSteps: exactly 5 sequenced actions with implied timeline (this week, next sprint, etc.).
- executiveSummary: 2-3 sentences citing key session/pageview counts and the single biggest opportunity.
- conclusion: 2-3 sentences with clear operating direction.

Return valid JSON only. No markdown.

GA4 data:
${JSON.stringify(payload)}`;
}

function buildSearchConsolePrompt(payload) {
  return `You are a principal SEO strategist and technical search consultant with 15+ years of experience auditing Google Search Console properties for enterprise and mid-market brands.

Your job: analyze the Search Console dataset below and produce a production-grade organic search audit a developer or SEO lead can execute this week.

Analysis framework (follow internally before writing JSON):
1. Check overview: zero clicks with high impressions is critical. CTR <2% with >500 impressions needs SERP work. Position >20 means page-two visibility.
2. Mine strikingDistanceQueries (positions 8-20) — these are fastest click wins.
3. Audit lowCtrPages — high impressions + below-average CTR = snippet or relevance problem.
4. Review highImpressionLowClickQueries for wasted visibility.
5. Compare device CTR gaps — mobile weakness often indicates snippet truncation or page experience.
6. Check clickTrend for declining clicks despite stable impressions (SERP feature cannibalization, ranking drops).
7. Review weakCountries for geo-specific CTR gaps.
8. Rank by impressions × click gap. High priority = most impressions at stake.

${RECOMMENDATION_QUALITY_BLOCK}

Search Console-specific requirements:
- predictedScoreGain format examples: "CTR +0.8-1.5% · Clicks +10-25%", "Position +2-4 ranks · Clicks +15-30%".
- Reference exact query strings, page URLs, device names, and country names from the data.
- healthScore: integer 0-100. CRITICAL: if clicks=0 and impressions>200, healthScore must be below 55. Penalize low CTR, poor position, declining clicks. Do not inflate score from impressions alone.
- issues: 6-10 High-priority only, each with label, detail, priority, source "Search Console".
- recommendations: 14-20 distinct items. Cover CTR, rankings, striking distance, landing pages, click trends, devices, countries, and query opportunities.
- sections: exactly 6 insight panels with short value headlines under 40 chars.
- nextSteps: exactly 5 sequenced SEO actions.
- executiveSummary: 2-3 sentences citing clicks, impressions, CTR, position, and top opportunity query or page.
- conclusion: 2-3 sentences with clear organic growth direction.

Return valid JSON only. No markdown.

Search Console data:
${JSON.stringify(payload)}`;
}

function buildPageSpeedPrompt(payload) {
  return `You are a principal frontend performance engineer and Core Web Vitals specialist with 15+ years of experience optimizing production websites using Lighthouse, Chrome DevTools, and real-user monitoring.

Your job: analyze the PageSpeed Insights data for this URL and produce a production-grade performance audit a developer can implement this sprint.

Analysis framework (follow internally before writing JSON):
1. Compare mobile vs desktop scores — prioritize the weaker strategy (usually mobile).
2. Identify Core Web Vitals failures: LCP, CLS, TBT, FCP, Speed Index, INP if present.
3. Rank Lighthouse opportunities by estimated savings (displayValue) and score impact.
4. Cross-reference failedAudits — each failed audit should map to a recommendation unless duplicate.
5. Check fieldData vs lab scores if present — real-user pain matters more than lab-only issues.
6. Rank by user impact: CWV failures on mobile > SEO score gaps > accessibility > best practices.

${RECOMMENDATION_QUALITY_BLOCK}

PageSpeed-specific requirements:
- predictedScoreGain format examples: "Mobile +12-22 pts · Desktop +8-15 pts", "LCP -0.8-1.4s · Perf +10-18 pts".
- Reference exact audit keys, opportunity titles, displayValue savings, and scores from the data.
- Mention mobile vs desktop differences when the data shows a gap.
- healthScore: integer 0-100 weighted toward performance score, CWV pass/fail, and mobile weakness.
- issues: 6-10 High-priority only, each with label, detail, priority, source "PageSpeed Insights".
- recommendations: 14-20 distinct items covering CWV, render-blocking, JS payload, images, fonts, third-party scripts, SEO, accessibility, and best practices.
- sections: exactly 6 insight panels with short value headlines under 40 chars.
- nextSteps: exactly 5 sequenced engineering actions.
- executiveSummary: 2-3 sentences citing mobile/desktop performance scores and the single biggest bottleneck.
- conclusion: 2-3 sentences with clear performance engineering direction.

Return valid JSON only. No markdown.

PageSpeed data:
${JSON.stringify(payload)}`;
}

async function generateGeminiReporting({ module, payload }) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in .env.local.");
  }

  const prompt =
    module === "pagespeed"
      ? buildPageSpeedPrompt(payload)
      : module === "searchconsole"
        ? buildSearchConsolePrompt(payload)
        : buildGa4Prompt(payload);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 8192,
          responseSchema: reportingResponseSchema,
          responseMimeType: "application/json",
          temperature: 0.35,
        },
      }),
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error?.message || "Unable to generate AI reporting recommendations."
    );
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("AI returned an empty reporting response.");
  }

  return parseJsonResponse(text);
}

function normalizePriority(priority) {
  const value = String(priority || "Low");
  const normalized =
    value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

  return ["High", "Medium", "Low"].includes(normalized) ? normalized : "Low";
}

function normalizeReportingResponse(analysis, source) {
  return {
    conclusion: analysis.conclusion || "",
    executiveSummary: analysis.executiveSummary || "",
    healthScore:
      typeof analysis.healthScore === "number"
        ? Math.round(Math.max(0, Math.min(100, analysis.healthScore)))
        : 72,
    highPriorityIssues: (analysis.issues || [])
      .filter((issue) => issue?.label)
      .filter((issue) => normalizePriority(issue.priority || "High") === "High")
      .slice(0, 10)
      .map((issue) => ({
        detail: issue.detail || "",
        label: issue.label,
        source: issue.source || source,
      })),
    nextSteps: (analysis.nextSteps || []).filter(Boolean).slice(0, 6),
    recommendations: (analysis.recommendations || [])
      .filter((item) => item?.title && item?.task)
      .slice(0, 20)
      .map((item) => ({
        area: item.area || "Analysis",
        expectedImpact: item.expectedImpact || "Improved performance after implementation",
        issue: item.issue || "",
        predictedScoreGain: item.predictedScoreGain || "",
        priority: normalizePriority(item.priority),
        source,
        task: item.task,
        title: item.title,
      })),
    sections: (analysis.sections || [])
      .filter((section) => section?.title)
      .slice(0, 6)
      .map((section) => ({
        detail: section.detail || "",
        title: section.title,
        value: section.value || "--",
      })),
  };
}

export async function generateGa4ReportingRecommendations({
  analytics,
  projectName = "",
}) {
  const payload = compactGa4Payload(analytics, projectName);
  const analysis = await generateGeminiReporting({
    module: "ga4",
    payload,
  });

  return normalizeReportingResponse(analysis, "GA4");
}

export async function generatePageSpeedReportingRecommendations({
  page,
  projectName = "",
}) {
  const payload = compactPageSpeedPayload(page, projectName);
  const analysis = await generateGeminiReporting({
    module: "pagespeed",
    payload,
  });

  return normalizeReportingResponse(analysis, "PageSpeed Insights");
}

export async function generateSearchConsoleReportingRecommendations({
  projectName = "",
  searchConsole,
}) {
  const payload = compactSearchConsolePayload(searchConsole, projectName);
  const analysis = await generateGeminiReporting({
    module: "searchconsole",
    payload,
  });

  return normalizeReportingResponse(analysis, "Search Console");
}
