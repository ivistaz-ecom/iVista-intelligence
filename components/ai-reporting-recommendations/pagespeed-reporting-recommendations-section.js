"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CircleGauge,
  Clock,
  FileChartColumn,
  Gauge,
  Lightbulb,
  ListChecks,
  Loader2,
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

function getAudit(audits = [], key) {
  return audits.find((audit) => audit.key === key) || null;
}

function getIssueCount(result) {
  if (!result) {
    return 0;
  }

  const auditIssues = (result.audits || []).filter(
    (audit) => audit.score !== null && audit.score < 90
  ).length;

  return auditIssues + (result.opportunities || []).length + (result.error ? 1 : 0);
}

function predictScoreGain({ area, priority }) {
  const ranges = {
    High: { mobile: [10, 20], desktop: [8, 16] },
    Medium: { mobile: [5, 12], desktop: [4, 10] },
    Low: { mobile: [2, 6], desktop: [2, 5] },
  };
  const range = ranges[priority] || ranges.Low;
  const boost =
    area === "Performance" ||
    area === "Core Web Vitals" ||
    area === "Opportunity" ||
    area === "Interactivity"
      ? 1.15
      : 1;
  const mobileMin = Math.round(range.mobile[0] * boost);
  const mobileMax = Math.round(range.mobile[1] * boost);
  const desktopMin = Math.round(range.desktop[0] * boost);
  const desktopMax = Math.round(range.desktop[1] * boost);

  return {
    desktop: `+${desktopMin}-${desktopMax} pts`,
    label: `Mobile +${mobileMin}-${mobileMax} pts · Desktop +${desktopMin}-${desktopMax} pts`,
    mobile: `+${mobileMin}-${mobileMax} pts`,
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
    predictedScoreGainDesktop: predictedScoreGain.desktop,
    predictedScoreGainMobile: predictedScoreGain.mobile,
    priority,
    source: "PageSpeed Insights",
    task,
    title,
  };
}

function collectUniqueOpportunities(mobile, desktop, limit = 8) {
  const seen = new Set();
  const items = [];

  for (const result of [mobile, desktop]) {
    if (!result) {
      continue;
    }

    for (const opportunity of result.opportunities || []) {
      const key = opportunity.key || opportunity.title;

      if (!key || seen.has(key)) {
        continue;
      }

      seen.add(key);
      items.push({
        ...opportunity,
        strategy: result.strategy || "mobile",
      });
    }
  }

  return items.slice(0, limit);
}

function collectFailedAudits(mobile, desktop, limit = 10) {
  const seen = new Set();
  const items = [];

  for (const result of [mobile, desktop]) {
    if (!result) {
      continue;
    }

    for (const audit of result.audits || []) {
      if (
        !audit?.key ||
        seen.has(audit.key) ||
        audit.score === null ||
        audit.score >= 90
      ) {
        continue;
      }

      seen.add(audit.key);
      items.push({
        ...audit,
        strategy: result.strategy || "mobile",
      });
    }
  }

  return items.slice(0, limit);
}

function buildPageSpeedRecommendations(page) {
  const recommendations = [];
  const seenTitles = new Set();
  const mobile = page.mobile;
  const desktop = page.desktop;
  const mobilePerf = mobile?.scores?.performance;
  const desktopPerf = desktop?.scores?.performance;
  const mobileSeo = mobile?.scores?.seo;
  const desktopSeo = desktop?.scores?.seo;
  const mobileAccessibility = mobile?.scores?.accessibility;
  const desktopAccessibility = desktop?.scores?.accessibility;
  const mobileBestPractices = mobile?.scores?.bestPractices;
  const desktopBestPractices = desktop?.scores?.bestPractices;
  const weakerStrategy =
    typeof mobilePerf === "number" &&
    typeof desktopPerf === "number" &&
    mobilePerf < desktopPerf
      ? "mobile"
      : "desktop";

  function addRecommendation(recommendation) {
    const titleKey = recommendation.title?.toLowerCase();

    if (!titleKey || seenTitles.has(titleKey)) {
      return;
    }

    seenTitles.add(titleKey);
    recommendations.push(recommendation);
  }
  if (
    (typeof mobilePerf === "number" && mobilePerf < 70) ||
    (typeof desktopPerf === "number" && desktopPerf < 70)
  ) {
    addRecommendation(
      createRecommendation({
        area: "Performance",
        expectedImpact:
          "A targeted performance pass should improve Lighthouse scores by roughly 15–25 points on this URL.",
        issue: `Performance scores are below the recommended threshold (mobile: ${mobilePerf ?? "--"}, desktop: ${desktopPerf ?? "--"}).`,
        priority: "High",
        task: `Treat ${page.path} as a production performance issue, not a reporting anomaly. Compress hero media, defer non-critical JavaScript, remove unused bundles, and optimize the LCP element. Start with the ${weakerStrategy} audit because that strategy is currently weaker and more likely to affect real users.`,
        title: "Resolve core performance bottlenecks on this page",
      })
    );
  }

  if (
    typeof mobilePerf === "number" &&
    typeof desktopPerf === "number" &&
    Math.abs(mobilePerf - desktopPerf) >= 15
  ) {
    addRecommendation(
      createRecommendation({
        area: "Performance",
        expectedImpact:
          "Closing the mobile/desktop gap will improve consistency across devices and user segments.",
        issue: `A large performance gap exists between mobile (${mobilePerf}) and desktop (${desktopPerf}), which suggests device-specific bottlenecks.`,
        priority: mobilePerf < desktopPerf ? "High" : "Medium",
        task: `Prioritize the ${weakerStrategy} experience on ${page.path}. Mobile gaps often come from heavy JavaScript, oversized images, and third-party scripts that are less noticeable on desktop. Audit the ${weakerStrategy} waterfall, reduce payload size, and validate fixes with a fresh Lighthouse run.`,
        title: "Close the mobile and desktop performance gap",
      })
    );
  }

  const lcpAudit =
    getAudit(mobile?.audits, "largest-contentful-paint") ||
    getAudit(desktop?.audits, "largest-contentful-paint");

  if (lcpAudit && typeof lcpAudit.score === "number" && lcpAudit.score < 90) {
    addRecommendation(
      createRecommendation({
        area: "Core Web Vitals",
        expectedImpact:
          "Optimizing LCP should move this page closer to the Core Web Vitals good range.",
        issue: `Largest Contentful Paint is ${lcpAudit.displayValue || "above target"}, which delays the first meaningful paint for users.`,
        priority: "High",
        task: `Identify the LCP element on ${page.path} and optimize it in the template layer. Convert large images to modern formats, preload the hero asset, reduce server response time, and ensure the LCP node is not delayed by render-blocking CSS or JavaScript.`,
        title: "Improve Largest Contentful Paint",
      })
    );
  }

  const clsAudit =
    getAudit(mobile?.audits, "cumulative-layout-shift") ||
    getAudit(desktop?.audits, "cumulative-layout-shift");

  if (clsAudit && typeof clsAudit.score === "number" && clsAudit.score < 90) {
    addRecommendation(
      createRecommendation({
        area: "Visual stability",
        expectedImpact:
          "Fixing layout shift will improve usability and protect conversion quality.",
        issue: `Cumulative Layout Shift is ${clsAudit.displayValue || "above target"}, which creates a jarring experience as the page loads.`,
        priority: "Medium",
        task: "Reserve explicit width and height for images, embeds, and ad slots. Avoid injecting banners or late-loading content above the fold, and ensure web fonts do not cause visible text reflow during hydration.",
        title: "Stabilize layout shift on this page",
      })
    );
  }

  const tbtAudit =
    getAudit(mobile?.audits, "total-blocking-time") ||
    getAudit(desktop?.audits, "total-blocking-time");

  if (tbtAudit && typeof tbtAudit.score === "number" && tbtAudit.score < 90) {
    addRecommendation(
      createRecommendation({
        area: "Interactivity",
        expectedImpact:
          "Reducing blocking time will make the page feel more responsive during interaction.",
        issue: `Total Blocking Time is ${tbtAudit.displayValue || "above target"}, which means the main thread is busy for too long after load.`,
        priority: "High",
        task: "Audit long JavaScript tasks on this template, defer third-party scripts, and split expensive client-side work into smaller chunks. Pages with high TBT often feel slow even when visual load appears complete.",
        title: "Lower Total Blocking Time",
      })
    );
  }

  const fcpAudit =
    getAudit(mobile?.audits, "first-contentful-paint") ||
    getAudit(desktop?.audits, "first-contentful-paint");

  if (fcpAudit && typeof fcpAudit.score === "number" && fcpAudit.score < 90) {
    addRecommendation(
      createRecommendation({
        area: "Core Web Vitals",
        expectedImpact:
          "Improving FCP will make the page feel faster during the first render.",
        issue: `First Contentful Paint is ${fcpAudit.displayValue || "above target"}, so users wait too long before any content appears.`,
        priority: "Medium",
        task: `Reduce render-blocking resources on ${page.path}, inline critical CSS where appropriate, and optimize server response time for the initial HTML document. FCP improvements usually come from faster HTML delivery and fewer blocking assets in the document head.`,
        title: "Improve First Contentful Paint",
      })
    );
  }

  const speedIndexAudit =
    getAudit(mobile?.audits, "speed-index") ||
    getAudit(desktop?.audits, "speed-index");

  if (
    speedIndexAudit &&
    typeof speedIndexAudit.score === "number" &&
    speedIndexAudit.score < 90
  ) {
    addRecommendation(
      createRecommendation({
        area: "Performance",
        expectedImpact:
          "A lower Speed Index improves perceived load speed across the viewport.",
        issue: `Speed Index is ${speedIndexAudit.displayValue || "above target"}, which means visible content fills in too slowly.`,
        priority: "Medium",
        task: `Prioritize above-the-fold content on ${page.path}. Lazy-load below-the-fold media, reduce main-thread work during initial paint, and ensure critical content is not blocked by late-loading stylesheets or scripts.`,
        title: "Reduce Speed Index on this page",
      })
    );
  }

  if (
    (typeof mobileSeo === "number" && mobileSeo < 90) ||
    (typeof desktopSeo === "number" && desktopSeo < 90)
  ) {
    addRecommendation(
      createRecommendation({
        area: "Technical SEO",
        expectedImpact:
          "Resolving SEO audit failures will reduce crawl and indexing friction for this URL.",
        issue: `Technical SEO scores are below 90 (mobile: ${mobileSeo ?? "--"}, desktop: ${desktopSeo ?? "--"}).`,
        priority: "Medium",
        task: "Review failed SEO audits for this page and fix metadata, canonical tags, crawlable links, and mobile rendering issues in the template. Technical SEO problems are often caused by duplicate tags, blocked resources, or invalid document structure.",
        title: "Strengthen technical SEO on this page",
      })
    );
  }

  if (
    (typeof mobileAccessibility === "number" && mobileAccessibility < 90) ||
    (typeof desktopAccessibility === "number" && desktopAccessibility < 90)
  ) {
    addRecommendation(
      createRecommendation({
        area: "Accessibility",
        expectedImpact:
          "Accessibility fixes improve inclusive UX and often strengthen overall page quality.",
        issue: `Accessibility scores are below 90 (mobile: ${mobileAccessibility ?? "--"}, desktop: ${desktopAccessibility ?? "--"}).`,
        priority: "Medium",
        task: "Address contrast failures, missing form labels, incorrect heading hierarchy, and non-descriptive link text flagged in the Lighthouse accessibility audit. These are usually straightforward template fixes with a meaningful UX payoff.",
        title: "Close accessibility gaps on this page",
      })
    );
  }

  if (
    (typeof mobileBestPractices === "number" && mobileBestPractices < 90) ||
    (typeof desktopBestPractices === "number" && desktopBestPractices < 90)
  ) {
    addRecommendation(
      createRecommendation({
        area: "Best Practices",
        expectedImpact:
          "Best-practices fixes reduce security, reliability, and compatibility risks.",
        issue: `Best-practices scores are below 90 (mobile: ${mobileBestPractices ?? "--"}, desktop: ${desktopBestPractices ?? "--"}).`,
        priority: "Medium",
        task: `Review Lighthouse best-practices warnings on ${page.path}, including HTTPS usage, deprecated APIs, browser console errors, and image aspect-ratio handling. These fixes are often quick wins that improve stability and trust.`,
        title: "Resolve best-practices audit failures",
      })
    );
  }

  for (const opportunity of collectUniqueOpportunities(mobile, desktop, 12)) {
    addRecommendation(
      createRecommendation({
        area: "Opportunity",
        expectedImpact: opportunity.displayValue
          ? `Potential savings: ${opportunity.displayValue}`
          : "Recover measurable load-time savings on this URL.",
        issue: `Lighthouse identified "${opportunity.title}" as an optimization opportunity${
          opportunity.displayValue ? ` (${opportunity.displayValue})` : ""
        }.`,
        priority:
          typeof opportunity.score === "number" && opportunity.score < 50
            ? "High"
            : "Medium",
        task:
          opportunity.description ||
          `Implement the "${opportunity.title}" optimization on ${page.path} and verify the improvement with a fresh PageSpeed run.`,
        title: opportunity.title || "Apply a PageSpeed opportunity",
      })
    );
  }

  for (const audit of collectFailedAudits(mobile, desktop, 14)) {
    const coreMetricKeys = new Set([
      "cumulative-layout-shift",
      "first-contentful-paint",
      "interactive",
      "largest-contentful-paint",
      "speed-index",
      "total-blocking-time",
    ]);

    if (coreMetricKeys.has(audit.key)) {
      continue;
    }

    addRecommendation(
      createRecommendation({
        area: "Audit",
        expectedImpact:
          audit.displayValue && audit.displayValue !== "Not available"
            ? `Target improvement: ${audit.displayValue}`
            : "Resolving this audit should improve Lighthouse quality for this page.",
        issue: `${audit.label} failed on ${audit.strategy} (${audit.displayValue || "below target"}).`,
        priority: audit.score < 50 ? "High" : "Medium",
        task:
          audit.description ||
          `Review the ${audit.label} audit on ${page.path} and apply the recommended Lighthouse fix in the page template or asset pipeline.`,
        title: `Fix ${audit.label}`,
      })
    );
  }

  const fieldDataMobile = mobile?.fieldData?.url || mobile?.fieldData?.origin;
  const fieldDataDesktop = desktop?.fieldData?.url || desktop?.fieldData?.origin;

  if (
    fieldDataMobile?.coreWebVitalsStatus === "failed" ||
    fieldDataDesktop?.coreWebVitalsStatus === "failed"
  ) {
    addRecommendation(
      createRecommendation({
        area: "Core Web Vitals",
        expectedImpact:
          "Fixing real-user CWV failures typically improves conversion and search signals more than lab-only wins.",
        issue: `CrUX field data reports Core Web Vitals failures for real users on ${page.path}, which may not be fully reflected in lab Lighthouse scores.`,
        priority: "High",
        task: "Compare field LCP, INP, and CLS metrics against lab audits on this URL. Prioritize fixes that affect the 75th percentile of real users: optimize the LCP element, reduce main-thread blocking, and eliminate layout shift sources visible on production devices and networks.",
        title: "Fix real-user Core Web Vitals failures",
      })
    );
  }

  if (recommendations.length === 0) {
    addRecommendation(
      createRecommendation({
        area: "Reporting",
        expectedImpact:
          "Continued monitoring will help preserve the current performance baseline.",
        issue: "No critical PageSpeed issues were detected for this page in the latest scan.",
        priority: "Low",
        task: "Continue monitoring mobile and desktop scores after template or content changes. Re-run PageSpeed Insights whenever you ship major media, script, or layout updates to this URL.",
        title: "Maintain the current performance baseline",
      })
    );
  }

  return recommendations.sort((first, second) => {
    const order = { High: 0, Medium: 1, Low: 2 };

    return order[first.priority] - order[second.priority];
  });
}

function buildPageSpeedIssues(recommendations) {
  return recommendations
    .filter((recommendation) => recommendation.issue)
    .slice(0, 12)
    .map((recommendation) => ({
      detail: recommendation.issue,
      label: recommendation.title,
      source: recommendation.source,
    }));
}

function buildPageSpeedReport(page, projectName) {
  const recommendations = buildPageSpeedRecommendations(page);
  const mobilePerf = page.mobile?.scores?.performance;
  const desktopPerf = page.desktop?.scores?.performance;
  const mobileSeo = page.mobile?.scores?.seo;
  const desktopSeo = page.desktop?.scores?.seo;
  const mobileAccessibility = page.mobile?.scores?.accessibility;
  const desktopAccessibility = page.desktop?.scores?.accessibility;
  const mobileBestPractices = page.mobile?.scores?.bestPractices;
  const desktopBestPractices = page.desktop?.scores?.bestPractices;
  const issueCount = getIssueCount(page.mobile) + getIssueCount(page.desktop);
  const healthScore =
    average([
      mobilePerf,
      desktopPerf,
      mobileSeo,
      desktopSeo,
      mobileAccessibility,
      desktopAccessibility,
      mobileBestPractices,
      desktopBestPractices,
    ]) || 72;
  const highPriorityIssues = buildPageSpeedIssues(
    recommendations.filter((recommendation) => recommendation.priority === "High")
  );

  return {
    conclusion:
      healthScore >= 85
        ? `${page.path} is performing strongly in the latest Lighthouse run. Continue monitoring Core Web Vitals after content or template changes, and protect the current mobile and desktop baseline before shipping new scripts or media.`
        : healthScore >= 70
          ? `${page.path} has a solid performance base with clear headroom. Prioritize LCP, blocking time, and the top Lighthouse opportunities on this URL before moving to lower-impact refinements.`
          : `${page.path} needs focused recovery work. Address high-priority performance and Core Web Vitals issues first, then re-run PageSpeed Insights to confirm the fixes in production.`,
    executiveSummary: `This report reviewed mobile and desktop PageSpeed results for ${
      page.path
    }${projectName ? ` on ${projectName}` : ""}. Current scores are mobile ${
      mobilePerf ?? "--"
    } and desktop ${desktopPerf ?? "--"}, with ${issueCount} combined audit issues and optimization opportunities.`,
    healthScore,
    highPriorityIssues,
    metrics: [
      {
        icon: Smartphone,
        label: "Mobile Perf",
        value: mobilePerf ?? "--",
        helper: `SEO ${mobileSeo ?? "--"} · A11y ${mobileAccessibility ?? "--"}`,
      },
      {
        icon: Gauge,
        label: "Desktop Perf",
        value: desktopPerf ?? "--",
        helper: `SEO ${desktopSeo ?? "--"} · A11y ${desktopAccessibility ?? "--"}`,
      },
      {
        icon: AlertTriangle,
        label: "Issues",
        value: issueCount,
        helper: "Combined mobile + desktop findings",
      },
      {
        icon: CircleGauge,
        label: "Best Practices",
        value:
          average([mobileBestPractices, desktopBestPractices]) ?? "--",
        helper: "Average best-practices score",
      },
      {
        icon: FileChartColumn,
        label: "SEO Score",
        value: average([mobileSeo, desktopSeo]) ?? "--",
        helper: "Average technical SEO score",
      },
      {
        icon: Target,
        label: "Actions",
        value: recommendations.length,
        helper: "Prioritized recommendations",
      },
    ],
    recommendations,
    sections: [
      {
        icon: Gauge,
        title: "Performance overview",
        value: `M ${mobilePerf ?? "--"} / D ${desktopPerf ?? "--"}`,
        detail: `Focus optimization effort on the weaker strategy for ${page.path}. Re-check scores after compressing media, deferring scripts, and optimizing the LCP element.`,
      },
      {
        icon: CircleGauge,
        title: "Core Web Vitals focus",
        value:
          getAudit(page.mobile?.audits, "largest-contentful-paint")
            ?.displayValue ||
          getAudit(page.desktop?.audits, "largest-contentful-paint")
            ?.displayValue ||
          "--",
        detail:
          "Largest Contentful Paint, Total Blocking Time, and Cumulative Layout Shift are the highest-leverage lab signals for this page and should guide the first round of fixes.",
      },
      {
        icon: AlertTriangle,
        title: "Issue density",
        value: `${issueCount} findings`,
        detail:
          "Combine failed audits and opportunities from mobile and desktop into one remediation backlog for this URL, then tackle the highest-impact items first.",
      },
      {
        icon: Lightbulb,
        title: "Top opportunity",
        value:
          page.mobile?.opportunities?.[0]?.title ||
          page.desktop?.opportunities?.[0]?.title ||
          "No major opportunity",
        detail:
          page.mobile?.opportunities?.[0]?.description ||
          page.desktop?.opportunities?.[0]?.description ||
          "No high-impact opportunity was returned for this page in the latest scan, so the priority should remain on failed audits and Core Web Vitals metrics.",
      },
    ],
    nextSteps: [
      "Complete all high-priority PageSpeed recommendations for this page before lower-priority refinements.",
      "Re-run PageSpeed Insights after media, script, and layout changes are deployed.",
      "Compare mobile and desktop scores before and after the optimization cycle to confirm the fix worked.",
    ],
  };
}

function mergePageSpeedReports(fallbackReport, aiReport) {
  return mergeReportingResults(fallbackReport, aiReport, "PageSpeed Insights");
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
        No PageSpeed issues detected for this page in the latest scan.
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

export function PageSpeedReportingRecommendationsSection({
  embedded = false,
  isActive = true,
  isLoading = false,
  page = null,
  projectName = "",
}) {
  const [aiReport, setAiReport] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationComplete, setGenerationComplete] = useState(false);

  const pageFingerprint = useMemo(() => {
    if (!page?.url) {
      return "";
    }

    return JSON.stringify({
      desktopPerf: page.desktop?.scores?.performance,
      issueCount: getIssueCount(page.mobile) + getIssueCount(page.desktop),
      mobilePerf: page.mobile?.scores?.performance,
      path: page.path,
      projectName,
      url: page.url,
    });
  }, [page, projectName]);

  const fallbackReport = useMemo(
    () =>
      page?.mobile && page?.desktop
        ? buildPageSpeedReport(page, projectName)
        : null,
    [page, projectName]
  );

  const report = useMemo(
    () => mergePageSpeedReports(fallbackReport, aiReport),
    [aiReport, fallbackReport]
  );

  useEffect(() => {
    if (!isActive || !pageFingerprint || !page?.mobile || !page?.desktop || isLoading) {
      return undefined;
    }

    const controller = new AbortController();

    setIsGenerating(true);
    setGenerationComplete(false);
    setAiReport(null);

    fetch("/api/ai-reporting-recommendations", {
      body: JSON.stringify({
        module: "pagespeed",
        page,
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

        console.error("PageSpeed AI reporting error:", error);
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
  }, [isActive, isLoading, page, pageFingerprint, projectName]);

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
              ? `PageSpeed insights for ${page?.path || "selected page"}`
              : "Generating PageSpeed insights"}
          </h2>
          {reportReady ? (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
              {aiReport
                ? "AI-generated performance recommendations from the selected page's mobile and desktop PageSpeed data."
                : "Performance recommendations based on the selected page's mobile and desktop PageSpeed data."}
            </p>
          ) : null}
        </div>
      )}

      {showBlockingLoader ? (
        <Card>
          <CardContent className="flex h-44 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading PageSpeed data...
          </CardContent>
        </Card>
      ) : !page ? (
        <Card>
          <CardContent className="p-10 text-center text-sm font-medium text-zinc-500">
            Select a page from the list above to generate AI recommendations.
          </CardContent>
        </Card>
      ) : !page.mobile || !page.desktop ? (
        <Card>
          <CardContent className="p-10 text-center text-sm font-medium text-zinc-500">
            This page is still waiting for mobile and desktop PageSpeed data.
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
                  {aiReport ? "PageSpeed AI report" : "PageSpeed performance report"}
                </div>
                <h3 className="mt-4 text-3xl font-semibold tracking-tight">
                  {page.path} performance pulse
                </h3>
                <p className="mt-2 break-all text-sm text-white/60">{page.url}</p>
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
                      {report.recommendations.length} findings for this page with
                      the detected issue and recommended fix.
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
                      Expected lift after completing the highest-value page tasks.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["Performance score", "+15-25 pts", Gauge],
                    ["LCP quality", "Toward good", CircleGauge],
                    ["Blocking time", "Lower TBT", Clock],
                    ["Technical SEO", "+audit fixes", FileChartColumn],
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
                        ? "AI-generated operating direction for this page."
                        : "Operating direction for this page."}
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
                  Page insight dashboard
                </h3>
                <p className="text-sm leading-6 text-zinc-500">
                  Key interpretations from this page&apos;s PageSpeed dataset.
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
                      Recommended execution order for this page.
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
