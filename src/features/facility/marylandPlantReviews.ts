import type { MarylandAction } from "@/utils/metrcMarylandCsv";

// Batch forms have their own entry point in Reports. Never route a plant ID or label.
export const plantReviews = [
  { action: "move", label: "Review plant move CSV" },
  { action: "tagged", label: "Review growth phase CSV" },
  { action: "manicure", label: "Review manicure CSV" },
  { action: "harvest", label: "Review whole-plant harvest CSV" }
] as const satisfies readonly { action: MarylandAction; label: string }[];

export type PlantReview = (typeof plantReviews)[number]["action"];

export function plantReviewFromQuery(value: unknown): PlantReview | undefined {
  return plantReviews.find(({ action }) => action === value)?.action;
}
