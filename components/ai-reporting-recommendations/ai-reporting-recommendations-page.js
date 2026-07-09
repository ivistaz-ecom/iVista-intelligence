"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  CircleGauge,
  Clock,
  FileChartColumn,
  Gauge,
  Lightbulb,
  ListChecks,
  Loader2,
  Megaphone,
  MousePointerClick,
  RefreshCw,
  SearchCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";

import { googleAdsData } from "@/components/google-ads/google-ads-data";
import { InsightPanel } from "@/components/ai-reporting-recommendations/insight-panel";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { ProjectWorkspaceControls } from "@/components/project-workspace/project-workspace-controls";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getProjects } from "@/services/projects";
import { cn } from "@/utils/cn";

const emptyAnalytics = {
  overview: {
    activeUsers: 0,
    averageSessionDuration: 0,
    bounceRate: 0,
    engagementRate: 0,
    eventCount: 0,
    newUsers: 0,
    pageViews: 0,
    sessions: 0,
  },
  topPages: [],
  trend: [],
};

const emptySearchConsole = {
  overview: {
    clicks: 0,
    ctr: 0,
    impressions: 0,
    position: 0,
  },
  topPages: [],
  topQueries: [],
};

const emptyPageSpeed = {
  generatedAt: null,
  pages: [],
  scanStatus: "idle",
};

const sourceLabels = {
  aiInsights: "AI Analysis",
  analytics: "GA4",
  googleAds: "Google Ads",
  pageSpeed: "PageSpeed",
  searchConsole: "Search Console",
};

const priorityStyles = {
  High: "border-red-200 bg-red-50 text-red-700",
  Medium: "border-amber-200 bg-amber-50 text-amber-700",
  Low: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

function formatNumber(value) {
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value || 0);
}

function formatPercent(value) {
  return `${((value || 0) * 100).toFixed(1)}%`;
}

function formatDuration(seconds) {
  const roundedSeconds = Math.round(seconds || 0);
  const minutes = Math.floor(roundedSeconds / 60);
  const remainingSeconds = roundedSeconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

function normalizeWebsiteForSearchConsole(website) {
  if (!website) {
    return "";
  }

  if (website.startsWith("sc-domain:")) {
    return website;
  }

  try {
    const url = new URL(website);

    return `${url.origin}/`;
  } catch {
    return website;
  }
}

function getProjectSearchConsoleSiteUrl(project) {
  return (
    project?.searchConsoleSiteUrl ||
    normalizeWebsiteForSearchConsole(project?.website || "")
  );
}

function average(values) {
  const usableValues = values.filter(
    (value) => typeof value === "number" && Number.isFinite(value)
  );

  if (usableValues.length === 0) {
    return null;
  }

  return Math.round(
    usableValues.reduce((total, value) => total + value, 0) / usableValues.length
  );
}

function getPageSpeedAverages(pageSpeed) {
  const results = (pageSpeed.pages || []).flatMap((page) =>
    [page.mobile, page.desktop].filter(Boolean)
  );

  return {
    accessibility: average(results.map((result) => result.scores?.accessibility)),
    bestPractices: average(results.map((result) => result.scores?.bestPractices)),
    performance: average(results.map((result) => result.scores?.performance)),
    seo: average(results.map((result) => result.scores?.seo)),
  };
}

function getPageSpeedIssueCount(pageSpeed) {
  return (pageSpeed.pages || []).reduce((total, page) => {
    const pageResults = [page.mobile, page.desktop].filter(Boolean);

    return (
      total +
      pageResults.reduce((pageTotal, result) => {
        const auditIssues = (result.audits || []).filter(
          (audit) => audit.score !== null && audit.score < 90
        ).length;

        return pageTotal + auditIssues + (result.opportunities || []).length;
      }, 0)
    );
  }, 0);
}

function getAiAnalysis(analysisResult) {
  const analysis = analysisResult?.analysis || {};

  return {
    healthScore: analysis.healthScore,
    issues: Array.isArray(analysis.issues) ? analysis.issues : [],
    recommendations: Array.isArray(analysis.recommendations)
      ? analysis.recommendations
      : [],
    status: analysis.status,
    tableInsights: Array.isArray(analysis.tableInsights)
      ? analysis.tableInsights
      : [],
    wins: Array.isArray(analysis.wins) ? analysis.wins : [],
  };
}

function createRecommendation({
  area,
  expectedImpact,
  priority,
  source,
  task,
  title,
}) {
  return {
    area,
    expectedImpact,
    priority,
    source,
    task,
    title,
  };
}

function buildRecommendations({ aiAnalysis, analytics, pageSpeed, searchConsole }) {
  const pageSpeedAverages = getPageSpeedAverages(pageSpeed);
  const averagePosition =
    searchConsole.overview.averagePosition || searchConsole.overview.position;
  const recommendations = [];

  if (analytics.overview.bounceRate > 0.55) {
    recommendations.push(
      createRecommendation({
        area: "User engagement",
        expectedImpact: "Reduce bounce rate by 8-12%",
        priority: "High",
        source: "GA4",
        task: "Review top landing pages, tighten above-the-fold messaging, and add stronger next-step CTAs.",
        title: "Lower the bounce rate on high-traffic journeys",
      })
    );
  }

  if (analytics.overview.engagementRate < 0.45) {
    recommendations.push(
      createRecommendation({
        area: "Traffic quality",
        expectedImpact: "Increase engaged sessions by 10-15%",
        priority: "Medium",
        source: "GA4",
        task: "Segment traffic by source and page, then improve internal links on pages with weak engagement.",
        title: "Improve session quality and content depth",
      })
    );
  }

  if (searchConsole.overview.impressions > 0 && searchConsole.overview.ctr < 0.025) {
    recommendations.push(
      createRecommendation({
        area: "SEO",
        expectedImpact: "Lift organic CTR by 15-25%",
        priority: "High",
        source: "Search Console",
        task: "Rewrite titles and meta descriptions for high-impression, low-CTR queries and align snippets to search intent.",
        title: "Capture more clicks from existing search visibility",
      })
    );
  }

  if (averagePosition >= 8 && averagePosition <= 25) {
    recommendations.push(
      createRecommendation({
        area: "Technical SEO",
        expectedImpact: "Move priority keywords into stronger ranking bands",
        priority: "Medium",
        source: "Search Console",
        task: "Refresh pages ranking on positions 8-25 with stronger topical coverage, schema, and internal links.",
        title: "Prioritize striking-distance keyword improvements",
      })
    );
  }

  if (pageSpeedAverages.performance !== null && pageSpeedAverages.performance < 70) {
    recommendations.push(
      createRecommendation({
        area: "Performance",
        expectedImpact: "Improve Lighthouse performance by 15-25 points",
        priority: "High",
        source: "PageSpeed Insights",
        task: "Compress hero media, defer noncritical scripts, reduce unused JavaScript, and optimize LCP elements.",
        title: "Fix core performance bottlenecks",
      })
    );
  }

  if (pageSpeedAverages.seo !== null && pageSpeedAverages.seo < 90) {
    recommendations.push(
      createRecommendation({
        area: "Technical SEO",
        expectedImpact: "Reduce crawl and indexing friction",
        priority: "Medium",
        source: "PageSpeed Insights",
        task: "Resolve failed SEO audits, validate metadata, canonical tags, crawlable links, and mobile rendering.",
        title: "Strengthen technical SEO compliance",
      })
    );
  }

  googleAdsData.recommendations.forEach((recommendation) => {
    recommendations.push(
      createRecommendation({
        area: "Google Ads",
        expectedImpact:
          recommendation.priority === "High"
            ? "Improve conversion efficiency by 8-14%"
            : "Improve paid media quality by 4-8%",
        priority: recommendation.priority,
        source: "Google Ads",
        task: recommendation.description,
        title: recommendation.title,
      })
    );
  });

  aiAnalysis.recommendations.slice(0, 3).forEach((recommendation, index) => {
    recommendations.push(
      createRecommendation({
        area: "AI Analysis",
        expectedImpact: "Improve decision quality from cross-module signals",
        priority: index === 0 ? "High" : "Medium",
        source: "AI Analysis",
        task: recommendation.action || recommendation.recommendation || String(recommendation),
        title: recommendation.title || `AI recommendation ${index + 1}`,
      })
    );
  });

  if (recommendations.length === 0) {
    recommendations.push(
      createRecommendation({
        area: "Reporting",
        expectedImpact: "Maintain performance stability",
        priority: "Low",
        source: "AI Reporting",
        task: "Continue monitoring traffic, organic visibility, ads efficiency, and PageSpeed scores weekly.",
        title: "Keep current optimizations under review",
      })
    );
  }

  return recommendations.sort((first, second) => {
    const order = { High: 0, Medium: 1, Low: 2 };

    return order[first.priority] - order[second.priority];
  });
}

function buildReport(data) {
  const { aiInsights, analytics, pageSpeed, searchConsole } = data;
  const aiAnalysis = getAiAnalysis(aiInsights);
  const pageSpeedAverages = getPageSpeedAverages(pageSpeed);
  const pageSpeedIssueCount = getPageSpeedIssueCount(pageSpeed);
  const recommendations = buildRecommendations({
    aiAnalysis,
    analytics,
    pageSpeed,
    searchConsole,
  });
  const averagePosition =
    searchConsole.overview.averagePosition || searchConsole.overview.position;
  const adsHighPriority = googleAdsData.recommendations.filter(
    (recommendation) => recommendation.priority === "High"
  ).length;
  const scoreInputs = [
    analytics.overview.engagementRate
      ? Math.round(analytics.overview.engagementRate * 100)
      : null,
    analytics.overview.bounceRate
      ? Math.max(0, Math.round((1 - analytics.overview.bounceRate) * 100))
      : null,
    searchConsole.overview.ctr
      ? Math.min(100, Math.round(searchConsole.overview.ctr * 1800))
      : null,
    averagePosition ? Math.max(25, Math.min(100, Math.round(105 - averagePosition * 2))) : null,
    pageSpeedAverages.performance,
    pageSpeedAverages.seo,
    aiAnalysis.healthScore,
  ];
  const healthScore = average(scoreInputs) || 72;
  const highPriorityIssues = [
    ...recommendations
      .filter((recommendation) => recommendation.priority === "High")
      .slice(0, 5)
      .map((recommendation) => ({
        label: recommendation.title,
        source: recommendation.source,
      })),
  ];

  if (pageSpeedIssueCount > 20) {
    highPriorityIssues.push({
      label: `${pageSpeedIssueCount} PageSpeed audit issues detected across crawled pages`,
      source: "PageSpeed Insights",
    });
  }

  return {
    aiAnalysis,
    conclusion:
      healthScore >= 85
        ? "The site is operating from a strong base. The next best move is focused optimization: lift search click-through, keep paid budget concentrated on efficient campaigns, and protect PageSpeed quality on priority landing pages."
        : healthScore >= 70
          ? "The site has healthy foundations, but several improvements can compound quickly. Focus first on high-intent organic snippets, landing-page engagement, PageSpeed bottlenecks, and budget allocation."
          : "The site needs focused recovery work across acquisition quality, technical performance, and conversion pathways. Address the high-priority actions first, then monitor the score movement by channel.",
    executiveSummary:
      `AI reviewed ${formatNumber(analytics.overview.sessions)} sessions, ${formatNumber(
        searchConsole.overview.impressions
      )} search impressions, ${googleAdsData.campaigns.length} ad campaigns, ${
        pageSpeed.pages?.length || 0
      } PageSpeed pages, and ${aiAnalysis.tableInsights.length || aiAnalysis.recommendations.length} AI insight signals.`,
    healthScore,
    highPriorityIssues,
    metrics: [
      {
        icon: Users,
        label: "Traffic",
        value: formatNumber(analytics.overview.sessions),
        helper: `${formatNumber(analytics.overview.activeUsers)} active users`,
      },
      {
        icon: SearchCheck,
        label: "Organic CTR",
        value: formatPercent(searchConsole.overview.ctr),
        helper: `${formatNumber(searchConsole.overview.clicks)} clicks`,
      },
      {
        icon: Gauge,
        label: "PageSpeed",
        value: pageSpeedAverages.performance ?? "--",
        helper: "Average performance score",
      },
      {
        icon: Megaphone,
        label: "Ads Focus",
        value: adsHighPriority || googleAdsData.recommendations.length,
        helper: "Paid recommendations",
      },
      {
        icon: Activity,
        label: "Engagement",
        value: formatPercent(analytics.overview.engagementRate),
        helper: `${formatPercent(analytics.overview.bounceRate)} bounce rate`,
      },
      {
        icon: BrainCircuit,
        label: "AI Signals",
        value: aiAnalysis.tableInsights.length || aiAnalysis.recommendations.length || "--",
        helper: aiAnalysis.status || "Awaiting saved AI analysis",
      },
    ],
    pageSpeedAverages,
    pageSpeedIssueCount,
    recommendations,
    sections: [
      {
        icon: BarChart3,
        title: "Traffic and conversion insights",
        value: `${formatNumber(analytics.overview.pageViews)} page views`,
        detail: `Sessions are ${formatNumber(
          analytics.overview.sessions
        )}, with ${formatNumber(analytics.overview.eventCount)} tracked events. Prioritize the top GA4 pages when planning conversion improvements.`,
      },
      {
        icon: MousePointerClick,
        title: "User engagement analysis",
        value: formatDuration(analytics.overview.averageSessionDuration),
        detail: `Engagement rate is ${formatPercent(
          analytics.overview.engagementRate
        )}. Bounce rate is ${formatPercent(
          analytics.overview.bounceRate
        )}, so landing-page relevance and CTA clarity should be reviewed.`,
      },
      {
        icon: SearchCheck,
        title: "SEO improvement suggestions",
        value: `${formatNumber(searchConsole.overview.clicks)} clicks`,
        detail: `Average position is ${
          averagePosition ? averagePosition.toFixed(1) : "--"
        }. Improve metadata and content depth for top queries with impressions but low click-through.`,
      },
      {
        icon: CircleGauge,
        title: "Performance optimization",
        value: pageSpeedAverages.performance ?? "--",
        detail: `Average accessibility is ${
          pageSpeedAverages.accessibility ?? "--"
        }, best practices is ${
          pageSpeedAverages.bestPractices ?? "--"
        }, and SEO is ${pageSpeedAverages.seo ?? "--"}.`,
      },
      {
        icon: Megaphone,
        title: "Google Ads optimization",
        value: googleAdsData.kpis.find((item) => item.label === "ROAS")?.value || "--",
        detail: "Shift budget toward campaigns with stronger conversion density, reduce waste in limited campaigns, and refresh remarketing creative.",
      },
      {
        icon: ListChecks,
        title: "Technical SEO recommendations",
        value: `${pageSpeedIssueCount} issues`,
        detail: "Use PageSpeed audit issues with Search Console query and page data to prioritize fixes that affect crawlability, index quality, and mobile experience.",
      },
    ],
    sourceHealth: {
      aiInsights: Boolean(aiInsights),
      analytics: analytics !== emptyAnalytics,
      googleAds: true,
      pageSpeed: Boolean(pageSpeed.pages?.length),
      searchConsole: searchConsole !== emptySearchConsole,
    },
  };
}

function HealthDial({ score }) {
  const scoreStyle =
    score >= 85
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : score >= 70
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-red-200 bg-red-50 text-red-700";

  return (
    <div className={cn("rounded-full border-8 p-6 text-center", scoreStyle)}>
      <p className="text-xs font-semibold uppercase tracking-[0.18em]">Health</p>
      <p className="mt-2 text-5xl font-semibold tracking-tight">{score}</p>
      <p className="text-xs font-semibold">out of 100</p>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, helper }) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-white">
          <Icon className="h-5 w-5" />
        </div>
        <p className="mt-5 text-sm font-medium text-zinc-500">{label}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">
          {value}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-500">{helper}</p>
      </CardContent>
    </Card>
  );
}

function PriorityBadge({ priority }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 w-16 shrink-0 items-center justify-center self-start rounded-full border text-xs font-semibold",
        priorityStyles[priority] || priorityStyles.Low
      )}
    >
      {priority}
    </span>
  );
}

function SourcePill({ isReady, label }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold",
        isReady
          ? "border-emerald-100 bg-emerald-50 text-emerald-700"
          : "border-zinc-200 bg-zinc-50 text-zinc-500"
      )}
    >
      {isReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
      {label}
    </span>
  );
}

function RecommendationCard({ recommendation }) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400">
              {recommendation.area} - {recommendation.source}
            </p>
            <h3 className="mt-2 text-base font-semibold tracking-tight text-zinc-950">
              {recommendation.title}
            </h3>
          </div>
          <PriorityBadge priority={recommendation.priority} />
        </div>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          {recommendation.task}
        </p>
        <div className="mt-4 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-700">
          Expected impact: {recommendation.expectedImpact}
        </div>
      </CardContent>
    </Card>
  );
}

export function AIReportingRecommendationsPage() {
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get("projectId");
  const range = searchParams.get("range") || "this_month";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [sourceErrors, setSourceErrors] = useState({});
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const report = useMemo(() => {
    if (!reportData) {
      return null;
    }

    return buildReport(reportData);
  }, [reportData]);

  useEffect(() => {
    let isActive = true;

    getProjects()
      .then((data) => {
        if (!isActive) {
          return;
        }

        const selectedProject =
          data.find((project) => project.id === projectIdParam) || data[0];

        setProjects(data);
        setSelectedProjectId(selectedProject?.id || "");
        setError("");
      })
      .catch((loadError) => {
        console.error("AI reporting projects load error:", loadError);

        if (isActive) {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingProjects(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [projectIdParam]);

  const generateReport = useCallback(async () => {
    if (!selectedProject) {
      return;
    }

    setIsGenerating(true);
    setError("");
    setSourceErrors({});

    const selectedSiteUrl = getProjectSearchConsoleSiteUrl(selectedProject);
    const sourceRequests = {
      aiInsights: fetch(
        `/api/ai-insights?${new URLSearchParams({
          projectId: selectedProject.id,
        }).toString()}`,
        { cache: "no-store" }
      ).then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load AI analysis.");
        }

        return data.report;
      }),
      analytics: selectedProject.ga4PropertyId
        ? fetch(
            `/api/google-analytics/summary?${new URLSearchParams({
              propertyId: selectedProject.ga4PropertyId,
              ...(range ? { range } : {}),
              ...(startDate ? { startDate } : {}),
              ...(endDate ? { endDate } : {}),
            }).toString()}`,
            { cache: "no-store" }
          ).then(async (response) => {
            const data = await response.json();

            if (!response.ok) {
              throw new Error(data.error || "Unable to load GA4 data.");
            }

            return data;
          })
        : Promise.resolve(emptyAnalytics),
      pageSpeed: selectedProject.website
        ? fetch(
            `/api/page-speed-insights?${new URLSearchParams({
              mode: "site",
              projectId: selectedProject.id,
              url: selectedProject.website,
            }).toString()}`,
            { cache: "no-store" }
          ).then(async (response) => {
            const data = await response.json();

            if (!response.ok) {
              throw new Error(data.error || "Unable to load PageSpeed data.");
            }

            return data;
          })
        : Promise.resolve(emptyPageSpeed),
      searchConsole: selectedSiteUrl
        ? fetch(
            `/api/google-search-console/summary?${new URLSearchParams({
              siteUrl: selectedSiteUrl,
              ...(range ? { range } : {}),
              ...(startDate ? { startDate } : {}),
              ...(endDate ? { endDate } : {}),
            }).toString()}`,
            { cache: "no-store" }
          ).then(async (response) => {
            const data = await response.json();

            if (!response.ok) {
              throw new Error(data.error || "Unable to load Search Console data.");
            }

            return data;
          })
        : Promise.resolve(emptySearchConsole),
    };

    try {
      const entries = await Promise.all(
        Object.entries(sourceRequests).map(async ([key, request]) => {
          try {
            return [key, { data: await request, status: "fulfilled" }];
          } catch (sourceError) {
            return [
              key,
              {
                error: sourceError.message,
                status: "rejected",
              },
            ];
          }
        })
      );
      const results = Object.fromEntries(entries);

      setReportData({
        aiInsights: results.aiInsights.data || null,
        analytics: results.analytics.data || emptyAnalytics,
        pageSpeed: results.pageSpeed.data || emptyPageSpeed,
        searchConsole: results.searchConsole.data || emptySearchConsole,
      });
      setSourceErrors(
        Object.fromEntries(
          Object.entries(results)
            .filter(([, result]) => result.status === "rejected")
            .map(([key, result]) => [key, result.error])
        )
      );
    } catch (generateError) {
      console.error("AI reporting generation error:", generateError);
      setError(generateError.message);
    } finally {
      setIsGenerating(false);
    }
  }, [endDate, range, selectedProject, startDate]);

  useEffect(() => {
    if (!selectedProject) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      generateReport();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [generateReport, refreshKey, selectedProject]);

  return (
    <DashboardLayout eyebrow="AI Reporting">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
              AI Reporting & Recommendations
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">
              Cross-channel performance report
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
              Unified website health, acquisition, SEO, paid media,
              performance, and next-step recommendations.
            </p>
          </div>
        </div>

        <ProjectWorkspaceControls
          isLoadingProjects={isLoadingProjects}
          metaLabel="Report source"
          metaValue="All connected modules"
          projects={projects}
          selectedProjectId={selectedProjectId}
        />

        <div className="flex justify-end">
          <Button
            disabled={isGenerating || isLoadingProjects || !selectedProject}
            onClick={() => setRefreshKey((current) => current + 1)}
            variant="outline"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {isGenerating ? "Refreshing..." : "Refresh"}
          </Button>
        </div>

        {error ? (
          <Card>
            <CardContent className="p-4 text-sm font-medium text-red-700">
              {error}
            </CardContent>
          </Card>
        ) : null}

        {!isLoadingProjects && projects.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center">
              <p className="text-base font-semibold text-zinc-950">
                Add a project
              </p>
              <p className="mt-2 text-sm text-zinc-500">
                Create a client project before generating AI reporting.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {isGenerating && !report ? (
          <Card>
            <CardContent className="flex h-44 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating AI reporting from connected modules...
            </CardContent>
          </Card>
        ) : null}

        {report ? (
          <>
            <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <div className="grid gap-6 bg-linear-to-r from-zinc-950 via-red-950 to-slate-950 p-6 text-white lg:grid-cols-[1fr_auto] lg:items-center">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                    <Sparkles className="h-3.5 w-3.5" />
                    Comprehensive AI report
                  </div>
                  <h2 className="mt-4 text-3xl font-semibold tracking-tight">
                    {selectedProject?.name || "Selected project"} performance pulse
                  </h2>
                  <p className="mt-3 max-w-4xl text-sm leading-6 text-white/75">
                    {report.executiveSummary}
                  </p>
                </div>
                <HealthDial score={report.healthScore} />
              </div>
              <div className="border-t border-zinc-100 bg-zinc-50 p-5">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950">
                      Executive summary
                    </p>
                    <p className="mt-1 max-w-5xl text-sm leading-6 text-zinc-600">
                      {report.conclusion}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(report.sourceHealth).map(([key, isReady]) => (
                      <SourcePill
                        isReady={isReady}
                        key={key}
                        label={sourceLabels[key]}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {Object.keys(sourceErrors).length > 0 ? (
              <Card className="border-amber-200 bg-amber-50">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3 text-sm text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">
                        Some source data could not be loaded.
                      </p>
                      <p className="mt-1 leading-6">
                        {Object.entries(sourceErrors)
                          .map(([key, message]) => `${sourceLabels[key]}: ${message}`)
                          .join(" ")}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {report.metrics.map((metric) => (
                <MetricCard key={metric.label} {...metric} />
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-700">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle>High-priority issues</CardTitle>
                      <CardDescription>
                        Immediate action items with the strongest performance impact.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {report.highPriorityIssues.length ? (
                    report.highPriorityIssues.map((issue, index) => (
                      <div
                        className="rounded-xl border border-red-100 bg-red-50/60 p-4"
                        key={`${issue.source}-${issue.label}-${index}`}
                      >
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-600">
                          {issue.source}
                        </p>
                        <p className="mt-1 text-sm font-semibold leading-6 text-zinc-950">
                          {issue.label}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
                      No high-priority issue detected in the current report.
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                      <Target className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle>Estimated performance improvements</CardTitle>
                      <CardDescription>
                        Expected lift after completing the highest-value tasks.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["Organic CTR", "+15-25%", SearchCheck],
                      ["Engaged sessions", "+10-15%", Users],
                      ["PageSpeed score", "+15-25 pts", Gauge],
                      ["Ads efficiency", "+8-14%", Megaphone],
                    ].map(([label, value, Icon]) => (
                      <div
                        className="rounded-xl border border-zinc-100 bg-zinc-50 p-4"
                        key={label}
                      >
                        <Icon className="h-5 w-5 text-zinc-500" />
                        <p className="mt-3 text-sm font-medium text-zinc-500">
                          {label}
                        </p>
                        <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </section>

            <section>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                    AI-generated recommendations
                  </h2>
                  <p className="text-sm leading-6 text-zinc-500">
                    Prioritized actions across SEO, performance, Ads, traffic,
                    engagement, and technical health.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                {report.recommendations.slice(0, 8).map((recommendation) => (
                  <RecommendationCard
                    key={`${recommendation.source}-${recommendation.title}`}
                    recommendation={recommendation}
                  />
                ))}
              </div>
            </section>

            <section>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                  <FileChartColumn className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                    Unified insight dashboard
                  </h2>
                  <p className="text-sm leading-6 text-zinc-500">
                    Combined interpretation of all connected website modules.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {report.sections.map((section) => (
                  <InsightPanel insight={section} key={section.title} />
                ))}
              </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                      <ListChecks className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle>Actionable task queue</CardTitle>
                      <CardDescription>
                        Recommended execution order for the next optimization cycle.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {report.recommendations.slice(0, 6).map((recommendation, index) => (
                    <div
                      className="grid gap-3 rounded-xl border border-zinc-100 bg-zinc-50 p-4 md:grid-cols-[auto_1fr_auto]"
                      key={`${recommendation.title}-${index}`}
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm font-semibold text-zinc-950 shadow-sm">
                        {index + 1}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-zinc-950">
                          {recommendation.title}
                        </p>
                        <p className="mt-1 text-sm leading-6 text-zinc-500">
                          {recommendation.expectedImpact}
                        </p>
                      </div>
                      <PriorityBadge priority={recommendation.priority} />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border-zinc-900 bg-zinc-950 text-white">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                      <BadgeCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle>Conclusion and next steps</CardTitle>
                      <CardDescription className="text-zinc-400">
                        AI-generated operating direction.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-7 text-zinc-300">
                    {report.conclusion}
                  </p>
                  <div className="mt-5 space-y-3">
                    {[
                      "Complete all high-priority recommendations first.",
                      "Re-check GA4 engagement and Search Console CTR after updates.",
                      "Run PageSpeed re-insights after technical fixes are deployed.",
                    ].map((step) => (
                      <div className="flex items-start gap-3" key={step}>
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                        <p className="text-sm leading-6 text-zinc-300">{step}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </section>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
