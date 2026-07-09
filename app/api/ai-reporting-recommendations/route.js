import { NextResponse } from "next/server";

import {
  generateGa4ReportingRecommendations,
  generatePageSpeedReportingRecommendations,
  generateSearchConsoleReportingRecommendations,
} from "@/services/ai-reporting-recommendations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const body = await request.json();
    const { analytics, module, page, projectName, searchConsole } = body;

    if (!module) {
      return NextResponse.json(
        {
          error: "Module is required.",
        },
        { status: 400 }
      );
    }

    if (module === "ga4") {
      if (!analytics) {
        return NextResponse.json(
          {
            error: "GA4 analytics data is required.",
          },
          { status: 400 }
        );
      }

      const report = await generateGa4ReportingRecommendations({
        analytics,
        projectName,
      });

      return NextResponse.json({ report });
    }

    if (module === "pagespeed") {
      if (!page) {
        return NextResponse.json(
          {
            error: "PageSpeed page data is required.",
          },
          { status: 400 }
        );
      }

      const report = await generatePageSpeedReportingRecommendations({
        page,
        projectName,
      });

      return NextResponse.json({ report });
    }

    if (module === "searchconsole") {
      if (!searchConsole) {
        return NextResponse.json(
          {
            error: "Search Console data is required.",
          },
          { status: 400 }
        );
      }

      const report = await generateSearchConsoleReportingRecommendations({
        projectName,
        searchConsole,
      });

      return NextResponse.json({ report });
    }

    return NextResponse.json(
      {
        error: "Unsupported reporting module.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("AI reporting recommendations API error:", error);

    return NextResponse.json({
      report: null,
    });
  }
}
