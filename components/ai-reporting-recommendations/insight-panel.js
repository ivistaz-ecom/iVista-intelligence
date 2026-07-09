"use client";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/utils/cn";

function isCompactInsightValue(value) {
  const text = String(value || "").trim();

  return text.length <= 48 && !text.includes(". ");
}

export function InsightPanel({ insight }) {
  const Icon = insight.icon;
  const compact = isCompactInsightValue(insight.value);

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-white">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-950">{insight.title}</p>
            <p
              className={cn(
                "mt-2 text-zinc-950",
                compact
                  ? "text-xl font-semibold tracking-tight sm:text-2xl"
                  : "text-sm font-medium leading-7 text-zinc-700"
              )}
            >
              {insight.value}
            </p>
            {insight.detail ? (
              <p className="mt-2 text-sm leading-6 text-zinc-500">{insight.detail}</p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
