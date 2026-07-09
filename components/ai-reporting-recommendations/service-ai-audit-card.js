"use client";

import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function ServiceAiAuditCard({
  actionLabel = "Run AI Audit",
  contextLabel = "",
  description,
  disabled = false,
  hideLabel = "Hide AI Insights",
  isActive = false,
  isLoading = false,
  onToggle,
  title = "AI Audit",
}) {
  return (
    <Card className="overflow-hidden border-zinc-800 bg-linear-to-r from-zinc-950 via-red-950 to-slate-950 text-white shadow-lg shadow-red-950/10">
      <CardContent className="flex flex-col gap-5 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-red-200">
            <Sparkles className="h-3.5 w-3.5" />
            AI Insights
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-white/75">
            {description}
          </p>
          {contextLabel ? (
            <p className="mt-3 text-xs font-medium text-white/55">{contextLabel}</p>
          ) : null}
        </div>
        <Button
          className="h-11 shrink-0 rounded-xl bg-white text-zinc-950 hover:bg-zinc-100"
          disabled={disabled || isLoading}
          onClick={onToggle}
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {isActive ? hideLabel : actionLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
