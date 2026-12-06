import React from "react";
import SoilMixResult from "@/features/personal/tools/SoilMixResult";

import BackendCalculatorToolScreen, {
  tomorrow
} from "@/features/personal/tools/BackendCalculatorToolScreen";
import { createProduct } from "@/api/products";
import { saveToolRunAndCreateTasks } from "@/features/personal/tools/saveToolRunAndOpenJournal";
import { createSoilNutrientBatch } from "@/api/commercialWorkflows";
import MixBuilderScienceBasis from "@/features/personal/tools/MixBuilderScienceBasis";

function n(value: string, fallback?: number) {
  if (!String(value ?? "").trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function amendment(
  name: string,
  dose: string,
  doseUnit: string,
  releaseClass: string,
  analysis: string
) {
  const [N, P2O5, K2O] = analysis.split("-").map((part) => Number(part.trim()));
  return {
    name,
    doseRate: n(dose),
    doseUnit,
    releaseClass,
    ...(analysis.trim() && [N, P2O5, K2O].every(Number.isFinite)
      ? { guaranteedAnalysis: { N, P2O5, K2O } }
      : {})
  };
}

const PENNY_SAVER_SOIL_RECIPE = [
  "GrowPathAI Cannabis Living Soil Standard v1",
  "",
  "This is a crop-specific soil specification, not a universal soil philosophy.",
  "",
  "Penny Saver Soil",
  "",
  "Purpose: affordable biologically active soil intended for one or two Cannabis cycles before being recycled into outdoor beds or gardens.",
  "",
  "Base: 1/3 total, split 50% coco coir and 50% peat moss.",
  "Compost: 1/3 total, equal parts Blue Ribbon Compost, Detroit Worm Castings, and Soil Conditioner.",
  "Compost split rule: compost ingredients without a specific amount are used evenly within the compost fraction. Biochar is not part of that equal compost split; use it as a separate optional 5-10% fraction when included.",
  "Aeration: 1/3 total, split 50% perlite and 50% rice hulls.",
  "",
  "Rice hulls provide temporary aeration and slowly decompose over approximately one year while contributing plant-available silica.",
  "",
  "Mineral package: GrowPathAI 3-3-3 cooked amendment plus basalt rock dust during the initial soil build.",
  "",
  "Living Soil",
  "",
  "Purpose: reusable biologically active soil emphasizing biological diversity, nutrient cycling, and long-term structure.",
  "Base: 1/3 total, split 50% coco coir and 50% peat moss.",
  "Compost: 1/3 total, equal parts vegetable compost, leaf compost, shrub/hardwood compost, Detroit Worm Castings, and weathered mushroom compost.",
  "Aeration: 1/3 total, split 50% pumice, 25% vermiculite, and 25% rice hulls.",
  "Design note: rice hulls are replaced during re-amendment because this soil is periodically rebuilt.",
  "",
  "No-Till Soil",
  "",
  "Purpose: permanent biologically active soil designed to improve through repeated growing cycles with minimal disturbance.",
  "Base: 1/3 total, split 50% coco coir and 50% peat moss.",
  "Compost: 1/3 total, equal parts vegetable compost, leaf compost, shrub compost, weathered mushroom compost, and Detroit Worm Castings.",
  "Charged biochar: 5-10% of total soil volume, biologically charged before incorporation.",
  "Permanent aeration: 1/3 total, split 50% pumice and 50% expanded clay aggregate.",
  "Biological mulch: rice hulls are used as renewable surface mulch, not incorporated into the permanent aeration fraction.",
  "",
  "Locked formula rule: this is the recipe. Do not redesign it unless the user explicitly asks for a new formula."
].join("\n");

const UNIVERSAL_SOIL_SCIENCE = [
  "Universal Soil Science",
  "",
  "GrowPathAI is not intended to replace agronomists, soil scientists, laboratory testing, crop consultants, or experienced growers.",
  "",
  "GrowPathAI helps growers build healthier soils, understand why those soils work, log changes over time, identify probable nutrient, environmental, and biological issues, learn soil biology and nutrient cycling, and know when laboratory testing or professional consultation is appropriate.",
  "",
  "Recommendations are based on available data, observations, grow history, and current scientific understanding.",
  "",
  "Laboratory soil tests, tissue analysis, irrigation water analysis, and professional consultation take precedence over estimated values when available.",
  "",
  "Soil is a physical, chemical, and biological system. Plant health depends on interactions between roots, microorganisms, minerals, water, and air.",
  "",
  "Different species evolved in different soil ecosystems. Soil recipes must be adapted to the species being grown.",
  "",
  "Organic matter influences cation exchange capacity, aggregation, water retention, microbial diversity, and nutrient cycling.",
  "",
  "Soil structure is as important as nutrient content."
].join("\n");

const SCIENTIFIC_NOTES = [
  "Scientific Notes",
  "",
  "These notes explain why the recipes were designed this way. They are reference material, not instructions to modify the formulas.",
  "",
  "Compost diversity: different compost feedstocks contribute different microbial communities, nutrient profiles, carbon fractions, and decomposition rates. The recipes intentionally combine multiple compost types to diversify biology rather than relying on a single compost source.",
  "",
  "Woody compost: finished woody compost provides slower carbon fractions and supports fungal communities. Immature woody materials should be avoided because they can temporarily immobilize nitrogen while decomposing.",
  "",
  "Rice hulls: rice hulls provide temporary aeration, renewable organic matter, silica, and gradual decomposition. They are excellent for economical soils but are not permanent structural aeration.",
  "",
  "Vermiculite: vermiculite contributes water retention, calcium, magnesium, iron, and cation exchange capacity. It is used because it provides both physical and chemical benefits beyond simple aeration.",
  "",
  "Pumice: pumice provides the most durable long-term pore structure of the aeration materials considered.",
  "",
  "Clay pebbles: expanded clay provides durable structure but creates larger pore spaces and is generally better suited as a component rather than the entire aeration fraction.",
  "",
  "Basalt rock dust: basalt is included as a long-term mineral source and trace element reserve. It is not treated as an immediate fertilizer."
].join("\n");

const SOIL_HEALTH_SCORE_MODEL = [
  "Soil Health Score Model",
  "",
  "Do not present soil health as a single precise score unless the category grades are also shown.",
  "",
  "Use category grades so growers can see which subsystem needs work:",
  "Biological Diversity",
  "Physical Structure",
  "Water Holding",
  "Drainage",
  "Aeration Durability",
  "Carbon Diversity",
  "CEC",
  "Macro Nutrients",
  "Secondary Nutrients",
  "Micronutrients",
  "Soil Biology",
  "Fungal Support",
  "Bacterial Support",
  "Long-Term Sustainability",
  "Reuse Readiness",
  "",
  "Overall score may be calculated from the categories, but the category grades are the actionable result."
].join("\n");

const NUTRIENT_PHILOSOPHY = [
  "Nutrient Philosophy",
  "",
  "The cooked 3-3-3 amendment is the soil's baseline fertility.",
  "Additional stage-specific amendments steer nutrient availability through the grow.",
  "",
  "The stage recipes are based on long-term mineralization, microbial nutrient cycling, cation exchange, calcium management, potassium mobility, and phosphorus timing.",
  "",
  "They are not intended to mimic soluble fertilizer schedules.",
  "",
  "Instruction to AI: preserve the recipe first. Use this section to explain the design, not to redesign the formula."
].join("\n");

function soilTimelineTasks(outputs: Record<string, any>, payload: Record<string, any>) {
  const mixName = String(outputs.mixName || payload.mixName || "soil recipe");
  const restCookDays = Number(outputs.restCookDays ?? payload.restCookDays ?? 21);
  const cookCheckDay = Math.max(7, Math.floor(restCookDays / 2));
  const readyDay = Math.max(1, restCookDays);
  const calendarMetadata = {
    allDay: true,
    calendarType: "soil_recipe_timeline",
    sourceStage: String(payload.stage || payload.intendedUse || "soil_recipe"),
    reminderPlan: {
      channels: ["in_app"],
      reminders: [{ offsetMinutes: -24 * 60 }]
    }
  };

  return [
    {
      title: `Mix ${mixName}`,
      description:
        Array.isArray(outputs.mixingInstructions) && outputs.mixingInstructions.length
          ? outputs.mixingInstructions.join(" ")
          : "Blend base media, compost/castings, aeration, minerals, and amendments.",
      priority: "medium" as const,
      dueDate: tomorrow(0),
      ...calendarMetadata,
      sourceStage: "soil_mix"
    },
    {
      title: `Moisten and activate ${mixName}`,
      description:
        "Moisten evenly, add planned biology/inoculant support, and label the mix date.",
      priority: "medium" as const,
      dueDate: tomorrow(1),
      ...calendarMetadata,
      sourceStage: "soil_activation"
    },
    {
      title: `Check soil cook for ${mixName}`,
      description:
        "Check moisture, temperature, odor, and whether fast nitrogen sources are still too active.",
      priority: "medium" as const,
      dueDate: tomorrow(cookCheckDay),
      ...calendarMetadata,
      sourceStage: "soil_cook_check"
    },
    {
      title: `${mixName} ready/transplant review`,
      description:
        "Review rest/cook readiness before transplant or product batching. Compost/casting values remain estimates unless lab-tested.",
      priority: "high" as const,
      dueDate: tomorrow(readyDay),
      ...calendarMetadata,
      sourceStage: "soil_ready_review"
    }
  ];
}

function buildSoilAssistantBrief(payload: Record<string, any>) {
  const amendments = Array.isArray(payload.amendments) ? payload.amendments : [];
  const amendmentLines = amendments.length
    ? amendments
        .map(
          (row: any, index: number) =>
            `${index + 1}. ${row.name || "Unnamed"}: ${row.doseRate || 0} ${
              row.doseUnit || "unit"
            }, label ${row.guaranteedAnalysis?.N ?? 0}-${
              row.guaranteedAnalysis?.P2O5 ?? 0
            }-${row.guaranteedAnalysis?.K2O ?? 0}, release ${
              row.releaseClass || "unknown"
            }`
        )
        .join("\n")
    : "No amendment rows entered yet.";

  return [
    "AI Soil Mix Builder brief",
    "",
    "Role: help the user design the mix conversationally, but call the Soil Mix Builder calculator for final nutrient estimates, release chart, warnings, ToolRun saving, tasks, and product draft conversion.",
    `Goal: ${payload.goal || "not set"}`,
    `Stage/use: ${payload.stage || payload.intendedUse || "not set"}`,
    `Target label N-P2O5-K2O: ${payload.targetNpk || "not set"}`,
    `Target release logic: ${payload.targetReleaseCurve || "not set"}`,
    `Batch: ${payload.totalVolume || "-"} ${payload.volumeUnit || ""}`.trim(),
    `Base mix: ${payload.baseMedia || "base media"} with ${payload.basePercent || 0}% base, ${payload.compostPercent || 0}% compost/castings, ${payload.aerationPercent || 0}% aeration, ${payload.biocharPercent || 0}% biochar.`,
    `Compost uncertainty: ${payload.compostUncertainty || "unknown"}`,
    "Amendments:",
    amendmentLines,
    `Mineral support: ${payload.mineralSupport || "none entered"}`,
    `Biology/activation: ${payload.biologySupport || "none entered"}`,
    `Rest/cook time: ${payload.restCookDays || 21} days`,
    `Safety notes: ${payload.safetyNotes || "none"}`,
    "",
    "Universal soil science:",
    payload.universalSoilScience || "none entered",
    "",
    "Locked soil recipe reference:",
    payload.soilRecipeReference || "none entered",
    "",
    "Scientific notes:",
    payload.scientificNotes || "none entered",
    "",
    "Nutrient philosophy:",
    payload.nutrientPhilosophy || "none entered",
    "",
    "Soil health score model:",
    payload.soilHealthScoreModel || "none entered",
    "",
    "Explain tradeoffs like fast nitrogen versus slower base nutrition, compost uncertainty, mineral/biology support, seedling hot-mix risk, and whether this should become grow tasks, a facility batch, or a commercial product draft after user approval.",
    "Do not redesign locked formulas. Treat universal science, science notes, nutrient philosophy, and score categories as explanation/reference material unless the user asks for a new recipe."
  ].join("\n");
}

export default function SoilBuilderToolScreen({
  backFallbackHref = "/home/personal/tools",
  workspaceType = "personal"
}: {
  backFallbackHref?: string;
  workspaceType?: "personal" | "commercial";
} = {}) {
  return (
    <BackendCalculatorToolScreen
      backFallbackHref={backFallbackHref}
      workspaceTypeOverride={workspaceType}
      tool="soil-builder"
      toolKey="soil-builder"
      title="Soil Mix Builder"
      pageHeadingLevel={1}
      subtitle="Build science-based soil mixes with base media, compost uncertainty, amendments, release timing, and rest/cook planning."
      formHeader={<MixBuilderScienceBasis variant="soil" />}
      aiPrefill={{
        buttonLabel: "Fill soil recipe from grow records",
        buildMessage: () =>
          `Prefill the operational fields of this Soil/Media Builder from the selected grow/plant's saved soil recipe, ingredient catalog and verified analyses, container/batch volume, crop stage and purpose, water profile/alkalinity, irrigation performance, prior soil batches, lab results, and nutrient response. Preserve the locked recipe/science reference text already in the form. Return JSON only using these exact string keys when supported: mixName, goal, targetNpk, targetReleaseCurve, intendedUse, stage, totalVolume, volumeUnit, baseMedia, basePercent, compostPercent, aerationPercent, biocharPercent, compostUncertainty, amendmentName, amendmentDose, amendmentUnit, amendmentAnalysis, amendmentRelease, amendmentNameB, amendmentDoseB, amendmentUnitB, amendmentAnalysisB, amendmentReleaseB, mineralSupport, biologySupport, restCookDays, safetyNotes, waterProfileNotes. Ingredient analyses, doses, percentages, lab values, and volume must come from saved records or verified labels; do not invent them. Model peat/perlite, coco, 1:1:1 Coots-style, living-soil, and no-till mixes according to their actual water holding, drainage, aeration durability, buffering, CEC, carbon/nitrogen behavior, and reuse strategy. In safetyNotes and waterProfileNotes explain uncertainty, compost variability, mineralization timing, K/Ca/Mg antagonism, water alkalinity, and how the recipe changes irrigation assumptions.`
      }}
      fields={[
        { key: "mixName", label: "Mix name", defaultValue: "Living soil mix" },
        { key: "goal", label: "Goal", defaultValue: "medium veg soil" },
        {
          key: "targetNpk",
          label: "Target label N-P2O5-K2O",
          defaultValue: "3-1-1"
        },
        {
          key: "targetReleaseCurve",
          label: "Target release curve",
          defaultValue: "1-1-1 slow base plus faster nitrogen"
        },
        { key: "intendedUse", label: "Intended use", defaultValue: "veg" },
        { key: "stage", label: "Stage", defaultValue: "veg" },
        {
          key: "totalVolume",
          label: "Bulk volume before amendments",
          defaultValue: "30",
          keyboardType: "numeric"
        },
        { key: "volumeUnit", label: "Volume unit", defaultValue: "gallons" },
        {
          key: "baseMedia",
          label: "Base media or premix",
          defaultValue: "peat/coco blend"
        },
        {
          key: "compostMedia",
          label: "Compost material or premix",
          defaultValue: "Compost/castings"
        },
        {
          key: "aerationMedia",
          label: "Aeration material or premix",
          defaultValue: "Aeration material"
        },
        {
          key: "basePercent",
          label: "Base %",
          defaultValue: "33",
          keyboardType: "numeric"
        },
        {
          key: "compostPercent",
          label: "Compost %",
          defaultValue: "33",
          keyboardType: "numeric"
        },
        {
          key: "aerationPercent",
          label: "Aeration %",
          defaultValue: "34",
          keyboardType: "numeric"
        },
        {
          key: "biocharPercent",
          label: "Biochar %",
          defaultValue: "0",
          keyboardType: "numeric"
        },
        {
          key: "compostUncertainty",
          label: "Compost uncertainty",
          defaultValue: "medium - no lab test"
        },
        { key: "amendmentName", label: "Fast amendment", defaultValue: "Alfalfa meal" },
        {
          key: "amendmentDose",
          label: "Fast amendment dose",
          defaultValue: "0.5",
          keyboardType: "numeric"
        },
        {
          key: "amendmentUnit",
          label: "Fast amendment dose unit",
          defaultValue: "cups_per_cubic_foot"
        },
        {
          key: "amendmentAnalysis",
          label: "Fast amendment label N-P2O5-K2O",
          defaultValue: "3-1-2"
        },
        {
          key: "amendmentRelease",
          label: "Fast amendment release",
          defaultValue: "fast"
        },
        {
          key: "amendmentNameB",
          label: "Slow base amendment",
          defaultValue: "Fish bone meal"
        },
        {
          key: "amendmentDoseB",
          label: "Slow base dose",
          defaultValue: "0.5",
          keyboardType: "numeric"
        },
        {
          key: "amendmentUnitB",
          label: "Slow base dose unit",
          defaultValue: "cups_per_cubic_foot"
        },
        {
          key: "amendmentAnalysisB",
          label: "Slow base label N-P2O5-K2O",
          defaultValue: "3-16-0"
        },
        {
          key: "amendmentReleaseB",
          label: "Slow base release",
          defaultValue: "slow"
        },
        {
          key: "mineralSupport",
          label: "Mineral support",
          defaultValue: "gypsum, basalt, oyster shell"
        },
        {
          key: "biologySupport",
          label: "Biology / activation",
          defaultValue: "worm castings, microbial inoculant, moisture activation"
        },
        {
          key: "restCookDays",
          label: "Rest/cook days",
          defaultValue: "21",
          keyboardType: "numeric"
        },
        {
          key: "safetyNotes",
          label: "Assumptions and cautions",
          defaultValue:
            "Compost and castings are estimates unless lab-tested. Avoid hot mixes for seedlings.",
          multiline: true
        },
        {
          key: "waterProfileNotes",
          label: "Water profile and irrigation behavior (optional)",
          defaultValue: "",
          multiline: true
        },
        {
          key: "universalSoilScience",
          label: "Universal soil science",
          defaultValue: UNIVERSAL_SOIL_SCIENCE,
          multiline: true
        },
        {
          key: "soilRecipeReference",
          label: "Crop-specific soil specification",
          defaultValue: PENNY_SAVER_SOIL_RECIPE,
          multiline: true
        },
        {
          key: "scientificNotes",
          label: "Scientific notes",
          defaultValue: SCIENTIFIC_NOTES,
          multiline: true
        },
        {
          key: "nutrientPhilosophy",
          label: "Nutrient philosophy",
          defaultValue: NUTRIENT_PHILOSOPHY,
          multiline: true
        },
        {
          key: "soilHealthScoreModel",
          label: "Soil health score model",
          defaultValue: SOIL_HEALTH_SCORE_MODEL,
          multiline: true
        }
      ]}
      validateValues={(values) => {
        const quantity = n(values.totalVolume);
        if (quantity == null || quantity <= 0)
          return "Enter a total soil volume greater than zero.";
        const percents = [
          "basePercent",
          "compostPercent",
          "aerationPercent",
          "biocharPercent"
        ].map((key) => n(values[key]));
        if (percents.some((value) => value == null || value < 0 || value > 100))
          return "Enter each bulk percentage from 0 to 100, including 0 for unused biochar.";
        const total = percents.reduce<number>((sum, value) => sum + (value ?? 0), 0);
        if (Math.abs(total - 100) > 0.01)
          return `Base, compost, aeration and biochar must total 100%; entered ${total}%.`;
        for (const suffix of ["", "B"]) {
          const name = values[`amendmentName${suffix}`]?.trim();
          const dose = values[`amendmentDose${suffix}`]?.trim();
          if (!name && !dose) continue;
          if (!name || !dose || !(Number(dose) > 0) || !Number.isFinite(Number(dose)))
            return "Each amendment needs a name and a dose greater than zero. Clear both fields to omit a row.";
          if (!values[`amendmentUnit${suffix}`]?.trim())
            return `Enter a dose unit for ${name}, such as cups_per_cubic_foot or g_per_gallon.`;
        }
        if (n(values.restCookDays) == null || Number(values.restCookDays) < 0)
          return "Enter rest/cook days of zero or greater.";
        return null;
      }}
      buildDetails={(outputs) => <SoilMixResult outputs={outputs} />}
      buildPayload={(
        values,
        { growId, facilityId, commercialAccountId, plantContext }
      ) => ({
        growId: growId || undefined,
        facilityId: facilityId || undefined,
        commercialAccountId: commercialAccountId || undefined,
        ...plantContext.toolRunContext,
        mixName: values.mixName,
        goal: values.goal,
        targetNpk: values.targetNpk,
        targetReleaseCurve: values.targetReleaseCurve,
        totalVolume: n(values.totalVolume),
        volumeUnit: values.volumeUnit,
        baseMedia: values.baseMedia,
        basePercent: n(values.basePercent),
        compostPercent: n(values.compostPercent),
        aerationPercent: n(values.aerationPercent),
        biocharPercent: n(values.biocharPercent, 0),
        compostMedia: values.compostMedia,
        aerationMedia: values.aerationMedia,
        compostUncertainty: values.compostUncertainty,
        amendments: [
          amendment(
            values.amendmentName,
            values.amendmentDose,
            values.amendmentUnit,
            values.amendmentRelease,
            values.amendmentAnalysis
          ),
          amendment(
            values.amendmentNameB,
            values.amendmentDoseB,
            values.amendmentUnitB,
            values.amendmentReleaseB,
            values.amendmentAnalysisB
          )
        ].filter((row) => row.name.trim() || row.doseRate != null),
        mineralSupport: values.mineralSupport,
        biologySupport: values.biologySupport,
        restCookDays: n(values.restCookDays, 21),
        safetyNotes: values.safetyNotes,
        waterProfileNotes: values.waterProfileNotes || undefined,
        universalSoilScience: values.universalSoilScience,
        soilRecipeReference: values.soilRecipeReference,
        scientificNotes: values.scientificNotes,
        nutrientPhilosophy: values.nutrientPhilosophy,
        soilHealthScoreModel: values.soilHealthScoreModel,
        intendedUse: values.intendedUse,
        stage: values.stage
      })}
      buildMetrics={(outputs) => [
        {
          key: "gallons",
          label: "Total gallons",
          value:
            outputs.totalGallons == null
              ? "Not recorded"
              : Number(outputs.totalGallons.toPrecision(6)).toString()
        },
        {
          key: "ft3",
          label: "Total cubic feet",
          value:
            outputs.totalCubicFeet == null
              ? "Not recorded"
              : Number(outputs.totalCubicFeet.toPrecision(6)).toString()
        },
        {
          key: "bags",
          label: "Bag count",
          value: String(outputs.bagCountEstimate ?? "Bag size not entered")
        },
        {
          key: "fit",
          label: "Purpose fit",
          value: outputs.purposeFit || "Not assessed"
        },
        {
          key: "recipe",
          label: "Recipe type",
          value: outputs.recipe?.recipeType || "Volume recipe"
        },
        {
          key: "release",
          label: "Release profile",
          value:
            outputs.releaseCurve?.summary ||
            outputs.deliveryCurve?.explanation ||
            outputs.targetReleaseCurve ||
            "-"
        },
        {
          key: "ready",
          label: "Ready / cook time",
          value: outputs.readyDate || `${outputs.restCookDays ?? "-"} days`
        }
      ]}
      buildNotices={(outputs) => [
        ...(outputs.warnings || []).map((message: string, index: number) => ({
          key: `soil-warning-${index}`,
          severity: "medium" as const,
          message
        })),
        {
          key: "soil-estimate",
          severity: "info" as const,
          message:
            "Soil nutrient availability is an estimate until lab-tested; compost/castings add uncertainty."
        },
        ...(Array.isArray(outputs.stageTimingWarnings)
          ? outputs.stageTimingWarnings.map((message: string, index: number) => ({
              key: `stage-${index}`,
              severity: "medium" as const,
              message
            }))
          : []),
        ...(Array.isArray(outputs.sourceConfidenceWarnings)
          ? outputs.sourceConfidenceWarnings.map((message: string, index: number) => ({
              key: `source-${index}`,
              severity: "medium" as const,
              message
            }))
          : []),
        ...(Array.isArray(outputs.compatibilityWarnings)
          ? outputs.compatibilityWarnings.map((message: string, index: number) => ({
              key: `compat-${index}`,
              severity: "medium" as const,
              message
            }))
          : [])
      ]}
      defaultLogTitle={(outputs) => `${outputs.mixName || "Soil mix"} planned`}
      defaultTask={(outputs) => ({
        title: `Mix ${outputs.mixName || "soil"}`,
        description: Array.isArray(outputs.mixingInstructions)
          ? outputs.mixingInstructions.join(" ")
          : `Mix soil recipe, moisten, activate biology, and rest/cook for ${outputs.restCookDays ?? 21} days before use when appropriate.`,
        priority: "medium",
        dueDate: tomorrow(1),
        allDay: true,
        calendarType: "soil_recipe_timeline",
        sourceStage: "soil_mix",
        reminderPlan: {
          channels: ["in_app"],
          reminders: [{ offsetMinutes: -24 * 60 }]
        }
      })}
      assistantBrief={{
        title: "AI-guided, calculator-verified",
        description:
          "Ask AI to help shape the soil mix, collect missing label data, and explain fast/medium/slow release choices. The Soil Mix Builder remains the source of truth for recipe math, warnings, ToolRuns, tasks, and product conversion.",
        buttonLabel: "Ask AI to Build Soil Mix",
        accessibilityLabel: "Ask AI to build soil mix",
        briefTitle: "AI soil mix brief",
        buildBrief: ({ payload }) => buildSoilAssistantBrief(payload)
      }}
      buildActions={({ outputs, payload, toolRun, workspaceType: activeWorkspace }) => [
        {
          key: "create-recipe-timeline",
          label: "Create Recipe Timeline Tasks",
          variant: "secondary",
          pendingLabel: "Creating...",
          successMessage: "Created soil recipe timeline tasks.",
          disabled: !payload.growId,
          onPress: async () => {
            const result = await saveToolRunAndCreateTasks({
              workspaceType: activeWorkspace,
              growId: payload.growId,
              toolKey: "soil-builder",
              toolRunId: toolRun?.id || toolRun?._id,
              input: payload,
              output: outputs,
              tasks: soilTimelineTasks(outputs, payload)
            });
            if (!result.ok) throw new Error(result.error);
          }
        },
        {
          key: "create-production-batch",
          label: "Create Production Batch",
          variant: "secondary",
          pendingLabel: "Creating...",
          successMessage: "Created soil production batch.",
          onPress: async () => {
            await createSoilNutrientBatch({
              batchName: `${outputs.mixName || payload.mixName || "Soil mix"} batch`,
              name: `${outputs.mixName || payload.mixName || "Soil mix"} batch`,
              purpose: payload.intendedUse || payload.goal,
              formulaVersion: String(toolRun?.calculatorVersion || "1"),
              trialGrowId: payload.growId || undefined,
              facilityId: payload.facilityId || undefined,
              linkedToolRunId: toolRun?.id || toolRun?._id || undefined,
              batchVolume: outputs.totalVolume || payload.totalVolume,
              batchVolumeUnit: outputs.volumeUnit || payload.volumeUnit,
              releaseTimelineNotes:
                outputs.releaseCurve?.summary || payload.targetReleaseCurve,
              guaranteedAnalysisNotes: outputs.estimatedAmendmentRatio
                ? JSON.stringify(outputs.estimatedAmendmentRatio)
                : "Compost and finished-soil analysis require representative lab testing.",
              ingredientSummary: (payload.amendments || [])
                .map((item: any) => item.name)
                .filter(Boolean)
                .join(", "),
              mixingInstructions: (outputs.mixingInstructions || []).join(" "),
              notes: [
                payload.facilityId ? `Facility: ${payload.facilityId}` : "",
                `ToolRun: ${toolRun?.id || toolRun?._id || ""}`,
                payload.compostUncertainty
                  ? `Compost uncertainty: ${payload.compostUncertainty}`
                  : ""
              ]
                .filter(Boolean)
                .join("\n"),
              status: "planned"
            });
          }
        },
        {
          key: "convert-product-draft",
          label: "Convert to Product Draft",
          variant: "secondary",
          pendingLabel: "Creating...",
          successMessage: "Created commercial product draft.",
          onPress: async () => {
            await createProduct({
              name: outputs.mixName || payload.mixName || "Soil recipe product",
              category: "soil_mix",
              shortDescription:
                outputs.purposeFit ||
                payload.goal ||
                "Soil mix created from Soil Mix Builder.",
              fullDescription: Array.isArray(outputs.mixingInstructions)
                ? outputs.mixingInstructions.join("\n")
                : payload.safetyNotes ||
                  "Draft product created from a saved soil recipe.",
              status: "draft",
              linkedToolRunId: toolRun?.id || toolRun?._id || null,
              growInterests: ["living soil", "soil builder", "dry amendments"],
              specs: {
                sourceTool: "soil-builder",
                recipe: outputs.recipe || null,
                targetNpk: payload.targetNpk,
                estimatedNpk: outputs.estimatedNpk || outputs.guaranteedAnalysis || null,
                estimatedLabelAnalysis:
                  outputs.guaranteedAnalysis ||
                  outputs.guaranteedAnalysisEstimate ||
                  outputs.estimatedNpk ||
                  null,
                guaranteedAnalysisEstimate:
                  outputs.guaranteedAnalysis ||
                  outputs.guaranteedAnalysisEstimate ||
                  null,
                ingredients: payload.amendments,
                baseMix: {
                  baseMedia: payload.baseMedia,
                  basePercent: payload.basePercent,
                  compostPercent: payload.compostPercent,
                  aerationPercent: payload.aerationPercent,
                  biocharPercent: payload.biocharPercent
                },
                directions: Array.isArray(outputs.mixingInstructions)
                  ? outputs.mixingInstructions
                  : [
                      "Confirm base media, amendment labels, and guaranteed analysis before commercial use.",
                      "Mix evenly, moisten, label the mixed date, and complete rest/cook review before publishing or batching."
                    ],
                applicationRate: outputs.applicationRate || null,
                releaseCurve: outputs.releaseCurve || outputs.deliveryCurve || null,
                restCookDays: outputs.restCookDays ?? payload.restCookDays,
                readyDate: outputs.readyDate || null,
                compostUncertainty: payload.compostUncertainty,
                mineralSupport: payload.mineralSupport,
                biologySupport: payload.biologySupport,
                universalSoilScience: payload.universalSoilScience,
                soilRecipeReference: payload.soilRecipeReference,
                scientificNotes: payload.scientificNotes,
                nutrientPhilosophy: payload.nutrientPhilosophy,
                soilHealthScoreModel: payload.soilHealthScoreModel,
                warnings: [
                  payload.safetyNotes,
                  ...(Array.isArray(outputs.stageTimingWarnings)
                    ? outputs.stageTimingWarnings
                    : []),
                  ...(Array.isArray(outputs.sourceConfidenceWarnings)
                    ? outputs.sourceConfidenceWarnings
                    : []),
                  ...(Array.isArray(outputs.compatibilityWarnings)
                    ? outputs.compatibilityWarnings
                    : []),
                  "Draft product requires image, package size, price, Stripe, stock, label directions, documents, and batch/lot review before publishing."
                ].filter(Boolean)
              }
            });
          }
        }
      ]}
    />
  );
}
