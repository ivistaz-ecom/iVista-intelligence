"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Clock,
  Eye,
  FileChartColumn,
  Gauge,
  Lightbulb,
  Link2,
  ListChecks,
  Loader2,
  MousePointerClick,
  SearchCheck,
  Smartphone,
  Sparkles,
  Target,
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

function formatPosition(value) {
  return (value || 0).toFixed(1);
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
    High: { ctr: [0.8, 1.5], clicks: [10, 20] },
    Medium: { ctr: [0.4, 0.9], clicks: [5, 12] },
    Low: { ctr: [0.2, 0.5], clicks: [2, 6] },
  };
  const range = ranges[priority] || ranges.Low;
  const boost =
    area === "CTR" ||
    area === "Striking distance" ||
    area === "Click trend" ||
    area === "Query opportunity"
      ? 1.15
      : 1;
  const ctrMin = (range.ctr[0] * boost).toFixed(1);
  const ctrMax = (range.ctr[1] * boost).toFixed(1);
  const clicksMin = Math.round(range.clicks[0] * boost);
  const clicksMax = Math.round(range.clicks[1] * boost);

  return {
    label: `CTR +${ctrMin}-${ctrMax}% · Clicks +${clicksMin}-${clicksMax}%`,
    ctr: `+${ctrMin}-${ctrMax}%`,
    clicks: `+${clicksMin}-${clicksMax}%`,
  };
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
    predictedScoreGain: predictedScoreGain.label,
    priority,
    source: "Search Console",
    task,
    title,
  };
}

function buildSearchConsoleRecommendations(searchConsole) {
  const {
    countries = [],
    devices = [],
    overview = {},
    topPages = [],
    topQueries = [],
    trend = [],
  } = searchConsole;
  const recommendations = [];
  const seenTitles = new Set();
  const avgPosition = overview.averagePosition || overview.position || 0;
  const ctrPercent = formatPercent(overview.ctr);

  function addRecommendation(recommendation) {
    const titleKey = recommendation.title?.toLowerCase();

    if (!titleKey || seenTitles.has(titleKey)) {
      return;
    }

    seenTitles.add(titleKey);
    recommendations.push(recommendation);
  }

  if (overview.clicks === 0 && overview.impressions >= 200) {
    addRecommendation(
      createRecommendation({
        area: "CTR",
        expectedImpact:
          "Fixing SERP presentation and relevance can convert existing impressions into first organic clicks within 2-4 weeks.",
        issue: `The property earned ${formatNumber(
          overview.impressions
        )} impressions but 0 clicks in the selected period, meaning search visibility is not converting to traffic.`,
        priority: "High",
        task: `Audit title tags and meta descriptions for the top impression URLs, especially ${topPages[0]?.page || "the leading landing page"}. Rewrite snippets to match top queries from Search Console, add structured data where eligible, and verify pages are indexable and not blocked. Re-check clicks after SERP updates and a fresh crawl.`,
        title: "Convert zero-click impressions into organic traffic",
      })
    );
  }

  if (overview.ctr > 0 && overview.ctr < 0.02 && overview.impressions > 500) {
    addRecommendation(
      createRecommendation({
        area: "CTR",
        expectedImpact:
          "Title and meta description optimization can lift overall CTR by 0.8–1.5% within one reporting cycle.",
        issue: `Average CTR is ${ctrPercent} across ${formatNumber(
          overview.impressions
        )} impressions, which is below the typical organic benchmark of 2–3%.`,
        priority: "High",
        task: "Audit title tags and meta descriptions for top impression pages. Rewrite titles to include the primary query intent, add compelling differentiators, and test structured data where eligible. Focus first on pages ranking in positions 1–10 where CTR improvements have the highest click yield.",
        title: "Improve overall organic click-through rate",
      })
    );
  }

  if (avgPosition > 20 && overview.impressions > 200) {
    addRecommendation(
      createRecommendation({
        area: "Rankings",
        expectedImpact:
          "Content depth and internal linking improvements can move average position toward page one over time.",
        issue: `Average position is ${formatPosition(
          avgPosition
        )}, which places most visibility below the first page of Google results.`,
        priority: avgPosition > 30 ? "High" : "Medium",
        task: "Identify top impression queries where position is 11–30 and expand content depth, add FAQ sections, and strengthen internal links from high-authority pages. Review competitor pages ranking above you for content gaps, schema usage, and page experience signals.",
        title: "Recover rankings from poor average position",
      })
    );
  }

  const strikingDistanceQueries = topQueries.filter(
    (query) =>
      query.position >= 8 &&
      query.position <= 20 &&
      query.impressions >= 100
  );

  if (strikingDistanceQueries.length > 0) {
    const topQuery = strikingDistanceQueries[0];

    addRecommendation(
      createRecommendation({
        area: "Striking distance",
        expectedImpact:
          "Moving striking-distance queries to page one can increase clicks by 10–20% for those terms.",
        issue: `${strikingDistanceQueries.length} queries rank in positions 8–20 with meaningful impressions. Top example: "${topQuery.query}" at position ${formatPosition(
          topQuery.position
        )} with ${formatNumber(topQuery.impressions)} impressions.`,
        priority: "High",
        task: `Prioritize "${topQuery.query}" and similar striking-distance terms. Refresh on-page content, add supporting internal links, improve E-E-A-T signals, and ensure the target URL fully answers the search intent. These queries are close to page one and typically offer the fastest organic click gains.`,
        title: "Push striking-distance queries to page one",
      })
    );
  }

  const lowCtrPages = topPages.filter(
    (page) =>
      page.impressions >= 200 &&
      page.ctr < Math.max(overview.ctr * 0.7, 0.01)
  );

  if (lowCtrPages.length > 0) {
    const topPage = lowCtrPages[0];

    addRecommendation(
      createRecommendation({
        area: "CTR",
        expectedImpact:
          "Page-level SERP optimization can recover clicks that impressions are already earning.",
        issue: `Top landing page "${topPage.page}" has ${formatPercent(
          topPage.ctr
        )} CTR despite ${formatNumber(
          topPage.impressions
        )} impressions, underperforming the property average.`,
        priority: "High",
        task: `Review the SERP presentation for ${topPage.page}. Update the title tag and meta description to better match top queries driving impressions. Add FAQ or review schema if applicable, and ensure the snippet preview communicates clear value versus competing results.`,
        title: "Fix low CTR on high-impression landing pages",
      })
    );
  }

  if (strikingDistanceQueries.length > 1) {
    const secondQuery = strikingDistanceQueries[1];

    addRecommendation(
      createRecommendation({
        area: "Striking distance",
        expectedImpact:
          "A second striking-distance push can add 5-12% more clicks from near-page-one terms.",
        issue: `"${secondQuery.query}" ranks at position ${formatPosition(
          secondQuery.position
        )} with ${formatNumber(secondQuery.impressions)} impressions and ${formatNumber(
          secondQuery.clicks
        )} clicks.`,
        priority: "Medium",
        task: `Build a supporting content cluster around "${secondQuery.query}". Add internal links from related pages, expand FAQ content, and align the H1 and title tag with the query intent. Track position and CTR weekly in Search Console until the term reaches page one.`,
        title: "Expand content cluster for secondary striking-distance query",
      })
    );
  }

  const weakCountries = countries.filter(
    (country) =>
      country.impressions >= 100 &&
      overview.ctr > 0 &&
      country.ctr < overview.ctr * 0.6
  );

  if (weakCountries.length > 0) {
    const weakCountry = weakCountries[0];

    addRecommendation(
      createRecommendation({
        area: "Geo performance",
        expectedImpact:
          "Geo-specific snippet and content fixes can lift CTR in weak markets by 0.5-1.2%.",
        issue: `${weakCountry.country} has ${formatPercent(
          weakCountry.ctr
        )} CTR vs ${ctrPercent} property average across ${formatNumber(
          weakCountry.impressions
        )} impressions.`,
        priority: "Medium",
        task: `Review SERP snippets and landing-page relevance for ${weakCountry.country}. Check hreflang, local pricing, language, and whether titles are truncated in that market. Segment top queries by country in Search Console and tailor meta descriptions for the highest-impression terms.`,
        title: "Improve CTR in underperforming countries",
      })
    );
  }

  if (trend.length >= 2) {
    const firstClicks = trend[0]?.clicks || 0;
    const lastClicks = trend[trend.length - 1]?.clicks || 0;
    const firstImpressions = trend[0]?.impressions || 0;
    const lastImpressions = trend[trend.length - 1]?.impressions || 0;

    if (firstClicks > 50 && lastClicks < firstClicks * 0.85) {
      const declinePercent = formatPercent(1 - lastClicks / firstClicks);

      addRecommendation(
        createRecommendation({
          area: "Click trend",
          expectedImpact:
            "Diagnosing the click decline early can restore organic traffic within one to two reporting cycles.",
          issue: `Organic clicks declined by ${declinePercent} across the selected date range (${formatNumber(
            firstClicks
          )} to ${formatNumber(lastClicks)}).`,
          priority: "High",
          task: "Compare click and impression trends by query, page, and device to isolate where the decline started. Check for recent ranking drops, manual actions, indexing issues, seasonal shifts, or SERP feature changes that may be cannibalizing clicks.",
          title: "Address declining organic click trend",
        })
      );
    }

    if (
      firstImpressions > 200 &&
      lastImpressions > firstImpressions * 1.1 &&
      lastClicks <= firstClicks * 1.05
    ) {
      addRecommendation(
        createRecommendation({
          area: "CTR",
          expectedImpact:
            "Closing the impression-to-click gap can unlock 10-18% more traffic without new rankings.",
          issue: `Impressions grew from ${formatNumber(
            firstImpressions
          )} to ${formatNumber(lastImpressions)} while clicks stayed flat at ${formatNumber(
            lastClicks
          )}, indicating wasted SERP visibility.`,
          priority: "High",
          task: "Identify which queries and pages gained impressions without proportional clicks. Refresh titles and meta descriptions on those URLs, check for SERP feature displacement, and ensure the ranking page matches search intent. Prioritize pages already on page one where CTR gains have the fastest payoff.",
          title: "Capture clicks from growing impression volume",
        })
      );
    }
  }

  const mobileDevice = devices.find(
    (device) => device.device?.toLowerCase() === "mobile"
  );
  const desktopDevice = devices.find(
    (device) => device.device?.toLowerCase() === "desktop"
  );

  if (
    mobileDevice &&
    desktopDevice &&
    mobileDevice.impressions > 100 &&
    desktopDevice.impressions > 100
  ) {
    const ctrGap = Math.abs(mobileDevice.ctr - desktopDevice.ctr);
    const weakerDevice =
      mobileDevice.ctr < desktopDevice.ctr ? "mobile" : "desktop";

    if (ctrGap >= 0.005) {
      addRecommendation(
        createRecommendation({
          area: "Device performance",
          expectedImpact:
            "Closing device CTR gaps improves total clicks without needing additional impressions.",
          issue: `${weakerDevice.charAt(0).toUpperCase()}${weakerDevice.slice(
            1
          )} CTR is ${formatPercent(
            weakerDevice === "mobile" ? mobileDevice.ctr : desktopDevice.ctr
          )} vs ${formatPercent(
            weakerDevice === "mobile" ? desktopDevice.ctr : mobileDevice.ctr
          )} on the other device, indicating a device-specific SERP or UX gap.`,
          priority: weakerDevice === "mobile" ? "High" : "Medium",
          task: `Audit ${weakerDevice} SERP snippets and page experience for top impression URLs. Mobile CTR gaps often come from truncated titles, slow page speed, or layouts that do not match mobile search intent. Validate Core Web Vitals and mobile usability on the highest-impression pages.`,
          title: "Close mobile and desktop CTR gap",
        })
      );
    }
  }

  const highImpressionLowClickQueries = topQueries.filter(
    (query) => query.impressions >= 500 && query.clicks < query.impressions * 0.01
  );

  if (highImpressionLowClickQueries.length > 0) {
    const topOpportunity = highImpressionLowClickQueries[0];

    addRecommendation(
      createRecommendation({
        area: "Query opportunity",
        expectedImpact:
          "Converting high-impression queries into clicks can add 10–20% more organic traffic.",
        issue: `"${topOpportunity.query}" has ${formatNumber(
          topOpportunity.impressions
        )} impressions but only ${formatNumber(
          topOpportunity.clicks
        )} clicks (${formatPercent(topOpportunity.ctr)} CTR).`,
        priority: "High",
        task: `Treat "${topOpportunity.query}" as a high-value SERP opportunity. Improve the ranking URL's title, meta description, and on-page relevance for this query. If position is below 10, strengthen content and internal links; if already on page one, focus on snippet differentiation.`,
        title: "Capture clicks from high-impression low-click queries",
      })
    );
  }

  if (recommendations.length === 0) {
    addRecommendation(
      createRecommendation({
        area: "Reporting",
        expectedImpact:
          "Continued monitoring will help preserve current organic search performance.",
        issue:
          "No critical Search Console issues were detected in the selected period.",
        priority: "Low",
        task: "Continue monitoring clicks, impressions, CTR, and average position weekly. Re-run this report after major content updates, site migrations, or template changes to confirm organic visibility remains stable.",
        title: "Maintain current Search Console performance baseline",
      })
    );
  }

  return recommendations.sort((first, second) => {
    const order = { High: 0, Medium: 1, Low: 2 };

    return order[first.priority] - order[second.priority];
  });
}

function buildSearchConsoleIssues(recommendations) {
  return recommendations
    .filter((recommendation) => recommendation.issue)
    .slice(0, 12)
    .map((recommendation) => ({
      detail: recommendation.issue,
      label: recommendation.title,
      source: recommendation.source,
    }));
}

function buildSearchConsoleReport(searchConsole, projectName) {
  const recommendations = buildSearchConsoleRecommendations(searchConsole);
  const {
    devices = [],
    overview = {},
    topPages = [],
    topQueries = [],
    trend = [],
  } = searchConsole;
  const avgPosition = overview.averagePosition || overview.position || 0;
  const ctrScore =
    overview.ctr > 0 ? Math.min(100, Math.round(overview.ctr * 2500)) : null;
  const positionScore =
    avgPosition > 0
      ? Math.max(0, Math.min(100, Math.round(100 - avgPosition * 2.5)))
      : null;
  const clickTrendScore =
    trend.length >= 2
      ? trend[trend.length - 1].clicks >= trend[0].clicks
        ? 80
        : 55
      : null;
  const impressionDepthScore =
    overview.impressions > 0
      ? Math.min(100, Math.round(Math.log10(overview.impressions + 1) * 25))
      : null;
  const clicksScore =
    overview.clicks > 0
      ? Math.min(100, Math.round(Math.log10(overview.clicks + 1) * 35))
      : overview.impressions > 200
        ? 25
        : null;
  const healthScore =
    average([
      ctrScore,
      positionScore,
      clickTrendScore,
      impressionDepthScore,
      clicksScore,
    ]) || 72;
  const highPriorityIssues = buildSearchConsoleIssues(
    recommendations.filter((recommendation) => recommendation.priority === "High")
  );
  const trendDirection =
    trend.length >= 2
      ? trend[trend.length - 1].clicks >= trend[0].clicks
        ? "upward"
        : "downward"
      : "stable";
  const topQueryLabel = topQueries[0]?.query || "Top query";
  const topPageLabel = topPages[0]?.page || "Top page";

  return {
    conclusion:
      healthScore >= 85
        ? "Search Console signals show strong organic visibility for the selected period. Clicks, CTR, and ranking position are healthy, but continue monitoring striking-distance queries and protecting top landing pages after content or template changes."
        : healthScore >= 70
          ? "Search Console data shows solid organic reach with clear room to improve CTR and rankings. Prioritize striking-distance queries, low-CTR landing pages, and any declining click trends before lower-impact refinements."
          : "Search Console indicates that organic click performance needs attention. Address high-priority CTR and ranking issues first, then re-check clicks and average position after on-page and SERP optimizations are deployed.",
    executiveSummary: `This report analyzed ${formatNumber(
      overview.clicks
    )} clicks, ${formatNumber(overview.impressions)} impressions, ${formatNumber(
      topQueries.length
    )} top queries, and ${formatNumber(topPages.length)} landing pages for ${
      projectName || "this project"
    } in the selected date range.`,
    healthScore,
    highPriorityIssues,
    metrics: [
      {
        icon: MousePointerClick,
        label: "Clicks",
        value: formatNumber(overview.clicks),
        helper: "Organic Google Search clicks",
      },
      {
        icon: Eye,
        label: "Impressions",
        value: formatNumber(overview.impressions),
        helper: "Search result appearances",
      },
      {
        icon: Gauge,
        label: "Average CTR",
        value: formatPercent(overview.ctr),
        helper: "Click-through rate across results",
      },
      {
        icon: BarChart3,
        label: "Avg Position",
        value: formatPosition(avgPosition),
        helper: "Impression-weighted ranking",
      },
      {
        icon: SearchCheck,
        label: "Queries",
        value: formatNumber(topQueries.length),
        helper: topQueryLabel,
      },
      {
        icon: Link2,
        label: "Pages",
        value: formatNumber(topPages.length),
        helper: topPageLabel,
      },
    ],
    recommendations,
    sections: [
      {
        icon: MousePointerClick,
        title: "Organic click performance",
        value: formatNumber(overview.clicks),
        detail: `The property recorded ${formatNumber(
          overview.clicks
        )} clicks from ${formatNumber(
          overview.impressions
        )} impressions at ${formatPercent(
          overview.ctr
        )} CTR. Use top queries and pages as the starting point for SERP and content optimization.`,
      },
      {
        icon: BarChart3,
        title: "Ranking position signal",
        value: formatPosition(avgPosition),
        detail: `Average position is ${formatPosition(
          avgPosition
        )}. Queries in positions 8–20 with high impressions are the fastest path to incremental organic clicks.`,
      },
      {
        icon: SearchCheck,
        title: "Query opportunity",
        value: topQueries[0]
          ? formatNumber(topQueries[0].impressions)
          : "--",
        detail: topQueries[0]
          ? `"${topQueries[0].query}" leads with ${formatNumber(
              topQueries[0].clicks
            )} clicks and ${formatNumber(
              topQueries[0].impressions
            )} impressions. Align page content and SERP snippets with this intent.`
          : "No top query data was returned for this range. Expand the date window to surface stronger query signals.",
      },
      {
        icon: Smartphone,
        title: "Click trend direction",
        value: trendDirection,
        detail:
          trend.length >= 2
            ? `Clicks moved from ${formatNumber(
                trend[0].clicks
              )} to ${formatNumber(
                trend[trend.length - 1].clicks
              )} across the selected date range. Validate whether recent changes are helping or hurting organic traffic.`
            : "Trend data is limited for this range. Expand the date window to get a stronger directional signal.",
      },
    ],
    nextSteps: [
      "Complete all high-priority Search Console recommendations before lower-priority optimizations.",
      "Re-check CTR and clicks after title, meta, and on-page updates are deployed.",
      "Review striking-distance queries and top landing pages once changes are live in production.",
    ],
  };
}

function mergeSearchConsoleReports(fallbackReport, aiReport) {
  return mergeReportingResults(fallbackReport, aiReport, "Search Console");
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
        No Search Console issues detected for this property in the selected period.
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
                  }).label}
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
                {recommendation.expectedImpact ? (
                  <p className="mt-2 text-xs font-medium text-zinc-500">
                    Expected impact: {recommendation.expectedImpact}
                  </p>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function SearchConsoleReportingRecommendationsSection({
  embedded = false,
  isActive = true,
  isLoading = false,
  projectName = "",
  searchConsole,
}) {
  const [aiReport, setAiReport] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationComplete, setGenerationComplete] = useState(false);

  const searchConsoleFingerprint = useMemo(() => {
    if (!searchConsole) {
      return "";
    }

    return JSON.stringify({
      countries: (searchConsole.countries || []).slice(0, 8),
      dateRange: searchConsole.dateRange,
      devices: (searchConsole.devices || []).slice(0, 4),
      overview: searchConsole.overview,
      projectName,
      topPages: (searchConsole.topPages || []).slice(0, 8),
      topQueries: (searchConsole.topQueries || []).slice(0, 8),
      trend: (searchConsole.trend || []).slice(-14),
    });
  }, [projectName, searchConsole]);

  const fallbackReport = useMemo(
    () =>
      searchConsole ? buildSearchConsoleReport(searchConsole, projectName) : null,
    [projectName, searchConsole]
  );

  const report = useMemo(
    () => mergeSearchConsoleReports(fallbackReport, aiReport),
    [aiReport, fallbackReport]
  );

  useEffect(() => {
    if (!isActive || !searchConsoleFingerprint || isLoading) {
      return undefined;
    }

    const controller = new AbortController();

    setIsGenerating(true);
    setGenerationComplete(false);
    setAiReport(null);

    fetch("/api/ai-reporting-recommendations", {
      body: JSON.stringify({
        module: "searchconsole",
        projectName,
        searchConsole,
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

        console.error("Search Console AI reporting error:", error);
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
  }, [isActive, isLoading, projectName, searchConsole, searchConsoleFingerprint]);

  const reportReady = generationComplete;
  const displayReport = report && reportReady;
  const showGeneratingLoader = isGenerating;
  const showBlockingLoader = isLoading;

  return (
    <section className="space-y-6">
      {embedded ? null : (
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
            AI Reporting & Recommendations
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
            {reportReady
              ? "Search Console performance insights"
              : "Generating Search Console insights"}
          </h2>
          {reportReady ? (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
              {aiReport
                ? "AI-generated insights and recommendations from your Search Console data for the selected date range."
                : "Insights and recommendations based on your Search Console data for the selected date range."}
            </p>
          ) : null}
        </div>
      )}

      {showBlockingLoader ? (
        <Card>
          <CardContent className="flex h-44 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading Search Console data...
          </CardContent>
        </Card>
      ) : showGeneratingLoader ? (
        <Card>
          <CardContent className="flex h-44 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating recommendations...
          </CardContent>
        </Card>
      ) : displayReport ? (
        <>
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <div className="grid gap-6 bg-linear-to-r from-zinc-950 via-red-950 to-slate-950 p-6 text-white lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiReport
                    ? "Search Console AI report"
                    : "Search Console performance report"}
                </div>
                <h3 className="mt-4 text-3xl font-semibold tracking-tight">
                  {projectName || "Selected project"} organic search pulse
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
                    <CardTitle>Estimated organic improvements</CardTitle>
                    <CardDescription>
                      Expected lift after completing the highest-value Search
                      Console tasks.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["CTR lift", "+0.8-1.5%", Gauge],
                    ["Organic clicks", "+10-20%", MousePointerClick],
                    ["Avg position", "Toward page 1", BarChart3],
                    ["Query capture", "+striking-distance", SearchCheck],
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
                        ? "AI-generated operating direction from Search Console data."
                        : "Operating direction from Search Console data."}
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
                  Search Console insight dashboard
                </h3>
                <p className="text-sm leading-6 text-zinc-500">
                  Key interpretations from the current Search Console dataset.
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
                      Recommended execution order for the next Search Console
                      optimization cycle.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.recommendations.map((recommendation, index) => (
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
