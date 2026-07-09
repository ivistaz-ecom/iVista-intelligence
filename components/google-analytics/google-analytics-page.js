"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Eye,
  Globe2,
  MousePointerClick,
  Percent,
  RefreshCw,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ResponsiveChart } from "@/components/charts/responsive-chart";

import { Ga4ReportingRecommendationsSection } from "@/components/ai-reporting-recommendations/ga4-reporting-recommendations-section";
import { ServiceAiAuditCard } from "@/components/ai-reporting-recommendations/service-ai-audit-card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getProjects } from "@/services/projects";
import { PageMetricsMobileCard } from "@/components/shared/page-metrics-mobile-card";
import { PageUrlLink } from "@/components/shared/page-url-link";
import { buildPageUrl } from "@/utils/page-url";

const emptyAnalytics = {
  dateRange: {
    startDate: "30daysAgo",
    endDate: "today",
  },
  overview: {
    activeUsers: 0,
    newUsers: 0,
    sessions: 0,
    pageViews: 0,
    eventCount: 0,
    engagementRate: 0,
    bounceRate: 0,
    averageSessionDuration: 0,
  },
  trend: [],
  topPages: [],
  countries: [],
  pageDetails: [],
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

function MetricCard({ icon: Icon, label, value, helper }) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-sm">
            <Icon className="h-5 w-5" />
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            Live GA4
          </span>
        </div>
        <p className="mt-5 text-sm font-medium text-zinc-500">{label}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">
          {value}
        </p>
        <div className="mt-2">
          <p className="text-sm text-zinc-500">{helper}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function AnalyticsTrendChart({ data }) {
  if (data.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl bg-zinc-50 text-sm font-medium text-zinc-500">
        No trend data returned for this date range.
      </div>
    );
  }

  return (
    <ResponsiveChart height={288}>
      <AreaChart
          data={data}
          margin={{ bottom: 0, left: -12, right: 8, top: 10 }}
        >
          <defs>
            <linearGradient id="gaUsersGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#18181b" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#18181b" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gaViewsGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.18} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="#e4e4e7"
            strokeDasharray="4 4"
            vertical={false}
          />
          <XAxis
            axisLine={false}
            dataKey="label"
            tick={{ fill: "#71717a", fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            tick={{ fill: "#71717a", fontSize: 12 }}
            tickFormatter={formatNumber}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              border: "1px solid #e4e4e7",
              borderRadius: "12px",
              boxShadow: "0 10px 30px rgba(24, 24, 27, 0.08)",
            }}
            formatter={(value, name) => [
              formatNumber(value),
              name === "activeUsers" ? "Active Users" : "Page Views",
            ]}
            labelStyle={{ color: "#18181b", fontWeight: 600 }}
          />
          <Area
            activeDot={{
              fill: "#18181b",
              r: 5,
              stroke: "#ffffff",
              strokeWidth: 2,
            }}
            dataKey="activeUsers"
            fill="url(#gaUsersGradient)"
            stroke="#18181b"
            strokeWidth={3}
            type="monotone"
          />
          <Area
            activeDot={{
              fill: "#10b981",
              r: 5,
              stroke: "#ffffff",
              strokeWidth: 2,
            }}
            dataKey="pageViews"
            fill="url(#gaViewsGradient)"
            stroke="#10b981"
            strokeWidth={3}
            type="monotone"
          />
        </AreaChart>
    </ResponsiveChart>
  );
}

function TopPagesTable({ pages, website }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Top Pages</CardTitle>
        <CardDescription>
          Full page URLs ranked by GA4 screen/page views for the selected
          project.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {pages.length > 0 ? (
          <>
            <div className="space-y-3 md:hidden">
              {pages.map((page) => {
                const pageUrl = buildPageUrl(website, page.path);

                return (
                  <PageMetricsMobileCard
                    key={pageUrl}
                    metrics={[
                      { label: "Views", value: formatNumber(page.pageViews) },
                      { label: "Users", value: formatNumber(page.activeUsers) },
                      { label: "Events", value: formatNumber(page.eventCount) },
                    ]}
                    url={pageUrl}
                  />
                );
              })}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[280px]">Page</TableHead>
                    <TableHead>Views</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Events</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.map((page) => {
                    const pageUrl = buildPageUrl(website, page.path);

                    return (
                      <TableRow key={pageUrl}>
                        <TableCell className="min-w-[280px] max-w-xl">
                          <PageUrlLink url={pageUrl} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatNumber(page.pageViews)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatNumber(page.activeUsers)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatNumber(page.eventCount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-zinc-50 p-10 text-center text-sm font-medium text-zinc-500">
            No page data returned for this property yet.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CountriesTable({ countries }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Country Performance</CardTitle>
        <CardDescription>
          Country-wise sessions, users, views, and engagement from GA4.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {countries.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Country</TableHead>
                <TableHead>Sessions</TableHead>
                <TableHead>Users</TableHead>
                <TableHead>New Users</TableHead>
                <TableHead>Views</TableHead>
                <TableHead>Engagement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {countries.map((country) => (
                <TableRow key={country.country}>
                  <TableCell className="font-medium text-zinc-950">
                    {country.country}
                  </TableCell>
                  <TableCell>{formatNumber(country.sessions)}</TableCell>
                  <TableCell>{formatNumber(country.activeUsers)}</TableCell>
                  <TableCell>{formatNumber(country.newUsers)}</TableCell>
                  <TableCell>{formatNumber(country.pageViews)}</TableCell>
                  <TableCell>{formatPercent(country.engagementRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="rounded-xl bg-zinc-50 p-10 text-center text-sm font-medium text-zinc-500">
            No country data returned for this property yet.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PageDetailsTable({ pages }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Page Title And Screen Class</CardTitle>
        <CardDescription>
          GA4 page title and screen class report ranked by screen/page views.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {pages.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Page Title</TableHead>
                <TableHead>Screen Class</TableHead>
                <TableHead>Views</TableHead>
                <TableHead>Sessions</TableHead>
                <TableHead>Users</TableHead>
                <TableHead>Events</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.map((page, index) => (
                <TableRow
                  key={`${page.pageTitle || "untitled"}-${page.screenClass || "unset"}-${index}`}
                >
                  <TableCell className="max-w-sm font-medium text-zinc-950">
                    {page.pageTitle}
                  </TableCell>
                  <TableCell>{page.screenClass}</TableCell>
                  <TableCell>{formatNumber(page.pageViews)}</TableCell>
                  <TableCell>{formatNumber(page.sessions)}</TableCell>
                  <TableCell>{formatNumber(page.activeUsers)}</TableCell>
                  <TableCell>{formatNumber(page.eventCount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="rounded-xl bg-zinc-50 p-10 text-center text-sm font-medium text-zinc-500">
            No page title or screen class data returned for this property yet.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function GoogleAnalyticsPage() {
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get("projectId");
  const range = searchParams.get("range") || "this_month";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showAiAudit, setShowAiAudit] = useState(false);
  const [error, setError] = useState("");

  const selectedProject = useMemo(
    () =>
      projects.find((project) => project.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    let isActive = true;

    getProjects()
      .then((data) => {
        if (!isActive) {
          return;
        }

        const selectedProject =
          data.find((project) => project.id === projectIdParam) ||
          data.find((project) => project.ga4PropertyId) ||
          data[0];

        setProjects(data);
        setSelectedProjectId(selectedProject?.id || "");
        setError("");
      })
      .catch((loadError) => {
        console.error("Google Analytics projects load error:", loadError);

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

  function handleProjectChange(projectId) {
    setSelectedProjectId(projectId);
  }

  useEffect(() => {
    if (!selectedProject?.ga4PropertyId) {
      return;
    }

    const controller = new AbortController();

    Promise.resolve()
      .then(() => {
        setIsLoadingAnalytics(true);
        setError("");

        return fetch(
          `/api/google-analytics/summary?${new URLSearchParams({
            propertyId: selectedProject.ga4PropertyId,
            ...(range ? { range } : {}),
            ...(startDate ? { startDate } : {}),
            ...(endDate ? { endDate } : {}),
          }).toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );
      })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load Google Analytics data.");
        }

        return data;
      })
      .then((data) => {
        setAnalytics(data);
      })
      .catch((loadError) => {
        if (loadError.name === "AbortError") {
          return;
        }

        console.error("Google Analytics dashboard error:", loadError);
        setAnalytics(emptyAnalytics);
        setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingAnalytics(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [endDate, range, refreshKey, selectedProject, startDate]);

  const metrics = [
    {
      icon: Users,
      label: "Active Users",
      value: formatNumber(analytics.overview.activeUsers),
      helper: "Users active in the selected GA4 date range.",
    },
    {
      icon: UserPlus,
      label: "New Users",
      value: formatNumber(analytics.overview.newUsers),
      helper: "First-time users reported by GA4.",
    },
    {
      icon: MousePointerClick,
      label: "Sessions",
      value: formatNumber(analytics.overview.sessions),
      helper: "Total sessions captured for this project.",
    },
    {
      icon: Eye,
      label: "Page Views",
      value: formatNumber(analytics.overview.pageViews),
      helper: "Screen/page views reported by GA4.",
    },
    {
      icon: Activity,
      label: "Events",
      value: formatNumber(analytics.overview.eventCount),
      helper: "All tracked GA4 events in the period.",
    },
    {
      icon: Percent,
      label: "Engagement Rate",
      value: formatPercent(analytics.overview.engagementRate),
      helper: "Share of sessions that were engaged.",
    },
    {
      icon: Percent,
      label: "Bounce Rate",
      value: formatPercent(analytics.overview.bounceRate),
      helper: "Share of sessions without meaningful engagement.",
    },
    {
      icon: Clock,
      label: "Avg Session Duration",
      value: formatDuration(analytics.overview.averageSessionDuration),
      helper: "Average session length in GA4.",
    },
    {
      icon: Globe2,
      label: "Countries",
      value: formatNumber(analytics.countries.length),
      helper: "Countries returned in the selected report.",
    },
  ];
  const compareHref = selectedProjectId
    ? `/compare?projectId=${selectedProjectId}`
    : "/compare";

  return (
    <DashboardLayout eyebrow="Google Analytics">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">
              Google Analytics
            </h1>
          </div>
          <Link
            className="inline-flex h-12 w-fit items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-cyan-950 via-slate-900 to-zinc-950 px-5 text-sm font-semibold text-white shadow-xl shadow-cyan-950/10 transition-all hover:-translate-y-0.5 hover:shadow-2xl"
            href={compareHref}
          >
            <BarChart3 className="h-4 w-4" />
            Monthly Compare
          </Link>
        </div>

        <ProjectWorkspaceControls
          isLoadingProjects={isLoadingProjects}
          metaLabel="GA4 Property ID"
          metaValue={selectedProject?.ga4PropertyId}
          onProjectChange={handleProjectChange}
          projects={projects}
          selectedProjectId={selectedProjectId}
          toolAction={
            <Button
              disabled={!selectedProject?.ga4PropertyId || isLoadingAnalytics}
              onClick={() => setRefreshKey((current) => current + 1)}
              variant="outline"
            >
              <RefreshCw className="h-4 w-4" />
              {isLoadingAnalytics ? "Loading..." : "Refresh"}
            </Button>
          }
        />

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
                Create a client project before loading Google Analytics data.
              </p>
            </CardContent>
          </Card>
        ) : selectedProject && !selectedProject.ga4PropertyId ? (
          <Card>
            <CardContent className="p-10 text-center">
              <p className="text-base font-semibold text-zinc-950">
                Add a GA4 Property ID
              </p>
              <p className="mt-2 text-sm text-zinc-500">
                This project needs a GA4 Property ID before Analytics data can
                be fetched.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <ServiceAiAuditCard
              contextLabel={`Analyzing GA4 data for ${analytics.dateRange?.startDate || "selected start"} to ${analytics.dateRange?.endDate || "selected end"}.`}
              description="Analyze the selected date range, identify traffic and engagement issues, and get AI recommendations to improve sessions, bounce rate, and conversions."
              disabled={isLoadingAnalytics}
              isActive={showAiAudit}
              isLoading={isLoadingAnalytics}
              onToggle={() => setShowAiAudit((current) => !current)}
              title="GA4 AI Audit"
            />

            {showAiAudit ? (
              <Ga4ReportingRecommendationsSection
                analytics={analytics}
                embedded
                isActive={showAiAudit}
                isLoading={isLoadingAnalytics}
                projectName={selectedProject?.name}
              />
            ) : null}

            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {metrics.map((metric) => (
                <MetricCard key={metric.label} {...metric} />
              ))}
            </section>

            <Card>
              <CardHeader>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Traffic Trend</CardTitle>
                    <CardDescription>
                      Active users and page views from GA4.
                    </CardDescription>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">
                    <BarChart3 className="h-3.5 w-3.5" />
                    {analytics.dateRange.startDate} to{" "}
                    {analytics.dateRange.endDate}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {isLoadingAnalytics ? (
                  <div className="h-72 animate-pulse rounded-xl bg-zinc-50" />
                ) : (
                  <AnalyticsTrendChart data={analytics.trend} />
                )}
              </CardContent>
            </Card>

            <TopPagesTable pages={analytics.topPages} website={selectedProject?.website} />

            <section className="flex flex-col gap-4">
              <CountriesTable countries={analytics.countries} />
              <PageDetailsTable pages={analytics.pageDetails} />
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
