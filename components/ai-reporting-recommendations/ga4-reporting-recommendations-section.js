"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Clock,
  Eye,
  FileChartColumn,
  Lightbulb,
  ListChecks,
  Loader2,
  MousePointerClick,
  Sparkles,
  Target,
  Users,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InsightPanel } from "@/components/ai-reporting-recommendations/insight-panel";
import { mergeReportingResults } from "@/components/ai-reporting-recommendations/merge-report";
import { cn } from "@/utils/cn";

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

function predictScoreGain({ area, priority }) {
  const ranges = {
    High: { bounce: [6, 12], engagement: [8, 14], sessions: [5, 12] },
    Medium: { bounce: [4, 8], engagement: [5, 10], sessions: [3, 8] },
    Low: { bounce: [2, 5], engagement: [3, 6], sessions: [2, 5] },
  };
  const range = ranges[priority] || ranges.Low;
  const isEngagement =
    area === "User engagement" ||
    area === "Traffic quality" ||
    area === "Content engagement";
  const isRetention = area === "Retention" || area === "Traffic trend";

  if (isRetention) {
    return `Sessions +${range.sessions[0]}-${range.sessions[1]}% · Returning users +3-8%`;
  }

  if (isEngagement) {
    return `Engagement +${range.engagement[0]}-${range.engagement[1]}% · Bounce -${range.bounce[0]}-${range.bounce[1]}%`;
  }

  return `Engagement +${range.engagement[0]}-${range.engagement[1]}% · Event depth +10-18%`;
}

function createRecommendation({
  area,
  expectedImpact,
  issue,
  priority,
  task,
  title,
}) {
  const predictedScoreGain = predictScoreGain({ area, priority });

  return {
    area,
    expectedImpact,
    issue,
    predictedScoreGain,
    priority,
    source: "GA4",
    task,
    title,
  };
}

function buildGa4Recommendations(analytics) {
  const { countries = [], overview, pageDetails = [], topPages = [], trend = [] } =
    analytics;
  const recommendations = [];
  const seenTitles = new Set();
  const bounceRatePercent = formatPercent(overview.bounceRate);
  const engagementRatePercent = formatPercent(overview.engagementRate);
  const avgDuration = formatDuration(overview.averageSessionDuration);
  const eventsPerSession =
    overview.sessions > 0
      ? (overview.eventCount / overview.sessions).toFixed(1)
      : "0";
  const pagesPerSession =
    overview.sessions > 0
      ? (overview.pageViews / overview.sessions).toFixed(1)
      : "0";
  const topPage = topPages[0];
  const topPageLabel =
    topPage?.pagePath || topPage?.pageTitle || topPage?.path || "your top landing page";

  function addRecommendation(recommendation) {
    const titleKey = recommendation.title?.toLowerCase();

    if (!titleKey || seenTitles.has(titleKey)) {
      return;
    }

    seenTitles.add(titleKey);
    recommendations.push(recommendation);
  }

  if (overview.bounceRate > 0.55) {
    addRecommendation(
      createRecommendation({
        area: "User engagement",
        expectedImpact:
          "A focused landing-page pass should reduce bounce rate by roughly 8–12% within one reporting cycle.",
        issue: `Bounce rate is ${bounceRatePercent}, which means more than half of sessions exit without meaningful engagement.`,
        priority: "High",
        task: `Start with ${topPageLabel}, since it receives the highest traffic volume (${formatNumber(topPage?.sessions || 0)} sessions). Review the hero message, page speed on first paint, and whether the primary CTA matches the traffic source intent. Tighten above-the-fold copy, remove distracting secondary links, and add a clearer next step for first-time visitors. Re-check bounce rate in GA4 after deployment.`,
        title: "Reduce bounce rate on high-traffic entry pages",
      })
    );
  }

  if (overview.engagementRate < 0.45) {
    addRecommendation(
      createRecommendation({
        area: "Traffic quality",
        expectedImpact:
          "Improving content depth and internal navigation should lift engaged sessions by 10–15%.",
        issue: `Engagement rate is only ${engagementRatePercent}, indicating that many sessions fail to meet GA4's engaged-session threshold.`,
        priority: "Medium",
        task: "Segment sessions by source, landing page, and device in GA4, then compare engagement rate for each group. For pages with traffic but weak engagement, add stronger internal links, related content modules, and clearer paths to high-value actions. Validate improvements in the Engagement overview report after two weeks.",
        title: "Improve session quality across underperforming pages",
      })
    );
  }

  if (overview.averageSessionDuration < 60) {
    addRecommendation(
      createRecommendation({
        area: "Content engagement",
        expectedImpact:
          "Better on-page depth and navigation can extend average session duration by 20–30%.",
        issue: `Average session duration is ${avgDuration}, which is short for a content or service website.`,
        priority: "Medium",
        task: "Audit the pages with the highest exit rate and lowest average engagement time. Add related articles, FAQs, comparison blocks, or product/service cross-links that give users a reason to continue browsing. Short sessions often indicate weak information scent or a mismatch between ad/search intent and page content.",
        title: "Increase time on site for short sessions",
      })
    );
  }

  if (overview.sessions > 0 && overview.eventCount / overview.sessions < 3) {
    addRecommendation(
      createRecommendation({
        area: "Event tracking",
        expectedImpact:
          "Stronger event instrumentation can improve conversion signal density by 15–20%.",
        issue: `Only ${eventsPerSession} events are recorded per session on average, which limits funnel and behavior analysis.`,
        priority: "Medium",
        task: "Review your GA4 event map and confirm that key interactions—form starts, CTA clicks, scroll depth, video plays, and downloads—are implemented consistently across templates. Use GA4 DebugView to verify events fire on staging before production rollout.",
        title: "Strengthen GA4 event depth per session",
      })
    );
  }

  if (overview.sessions > 0 && overview.pageViews / overview.sessions < 1.2) {
    addRecommendation(
      createRecommendation({
        area: "Content engagement",
        expectedImpact:
          "Improving internal navigation can lift pages per session by 15–25%.",
        issue: `Users view only ${pagesPerSession} pages per session on average, indicating shallow browsing behavior.`,
        priority: "Medium",
        task: `Add contextual internal links on ${topPageLabel} and other high-traffic templates. Include related content modules, breadcrumb navigation, and mid-page CTAs that encourage a second page view. Measure pages/session in GA4 Pages and Screens after the content update.`,
        title: "Increase pages per session with deeper navigation",
      })
    );
  }

  const totalPageViews = overview.pageViews || 0;
  const topPageViews = topPages[0]?.pageViews || 0;

  if (totalPageViews > 0 && topPageViews / totalPageViews > 0.4) {
    const concentrationPercent = formatPercent(topPageViews / totalPageViews);

    addRecommendation(
      createRecommendation({
        area: "Traffic distribution",
        expectedImpact:
          "Diversifying entry points reduces reliance on a single URL and improves resilience.",
        issue: `${concentrationPercent} of page views are concentrated on ${topPageLabel}, creating traffic risk if that URL underperforms.`,
        priority: "Low",
        task: "Promote secondary high-value pages through internal linking, navigation updates, and campaign landing-page rotation. When one page dominates acquisition, SEO or paid performance issues on that URL can disproportionately affect overall results.",
        title: "Reduce dependency on a single dominant landing page",
      })
    );
  }

  const lowEngagementCountries = countries.filter(
    (country) =>
      overview.engagementRate > 0 &&
      country.engagementRate < overview.engagementRate * 0.7 &&
      country.sessions >= 20
  );

  if (lowEngagementCountries.length > 0) {
    const weakCountry = lowEngagementCountries[0];

    addRecommendation(
      createRecommendation({
        area: "Geo performance",
        expectedImpact:
          "Geo-specific content and UX fixes can lift engagement in underperforming markets by 8–15%.",
        issue: `${weakCountry.country} has ${formatPercent(weakCountry.engagementRate)} engagement vs ${engagementRatePercent} site average across ${formatNumber(weakCountry.sessions)} sessions.`,
        priority: "Medium",
        task: `Review landing-page relevance, language, pricing, and load performance for traffic from ${weakCountry.country}. Check if campaigns or organic landing pages mismatch local intent. Segment GA4 by country and landing page to isolate whether the issue is acquisition quality or on-page experience.`,
        title: "Improve engagement in underperforming countries",
      })
    );
  }

  const secondaryTopPage = topPages[1];

  if (
    topPage &&
    secondaryTopPage &&
    topPage.sessions >= 50 &&
    secondaryTopPage.sessions >= 20 &&
    secondaryTopPage.sessions < topPage.sessions * 0.15
  ) {
    addRecommendation(
      createRecommendation({
        area: "Traffic distribution",
        expectedImpact:
          "Promoting secondary entry pages can reduce top-page dependency by 10–20%.",
        issue: `${topPageLabel} drives ${formatNumber(topPage.sessions)} sessions while the next page drives only ${formatNumber(secondaryTopPage.sessions)}, showing weak content discovery.`,
        priority: "Low",
        task: "Surface secondary high-value pages in navigation, homepage modules, and internal links from the dominant landing page. Rotate campaign landing pages to test whether other URLs can absorb traffic without hurting conversion quality.",
        title: "Strengthen secondary landing page discovery",
      })
    );
  }

  if (pageDetails.length >= 3) {
    const shallowScreen = pageDetails.find((page) => page.sessions >= 30);

    if (shallowScreen) {
      addRecommendation(
        createRecommendation({
          area: "Page experience",
          expectedImpact:
            "Template-level UX fixes on high-traffic screens can improve engagement on key paths.",
          issue: `Screen "${shallowScreen.pageTitle || shallowScreen.screenClass}" recorded ${formatNumber(shallowScreen.sessions)} sessions with limited downstream depth.`,
          priority: "Medium",
          task: `Audit ${shallowScreen.pageTitle || shallowScreen.screenClass} for clarity of next steps, load performance, and CTA visibility. Compare its engagement metrics against site average in GA4 Page details and prioritize fixes on screens with the highest session volume.`,
          title: "Optimize high-traffic screen templates",
        })
      );
    }
  }

  if (overview.newUsers > 0 && overview.activeUsers > 0) {
    const returningShare = 1 - overview.newUsers / overview.activeUsers;

    if (returningShare < 0.15 && overview.sessions > 500) {
      addRecommendation(
        createRecommendation({
          area: "Retention",
          expectedImpact:
            "Retention improvements can lift returning user share by 5–10% over time.",
          issue: `Returning visitors represent only ${formatPercent(returningShare)} of active users, which suggests weak repeat-visit behavior.`,
          priority: "Medium",
          task: "Introduce remarketing flows, email capture, and return-visit incentives on top entry pages. Also review whether pricing, content updates, or product pages give users a reason to come back. Track New vs Returning users in GA4 weekly.",
          title: "Improve returning visitor rate",
        })
      );
    }
  }

  if (trend.length >= 2) {
    const firstUsers = trend[0]?.activeUsers || 0;
    const lastUsers = trend[trend.length - 1]?.activeUsers || 0;
    const firstSessions = trend[0]?.sessions || 0;
    const lastSessions = trend[trend.length - 1]?.sessions || 0;

    if (firstUsers > 0 && lastUsers < firstUsers * 0.85) {
      const declinePercent = formatPercent(1 - lastUsers / firstUsers);

      addRecommendation(
        createRecommendation({
          area: "Traffic trend",
          expectedImpact:
            "Recovering the downward trend can restore session volume within one to two reporting cycles.",
          issue: `Active users declined by ${declinePercent} across the selected date range (${formatNumber(firstUsers)} to ${formatNumber(lastUsers)}).`,
          priority: "High",
          task: "Compare traffic by source, landing page, and device before and after the decline began. Check for recent site changes, campaign pauses, tracking breaks, or SEO visibility drops that align with the trend reversal.",
          title: "Address declining active user trend",
        })
      );
    }

    if (
      firstSessions > 100 &&
      lastSessions < firstSessions * 0.9 &&
      lastUsers >= firstUsers * 0.95
    ) {
      addRecommendation(
        createRecommendation({
          area: "Session quality",
          expectedImpact:
            "Fixing session fragmentation can improve engagement signal quality by 5–10%.",
          issue: `Sessions declined from ${formatNumber(firstSessions)} to ${formatNumber(lastSessions)} while active users remained relatively stable, suggesting shorter or fragmented visits.`,
          priority: "Medium",
          task: "Inspect session source/medium and landing-page changes during the period. Look for tracking configuration changes, consent-banner updates, or campaign shifts that may be splitting sessions. Validate session counts against server logs if the drop is abrupt.",
          title: "Investigate session decline without user loss",
        })
      );
    }
  }

  if (recommendations.length === 0) {
    addRecommendation(
      createRecommendation({
        area: "Reporting",
        expectedImpact: "Continued monitoring will help preserve current performance stability.",
        issue: "No critical GA4 engagement issues were detected in the selected period.",
        priority: "Low",
        task: "Continue monitoring sessions, engagement rate, bounce rate, and top-page performance weekly. Re-run this report after major content launches, campaign changes, or template updates to confirm metrics remain stable.",
        title: "Maintain current GA4 performance baseline",
      })
    );
  }

  return recommendations.sort((first, second) => {
    const order = { High: 0, Medium: 1, Low: 2 };

    return order[first.priority] - order[second.priority];
  });
}

function buildGa4Issues(recommendations) {
  return recommendations
    .filter((recommendation) => recommendation.issue && recommendation.priority === "High")
    .slice(0, 12)
    .map((recommendation) => ({
      detail: recommendation.issue,
      label: recommendation.title,
      source: recommendation.source,
    }));
}

function buildGa4Report(analytics, projectName) {
  const recommendations = buildGa4Recommendations(analytics);
  const { overview, topPages = [], trend = [] } = analytics;
  const scoreInputs = [
    overview.engagementRate
      ? Math.round(overview.engagementRate * 100)
      : null,
    overview.bounceRate
      ? Math.max(0, Math.round((1 - overview.bounceRate) * 100))
      : null,
    overview.averageSessionDuration
      ? Math.min(100, Math.round(overview.averageSessionDuration / 2.4))
      : null,
    overview.sessions > 0 && overview.pageViews / overview.sessions > 1.2
      ? Math.min(100, Math.round((overview.pageViews / overview.sessions) * 40))
      : null,
  ];
  const healthScore = average(scoreInputs) || 72;
  const highPriorityIssues = buildGa4Issues(
    recommendations.filter((recommendation) => recommendation.priority === "High")
  );
  const topPageLabel = topPages[0]?.pagePath || topPages[0]?.pageTitle || "Top page";
  const trendDirection =
    trend.length >= 2
      ? trend[trend.length - 1].activeUsers >= trend[0].activeUsers
        ? "upward"
        : "downward"
      : "stable";

  return {
    conclusion:
      healthScore >= 85
        ? "GA4 signals show strong user engagement across the selected period. The site is converting traffic into meaningful sessions, but you should still protect top landing pages, maintain event tracking quality, and monitor session depth after every major release."
        : healthScore >= 70
          ? "GA4 data shows healthy traffic with clear room to improve engagement. Prioritize bounce-rate reduction on top entry pages, strengthen event tracking on conversion paths, and validate that campaign landing pages match user intent."
          : "GA4 indicates that engagement and session quality need attention. Address high-priority landing-page and tracking improvements first, then re-check engagement rate and bounce rate after changes are deployed.",
    executiveSummary: `This report analyzed ${formatNumber(
      overview.sessions
    )} sessions, ${formatNumber(overview.pageViews)} page views, ${formatNumber(
      overview.eventCount
    )} events, and ${topPages.length} ranked pages for ${
      projectName || "this project"
    } in the selected date range.`,
    healthScore,
    highPriorityIssues,
    metrics: [
      {
        icon: Users,
        label: "Active Users",
        value: formatNumber(overview.activeUsers),
        helper: `${formatNumber(overview.newUsers)} new users`,
      },
      {
        icon: MousePointerClick,
        label: "Sessions",
        value: formatNumber(overview.sessions),
        helper: `${formatPercent(overview.engagementRate)} engagement rate`,
      },
      {
        icon: Eye,
        label: "Page Views",
        value: formatNumber(overview.pageViews),
        helper: `${formatNumber(overview.eventCount)} tracked events`,
      },
      {
        icon: Activity,
        label: "Engagement",
        value: formatPercent(overview.engagementRate),
        helper: `${formatPercent(overview.bounceRate)} bounce rate`,
      },
      {
        icon: Clock,
        label: "Avg Duration",
        value: formatDuration(overview.averageSessionDuration),
        helper: "Average session length",
      },
      {
        icon: BarChart3,
        label: "Top Page",
        value: topPages[0] ? formatNumber(topPages[0].pageViews) : "--",
        helper: topPageLabel,
      },
    ],
    recommendations,
    sections: [
      {
        icon: BarChart3,
        title: "Traffic and conversion insights",
        value: `${formatNumber(overview.pageViews)} page views`,
        detail: `The site recorded ${formatNumber(
          overview.sessions
        )} sessions and ${formatNumber(
          overview.eventCount
        )} tracked events. Use the top GA4 pages as the starting point for conversion and content optimization work.`,
      },
      {
        icon: MousePointerClick,
        title: "User engagement analysis",
        value: formatDuration(overview.averageSessionDuration),
        detail: `Engagement rate is ${formatPercent(
          overview.engagementRate
        )}, while bounce rate is ${formatPercent(
          overview.bounceRate
        )}. These values suggest that landing-page relevance, page speed, and CTA clarity should be reviewed on high-traffic entry URLs.`,
      },
      {
        icon: Users,
        title: "Audience composition",
        value: formatNumber(overview.newUsers),
        detail: `${formatNumber(
          overview.newUsers
        )} new users and ${formatNumber(
          overview.activeUsers
        )} active users were recorded in this period. Balance acquisition campaigns with retention journeys so growth is not overly dependent on first-time traffic.`,
      },
      {
        icon: Activity,
        title: "Traffic trend signal",
        value: trendDirection,
        detail:
          trend.length >= 2
            ? `Active users moved from ${formatNumber(
                trend[0].activeUsers
              )} to ${formatNumber(
                trend[trend.length - 1].activeUsers
              )} across the selected date range. Use this direction to validate whether recent changes are helping or hurting traffic.`
            : "Trend data is limited for this range. Expand the date window to get a stronger directional signal before making major optimization decisions.",
      },
    ],
    nextSteps: [
      "Complete all high-priority GA4 recommendations before lower-priority optimizations.",
      "Re-check engagement rate and bounce rate after landing-page updates are deployed.",
      "Review top-page performance and event tracking once changes are live in production.",
    ],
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

function IssuesRecommendationsTable({ recommendations }) {
  if (!recommendations.length) {
    return (
      <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
        No GA4 issues detected for this property in the selected period.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200">
      <Table>
        <TableHeader>
          <TableRow className="bg-zinc-50 hover:bg-zinc-50">
            <TableHead className="w-[110px] font-semibold text-zinc-950">
              Priority
            </TableHead>
            <TableHead className="w-[190px] font-semibold text-zinc-950">
              Predicted gain
            </TableHead>
            <TableHead className="min-w-[240px] font-semibold text-zinc-950">
              Issue
            </TableHead>
            <TableHead className="font-semibold text-zinc-950">
              Recommendation
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {recommendations.map((recommendation, index) => (
            <TableRow
              className="align-top"
              key={`${recommendation.title}-${index}`}
            >
              <TableCell>
                <PriorityBadge priority={recommendation.priority} />
              </TableCell>
              <TableCell className="text-sm font-semibold leading-6 text-emerald-700">
                {recommendation.predictedScoreGain ||
                  predictScoreGain({
                    area: recommendation.area,
                    priority: recommendation.priority,
                  })}
              </TableCell>
              <TableCell className="text-sm leading-6 text-red-900/90">
                {recommendation.issue || recommendation.title}
              </TableCell>
              <TableCell>
                <p className="text-sm font-semibold text-zinc-950">
                  {recommendation.title}
                </p>
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  {recommendation.task}
                </p>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function mergeGa4Reports(fallbackReport, aiReport) {
  return mergeReportingResults(fallbackReport, aiReport, "GA4");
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
        {recommendation.issue ? (
          <p className="mt-3 rounded-xl border border-red-100 bg-red-50/60 px-3 py-2 text-sm leading-6 text-red-900">
            <span className="font-semibold">Issue: </span>
            {recommendation.issue}
          </p>
        ) : null}
        <p className="mt-3 text-sm leading-7 text-zinc-600">
          {recommendation.task}
        </p>
        <div className="mt-4 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-700">
          Expected impact: {recommendation.expectedImpact}
        </div>
      </CardContent>
    </Card>
  );
}

export function Ga4ReportingRecommendationsSection({
  analytics,
  embedded = false,
  isActive = true,
  isLoading = false,
  projectName = "",
}) {
  const [aiReport, setAiReport] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationComplete, setGenerationComplete] = useState(false);

  const analyticsFingerprint = useMemo(() => {
    if (!analytics) {
      return "";
    }

    return JSON.stringify({
      countries: (analytics.countries || []).slice(0, 8),
      dateRange: analytics.dateRange,
      overview: analytics.overview,
      pageDetails: (analytics.pageDetails || []).slice(0, 8),
      projectName,
      topPages: (analytics.topPages || []).slice(0, 8),
      trend: (analytics.trend || []).slice(-14),
    });
  }, [analytics, projectName]);

  const fallbackReport = useMemo(
    () => (analytics ? buildGa4Report(analytics, projectName) : null),
    [analytics, projectName]
  );

  const report = useMemo(
    () => mergeGa4Reports(fallbackReport, aiReport),
    [aiReport, fallbackReport]
  );

  useEffect(() => {
    if (!isActive || !analyticsFingerprint || isLoading) {
      return undefined;
    }

    const controller = new AbortController();

    setIsGenerating(true);
    setGenerationComplete(false);
    setAiReport(null);

    fetch("/api/ai-reporting-recommendations", {
      body: JSON.stringify({
        analytics,
        module: "ga4",
        projectName,
      }),
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();

        return data.report || null;
      })
      .then((generatedReport) => {
        if (generatedReport) {
          setAiReport(generatedReport);
        }
      })
      .catch((error) => {
        if (error.name === "AbortError") {
          return;
        }

        console.error("GA4 AI reporting error:", error);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsGenerating(false);
          setGenerationComplete(true);
        }
      });

    return () => {
      controller.abort();
    };
  }, [analytics, analyticsFingerprint, isActive, isLoading, projectName]);

  const showBlockingLoader = isLoading;
  const reportReady = generationComplete;
  const displayReport = report && reportReady;
  const showGeneratingLoader = isGenerating;

  return (
    <section className="space-y-6">
      {embedded ? null : (
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
            AI Reporting & Recommendations
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
            {reportReady ? "GA4 performance insights" : "Generating GA4 insights"}
          </h2>
          {reportReady ? (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
              {aiReport
                ? "AI-generated insights and recommendations from your GA4 data for the selected date range."
                : "Insights and recommendations based on your GA4 data for the selected date range."}
            </p>
          ) : null}
        </div>
      )}

      {showBlockingLoader || showGeneratingLoader ? (
        <Card>
          <CardContent className="flex h-44 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            {showBlockingLoader
              ? "Loading GA4 data..."
              : "Generating recommendations..."}
          </CardContent>
        </Card>
      ) : displayReport ? (
        <>
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <div className="grid gap-6 bg-linear-to-r from-zinc-950 via-red-950 to-slate-950 p-6 text-white lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiReport ? "GA4 AI report" : "GA4 performance report"}
                </div>
                <h3 className="mt-4 text-3xl font-semibold tracking-tight">
                  {projectName || "Selected project"} traffic pulse
                </h3>
                <p className="mt-3 max-w-4xl text-sm leading-6 text-white/75">
                  {report.executiveSummary}
                </p>
              </div>
              <HealthDial score={report.healthScore} />
            </div>
            <div className="border-t border-zinc-100 bg-zinc-50 p-5">
              <p className="text-sm font-semibold text-zinc-950">
                Executive summary
              </p>
              <p className="mt-1 max-w-5xl text-sm leading-6 text-zinc-600">
                {report.conclusion}
              </p>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {report.metrics.map((metric) => (
              <MetricCard key={metric.label} {...metric} />
            ))}
          </section>

          <section>
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-700">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Issues and recommendations</CardTitle>
                    <CardDescription>
                      {report.recommendations.length} findings for this property
                      with the detected issue and recommended fix.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <IssuesRecommendationsTable
                  recommendations={report.recommendations}
                />
              </CardContent>
            </Card>
          </section>

          <section>
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                    <Target className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Estimated performance improvements</CardTitle>
                    <CardDescription>
                      Expected lift after completing the highest-value GA4 tasks.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["Engaged sessions", "+10-15%", Users],
                    ["Bounce rate", "-8-12%", MousePointerClick],
                    ["Session duration", "+20-30%", Clock],
                    ["Event depth", "+15-20%", Activity],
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
            <Card className="border-zinc-900 bg-zinc-950 text-white">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                    <BadgeCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Conclusion and next steps</CardTitle>
                    <CardDescription className="text-zinc-400">
                      {aiReport
                        ? "AI-generated operating direction from GA4 data."
                        : "Operating direction from GA4 data."}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-7 text-zinc-300">
                  {report.conclusion}
                </p>
                <div className="mt-5 space-y-3">
                  {(report.nextSteps || []).map((step) => (
                    <div className="flex items-start gap-3" key={step}>
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                      <p className="text-sm leading-6 text-zinc-300">{step}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                <FileChartColumn className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-semibold tracking-tight text-zinc-950">
                  GA4 insight dashboard
                </h3>
                <p className="text-sm leading-6 text-zinc-500">
                  Key interpretations from the current GA4 dataset.
                </p>
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {report.sections.map((section) => (
                <InsightPanel insight={section} key={section.title} />
              ))}
            </div>
          </section>

          <section>
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                    <ListChecks className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Actionable task queue</CardTitle>
                    <CardDescription>
                      Recommended execution order for the next GA4 optimization
                      cycle.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.recommendations.slice(0, 10).map((recommendation, index) => (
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
          </section>
        </>
      ) : null}
    </section>
  );
}
