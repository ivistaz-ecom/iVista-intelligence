export function enrichRecommendations(aiRecommendations, fallbackRecommendations, source) {
  const fallbackByTitle = new Map(
    (fallbackRecommendations || []).map((item) => [
      item.title?.toLowerCase() || "",
      item,
    ])
  );

  return (aiRecommendations || []).map((recommendation) => {
    const fallback = fallbackByTitle.get(recommendation.title?.toLowerCase() || "");

    return {
      ...recommendation,
      issue: recommendation.issue || fallback?.issue || "",
      predictedScoreGain:
        recommendation.predictedScoreGain || fallback?.predictedScoreGain || "",
      source: recommendation.source || source,
    };
  });
}

function mergeAllRecommendations(aiRecommendations, fallbackRecommendations, source) {
  const priorityOrder = { High: 0, Medium: 1, Low: 2 };
  const merged = enrichRecommendations(
    aiRecommendations,
    fallbackRecommendations,
    source
  );
  const seenTitles = new Set(
    merged.map((item) => item.title?.toLowerCase() || "").filter(Boolean)
  );

  for (const fallback of fallbackRecommendations || []) {
    const titleKey = fallback.title?.toLowerCase() || "";

    if (!titleKey || seenTitles.has(titleKey)) {
      continue;
    }

    seenTitles.add(titleKey);
    merged.push({
      ...fallback,
      source: fallback.source || source,
    });
  }

  return merged.sort((first, second) => {
    const firstPriority = priorityOrder[first.priority] ?? 2;
    const secondPriority = priorityOrder[second.priority] ?? 2;

    return firstPriority - secondPriority;
  });
}

export function buildHighPriorityIssues({
  explicitIssues = [],
  recommendations = [],
  source,
}) {
  if (explicitIssues.length) {
    return explicitIssues;
  }

  return recommendations
    .filter((item) => item.priority === "High" && item.issue)
    .slice(0, 16)
    .map((item) => ({
      detail: item.issue,
      label: item.title,
      source: item.source || source,
    }));
}

export function mergeReportingResults(fallbackReport, aiReport, source) {
  if (!aiReport) {
    return fallbackReport;
  }

  const recommendations = aiReport.recommendations?.length
    ? mergeAllRecommendations(
        aiReport.recommendations,
        fallbackReport.recommendations,
        source
      )
    : fallbackReport.recommendations;

  return {
    ...fallbackReport,
    conclusion: aiReport.conclusion || fallbackReport.conclusion,
    executiveSummary: aiReport.executiveSummary || fallbackReport.executiveSummary,
    healthScore: aiReport.healthScore ?? fallbackReport.healthScore,
    highPriorityIssues: buildHighPriorityIssues({
      explicitIssues: aiReport.highPriorityIssues,
      recommendations,
      source,
    }),
    nextSteps: aiReport.nextSteps?.length
      ? aiReport.nextSteps
      : fallbackReport.nextSteps,
    recommendations,
    sections: aiReport.sections?.length
      ? aiReport.sections.map((section, index) => ({
          ...section,
          icon: fallbackReport.sections[index]?.icon || section.icon,
        }))
      : fallbackReport.sections,
  };
}
