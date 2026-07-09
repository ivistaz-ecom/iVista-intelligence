"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Gauge, Loader2, Sparkles } from "lucide-react";

import { Ga4ReportingRecommendationsSection } from "@/components/ai-reporting-recommendations/ga4-reporting-recommendations-section";
import { PageSpeedReportingRecommendationsSection } from "@/components/ai-reporting-recommendations/pagespeed-reporting-recommendations-section";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { ProjectWorkspaceControls } from "@/components/project-workspace/project-workspace-controls";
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
import { cn } from "@/utils/cn";

const emptyAnalytics = {
  countries: [],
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
  pageDetails: [],
  topPages: [],
  trend: [],
};

const emptySiteReport = {
  pages: [],
};

const reportingModules = [
  {
    icon: BarChart3,
    id: "ga4",
    label: "GA4",
  },
  {
    icon: Gauge,
    id: "pagespeed",
    label: "PageSpeed",
  },
];

function formatDateTime(value) {
  if (!value) {
    return "--";
  }

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getScoreStyle(score) {
  if (score === null || score === undefined) {
    return "bg-zinc-100 text-zinc-500 ring-zinc-200";
  }

  if (score >= 90) {
    return "bg-emerald-50 text-emerald-700 ring-emerald-100";
  }

  if (score >= 50) {
    return "bg-amber-50 text-amber-700 ring-amber-100";
  }

  return "bg-red-50 text-red-700 ring-red-100";
}

export function AIReportingRecommendationsHubPage() {
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get("projectId");
  const moduleParam = searchParams.get("module") || "ga4";
  const pageUrlParam = searchParams.get("url") || "";
  const range = searchParams.get("range") || "this_month";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [siteReport, setSiteReport] = useState(emptySiteReport);
  const [selectedPageUrl, setSelectedPageUrl] = useState(pageUrlParam);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isLoadingGa4, setIsLoadingGa4] = useState(false);
  const [isLoadingPageSpeed, setIsLoadingPageSpeed] = useState(false);
  const [error, setError] = useState("");

  const activeModule = moduleParam === "pagespeed" ? "pagespeed" : "ga4";

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const savedPages = useMemo(
    () =>
      [...siteReport.pages]
        .filter(
          (page) =>
            page.source === "custom-url" ||
            Boolean(page.auditedAt && page.mobile && page.desktop)
        )
        .sort((firstPage, secondPage) => {
          const firstDate = new Date(firstPage.auditedAt || 0).getTime();
          const secondDate = new Date(secondPage.auditedAt || 0).getTime();

          return secondDate - firstDate;
        }),
    [siteReport.pages]
  );

  const selectedPage = useMemo(
    () => savedPages.find((page) => page.url === selectedPageUrl) || null,
    [savedPages, selectedPageUrl]
  );

  useEffect(() => {
    let isActive = true;

    getProjects()
      .then((data) => {
        if (!isActive) {
          return;
        }

        const project =
          data.find((item) => item.id === projectIdParam) ||
          data.find((item) => item.ga4PropertyId) ||
          data[0];

        setProjects(data);
        setSelectedProjectId(project?.id || "");
      })
      .catch((loadError) => {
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

  useEffect(() => {
    setSelectedPageUrl(pageUrlParam);
  }, [pageUrlParam]);

  function handleProjectChange(projectId) {
    setSelectedProjectId(projectId);
    setAnalytics(emptyAnalytics);
    setSiteReport(emptySiteReport);
    setSelectedPageUrl("");
    setError("");
  }

  useEffect(() => {
    if (activeModule !== "ga4" || !selectedProject?.ga4PropertyId) {
      return undefined;
    }

    const controller = new AbortController();

    setIsLoadingGa4(true);
    setError("");

    fetch(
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
    )
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load GA4 data.");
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

        setAnalytics(emptyAnalytics);
        setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingGa4(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeModule, endDate, range, selectedProject, startDate]);

  useEffect(() => {
    if (activeModule !== "pagespeed" || !selectedProjectId || !selectedProject?.website) {
      return undefined;
    }

    const controller = new AbortController();

    setIsLoadingPageSpeed(true);
    setError("");

    fetch(
      `/api/page-speed-insights?${new URLSearchParams({
        mode: "site",
        projectId: selectedProjectId,
        url: selectedProject.website,
      }).toString()}`,
      {
        cache: "no-store",
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load PageSpeed audits.");
        }

        return data;
      })
      .then((data) => {
        setSiteReport(data);
        setSelectedPageUrl((currentUrl) => {
          if (pageUrlParam && data.pages?.some((page) => page.url === pageUrlParam)) {
            return pageUrlParam;
          }

          if (currentUrl && data.pages?.some((page) => page.url === currentUrl)) {
            return currentUrl;
          }

          const firstPage = data.pages?.find(
            (page) =>
              (page.source === "custom-url" || page.auditedAt) &&
              page.mobile &&
              page.desktop
          );

          return firstPage?.url || "";
        });
      })
      .catch((loadError) => {
        if (loadError.name === "AbortError") {
          return;
        }

        setSiteReport(emptySiteReport);
        setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingPageSpeed(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeModule, pageUrlParam, selectedProject, selectedProjectId]);

  function buildModuleHref(moduleId) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("module", moduleId);

    if (moduleId !== "pagespeed") {
      params.delete("url");
    }

    return `/ai-reporting-recommendations?${params.toString()}`;
  }

  return (
    <DashboardLayout eyebrow="AI Reporting">
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
            AI Reporting & Recommendations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">
            Performance insights and action plans
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
            Dedicated reporting for GA4 and PageSpeed. Choose a module below to
            generate AI-powered recommendations on this page.
          </p>
        </div>

        <ProjectWorkspaceControls
          isLoadingProjects={isLoadingProjects}
          metaLabel="Project"
          metaValue={selectedProject?.name}
          onProjectChange={handleProjectChange}
          projects={projects}
          selectedProjectId={selectedProjectId}
          showDateRange={activeModule === "ga4"}
        />

        <div className="flex flex-wrap gap-2">
          {reportingModules.map((module) => {
            const Icon = module.icon;
            const isActive = activeModule === module.id;

            return (
              <Link
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-zinc-950 text-white shadow-lg shadow-zinc-950/10"
                    : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"
                )}
                href={buildModuleHref(module.id)}
                key={module.id}
              >
                <Icon className="h-4 w-4" />
                {module.label}
              </Link>
            );
          })}
        </div>

        {error ? (
          <Card>
            <CardContent className="p-4 text-sm font-medium text-red-700">
              {error}
            </CardContent>
          </Card>
        ) : null}

        {activeModule === "ga4" ? (
          <>
            {!selectedProject?.ga4PropertyId ? (
              <Card>
                <CardContent className="p-10 text-center text-sm font-medium text-zinc-500">
                  Connect a GA4 property to this project to generate reporting.
                </CardContent>
              </Card>
            ) : (
              <Ga4ReportingRecommendationsSection
                analytics={analytics}
                isActive
                isLoading={isLoadingGa4}
                projectName={selectedProject?.name}
              />
            )}
          </>
        ) : null}

        {activeModule === "pagespeed" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Select a saved PageSpeed audit</CardTitle>
                <CardDescription>
                  Run audits from the PageSpeed Insights page, then analyze them
                  here.{" "}
                  <Link
                    className="font-semibold text-cyan-800 hover:underline"
                    href={`/page-speed-insights?${new URLSearchParams({
                      projectId: selectedProjectId,
                    }).toString()}`}
                  >
                    Go to PageSpeed Insights
                  </Link>
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingPageSpeed ? (
                  <div className="flex h-32 items-center justify-center gap-2 text-sm font-medium text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading saved audits...
                  </div>
                ) : savedPages.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Page</TableHead>
                        <TableHead>Saved at</TableHead>
                        <TableHead>Mobile</TableHead>
                        <TableHead>Desktop</TableHead>
                        <TableHead className="text-right">Analyze</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {savedPages.map((page) => {
                        const isSelected = selectedPageUrl === page.url;

                        return (
                          <TableRow
                            className={cn(
                              isSelected ? "bg-cyan-50" : "",
                              "cursor-pointer"
                            )}
                            key={page.url}
                            onClick={() => setSelectedPageUrl(page.url)}
                          >
                            <TableCell>
                              <p className="font-semibold text-zinc-950">{page.path}</p>
                              <p className="truncate text-xs text-zinc-500">{page.url}</p>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-sm text-zinc-600">
                              {formatDateTime(page.auditedAt)}
                            </TableCell>
                            <TableCell>
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                                  getScoreStyle(page.mobile?.scores?.performance)
                                )}
                              >
                                {page.mobile?.scores?.performance ?? "--"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                                  getScoreStyle(page.desktop?.scores?.performance)
                                )}
                              >
                                {page.desktop?.scores?.performance ?? "--"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                                  isSelected
                                    ? "bg-zinc-950 text-white"
                                    : "bg-zinc-100 text-zinc-700"
                                )}
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                {isSelected ? "Selected" : "Select"}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 p-10 text-center">
                    <p className="text-base font-semibold text-zinc-950">
                      No saved PageSpeed audits yet
                    </p>
                    <p className="mt-2 text-sm text-zinc-500">
                      Run a URL audit in PageSpeed Insights, then return here to
                      analyze it with AI.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {selectedPage ? (
              <PageSpeedReportingRecommendationsSection
                isActive
                isLoading={isLoadingPageSpeed}
                key={selectedPage.url}
                page={selectedPage}
                projectName={selectedProject?.name}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
