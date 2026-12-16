import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getGeneticsRecord } from "@/api/geneticsCatalog";
import { useFocusEffect } from "expo-router/react-navigation";
import { Link, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";

import {
  archiveToolRun,
  createTaskFromToolRun,
  getToolRun,
  listToolRuns,
  permanentlyDeleteToolRun,
  saveToolRunToLog,
  updatePlantIdCorrection,
  updateToolRun,
  type ToolRun,
  type ToolRunWorkspaceScope
} from "@/api/toolRuns";
import {
  createFieldStudy,
  createFieldObservation,
  getFieldStudy,
  listFieldStudies,
  updateFieldObservation,
  updateFieldStudy,
  type FieldObservation,
  type FieldStudy
} from "@/api/fieldStudies";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import ToolResultSurface, {
  type ToolResultAction,
  type ToolResultMetric,
  type ToolResultNotice
} from "@/features/personal/tools/ToolResultSurface";
import SoilMixResult from "@/features/personal/tools/SoilMixResult";
import ResultQuestionCard from "@/features/personal/tools/ResultQuestionCard";
import { askPersonalAssistant } from "@/api/personalAssistant";
import { getEvidenceSourceMetadata, type EvidenceSourceMetadata } from "@/api/evidence";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { savedRunBackTarget } from "@/features/personal/tools/savedRunRoutes";
import {
  coordinatesFromToolRun,
  privateFieldObservationFromToolRun
} from "@/features/personal/tools/fieldObservationDraft";
import {
  bestStructuredPlantCandidateName,
  isCannabisPlantIdentification,
  plantIdentificationCandidates
} from "@/features/personal/tools/plantIdentificationCandidates";
import PlantIdentificationResultDetails from "@/features/personal/tools/PlantIdentificationResultDetails";
import EvidenceReviewPanel from "@/components/personal/EvidenceReviewPanel";
import PrivateLocationPicker from "@/components/fieldStudies/PrivateLocationPicker";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { inferEvidenceReview } from "@/features/personal/evidence/evidenceReview";
import {
  inspectedPhotoEstimateCounts,
  inspectedPhotoEstimateHeader,
  inspectedPhotoEstimatePercentages,
  inspectedPhotoEstimates,
  strongestInspectedAmberSignal
} from "@/features/personal/tools/harvestVisibleSample";
import {
  requestCurrentCoordinates,
  type PublicCoordinates
} from "@/utils/locationSearch";
import { useEntitlements } from "@/entitlements";
import { useOptionalAuth } from "@/auth/AuthContext";
import {
  forgetPendingHarvestResultDeletion,
  loadPendingHarvestResultDeletion,
  rememberPendingHarvestResultDeletion,
  type PendingHarvestResultDeletion
} from "@/features/personal/tools/harvestResultDeletionPersistence";
import {
  resolveToolWorkspaceType,
  toolWorkspaceIdentity
} from "@/features/personal/tools/toolWorkspaceScope";
import {
  isShareableSignedHarvestResult,
  savedHarvestAnalysis,
  shareSignedHarvestResult
} from "@/features/personal/tools/harvestPrivateSharing";

const DIRECT_NATURE_COLLECTION_TITLE = "My Nature Finds";
const DIRECT_NATURE_COLLECTION_DESCRIPTION =
  "Plant IDs deliberately shared from the direct Discovery Nature workflow.";

type SourceMetadataReviewCandidate = EvidenceSourceMetadata & {
  locationCapturedAt?: string | null;
  locationCapturedLocalDate?: string | null;
  locationCaptureDatePrecision?: "date" | "instant" | null;
};

function metadataCalendarDate(candidate: EvidenceSourceMetadata | null | undefined) {
  return String(
    candidate?.capturedLocalDate || candidate?.capturedAt?.slice(0, 10) || ""
  ).trim();
}

function isValidNatureObservationDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function directNatureCollection(studies: FieldStudy[]) {
  return (
    studies.find(
      (study) =>
        study.title === DIRECT_NATURE_COLLECTION_TITLE &&
        study.description === DIRECT_NATURE_COLLECTION_DESCRIPTION &&
        study.purpose === "biodiversity_survey"
    ) || null
  );
}

const TOOL_FILTERS = [
  { label: "All", value: "" },
  { label: "Plant ID", value: "species_crop_id" },
  { label: "IPM", value: "ipm_scout" },
  { label: "Harvest", value: "harvest_readiness" },
  { label: "Pheno", value: "pheno_hunt" },
  { label: "Steering", value: "crop_steering_project" },
  { label: "NPK", value: "npk_recipe" },
  { label: "Dry/Cure", value: "dry_cure_guard" }
];

function coerceParam(value?: string | string[]) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] || "";
  return "";
}

function idFor(run: ToolRun) {
  return String(run?._id || run?.id || "");
}

export function personalPlantIdRetryHref({
  toolRunId,
  growId,
  fieldStudyId
}: {
  toolRunId: string;
  growId?: string;
  fieldStudyId?: string;
}) {
  const query = [
    ["retryToolRunId", toolRunId],
    ["growId", growId || ""],
    ["fieldStudyId", fieldStudyId || ""]
  ]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `/home/personal/tools/species-crop-id?${query}`;
}

export function personalDiagnosisRetryHref({
  toolRunId,
  growId,
  plantId
}: {
  toolRunId: string;
  growId?: string;
  plantId?: string;
}) {
  const query = [
    ["retryToolRunId", toolRunId],
    ["growId", growId || ""],
    ["plantId", plantId || ""]
  ]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `/home/personal/diagnose?${query}`;
}

export function personalIpmRetryHref({
  toolRunId,
  growId,
  plantId
}: {
  toolRunId: string;
  growId?: string;
  plantId?: string;
}) {
  const query = [
    ["retryToolRunId", toolRunId],
    ["growId", growId || ""],
    ["plantId", plantId || ""]
  ]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `/home/personal/tools/ipm-scout?${query}`;
}

export function personalHarvestRetryHref({
  toolRunId,
  growId,
  plantId
}: {
  toolRunId: string;
  growId?: string;
  plantId?: string;
}) {
  const query = [
    ["retryToolRunId", toolRunId],
    ["growId", growId || ""],
    ["plantId", plantId || ""]
  ]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `/home/personal/tools/harvest-readiness?${query}`;
}

function formatDate(value?: string) {
  return value ? String(value).slice(0, 10) : "unsaved";
}

function labelize(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
}

function formatValue(value: unknown) {
  if (value == null || value === "") return "-";
  if (typeof value === "number")
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  if (typeof value === "object") return "{...}";
  return String(value);
}

function runOutputs(run: ToolRun | null): Record<string, any> {
  return (run?.outputs || run?.result || {}) as Record<string, any>;
}

function runInputs(run: ToolRun | null): Record<string, any> {
  return (run?.inputs || run?.input || run?.params || {}) as Record<string, any>;
}

function isSpeciesCropRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "species_crop_id" || type === "species_crop_identification";
}

function isDryCureRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "dry_cure_guard";
}

function isIpmRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "ipm_scout";
}

function isDiagnosisRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return type === "diagnosis" || type === "ai_diagnosis" || type === "plant_diagnosis";
}

function isHarvestRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "harvest_readiness";
}

function savedHarvestPhotoAnalysis(outputs: Record<string, any>) {
  return outputs.photoAnalysis && typeof outputs.photoAnalysis === "object"
    ? outputs.photoAnalysis
    : null;
}

function savedHarvestSampleEstimate(photo: Record<string, any> | null) {
  if (!photo?.visibleSampleEstimateUsable) return "Not available";
  const value = (key: string) => {
    const percent = Number(photo[key]);
    return Number.isFinite(percent) ? `${Math.round(percent * 100)}%` : "-";
  };
  const countedHeads = Number(photo.visibleSampleHeadCount);
  const tally =
    Number.isFinite(countedHeads) && countedHeads > 0
      ? ` · ${Math.trunc(countedHeads)} counted heads · ${photo.visibleSampleCountingConfidence || "low"} counting confidence`
      : "";
  const hasAmberRange =
    Number.isFinite(Number(photo.sampleAmberMin)) &&
    Number.isFinite(Number(photo.sampleAmberMax));
  const amber = hasAmberRange
    ? `Amber ${value("sampleAmberMin")} directly confirmed; up to ${value("sampleAmberMax")} possible total`
    : `Amber ${value("sampleAmber")}`;
  const warmLight = Number(photo.sampleAmberOrWarmLight);
  const warmLightNote =
    Number.isFinite(warmLight) && warmLight > 0
      ? ` · ${Math.round(warmLight * 100)}% amber or warm light`
      : "";
  return `Clear ${value("sampleClear")} · Cloudy ${value("sampleCloudy")} · ${amber}${warmLightNote} · Cloudy or glare ${value("sampleCloudyOrGlare")}${tally} · directly confirmed is a strict evidence floor, not a likely low estimate`;
}

function isCloneRootingRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "clone_rooting";
}

function SavedTissueCultureGenetics({ id, color }: { id: string; color: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    let active = true;
    getGeneticsRecord("cannabis", id).then(
      (record) => {
        if (active)
          setLabel(
            record.payload.kind === "genetics_catalog_entry"
              ? record.title
              : "Genetics record unavailable"
          );
      },
      () => {
        if (active) setLabel("Genetics record unavailable");
      }
    );
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <Text style={{ color }}>
      {label ? `Linked genetics: ${label}` : "Loading linked genetics…"}
    </Text>
  );
}

function isTissueCultureRun(run: ToolRun | null) {
  const type = String(run?.toolType || run?.toolName || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
  return type === "tissue_culture";
}

function unresolvedSavedCropName(value: unknown) {
  return /^(not confirmed|not identified|unidentified|unknown(?: crop)?|unsure|uncertain|n\/a|none)$/i.test(
    String(value || "").trim()
  );
}

function savedUserCorrection(outputs: Record<string, any>) {
  const correction =
    outputs.userCorrection && typeof outputs.userCorrection === "object"
      ? outputs.userCorrection
      : null;
  const commonName = String(correction?.commonName || "").trim();
  return commonName ? { ...correction, commonName } : null;
}

function savedCropCandidate(outputs: Record<string, any>) {
  const correction = savedUserCorrection(outputs);
  if (correction) return correction.commonName;
  const suppliedName = String(outputs.likelyCrop || "").trim();
  if (suppliedName && !unresolvedSavedCropName(suppliedName)) return suppliedName;
  const commonNames = Array.isArray(outputs.commonNames)
    ? outputs.commonNames
    : String(outputs.commonNames || "").split(/[,;\n]/);
  const commonName = commonNames
    .map((candidate: unknown) => String(candidate || "").trim())
    .find((candidate: string) => candidate && !unresolvedSavedCropName(candidate));
  return commonName || bestStructuredPlantCandidateName(outputs) || "-";
}

function savedCropCommonNames(outputs: Record<string, any>) {
  const correction = savedUserCorrection(outputs);
  if (correction) return [correction.commonName];
  const supplied = Array.isArray(outputs.commonNames)
    ? outputs.commonNames
    : String(outputs.commonNames || "").split(/[,;\n]/);
  return Array.from(
    new Set(
      supplied
        .map((candidate: unknown) => String(candidate || "").trim())
        .filter((candidate: string) => candidate && !unresolvedSavedCropName(candidate))
    )
  );
}

export function personalGrowFromSavedPlantIdHref(run: ToolRun | null) {
  if (!run || !isSpeciesCropRun(run)) return "";
  const outputs = runOutputs(run);
  const correction = savedUserCorrection(outputs);
  const cropCommonName = savedCropCandidate(outputs);
  if (
    !cropCommonName ||
    cropCommonName === "-" ||
    unresolvedSavedCropName(cropCommonName)
  ) {
    return "";
  }
  const scientificName = correction
    ? String(correction.scientificName || "").trim()
    : String(outputs.scientificName || "").trim();
  const commonNames = savedCropCommonNames(outputs);
  const cultivar = String(outputs.cultivarOrStrain || outputs.cultivar || "").trim();
  const cropProfileId = String(outputs.cropProfileSuggestion?.cropProfileId || "").trim();
  const sourceToolRunId = idFor(run);
  const query = new URLSearchParams();
  query.set("source", "ai");
  query.set("name", `${cropCommonName} grow`);
  query.set("cropCommonName", cropCommonName);
  if (scientificName) query.set("scientificName", scientificName);
  if (commonNames.length) query.set("commonNames", commonNames.join(","));
  if (cultivar) query.set("cultivar", cultivar);
  if (cropProfileId) query.set("cropProfileId", cropProfileId);
  if (sourceToolRunId) query.set("sourceToolRunId", sourceToolRunId);
  return `/home/personal/grows/new?${query.toString()}`;
}

function displayOutputsFor(run: ToolRun | null) {
  const outputs = runOutputs(run);
  if (!isSpeciesCropRun(run)) return outputs;
  const correction = savedUserCorrection(outputs);
  return {
    ...outputs,
    candidates: plantIdentificationCandidates(outputs),
    likelyCrop: savedCropCandidate(outputs),
    scientificName: correction
      ? correction.scientificName || null
      : outputs.scientificName,
    confidence: correction ? "user_corrected" : outputs.confidence,
    userConfirmationRequired: correction ? false : outputs.userConfirmationRequired
  };
}

function metricsFor(run: ToolRun | null): ToolResultMetric[] {
  const outputs = runOutputs(run);
  if (isSpeciesCropRun(run)) {
    const correction = savedUserCorrection(outputs);
    const imageAnalysis =
      outputs.imageAnalysis && typeof outputs.imageAnalysis === "object"
        ? outputs.imageAnalysis
        : {};
    const suppliedPhotoCount = Number(
      imageAnalysis.stillImagesAnalyzed ||
        imageAnalysis.photosAnalyzed ||
        imageAnalysis.photoCount ||
        0
    );
    const photoCount =
      Number.isFinite(suppliedPhotoCount) && suppliedPhotoCount > 0
        ? Math.floor(suppliedPhotoCount)
        : 0;
    return [
      { key: "crop", label: "Likely crop", value: savedCropCandidate(outputs) },
      {
        key: "scientific",
        label: "Scientific name",
        value: correction
          ? correction.scientificName || "-"
          : outputs.scientificName || "-"
      },
      {
        key: "confidence",
        label: "Confidence",
        value: correction ? "user corrected" : outputs.confidence || "-"
      },
      {
        key: "photos",
        label: "Still images inspected",
        value: imageAnalysis.performed
          ? photoCount > 0
            ? String(photoCount)
            : "Count unavailable"
          : "0"
      },
      ...(Number(imageAnalysis.videoFramesAnalyzed || 0) > 0
        ? [
            {
              key: "video-frames",
              label: "Video frames inspected",
              value: String(imageAnalysis.videoFramesAnalyzed)
            }
          ]
        : []),
      ...(Number(imageAnalysis.videosAttached || 0) > 0
        ? [
            {
              key: "source-video",
              label: "Source video",
              value:
                Number(imageAnalysis.videoFramesAnalyzed || 0) > 0
                  ? "Saved; extracted still frames analyzed"
                  : "Saved; no extracted frame analyzed"
            }
          ]
        : []),
      {
        key: "quality",
        label: "Image quality",
        value: imageAnalysis.performed
          ? imageAnalysis.quality || "not provided"
          : "not analyzed"
      },
      {
        key: "confirm",
        label: "Needs confirmation",
        value: correction ? "No" : outputs.userConfirmationRequired ? "Yes" : "No"
      }
    ];
  }
  if (isIpmRun(run)) {
    return [
      {
        key: "result-type",
        label: "Result type",
        value: String(
          outputs.differentialStatus || "legacy working hypothesis"
        ).replaceAll("_", " ")
      },
      {
        key: "issue",
        label: "Issue",
        value: formatValue(outputs.suspectedIssue)
      },
      {
        key: "organism",
        label: "Organism",
        value: formatValue(outputs.suspectedOrganism)
      },
      {
        key: "confidence",
        label: "Confidence",
        value: formatValue(outputs.confidence)
      },
      {
        key: "severity",
        label: "Severity / spread",
        value: formatValue(outputs.severity)
      },
      {
        key: "independent-evidence",
        label: "Independent evidence channels",
        value: formatValue(outputs.readiness?.completedEvidenceChannels)
      },
      {
        key: "media",
        label: "Photo pixels analyzed",
        value: outputs.mediaAnalysis?.performed
          ? `Yes - ${outputs.mediaAnalysis.photosAnalyzed || 0} photo(s)`
          : "No"
      }
    ];
  }
  if (isHarvestRun(run)) {
    const photo = savedHarvestPhotoAnalysis(outputs);
    const inspectedBreakdown = inspectedPhotoEstimates(photo?.imageFindings);
    const strongestAmberSignal = strongestInspectedAmberSignal(inspectedBreakdown);
    const range = outputs.harvestWindowReview?.range || outputs.estimatedWindow;
    const rangeLabel =
      range?.startDate && range?.endDate
        ? `${range.startDate} to ${range.endDate}`
        : range?.startDay != null && range?.endDay != null
          ? `Flower day ${range.startDay} to ${range.endDay}`
          : "Not available";
    return [
      {
        key: "readiness",
        label: "Readiness",
        value: formatValue(outputs.readinessStatus)
      },
      {
        key: "planning-range",
        label: "Planning range",
        value: rangeLabel
      },
      {
        key: "photo-review",
        label: "Photo review",
        value: photo?.performed
          ? `${photo.imagesAnalyzed || 0} image(s) inspected · ${photo.imageQuality || "quality not provided"}`
          : "Not performed for this saved run"
      },
      {
        key: "visible-sample",
        label: "Visible sampled heads",
        value: savedHarvestSampleEstimate(photo)
      },
      ...(strongestAmberSignal
        ? [
            {
              key: "strongest-sampled-amber",
              label: "Strongest sampled amber area",
              value: strongestAmberSignal
            }
          ]
        : []),
      {
        key: "amber-visibility",
        label: "Amber visibility",
        value: photo?.performed
          ? String(photo.amberVisibility || "not provided").replaceAll("_", " ")
          : "Not assessed"
      },
      {
        key: "provider",
        label: "Photo provider",
        value: photo?.performed
          ? `${photo.providerLabel || "Provider not labeled"} · ${photo.providerModel || "model not recorded"}`
          : "None"
      },
      {
        key: "credit",
        label: "Photo-review credit",
        value: photo?.performed
          ? `${photo.aiCreditsUsed ?? "-"} · ${photo.creditStatus || "status not recorded"}`
          : "No verified photo-review charge"
      }
    ];
  }
  if (isDryCureRun(run)) {
    const inputs = runInputs(run);
    const stageTiming =
      outputs.stageTiming && typeof outputs.stageTiming === "object"
        ? outputs.stageTiming
        : {};
    const mode = String(outputs.mode || inputs.mode || "").toLowerCase();
    return [
      {
        key: "assessment",
        label: "Assessment",
        value: outputs.assessmentStatus || "Not assessed"
      },
      {
        key: "mold",
        label: "Mold concern",
        value: outputs.moldRisk || "Not assessed"
      },
      {
        key: "overdry",
        label: "Overdry concern",
        value: outputs.overdryRisk || "Not assessed"
      },
      {
        key: "light",
        label: "Light protection",
        value: outputs.lightStatus || inputs.lightExposure || "Not recorded"
      },
      {
        key: "stage-day",
        label: "Day in stage",
        value: formatValue(outputs.daysInStage ?? inputs.daysInStage)
      },
      {
        key: "timing",
        label: "Stage timing",
        value:
          mode === "drying"
            ? "Plan 10-14 days; 24h is a recheck"
            : "Measurement-based; 24h is a recheck"
      },
      {
        key: "completion",
        label: "Completion basis",
        value:
          stageTiming.completionStatus === "not_determined_by_clock"
            ? "Measurements, not elapsed time"
            : formatValue(stageTiming.completionStatus)
      }
    ];
  }
  if (isCloneRootingRun(run)) {
    const counts =
      outputs.batchCounts && typeof outputs.batchCounts === "object"
        ? outputs.batchCounts
        : {};
    const performance =
      outputs.clonePerformanceSummary &&
      typeof outputs.clonePerformanceSummary === "object"
        ? outputs.clonePerformanceSummary
        : {};
    const observations =
      outputs.observations && typeof outputs.observations === "object"
        ? outputs.observations
        : {};
    return [
      {
        key: "assessment",
        label: "Evidence status",
        value: outputs.assessmentStatus || "Not assessed"
      },
      {
        key: "risk",
        label: "Batch concern",
        value: outputs.riskLevel || "Not assessed"
      },
      {
        key: "progress",
        label: "Visible progress",
        value: outputs.rootingProgress || "Not assessed"
      },
      {
        key: "rooted",
        label: "Visibly rooted",
        value:
          counts.rooted != null && counts.total != null
            ? `${counts.rooted}/${counts.total} (${performance.rootingPercent ?? 0}%)`
            : "Not assessed"
      },
      {
        key: "failed",
        label: "Failed / culled",
        value:
          counts.failed != null && counts.total != null
            ? `${counts.failed}/${counts.total} (${performance.failurePercent ?? 0}%)`
            : "Not assessed"
      },
      {
        key: "pending",
        label: "Still pending",
        value:
          counts.pending != null && counts.total != null
            ? `${counts.pending}/${counts.total}`
            : "Not assessed"
      },
      {
        key: "root-evidence",
        label: "Direct root evidence",
        value: observations.rootEvidence || "Not checked"
      }
    ];
  }
  if (isTissueCultureRun(run)) {
    const vesselStatus =
      outputs.vesselStatus && typeof outputs.vesselStatus === "object"
        ? outputs.vesselStatus
        : {};
    const releaseReview =
      outputs.releaseReview && typeof outputs.releaseReview === "object"
        ? outputs.releaseReview
        : {};
    return [
      {
        key: "assessment",
        label: "Evidence status",
        value: outputs.assessmentStatus || "Not assessed"
      },
      {
        key: "release",
        label: "Release review",
        value: releaseReview.status || "Not assessed"
      },
      {
        key: "lane-stage",
        label: "Lane / stage",
        value:
          [outputs.workflowLane, outputs.stage].filter(Boolean).join(" / ") ||
          "Not recorded"
      },
      {
        key: "contamination",
        label: "Contaminated vessels",
        value:
          vesselStatus.contaminated != null && vesselStatus.total != null
            ? `${vesselStatus.contaminated}/${vesselStatus.total} (${vesselStatus.contaminationPercent ?? 0}%)`
            : "Not assessed"
      },
      {
        key: "fungal-like",
        label: "Fungal-like appearance",
        value:
          vesselStatus.fungalLikeAppearance != null && vesselStatus.total != null
            ? `${vesselStatus.fungalLikeAppearance}/${vesselStatus.total} (${vesselStatus.fungalLikeAppearancePercent ?? 0}%)`
            : "Not assessed"
      },
      {
        key: "rooted",
        label: "Rooted vessels",
        value:
          vesselStatus.rooted != null && vesselStatus.total != null
            ? `${vesselStatus.rooted}/${vesselStatus.total} (${vesselStatus.rootedPercent ?? 0}%)`
            : "Not assessed"
      },
      {
        key: "missing",
        label: "Missing evidence items",
        value: Array.isArray(outputs.missingInformation)
          ? outputs.missingInformation.length
          : "Not assessed"
      },
      {
        key: "protocol-survival",
        label: "Protocol survival",
        value:
          outputs.protocolSurvivalRate == null
            ? "Not recorded"
            : `${outputs.protocolSurvivalRate}%`
      },
      {
        key: "acclimation-survival",
        label: "Acclimation survival",
        value:
          outputs.acclimationRate == null ? "Not recorded" : `${outputs.acclimationRate}%`
      }
    ];
  }
  const entries = Object.entries(outputs)
    .filter(([, value]) => value != null && typeof value !== "object")
    .slice(0, 6);
  return entries.length
    ? entries.map(([key, value]) => ({
        key,
        label: labelize(key),
        value: formatValue(value)
      }))
    : [{ key: "status", label: "Status", value: run?.status || "completed" }];
}

function noticesFor(run: ToolRun | null): ToolResultNotice[] {
  const outputs = runOutputs(run);
  const imageAnalysis =
    outputs.imageAnalysis && typeof outputs.imageAnalysis === "object"
      ? outputs.imageAnalysis
      : null;
  const provenance: ToolResultNotice[] = [];

  if (isSpeciesCropRun(run)) {
    const candidate = savedCropCandidate(outputs);
    const correction = savedUserCorrection(outputs);
    if (correction) {
      provenance.push({
        key: "crop-id-user-correction",
        severity: "info",
        message: `Identified by you: ${correction.commonName}. The original AI draft is preserved separately. Exact scientific species remains unverified. Additional evidence is optional; no new photos are required to keep your correction.`
      });
    }
    if (unresolvedSavedCropName(outputs.likelyCrop) && candidate !== "-") {
      provenance.push({
        key: "crop-id-working-candidate",
        severity: "info",
        message: `Working identification candidate: ${candidate}. Exact species remains unconfirmed; confirm the identity before applying crop-specific guidance.`
      });
    }
  }

  if (isIpmRun(run)) {
    const inputs = runInputs(run);
    const differentialStatus = String(outputs.differentialStatus || "");
    const oldWhiteMarkResult =
      !differentialStatus &&
      /white\s+(?:powder|patch|spot|mark|film|residue)|powdery/i.test(
        [inputs.leafDamage, inputs.evidence, outputs.supportingEvidence]
          .flat()
          .filter(Boolean)
          .join(" ")
      ) &&
      !/(wipe|transfer|macro|magnif|myceli|felt[- ]like)/i.test(
        [
          inputs.leafDamage,
          inputs.evidence,
          inputs.undersideInspection,
          inputs.magnification
        ]
          .filter(Boolean)
          .join(" ")
      );
    if (differentialStatus.startsWith("unresolved") || oldWhiteMarkResult) {
      provenance.push({
        key: "ipm-unresolved-differential",
        severity: "high",
        message: oldWhiteMarkResult
          ? `Legacy IPM result needs a new review: white marks alone do not separate powdery mildew from thrips or mite feeding, residue, mineral deposits, glare, or tissue damage. ${run?.secureFollowUpSupported ? "Use the evidence-bound question below or rerun" : "Rerun"} with a neutral-light macro and leaf-underside view.`
          : "Unresolved IPM differential: the evidence does not support one confirmed pest or disease headline. Compare the candidates and complete the distinguishing checks before choosing treatment."
      });
    }
    if (Array.isArray(outputs.rankedCandidates) && outputs.rankedCandidates.length) {
      provenance.push({
        key: "ipm-ranked-candidates",
        severity: "info",
        message: `Candidate comparison: ${outputs.rankedCandidates
          .slice(0, 3)
          .map(
            (candidate: any) =>
              `${candidate.suspectedOrganism || "unresolved candidate"} (${candidate.evidenceGateStatus || "pattern only"}; confidence ceiling ${candidate.confidenceCeiling || "not provided"})`
          )
          .join("; ")}.`
      });
    }
    if (Array.isArray(outputs.confidenceCeilings) && outputs.confidenceCeilings.length) {
      provenance.push({
        key: "ipm-confidence-ceilings",
        severity: "medium",
        message: `Why confidence cannot be higher: ${outputs.confidenceCeilings.join(" ")}`
      });
    }
    if (outputs.evidenceProvenance?.note) {
      provenance.push({
        key: "ipm-evidence-provenance",
        severity: "info",
        message: String(outputs.evidenceProvenance.note)
      });
    }
  }

  if (isHarvestRun(run)) {
    const photo = savedHarvestPhotoAnalysis(outputs);
    const inspectedBreakdown = inspectedPhotoEstimates(photo?.imageFindings);
    const strongestAmberSignal = strongestInspectedAmberSignal(inspectedBreakdown);
    const review =
      outputs.harvestWindowReview && typeof outputs.harvestWindowReview === "object"
        ? outputs.harvestWindowReview
        : {};
    (Array.isArray(review.reasonsWindowMayBeOpen)
      ? review.reasonsWindowMayBeOpen
      : []
    ).forEach((message: string, index: number) => {
      provenance.push({
        key: `harvest-window-open-${index}`,
        severity: "info",
        message: `Reason the window may be open: ${message}`
      });
    });
    (Array.isArray(review.reasonsToWait) ? review.reasonsToWait : []).forEach(
      (message: string, index: number) => {
        provenance.push({
          key: `harvest-window-wait-${index}`,
          severity: "medium",
          message: `Reason to wait: ${message}`
        });
      }
    );
    if (review.boundary) {
      provenance.push({
        key: "harvest-window-boundary",
        severity: "info",
        message: String(review.boundary)
      });
    }
    if (photo?.performed) {
      provenance.push({
        key: "harvest-photo-provenance",
        severity: "info",
        message: `${photo.providerLabel || "AI Harvest photo review"} inspected ${photo.imagesAnalyzed || 0} image(s) at ${photo.imageDetail || "unrecorded"} detail. The visible-sample estimate describes only intact heads visible in the inspected regions, not the whole plant.`
      });
      if (photo.visibleSampleEstimateUsable) {
        provenance.push({
          key: "harvest-visible-sample",
          severity: "info",
          message: `${savedHarvestSampleEstimate(photo)}. ${photo.sampleEstimateBasis || "Review the saved image findings for the exact sampled regions."}`
        });
      }
      inspectedBreakdown.forEach((estimate) => {
        provenance.push({
          key: `harvest-photo-area-${estimate.imageIndex}`,
          severity: "info",
          message: `${inspectedPhotoEstimateHeader(estimate)}. ${inspectedPhotoEstimatePercentages(estimate)}. ${inspectedPhotoEstimateCounts(estimate)}.`
        });
      });
      if (strongestAmberSignal) {
        provenance.push({
          key: "harvest-strongest-sampled-amber",
          severity: "medium",
          message: strongestAmberSignal
        });
      }
      if (photo.amberEvidenceBasis) {
        provenance.push({
          key: "harvest-amber-basis",
          severity: "medium",
          message: `Amber evidence: ${photo.amberEvidenceBasis}`
        });
      }
      if (photo.headDevelopmentBasis || photo.headDevelopmentObservation) {
        const observation = String(
          photo.headDevelopmentObservation || "uncertain"
        ).replaceAll("_", " ");
        const signals = Array.isArray(photo.headDevelopmentSignals)
          ? photo.headDevelopmentSignals
              .map((signal: unknown) => String(signal).replaceAll("_", " "))
              .join(", ")
          : "";
        provenance.push({
          key: "harvest-head-development",
          severity: "info",
          message: `Gland-head development: ${observation}${signals ? ` · ${signals}` : ""}${photo.headDevelopmentBasis ? ` · ${photo.headDevelopmentBasis}` : ""}. This supports the sampled-area review but does not prove potency, chemistry, a harvest date, or whole-plant maturity.`
        });
      }
      const limitations = Array.isArray(photo.limitations)
        ? photo.limitations.map(String).filter(Boolean)
        : [];
      limitations.slice(0, 4).forEach((message: string, index: number) => {
        provenance.push({
          key: `harvest-photo-limitation-${index}`,
          severity: "medium",
          message
        });
      });
    } else if (Array.isArray(runInputs(run).evidenceAssetIds)) {
      provenance.push({
        key: "harvest-photos-not-analyzed",
        severity: "high",
        message:
          "Photos were attached, but this saved run has no verified photo-analysis receipt. It does not claim that their pixels were inspected; reopen Harvest Readiness and run Analyze Photos / Frames before calculating."
      });
    }
  }

  if (isDryCureRun(run)) {
    const inputs = runInputs(run);
    const realisticNotes = String(outputs.realisticNotes || "").trim();
    if (realisticNotes) {
      provenance.push({
        key: "dry-cure-stage-timing",
        severity: "info",
        message: realisticNotes
      });
    }

    const lightExposure = String(
      outputs.lightExposure || inputs.lightExposure || ""
    ).trim();
    const lightStatus = String(outputs.lightStatus || "").trim();
    if (lightExposure || lightStatus) {
      provenance.push({
        key: "dry-cure-light-evidence",
        severity: lightStatus === "quality_concern" ? "medium" : "info",
        message: `Saved light condition: ${lightExposure || "not recorded"}. Light protection assessment: ${lightStatus || "not assessed"}.`
      });
    }
  }

  if (isCloneRootingRun(run)) {
    const bottlenecks = Array.isArray(outputs.likelyBottlenecks)
      ? outputs.likelyBottlenecks
      : [];
    bottlenecks.slice(0, 6).forEach((item: any, index: number) => {
      provenance.push({
        key: `clone-bottleneck-${item?.key || index}`,
        severity: ["high", "medium", "low"].includes(item?.severity)
          ? item.severity
          : "medium",
        message: [item?.issue || String(item), item?.evidence].filter(Boolean).join(" "),
        remediation: Array.isArray(item?.recommendations)
          ? item.recommendations.join(" ")
          : undefined
      });
    });
    provenance.push({
      key: "clone-hidden-root-limit",
      severity: "info",
      message:
        "Elapsed time and top growth do not prove hidden roots or automatic failure. This saved result keeps visible roots, callus, failed cuts, and pending cuts separate."
    });
    const missing = Array.isArray(outputs.missingInformation)
      ? outputs.missingInformation.filter(Boolean)
      : [];
    if (missing.length) {
      provenance.push({
        key: "clone-missing-evidence",
        severity: "medium",
        message: `Still needed for a complete measured review: ${missing.join(", ")}.`
      });
    }
    const media =
      outputs.mediaAnalysis && typeof outputs.mediaAnalysis === "object"
        ? outputs.mediaAnalysis
        : null;
    if (media?.requested) {
      provenance.push({
        key: "clone-photo-provenance",
        severity: media.performed ? "info" : "medium",
        message: media.performed
          ? `${media.providerLabel || "AI clone photo review"} inspected ${media.photosAnalyzed || 0} photo(s). Quality: ${media.quality || "not provided"}.`
          : "Clone photos were attached, but this saved result does not claim that their pixels were analyzed."
      });
    }
  }

  if (isTissueCultureRun(run)) {
    const failureModes = Array.isArray(outputs.diagnosisRecord?.likelyFailureModes)
      ? outputs.diagnosisRecord.likelyFailureModes
      : [];
    failureModes.forEach((item: any, index: number) => {
      provenance.push({
        key: `tc-failure-${item?.key || index}`,
        severity: item?.severity === "high" ? "high" : "medium",
        message: [item?.issue || String(item), item?.evidence].filter(Boolean).join(" "),
        remediation: Array.isArray(item?.nextChecks)
          ? item.nextChecks.join(" ")
          : undefined
      });
    });
    const releaseBlockers = Array.isArray(outputs.releaseReview?.blockers)
      ? outputs.releaseReview.blockers
      : [];
    releaseBlockers.forEach((message: string, index: number) => {
      provenance.push({
        key: `tc-release-blocker-${index}`,
        severity: "high",
        message: `Release blocker: ${message}.`
      });
    });
    const missing = Array.isArray(outputs.missingInformation)
      ? outputs.missingInformation.filter(Boolean)
      : [];
    if (missing.length) {
      provenance.push({
        key: "tc-missing-evidence",
        severity: "medium",
        message: `Still needed for a complete traceable review: ${missing.join(", ")}.`
      });
    }
    const media =
      outputs.mediaAnalysis && typeof outputs.mediaAnalysis === "object"
        ? outputs.mediaAnalysis
        : null;
    if (media?.requested) {
      provenance.push({
        key: "tc-photo-provenance",
        severity: media.performed ? "info" : "medium",
        message: media.performed
          ? `${media.providerLabel || "AI tissue culture photo review"} inspected ${media.photosAnalyzed || 0} photo(s). Quality: ${media.quality || "not provided"}.`
          : "Tissue-culture media was attached, but this saved result does not claim that photo pixels were analyzed."
      });
    }
    const limitations = [
      ...(Array.isArray(outputs.diagnosisRecord?.limitations)
        ? outputs.diagnosisRecord.limitations
        : []),
      ...(Array.isArray(media?.limitations) ? media.limitations : []),
      ...(Array.isArray(outputs.limitations) ? outputs.limitations : [])
    ]
      .map(String)
      .filter(Boolean)
      .filter((value, index, values) => values.indexOf(value) === index);
    limitations.slice(0, 5).forEach((message, index) => {
      provenance.push({
        key: `tc-limitation-${index}`,
        severity: "info",
        message
      });
    });
    if (Array.isArray(outputs.storageReminders)) {
      outputs.storageReminders.forEach((message: string, index: number) => {
        provenance.push({
          key: `tc-storage-${index}`,
          severity: "info",
          message
        });
      });
    }
  }

  if (isSpeciesCropRun(run) && imageAnalysis?.performed) {
    const suppliedPhotoCount = Number(
      imageAnalysis.stillImagesAnalyzed ||
        imageAnalysis.photosAnalyzed ||
        imageAnalysis.photoCount ||
        0
    );
    const photoCount =
      Number.isFinite(suppliedPhotoCount) && suppliedPhotoCount > 0
        ? Math.floor(suppliedPhotoCount)
        : 0;
    const provider =
      imageAnalysis.providerLabel || imageAnalysis.provider || "AI image review";
    const model = imageAnalysis.providerModel
      ? ` Model: ${imageAnalysis.providerModel}.`
      : "";
    const evidence = Array.isArray(imageAnalysis.evidenceUsed)
      ? imageAnalysis.evidenceUsed.map(String).filter(Boolean)
      : [];
    const videoFramesAnalyzed = Number(imageAnalysis.videoFramesAnalyzed || 0);
    const videosAttached = Number(imageAnalysis.videosAttached || 0);
    provenance.push({
      key: "crop-id-image-provenance",
      severity: "info",
      message: `${
        photoCount > 0
          ? `${provider} inspected ${photoCount} still image${
              photoCount === 1 ? "" : "s"
            }${
              videoFramesAnalyzed > 0
                ? `, including ${videoFramesAnalyzed} frame${videoFramesAnalyzed === 1 ? "" : "s"} extracted from video`
                : ""
            }.`
          : `${provider} recorded a completed image review, but the saved still-image count is unavailable.${
              videoFramesAnalyzed > 0
                ? ` ${videoFramesAnalyzed} extracted video frame${videoFramesAnalyzed === 1 ? " was" : "s were"} recorded as inspected.`
                : ""
            }`
      }${
        videosAttached > 0
          ? " The private source video was saved but was not analyzed directly."
          : ""
      } Image quality: ${imageAnalysis.quality || "not provided"}.${model}${
        evidence.length ? ` Evidence: ${evidence.join(", ")}.` : ""
      }`
    });

    const visibleTraits = String(
      outputs.identifyingVisualTraits || imageAnalysis.identifyingVisualTraits || ""
    ).trim();
    if (visibleTraits) {
      provenance.push({
        key: "crop-id-visible-traits",
        severity: "info",
        message: `Visible identification traits: ${visibleTraits}`
      });
    }

    const limitations = [
      ...(Array.isArray(outputs.limitations) ? outputs.limitations : []),
      ...(Array.isArray(imageAnalysis.limitations) ? imageAnalysis.limitations : [])
    ]
      .map(String)
      .filter(Boolean)
      .filter((value, index, values) => values.indexOf(value) === index);
    if (limitations.length) {
      provenance.push({
        key: "crop-id-limitations",
        severity: "medium",
        message: `Limitations: ${limitations.join(" ")}`
      });
    }
  } else if (isSpeciesCropRun(run) && imageAnalysis?.requested) {
    provenance.push({
      key: "crop-id-image-not-analyzed",
      severity: "medium",
      message:
        "Photos were attached to this run, but the saved result does not attest that their pixels were analyzed."
    });
  }

  const hasStructuredCloneBottlenecks =
    isCloneRootingRun(run) &&
    Array.isArray(outputs.likelyBottlenecks) &&
    outputs.likelyBottlenecks.length > 0;
  const hasStructuredTissueCultureNotices =
    isTissueCultureRun(run) &&
    (Boolean(outputs.diagnosisRecord?.likelyFailureModes?.length) ||
      Boolean(outputs.releaseReview?.blockers?.length));
  const warnings =
    hasStructuredCloneBottlenecks || hasStructuredTissueCultureNotices
      ? []
      : run?.warnings || [];

  return [
    ...provenance,
    ...warnings.map((message, index) => ({
      key: `warning-${index}`,
      severity: "medium" as const,
      message
    }))
  ];
}

function runTitle(run: ToolRun | null) {
  const type = run?.toolType || run?.toolName || "tool";
  return labelize(type);
}

function savedRunFollowUpQuestions(run: ToolRun | null) {
  if (isIpmRun(run)) {
    return [
      "Compare thrips, mites, and powdery mildew.",
      "What evidence contradicts this result?",
      "What close-up should I add to separate the leading possibilities?"
    ];
  }
  if (isSpeciesCropRun(run)) {
    const inputs = runInputs(run);
    const explicitCropContext = [
      inputs.userEnteredName,
      inputs.scientificName,
      inputs.cropCommonName,
      inputs.cropContext,
      inputs.selectedPlantContext?.cropCommonName,
      inputs.selectedPlantContext?.scientificName,
      run?.selectedPlantContext?.cropCommonName,
      run?.selectedPlantContext?.scientificName
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    const cannabisContext =
      isCannabisPlantIdentification(displayOutputsFor(run)) ||
      explicitCropContext.some((value) => /\b(?:cannabis|marijuana|hemp)\b/i.test(value));
    return [
      ...(cannabisContext
        ? [
            "Male, female, intersex, or unclear from this evidence?",
            "What node or preflower photo would confirm plant sex?"
          ]
        : []),
      "What visible traits support this identification?",
      "What photo should I add next to separate the leading candidates?"
    ];
  }
  return [];
}

function savedRunFollowUpAvailable(run: ToolRun | null) {
  if (!run?.immutableSnapshotStored || !run?.secureFollowUpSupported) return false;
  if (isSpeciesCropRun(run) && savedUserCorrection(runOutputs(run))) return false;
  return isIpmRun(run) || isSpeciesCropRun(run);
}

function savedRunEvidenceAssetIds(run: ToolRun | null) {
  const inputs = runInputs(run);
  const outputs = runOutputs(run);
  const imageAnalysis =
    outputs.imageAnalysis && typeof outputs.imageAnalysis === "object"
      ? outputs.imageAnalysis
      : {};
  return Array.from(
    new Set(
      [
        ...(Array.isArray(inputs.evidenceAssetIds) ? inputs.evidenceAssetIds : []),
        ...(Array.isArray(imageAnalysis.evidenceUsed) ? imageAnalysis.evidenceUsed : [])
      ]
        .map(String)
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );
}

export default function SavedToolRunsScreen({
  workspaceTypeOverride
}: {
  workspaceTypeOverride?: "personal" | "commercial" | "facility";
} = {}) {
  const { palette } = useAppTheme();
  const entitlements = useEntitlements();
  const auth = useOptionalAuth();
  const accountId = String(auth?.user?.id || auth?.user?._id || "").trim();
  const styles = useMemo(() => createSavedToolRunsStyles(palette), [palette]);
  const params = useLocalSearchParams<{
    growId?: string | string[];
    runId?: string | string[];
    toolType?: string | string[];
    toolRunId?: string | string[];
    sourceContext?: string | string[];
    sourceTaskId?: string | string[];
    fieldStudyId?: string | string[];
    facilityId?: string | string[];
    commercialAccountId?: string | string[];
    workspace?: string | string[];
    workspaceType?: string | string[];
  }>();
  const requestedGrowId = useMemo(() => coerceParam(params.growId), [params.growId]);
  const initialToolType = useMemo(() => coerceParam(params.toolType), [params.toolType]);
  const targetToolRunId = useMemo(
    () => coerceParam(params.toolRunId) || coerceParam(params.runId),
    [params.runId, params.toolRunId]
  );
  const sourceContext = useMemo(
    () => coerceParam(params.sourceContext),
    [params.sourceContext]
  );
  const sourceTaskId = useMemo(
    () => coerceParam(params.sourceTaskId),
    [params.sourceTaskId]
  );
  const requestedFieldStudyId = useMemo(
    () => coerceParam(params.fieldStudyId),
    [params.fieldStudyId]
  );
  const routeFacilityId = useMemo(
    () => coerceParam(params.facilityId),
    [params.facilityId]
  );
  const commercialAccountId = useMemo(
    () => coerceParam(params.commercialAccountId),
    [params.commercialAccountId]
  );
  const requestedWorkspaceType = useMemo(
    () =>
      (coerceParam(params.workspaceType) || coerceParam(params.workspace)).toLowerCase(),
    [params.workspace, params.workspaceType]
  );
  const workspaceType =
    workspaceTypeOverride ||
    resolveToolWorkspaceType({
      entitlementMode: entitlements.mode,
      requestedWorkspaceType,
      facilityId: routeFacilityId,
      commercialAccountId
    });
  const facilityId =
    workspaceType === "facility"
      ? entitlements.mode === "facility" && entitlements.facilityId
        ? String(entitlements.facilityId)
        : routeFacilityId
      : "";
  const growId =
    workspaceType === "personal" || workspaceTypeOverride === "commercial"
      ? requestedGrowId
      : "";
  const fieldStudyId = workspaceType === "personal" ? requestedFieldStudyId : "";
  const storageWorkspaceIdentityKey = toolWorkspaceIdentity({
    workspaceType,
    facilityId
  });
  const toolRunScope = useMemo<ToolRunWorkspaceScope>(
    () => ({
      workspaceType,
      ...(workspaceType === "facility" && facilityId ? { facilityId } : {})
    }),
    [facilityId, workspaceType]
  );
  const sourceBackTarget = useMemo(
    () =>
      savedRunBackTarget({
        growId,
        sourceContext: workspaceType === "facility" ? "" : sourceContext,
        sourceTaskId: workspaceType === "facility" ? "" : sourceTaskId,
        workspaceType: workspaceType === "commercial" ? "commercial" : "personal"
      }),
    [growId, sourceContext, sourceTaskId, workspaceType]
  );
  const backTarget =
    workspaceType === "facility"
      ? "/home/facility/ai-tools"
      : fieldStudyId
        ? `/home/personal/field-studies/${fieldStudyId}`
        : sourceBackTarget;
  const [toolType, setToolType] = useState(initialToolType);
  const contextValue = JSON.stringify([
    accountId,
    auth?.token,
    auth?.isAuthed,
    auth?.isHydrating,
    entitlements.mode,
    entitlements.facilityRole,
    storageWorkspaceIdentityKey,
    growId,
    fieldStudyId,
    commercialAccountId,
    sourceContext,
    sourceTaskId,
    targetToolRunId,
    initialToolType,
    toolType
  ]);
  const contextRef = useRef({ value: contextValue, generation: 0 });
  if (contextRef.current.value !== contextValue) {
    contextRef.current = {
      value: contextValue,
      generation: contextRef.current.generation + 1
    };
  }
  // Include an epoch so an old request cannot become current after A -> B -> A.
  const workspaceIdentityKey = `${contextRef.current.generation}:${contextValue}`;
  const canReadRuns = Boolean(
    auth?.isAuthed &&
    !auth.isHydrating &&
    accountId &&
    (workspaceType !== "facility" || facilityId)
  );
  const [runs, setRuns] = useState<ToolRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<ToolRun | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [correctionDraft, setCorrectionDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [loadedContextKey, setLoadedContextKey] = useState("");
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const snapshotVersionRef = useRef(0);
  const [actionBusy, setActionBusy] = useState(false);
  const mountedRef = useRef(true);
  const readRef = useRef<object | null>(null);
  const actionRef = useRef<object | null>(null);
  const readReadyRef = useRef(false);
  const [feedback, setFeedback] = useState("");
  const [fieldStudy, setFieldStudy] = useState<FieldStudy | null>(null);
  const [fieldObservations, setFieldObservations] = useState<FieldObservation[]>([]);
  const [fieldStudyLoading, setFieldStudyLoading] = useState(false);
  const [fieldStudyFeedback, setFieldStudyFeedback] = useState("");
  const [privateLocationFeedback, setPrivateLocationFeedback] = useState("");
  const [showManualLocation, setShowManualLocation] = useState(false);
  const [manualLocationDraft, setManualLocationDraft] =
    useState<PublicCoordinates | null>(null);
  const [fieldCoordinates, setFieldCoordinates] = useState<PublicCoordinates | null>(
    null
  );
  const [capturingFieldLocation, setCapturingFieldLocation] = useState(false);
  const [photoMetadataCandidate, setPhotoMetadataCandidate] =
    useState<SourceMetadataReviewCandidate | null>(null);
  const [checkingPhotoMetadata, setCheckingPhotoMetadata] = useState(false);
  const [natureDateDraft, setNatureDateDraft] = useState("");
  const [natureNotesDraft, setNatureNotesDraft] = useState("");
  const [natureObservationRecord, setNatureObservationRecord] = useState<{
    studyId: string;
    observation: FieldObservation;
  } | null>(null);
  const [natureStatusLoading, setNatureStatusLoading] = useState(false);
  const [naturePublishConfirmed, setNaturePublishConfirmed] = useState(false);
  const [cannabisNatureConfirmed, setCannabisNatureConfirmed] = useState(false);
  const [publishingNature, setPublishingNature] = useState(false);
  const [natureFeedback, setNatureFeedback] = useState("");
  const [savingFieldObservation, setSavingFieldObservation] = useState(false);
  const [showPermanentDelete, setShowPermanentDelete] = useState(false);
  const [permanentDeleteConfirmed, setPermanentDeleteConfirmed] = useState(false);
  const [deleteSourceVideo, setDeleteSourceVideo] = useState(false);
  const [deletingPermanently, setDeletingPermanently] = useState(false);
  const [pendingHarvestDeletion, setPendingHarvestDeletion] =
    useState<PendingHarvestResultDeletion | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pendingFocusRunIdRef = useRef("");
  const selectedRunIdRef = useRef("");
  const handledTargetRunIdRef = useRef("");
  const renderedWorkspaceIdentityRef = useRef(workspaceIdentityKey);
  const currentWorkspaceIdentityRef = useRef(workspaceIdentityKey);
  currentWorkspaceIdentityRef.current = workspaceIdentityKey;
  const hasCurrentSnapshot = loadedContextKey === workspaceIdentityKey;
  const listReady = canReadRuns && hasCurrentSnapshot && !loading && !listError;
  readReadyRef.current = listReady;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      currentWorkspaceIdentityRef.current = "";
      readRef.current = null;
      actionRef.current = null;
    };
  }, []);

  useEffect(() => setToolType(initialToolType), [initialToolType]);

  const runRecordAction = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      if (
        !mountedRef.current ||
        !readReadyRef.current ||
        snapshotVersionRef.current !== snapshotVersion ||
        readRef.current ||
        actionRef.current ||
        currentWorkspaceIdentityRef.current !== workspaceIdentityKey
      )
        throw new Error(
          "Wait for current saved runs and the active operation to finish."
        );
      const operation = {};
      actionRef.current = operation;
      setActionBusy(true);
      try {
        return await action();
      } finally {
        if (mountedRef.current && actionRef.current === operation) {
          actionRef.current = null;
          setActionBusy(false);
        }
      }
    },
    [snapshotVersion, workspaceIdentityKey]
  );

  function performRecordAction(action: () => Promise<unknown>) {
    void runRecordAction(action).catch(() => {
      if (
        mountedRef.current &&
        currentWorkspaceIdentityRef.current === workspaceIdentityKey
      ) {
        setFeedback(
          "This saved-run action could not be completed. Review the result and retry."
        );
      }
    });
  }

  async function submitSavedRunFollowUp(question: string) {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const sourceToolRunId = selectedRun ? idFor(selectedRun) : "";
    const workflow = isIpmRun(selectedRun)
      ? "ipm-result-follow-up"
      : isSpeciesCropRun(selectedRun)
        ? "plant-id-follow-up"
        : "";
    if (!sourceToolRunId || !workflow) {
      throw new Error("This saved result does not support an evidence-bound follow-up.");
    }
    const response = await askPersonalAssistant({
      message: question,
      sourceToolRunId,
      growId: String(selectedRun?.growId || "").trim() || undefined,
      plantId: String(selectedRun?.plantId || "").trim() || undefined,
      workspaceType,
      ...(workspaceType === "facility" && facilityId ? { facilityId } : {}),
      evidenceAssetIds: savedRunEvidenceAssetIds(selectedRun),
      context: {
        workflow,
        sourceToolRunId,
        sourceTool: isIpmRun(selectedRun) ? "ipm-scout" : "species-crop-id",
        workspaceType
      }
    });
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) {
      throw new Error(
        "The saved-run context changed. Reopen the current result before asking again."
      );
    }
    const answer = String(response?.reply || "").trim();
    if (!response?.success || !answer) {
      throw new Error("AI did not return a usable follow-up answer.");
    }
    const photosAnalyzed = Number(response.mediaAnalysis?.photosAnalyzed || 0);
    return {
      answer,
      providerLabel: response.providerLabel || response.provider,
      evidenceInspected:
        photosAnalyzed > 0
          ? true
          : response.mediaAnalysis?.requested === true
            ? false
            : undefined,
      limitations: response.limitations || []
    };
  }

  useEffect(() => {
    if (renderedWorkspaceIdentityRef.current === workspaceIdentityKey) return;
    renderedWorkspaceIdentityRef.current = workspaceIdentityKey;
    selectedRunIdRef.current = "";
    pendingFocusRunIdRef.current = "";
    handledTargetRunIdRef.current = "";
    readRef.current = null;
    actionRef.current = null;
    setActionBusy(false);
    setLoading(true);
    setListError("");
    setLoadedContextKey("");
    setRuns([]);
    setSelectedRun(null);
    setSummaryDraft("");
    setCorrectionDraft("");
    setFeedback("");
    setFieldStudy(null);
    setFieldObservations([]);
    setFieldStudyLoading(false);
    setFieldStudyFeedback("");
    setPrivateLocationFeedback("");
    setShowManualLocation(false);
    setManualLocationDraft(null);
    setFieldCoordinates(null);
    setCapturingFieldLocation(false);
    setPhotoMetadataCandidate(null);
    setCheckingPhotoMetadata(false);
    setNatureDateDraft("");
    setNatureNotesDraft("");
    setNatureObservationRecord(null);
    setNatureStatusLoading(false);
    setNaturePublishConfirmed(false);
    setCannabisNatureConfirmed(false);
    setPublishingNature(false);
    setNatureFeedback("");
    setSavingFieldObservation(false);
    setShowPermanentDelete(false);
    setPermanentDeleteConfirmed(false);
    setDeleteSourceVideo(false);
    setDeletingPermanently(false);
    setPendingHarvestDeletion(null);
  }, [workspaceIdentityKey]);

  useEffect(() => {
    let active = true;
    setPendingHarvestDeletion(null);
    if (!accountId || !storageWorkspaceIdentityKey || !canReadRuns) {
      return () => {
        active = false;
      };
    }
    void loadPendingHarvestResultDeletion({
      accountId,
      workspaceKey: storageWorkspaceIdentityKey
    }).then((pending) => {
      if (active && currentWorkspaceIdentityRef.current === workspaceIdentityKey) {
        setPendingHarvestDeletion(pending);
      }
    });
    return () => {
      active = false;
    };
  }, [accountId, canReadRuns, storageWorkspaceIdentityKey, workspaceIdentityKey]);

  const load = useCallback(
    async (afterWrite = false) => {
      const requestWorkspaceIdentity = workspaceIdentityKey;
      if (
        !mountedRef.current ||
        readRef.current ||
        (actionRef.current && !afterWrite) ||
        currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity
      )
        return;
      if (!canReadRuns) {
        setLoading(false);
        setListError(
          workspaceType === "facility" && !facilityId
            ? "Select a Facility before loading saved runs."
            : "Sign in and wait for your account to finish loading before viewing saved runs."
        );
        return;
      }
      const request = {};
      const requestSnapshotVersion = ++snapshotVersionRef.current;
      readRef.current = request;
      readReadyRef.current = false;
      setLoading(true);
      setListError("");
      try {
        const rows = await listToolRuns({
          growId: growId || undefined,
          toolType: toolType || undefined,
          ...(toolRunScope.workspaceType ? toolRunScope : {})
        });
        if (
          !mountedRef.current ||
          readRef.current !== request ||
          currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity
        )
          return;
        setRuns(rows);
        setLoadedContextKey(requestWorkspaceIdentity);
        setSnapshotVersion(requestSnapshotVersion);
        if (
          selectedRunIdRef.current &&
          !rows.some((run) => idFor(run) === selectedRunIdRef.current) &&
          selectedRunIdRef.current !== targetToolRunId
        ) {
          selectedRunIdRef.current = "";
          setSelectedRun(null);
          setSummaryDraft("");
          setCorrectionDraft("");
        }
      } catch {
        if (
          !mountedRef.current ||
          readRef.current !== request ||
          currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity
        )
          return;
        setListError(
          "Saved runs could not be loaded. Retry to verify the current records."
        );
      } finally {
        if (
          mountedRef.current &&
          readRef.current === request &&
          currentWorkspaceIdentityRef.current === requestWorkspaceIdentity
        ) {
          readRef.current = null;
          setLoading(false);
        }
      }
    },
    [
      canReadRuns,
      facilityId,
      growId,
      targetToolRunId,
      toolRunScope,
      toolType,
      workspaceIdentityKey,
      workspaceType
    ]
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  useEffect(() => {
    let active = true;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    if (!canReadRuns || workspaceType !== "personal" || !fieldStudyId) {
      setFieldStudy(null);
      setFieldObservations([]);
      setFieldStudyFeedback("");
      return () => {
        active = false;
      };
    }

    setFieldStudyLoading(true);
    setFieldStudy(null);
    setFieldObservations([]);
    setFieldStudyFeedback("");
    void getFieldStudy(fieldStudyId)
      .then((response) => {
        if (!active || currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity)
          return;
        setFieldStudy(response.study);
        setFieldObservations(response.observations);
      })
      .catch((fieldStudyError: any) => {
        if (!active || currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity)
          return;
        setFieldStudy(null);
        setFieldObservations([]);
        setFieldStudyFeedback(
          fieldStudyError?.message || "This Field Study could not be loaded."
        );
      })
      .finally(() => {
        if (active && currentWorkspaceIdentityRef.current === requestWorkspaceIdentity)
          setFieldStudyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canReadRuns, fieldStudyId, workspaceIdentityKey, workspaceType]);

  useEffect(() => {
    selectedRunIdRef.current = selectedRun ? idFor(selectedRun) : "";
    setFieldCoordinates(selectedRun ? coordinatesFromToolRun(selectedRun) : null);
    setShowManualLocation(false);
    setManualLocationDraft(null);
    setPhotoMetadataCandidate(null);
    setNatureDateDraft(
      selectedRun
        ? String(runInputs(selectedRun).observationContext?.observationDate || "")
        : ""
    );
    setNatureNotesDraft("");
    setNaturePublishConfirmed(false);
    setCannabisNatureConfirmed(false);
    setNatureFeedback("");
  }, [selectedRun]);

  useEffect(() => {
    let active = true;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const sourceToolRunId = selectedRun ? idFor(selectedRun) : "";
    setNatureObservationRecord(null);
    if (
      workspaceType !== "personal" ||
      !selectedRun ||
      !sourceToolRunId ||
      !isSpeciesCropRun(selectedRun)
    ) {
      setNatureStatusLoading(false);
      return () => {
        active = false;
      };
    }
    setNatureStatusLoading(true);
    void (async () => {
      try {
        const collection = directNatureCollection(await listFieldStudies());
        if (!active || currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity)
          return;
        const collectionId = String(collection?.id || collection?._id || "");
        if (!collectionId) return;
        const fullCollection = await getFieldStudy(collectionId);
        const observation = fullCollection.observations.find(
          (item) => String(item.sourceToolRunId || "") === sourceToolRunId
        );
        if (
          !active ||
          currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity ||
          !observation
        )
          return;
        setNatureObservationRecord({ studyId: collectionId, observation });
        const publicNotes = String(observation.publication?.publicNotes || "").trim();
        if (publicNotes) setNatureNotesDraft(publicNotes);
        if (observation.observationDate) {
          setNatureDateDraft(String(observation.observationDate).slice(0, 10));
        }
      } catch (statusError: any) {
        if (active && currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
          setNatureFeedback(
            statusError?.message || "Nature publication status could not be loaded."
          );
        }
      } finally {
        if (active && currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
          setNatureStatusLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedRun, workspaceIdentityKey, workspaceType]);

  const selectRun = useCallback(
    async (run: ToolRun) => {
      return runRecordAction(async () => {
        const requestWorkspaceIdentity = workspaceIdentityKey;
        const id = idFor(run);
        if (!id) return;
        selectedRunIdRef.current = id;
        pendingFocusRunIdRef.current = id;
        setFeedback("");
        setShowPermanentDelete(false);
        setPermanentDeleteConfirmed(false);
        setDeleteSourceVideo(false);
        setPrivateLocationFeedback("");
        const full = toolRunScope.workspaceType
          ? await getToolRun(id, toolRunScope)
          : await getToolRun(id);
        if (
          currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity ||
          selectedRunIdRef.current !== id
        )
          return;
        const nextRun = full || run;
        setSelectedRun(nextRun);
        setSummaryDraft(nextRun.summary || "");
        const nextOutputs = runOutputs(nextRun);
        const correction = savedUserCorrection(nextOutputs);
        setCorrectionDraft(
          isSpeciesCropRun(nextRun)
            ? correction?.commonName || savedCropCandidate(nextOutputs)
            : ""
        );
        if (!full) setFeedback("Unable to reload this run; showing cached list data.");
      }).catch(() => {
        if (
          mountedRef.current &&
          currentWorkspaceIdentityRef.current === workspaceIdentityKey
        ) {
          setFeedback("This saved run could not be opened. Refresh the list and retry.");
        }
      });
    },
    [runRecordAction, toolRunScope, workspaceIdentityKey]
  );

  useEffect(() => {
    if (!targetToolRunId) {
      handledTargetRunIdRef.current = "";
      return;
    }
    if (!listReady || handledTargetRunIdRef.current === targetToolRunId) return;
    handledTargetRunIdRef.current = targetToolRunId;
    if (selectedRun && idFor(selectedRun) === targetToolRunId) return;
    const matchingRun = runs.find((run) => idFor(run) === targetToolRunId);
    if (matchingRun) {
      void selectRun(matchingRun);
      return;
    }
    void runRecordAction(async () => {
      const requestWorkspaceIdentity = workspaceIdentityKey;
      selectedRunIdRef.current = targetToolRunId;
      pendingFocusRunIdRef.current = targetToolRunId;
      setFeedback("");
      setShowPermanentDelete(false);
      setPermanentDeleteConfirmed(false);
      setDeleteSourceVideo(false);
      const full = toolRunScope.workspaceType
        ? await getToolRun(targetToolRunId, toolRunScope)
        : await getToolRun(targetToolRunId);
      if (
        currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity ||
        selectedRunIdRef.current !== targetToolRunId
      )
        return;
      if (!full) {
        setFeedback("Unable to find the requested saved run.");
        return;
      }
      setSelectedRun(full);
      setSummaryDraft(full.summary || "");
      const fullOutputs = runOutputs(full);
      const correction = savedUserCorrection(fullOutputs);
      setCorrectionDraft(
        isSpeciesCropRun(full)
          ? correction?.commonName || savedCropCandidate(fullOutputs)
          : ""
      );
    }).catch(() => {
      if (
        mountedRef.current &&
        currentWorkspaceIdentityRef.current === workspaceIdentityKey
      ) {
        setFeedback("The requested saved run could not be opened. Refresh and retry.");
      }
    });
  }, [
    listReady,
    runRecordAction,
    runs,
    selectedRun,
    selectRun,
    targetToolRunId,
    toolRunScope,
    workspaceIdentityKey
  ]);

  async function saveSummary() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id) return;
    const updated = toolRunScope.workspaceType
      ? await updateToolRun(id, { summary: summaryDraft }, toolRunScope)
      : await updateToolRun(id, { summary: summaryDraft });
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
    if (!updated) {
      setFeedback("Unable to update this saved run.");
      return;
    }
    setSelectedRun(updated);
    setSummaryDraft(updated.summary || "");
    await load(true);
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
    setFeedback("Saved run updated.");
  }

  async function saveIdentificationCorrection() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    const commonName = correctionDraft.trim();
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun)) return;
    if (!commonName || commonName === "-") {
      setFeedback("Enter the corrected common plant name first.");
      return;
    }

    const correction = {
      userCorrection: {
        commonName,
        scientificName: null,
        note: "User corrected the common identity; exact scientific species remains unverified."
      }
    };
    const updated = toolRunScope.workspaceType
      ? await updatePlantIdCorrection(id, correction, toolRunScope)
      : await updatePlantIdCorrection(id, correction);
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
    if (!updated) {
      setFeedback("Unable to save this identification correction.");
      return;
    }
    setSelectedRun(updated);
    setSummaryDraft(updated.summary || "");
    setCorrectionDraft(commonName);
    await load(true);
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
    setFeedback(
      "Identification correction saved. Add the requested photos for a new AI review."
    );
  }

  async function archiveSelectedRun() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id) return;
    const ok = toolRunScope.workspaceType
      ? await archiveToolRun(id, toolRunScope)
      : await archiveToolRun(id);
    if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
    if (!ok) {
      setFeedback("Unable to archive this saved run.");
      return;
    }
    setSelectedRun(null);
    selectedRunIdRef.current = "";
    setSummaryDraft("");
    setFeedback("Saved run archived.");
    await load(true);
  }

  async function runPermanentHarvestDeletion(pending: PendingHarvestResultDeletion) {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    setDeletingPermanently(true);
    setFeedback("");
    try {
      const receipt = await permanentlyDeleteToolRun(
        pending.toolRunId,
        {
          confirmPermanentDelete: true,
          deleteSourceVideo: pending.deleteSourceVideo
        },
        toolRunScope
      );
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setRuns((current) => current.filter((run) => idFor(run) !== pending.toolRunId));
      if (selectedRunIdRef.current === pending.toolRunId) {
        selectedRunIdRef.current = "";
        setSelectedRun(null);
        setSummaryDraft("");
      }
      setShowPermanentDelete(false);
      setPermanentDeleteConfirmed(false);
      if (receipt.cleanupPending) {
        setPendingHarvestDeletion(pending);
        setFeedback(
          `Harvest result permanently deleted. Protected-media cleanup is still pending. Retry the same saved cleanup receipt; the source video choice remains ${pending.deleteSourceVideo ? "delete" : "keep"}.`
        );
      } else {
        const localReceiptCleared = await forgetPendingHarvestResultDeletion(pending)
          .then(() => true)
          .catch(() => false);
        if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
        if (!localReceiptCleared) {
          setPendingHarvestDeletion(pending);
          setFeedback(
            "Protected-media cleanup completed, but this device could not clear its local retry receipt. Retry the exact cleanup once connectivity or device storage is available; the server will return the same completed receipt without repeating logical deletion."
          );
          return;
        }
        setPendingHarvestDeletion(null);
        setFeedback(
          `Harvest result and its private analysis artifacts were permanently deleted. ${receipt.deletedFrameCount} retained frame${receipt.deletedFrameCount === 1 ? " was" : "s were"} removed; the private source video was ${receipt.sourceVideoDeleted ? "deleted" : "kept"}.`
        );
      }
    } catch (deleteError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setPendingHarvestDeletion(pending);
      setFeedback(
        deleteError?.message
          ? `Permanent deletion status could not be confirmed: ${deleteError.message} Retry this exact saved request; do not change the source-video choice.`
          : "Permanent deletion status could not be confirmed. Retry this exact saved request; do not change the source-video choice."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setDeletingPermanently(false);
      }
    }
  }

  async function permanentlyDeleteSelectedHarvest() {
    const id = selectedRun ? idFor(selectedRun) : "";
    if (
      !id ||
      !selectedRun ||
      !isHarvestRun(selectedRun) ||
      !permanentDeleteConfirmed ||
      !accountId
    )
      return;
    try {
      const pending = await rememberPendingHarvestResultDeletion({
        accountId,
        workspaceKey: storageWorkspaceIdentityKey,
        toolRunId: id,
        deleteSourceVideo
      });
      if (
        currentWorkspaceIdentityRef.current !== workspaceIdentityKey ||
        selectedRunIdRef.current !== id
      )
        return;
      setPendingHarvestDeletion(pending);
      await runPermanentHarvestDeletion(pending);
    } catch (deleteError: any) {
      if (currentWorkspaceIdentityRef.current !== workspaceIdentityKey) return;
      setFeedback(
        deleteError?.message ||
          "The permanent-deletion retry receipt could not be saved, so nothing was deleted."
      );
    }
  }

  async function capturePrivateFieldLocation() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun)) return;
    setCapturingFieldLocation(true);
    setPrivateLocationFeedback("");
    try {
      const coordinates = await requestCurrentCoordinates();
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      const nextInputs = {
        ...runInputs(selectedRun),
        capturedLocation: {
          ...coordinates,
          privacy: "private",
          userAuthorized: true,
          capturedAt: new Date().toISOString()
        }
      };
      const locationPatch = {
        inputs: nextInputs,
        input: nextInputs,
        params: nextInputs
      };
      const updated = toolRunScope.workspaceType
        ? await updateToolRun(id, locationPatch, toolRunScope)
        : await updateToolRun(id, locationPatch);
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      if (!updated) {
        setPrivateLocationFeedback(
          "Location was not saved, so it will not be attached to this Plant ID."
        );
        return;
      }
      setRuns((current) => current.map((run) => (idFor(run) === id ? updated : run)));
      if (selectedRunIdRef.current !== id) return;
      setSelectedRun(updated);
      setFieldCoordinates(coordinates);
      setPrivateLocationFeedback(
        "Current location saved privately to this Plant ID only. Field Studies and Nature were not changed."
      );
    } catch (locationError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setPrivateLocationFeedback(
        locationError?.message || "Current location could not be captured."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setCapturingFieldLocation(false);
      }
    }
  }

  async function saveManualPrivateFieldLocation() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun) || !manualLocationDraft)
      return;
    setCapturingFieldLocation(true);
    setPrivateLocationFeedback("");
    try {
      const nextInputs = {
        ...runInputs(selectedRun),
        capturedLocation: {
          ...manualLocationDraft,
          privacy: "private",
          userAuthorized: true,
          source: "manual_map",
          capturedAt: new Date().toISOString()
        }
      };
      const locationPatch = { inputs: nextInputs, input: nextInputs, params: nextInputs };
      const updated = toolRunScope.workspaceType
        ? await updateToolRun(id, locationPatch, toolRunScope)
        : await updateToolRun(id, locationPatch);
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      if (!updated) {
        setPrivateLocationFeedback(
          "The map pin was not saved, so this Plant ID was not changed."
        );
        return;
      }
      setRuns((current) => current.map((run) => (idFor(run) === id ? updated : run)));
      if (selectedRunIdRef.current !== id) return;
      setSelectedRun(updated);
      setFieldCoordinates(manualLocationDraft);
      setManualLocationDraft(null);
      setShowManualLocation(false);
      setPrivateLocationFeedback(
        "Map pin saved privately to this Plant ID only. Nothing was published to Nature."
      );
    } catch (locationError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setPrivateLocationFeedback(
        locationError?.message || "The private map pin could not be saved."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setCapturingFieldLocation(false);
      }
    }
  }

  async function checkSavedPhotoLocation() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun)) return;
    const evidenceIds = savedRunEvidenceAssetIds(selectedRun);
    if (!evidenceIds.length) {
      setPrivateLocationFeedback(
        "This saved Plant ID has no retained photos or source video to check."
      );
      return;
    }
    setCheckingPhotoMetadata(true);
    setPhotoMetadataCandidate(null);
    setPrivateLocationFeedback("");
    try {
      const results = await Promise.allSettled(
        evidenceIds.map((evidenceId) =>
          getEvidenceSourceMetadata(evidenceId, {
            workspaceType,
            ...(workspaceType === "facility" && facilityId ? { facilityId } : {})
          })
        )
      );
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      const failedCount = results.filter((result) => result.status === "rejected").length;
      const candidates = results
        .filter(
          (result): result is PromiseFulfilledResult<EvidenceSourceMetadata> =>
            result.status === "fulfilled" &&
            (result.value.hasLocation || result.value.hasCaptureDate)
        )
        .map((result) => result.value);
      if (!candidates.length) {
        setPrivateLocationFeedback(
          failedCount
            ? `The original media metadata could not be read from ${failedCount} saved item${failedCount === 1 ? "" : "s"}. Try again; nothing was saved or published.`
            : "The original photos and source video were checked, but no GPS or capture date was retained. Use the device location or place the observation on the map instead."
        );
        return;
      }
      const locationCandidates = candidates.filter(
        (candidate) =>
          candidate.hasLocation &&
          candidate.latitude != null &&
          candidate.longitude != null
      );
      const first = locationCandidates[0] || candidates[0];
      const conflictingLocation = locationCandidates.some(
        (candidate) =>
          Math.abs(Number(candidate.latitude) - Number(first.latitude)) > 0.002 ||
          Math.abs(Number(candidate.longitude) - Number(first.longitude)) > 0.002
      );
      if (conflictingLocation) {
        setPrivateLocationFeedback(
          "The original photos or video contain more than one location. Nothing was selected; review the trip before attaching a pin."
        );
        return;
      }
      const dateCandidate = candidates
        .filter((candidate) => Boolean(metadataCalendarDate(candidate)))
        .sort((left, right) =>
          metadataCalendarDate(left).localeCompare(metadataCalendarDate(right))
        )[0];
      const earliestCaptureDate = metadataCalendarDate(dateCandidate);
      setPhotoMetadataCandidate({
        ...first,
        capturedAt: dateCandidate?.capturedAt || null,
        capturedLocalDate: earliestCaptureDate || null,
        captureDatePrecision:
          dateCandidate?.captureDatePrecision ||
          (dateCandidate?.capturedAt ? "instant" : earliestCaptureDate ? "date" : null),
        hasCaptureDate: Boolean(earliestCaptureDate),
        locationCapturedAt: first.capturedAt,
        locationCapturedLocalDate: first.capturedLocalDate,
        locationCaptureDatePrecision: first.captureDatePrecision
      });
      setPrivateLocationFeedback(
        `${first.hasLocation ? "Source-media location" : "Source-media capture date"} found privately${earliestCaptureDate ? ` · captured ${earliestCaptureDate}` : ""}. Review it before applying; nothing has been saved or published.${failedCount ? ` ${failedCount} other saved item${failedCount === 1 ? " was" : "s were"} unavailable.` : ""}`
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setCheckingPhotoMetadata(false);
      }
    }
  }

  async function applySavedPhotoLocation() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (
      !id ||
      !selectedRun ||
      !photoMetadataCandidate ||
      (!photoMetadataCandidate.hasCaptureDate &&
        (!photoMetadataCandidate.hasLocation ||
          photoMetadataCandidate.latitude == null ||
          photoMetadataCandidate.longitude == null))
    )
      return;
    setCapturingFieldLocation(true);
    setPrivateLocationFeedback("");
    try {
      const inputs = runInputs(selectedRun);
      const sourceCalendarDate = metadataCalendarDate(photoMetadataCandidate);
      const observationContext = {
        ...(inputs.observationContext || {}),
        ...(sourceCalendarDate ? { observationDate: sourceCalendarDate } : {})
      };
      const nextInputs = {
        ...inputs,
        observationContext,
        ...(photoMetadataCandidate.hasLocation &&
        photoMetadataCandidate.latitude != null &&
        photoMetadataCandidate.longitude != null
          ? {
              capturedLocation: {
                latitude: photoMetadataCandidate.latitude,
                longitude: photoMetadataCandidate.longitude,
                accuracyMeters: null,
                privacy: "private",
                userAuthorized: true,
                source:
                  photoMetadataCandidate.sourceAssetType === "video"
                    ? "video_metadata"
                    : "photo_metadata",
                sourceEvidenceAssetId: photoMetadataCandidate.sourceEvidenceAssetId,
                sourceCapturedAt: photoMetadataCandidate.locationCapturedAt,
                sourceCapturedLocalDate: photoMetadataCandidate.locationCapturedLocalDate,
                sourceCaptureDatePrecision:
                  photoMetadataCandidate.locationCaptureDatePrecision,
                capturedAt: new Date().toISOString()
              }
            }
          : {})
      };
      const locationPatch = { inputs: nextInputs, input: nextInputs, params: nextInputs };
      const updated = toolRunScope.workspaceType
        ? await updateToolRun(id, locationPatch, toolRunScope)
        : await updateToolRun(id, locationPatch);
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      if (!updated) throw new Error("The photo location was not saved.");
      setRuns((current) => current.map((run) => (idFor(run) === id ? updated : run)));
      if (selectedRunIdRef.current !== id) return;
      setSelectedRun(updated);
      if (
        photoMetadataCandidate.hasLocation &&
        photoMetadataCandidate.latitude != null &&
        photoMetadataCandidate.longitude != null
      ) {
        setFieldCoordinates({
          latitude: photoMetadataCandidate.latitude,
          longitude: photoMetadataCandidate.longitude
        });
      }
      setPhotoMetadataCandidate(null);
      if (sourceCalendarDate) {
        setNatureDateDraft(sourceCalendarDate);
      }
      setPrivateLocationFeedback(
        photoMetadataCandidate.hasLocation
          ? photoMetadataCandidate.hasCaptureDate
            ? "Source-media location and capture date saved privately to this Plant ID. Nothing was published to Nature."
            : "Source-media location saved privately to this Plant ID. Nothing was published to Nature."
          : "Source-media capture date saved privately to this Plant ID. No location was added, and nothing was published to Nature."
      );
    } catch (locationError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setPrivateLocationFeedback(
        locationError?.message || "The photo location could not be saved."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setCapturingFieldLocation(false);
      }
    }
  }

  async function publishSavedRunToNature() {
    if (workspaceType !== "personal") return;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun)) return;
    if (!fieldCoordinates) {
      setNatureFeedback("Add or recover the private plant location before publishing.");
      return;
    }
    if (!isValidNatureObservationDate(natureDateDraft)) {
      setNatureFeedback("Choose a valid observation date before publishing.");
      return;
    }
    if (!natureNotesDraft.trim()) {
      setNatureFeedback(
        "Enter a public description of what you observed before publishing."
      );
      return;
    }
    if (!naturePublishConfirmed) {
      setNatureFeedback("Confirm the approximate public pin before publishing.");
      return;
    }
    const outputs = displayOutputsFor(selectedRun);
    const cannabisObservation = isCannabisPlantIdentification(outputs);
    if (cannabisObservation && !cannabisNatureConfirmed) {
      setNatureFeedback(
        "Cannabis/hemp observations require a separate public-location confirmation."
      );
      return;
    }

    setPublishingNature(true);
    setNatureFeedback("");
    try {
      const studies = await listFieldStudies();
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      let collection = directNatureCollection(studies);
      if (!collection) {
        collection = await createFieldStudy({
          title: DIRECT_NATURE_COLLECTION_TITLE,
          description: DIRECT_NATURE_COLLECTION_DESCRIPTION,
          purpose: "biodiversity_survey",
          visibility: "public",
          defaultLocationPrivacy: "public_approximate",
          obscureSensitiveSpecies: true
        });
      } else if (collection.visibility !== "public") {
        collection = await updateFieldStudy(String(collection.id || collection._id), {
          visibility: "public"
        });
      }
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      const collectionId = String(collection.id || collection._id || "");
      if (!collectionId) throw new Error("The Nature collection could not be prepared.");
      const fullCollection = await getFieldStudy(collectionId);
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      const existing = fullCollection.observations.find(
        (observation) => String(observation.sourceToolRunId || "") === id
      );
      const draft = privateFieldObservationFromToolRun(selectedRun, fieldCoordinates);
      const observationInput = {
        ...draft,
        observationDate: natureDateDraft.trim(),
        notes: natureNotesDraft.trim(),
        location: {
          ...draft.location,
          ...fieldCoordinates,
          precision: "exact" as const,
          privacy: "public_approximate" as const,
          exactLocationPublicConfirmed: false
        },
        publication: {
          ...draft.publication,
          status: "published" as const,
          publicNotes: natureNotesDraft.trim(),
          sensitiveSpecies: cannabisObservation,
          cannabisContextConfirmed: cannabisObservation && cannabisNatureConfirmed
        }
      };
      let savedObservation: FieldObservation;
      if (existing) {
        savedObservation = await updateFieldObservation(
          collectionId,
          String(existing.id || existing._id),
          observationInput
        );
      } else {
        const created = await createFieldObservation(collectionId, observationInput);
        savedObservation = created.observation;
      }
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setNatureObservationRecord({
        studyId: collectionId,
        observation: savedObservation
      });
      setNatureFeedback(
        existing
          ? "Nature observation updated. Open Nature to verify its approximate pin, photos, and description."
          : "Nature observation published. Open Nature to verify its approximate pin, photos, and description."
      );
      setNaturePublishConfirmed(false);
      setCannabisNatureConfirmed(false);
    } catch (publishError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setNatureFeedback(
        publishError?.message || "The Nature observation could not be published."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setPublishingNature(false);
      }
    }
  }

  async function withdrawSavedRunFromNature() {
    if (workspaceType !== "personal" || !natureObservationRecord) return;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const observationId = String(
      natureObservationRecord.observation.id ||
        natureObservationRecord.observation._id ||
        ""
    );
    if (!observationId) return;
    setPublishingNature(true);
    setNatureFeedback("");
    try {
      const updated = await updateFieldObservation(
        natureObservationRecord.studyId,
        observationId,
        {
          publication: {
            ...natureObservationRecord.observation.publication,
            status: "withdrawn"
          }
        }
      );
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setNatureObservationRecord({
        studyId: natureObservationRecord.studyId,
        observation: updated
      });
      setNatureFeedback(
        "Nature pin withdrawn. The private Plant ID, photos, notes, and saved location were preserved."
      );
    } catch (withdrawError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setNatureFeedback(
        withdrawError?.message || "The Nature pin could not be withdrawn."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setPublishingNature(false);
      }
    }
  }

  async function removePrivateFieldLocation() {
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    if (!id || !selectedRun || !isSpeciesCropRun(selectedRun) || !fieldCoordinates)
      return;
    setCapturingFieldLocation(true);
    setPrivateLocationFeedback("");
    try {
      const nextInputs = {
        ...runInputs(selectedRun),
        capturedLocation: null
      };
      const locationPatch = {
        inputs: nextInputs,
        input: nextInputs,
        params: nextInputs
      };
      const updated = toolRunScope.workspaceType
        ? await updateToolRun(id, locationPatch, toolRunScope)
        : await updateToolRun(id, locationPatch);
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      if (!updated) {
        setPrivateLocationFeedback(
          "The private location could not be removed. Nothing changed."
        );
        return;
      }
      setRuns((current) => current.map((run) => (idFor(run) === id ? updated : run)));
      if (selectedRunIdRef.current !== id) return;
      setSelectedRun(updated);
      setFieldCoordinates(null);
      setPrivateLocationFeedback(
        "Private location removed from this Plant ID only. Field Studies and Nature were not changed."
      );
    } catch (locationError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setPrivateLocationFeedback(
        locationError?.message || "The private location could not be removed."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setCapturingFieldLocation(false);
      }
    }
  }

  async function savePrivateFieldObservation() {
    if (workspaceType !== "personal") return;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    const canEditStudy =
      fieldStudy?.accessRole === "owner" || fieldStudy?.accessRole === "editor";
    if (!id || !selectedRun || !fieldStudyId || !fieldStudy || !canEditStudy) return;
    const alreadyLinked = fieldObservations.some(
      (observation) => String(observation.sourceToolRunId || "") === id
    );
    if (alreadyLinked) {
      setFieldStudyFeedback(
        `This identification is already saved privately to ${fieldStudy.title}.`
      );
      return;
    }

    setSavingFieldObservation(true);
    setFieldStudyFeedback("");
    try {
      const created = await createFieldObservation(
        fieldStudyId,
        privateFieldObservationFromToolRun(selectedRun, fieldCoordinates)
      );
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setFieldObservations((current) => [created.observation, ...current]);
      setFieldStudyFeedback(`Saved privately to ${fieldStudy.title} — not on Nature.`);
    } catch (saveError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setFieldStudyFeedback(
        saveError?.message || "This identification could not be added to the Field Study."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setSavingFieldObservation(false);
      }
    }
  }

  async function copyPrivateLocationToLinkedFieldObservation() {
    if (workspaceType !== "personal") return;
    const requestWorkspaceIdentity = workspaceIdentityKey;
    const id = selectedRun ? idFor(selectedRun) : "";
    const canEditStudy =
      fieldStudy?.accessRole === "owner" || fieldStudy?.accessRole === "editor";
    const linkedObservation = fieldObservations.find(
      (observation) => String(observation.sourceToolRunId || "") === id
    );
    const observationId = String(linkedObservation?.id || linkedObservation?._id || "");
    if (
      !id ||
      !fieldStudyId ||
      !fieldStudy ||
      !canEditStudy ||
      !linkedObservation ||
      !observationId ||
      !fieldCoordinates
    ) {
      return;
    }
    const currentPrivacy = String(linkedObservation.location?.privacy || "private");
    const isPublic =
      linkedObservation.publication?.status === "published" ||
      currentPrivacy === "public_approximate" ||
      currentPrivacy === "public_exact";
    if (isPublic) {
      setFieldStudyFeedback(
        "This observation is published. Open the Field Study to review its Nature location instead of changing it from Plant ID history."
      );
      return;
    }
    const nextPrivacy = currentPrivacy === "collaborators" ? "collaborators" : "private";
    setSavingFieldObservation(true);
    setFieldStudyFeedback("");
    try {
      const updated = await updateFieldObservation(fieldStudyId, observationId, {
        location: {
          ...linkedObservation.location,
          ...fieldCoordinates,
          precision: "exact",
          privacy: nextPrivacy,
          exactLocationPublicConfirmed: false
        }
      });
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setFieldObservations((current) =>
        current.map((observation) =>
          String(observation.id || observation._id || "") === observationId
            ? updated
            : observation
        )
      );
      setFieldStudyFeedback(
        nextPrivacy === "collaborators"
          ? `Exact location copied to the existing ${fieldStudy.title} study-team draft. It was not published to Nature.`
          : `Exact location copied to the existing private ${fieldStudy.title} draft. It was not published to Nature.`
      );
    } catch (copyError: any) {
      if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity) return;
      setFieldStudyFeedback(
        copyError?.message ||
          "The private Plant ID location could not be copied to the linked Field Study draft."
      );
    } finally {
      if (currentWorkspaceIdentityRef.current === requestWorkspaceIdentity) {
        setSavingFieldObservation(false);
      }
    }
  }

  const selectedRunId = selectedRun ? idFor(selectedRun) : "";
  const selectedRunIsCannabis = selectedRun
    ? isCannabisPlantIdentification(displayOutputsFor(selectedRun))
    : false;
  const selectedSignedHarvestAnalysis =
    selectedRun && isHarvestRun(selectedRun) ? savedHarvestAnalysis(selectedRun) : null;
  const selectedEvidenceReview = selectedRun
    ? inferEvidenceReview(runOutputs(selectedRun), runInputs(selectedRun))
    : null;
  const selectedRunLinkedObservation = selectedRunId
    ? fieldObservations.find(
        (observation) => String(observation.sourceToolRunId || "") === selectedRunId
      ) || null
    : null;
  const selectedRunAlreadyLinked = Boolean(selectedRunLinkedObservation);
  const linkedObservationPrivacy = String(
    selectedRunLinkedObservation?.location?.privacy || "private"
  );
  const linkedObservationIsPublic = Boolean(
    selectedRunLinkedObservation?.publication?.status === "published" ||
    linkedObservationPrivacy === "public_approximate" ||
    linkedObservationPrivacy === "public_exact"
  );
  const actions: ToolResultAction[] = selectedRunId
    ? [
        ...(selectedSignedHarvestAnalysis &&
        isShareableSignedHarvestResult(selectedSignedHarvestAnalysis)
          ? [
              {
                key: "share-signed-harvest-result",
                label: "Share signed Harvest result",
                variant: "secondary" as const,
                pendingLabel: "Opening...",
                onPress: async () => {
                  const requestWorkspaceIdentity = workspaceIdentityKey;
                  const method = await shareSignedHarvestResult(
                    selectedSignedHarvestAnalysis
                  );
                  if (currentWorkspaceIdentityRef.current !== requestWorkspaceIdentity)
                    return;
                  setFeedback(
                    method === "web-clipboard"
                      ? "The attestation-gated Harvest summary was copied. It includes no media, private IDs, receipt secrets, or location metadata."
                      : "Share options opened for the attestation-gated Harvest summary. GrowPath cannot observe recipient delivery; no media, private IDs, receipt secrets, or location metadata were included."
                  );
                }
              }
            ]
          : []),
        {
          key: "save-log",
          label: "Save to Grow Log",
          variant: "secondary",
          pendingLabel: "Saving...",
          successMessage: "Saved to grow log.",
          onPress: () =>
            toolRunScope.workspaceType
              ? saveToolRunToLog(selectedRunId, {}, toolRunScope)
              : saveToolRunToLog(selectedRunId)
        },
        {
          key: "create-task",
          label: "Create Task",
          variant: "secondary",
          pendingLabel: "Creating...",
          successMessage: "Task created.",
          onPress: () =>
            toolRunScope.workspaceType
              ? createTaskFromToolRun(selectedRunId, {}, toolRunScope)
              : createTaskFromToolRun(selectedRunId)
        },
        {
          key: "archive",
          label: "Archive Run",
          variant: "secondary",
          pendingLabel: "Archiving...",
          successMessage: "Archived.",
          onPress: archiveSelectedRun
        }
      ]
    : [];
  const plantIdRetryHref =
    workspaceType === "personal" && selectedRunId && isSpeciesCropRun(selectedRun)
      ? personalPlantIdRetryHref({
          toolRunId: selectedRunId,
          growId: growId || undefined,
          fieldStudyId: fieldStudyId || undefined
        })
      : "";
  const plantIdGrowHref =
    workspaceType === "personal" ? personalGrowFromSavedPlantIdHref(selectedRun) : "";
  const diagnosisRetryHref =
    workspaceType === "personal" && selectedRunId && isDiagnosisRun(selectedRun)
      ? personalDiagnosisRetryHref({
          toolRunId: selectedRunId,
          growId: String(selectedRun?.growId || "").trim() || undefined,
          plantId: String(selectedRun?.plantId || "").trim() || undefined
        })
      : "";
  const ipmRetryHref =
    workspaceType === "personal" && selectedRunId && isIpmRun(selectedRun)
      ? personalIpmRetryHref({
          toolRunId: selectedRunId,
          growId: String(selectedRun?.growId || "").trim() || undefined,
          plantId: String(selectedRun?.plantId || "").trim() || undefined
        })
      : "";
  const harvestRetryHref =
    workspaceType === "personal" && selectedRunId && isHarvestRun(selectedRun)
      ? personalHarvestRetryHref({
          toolRunId: selectedRunId,
          growId: String(selectedRun?.growId || growId || "").trim() || undefined,
          plantId: String(selectedRun?.plantId || "").trim() || undefined
        })
      : "";

  return (
    <ScreenBoundary
      title="Saved Tool Runs"
      showBack
      backFallbackHref={backTarget}
      preferBackFallback={backTarget !== "/home/personal/tools"}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Saved Tool Runs
          </Text>
          <Text style={styles.subtitle}>
            Reopen, annotate, archive, and continue from saved GrowPath results.
          </Text>
          <PersonalFeedPlacement
            placement="top"
            routeKey="personal_tools_saved_runs"
            longContent
          />
          {growId ? <Text style={styles.context}>Grow context: {growId}</Text> : null}
        </View>

        {pendingHarvestDeletion && hasCurrentSnapshot ? (
          <View
            style={styles.confirmationPanel}
            accessibilityLabel="Pending Harvest result deletion cleanup"
          >
            <Text style={styles.cardTitle}>Private cleanup still pending</Text>
            <Text style={styles.cardText}>
              The Harvest result is already logically and permanently deleted. GrowPath
              retained only this local retry receipt so protected-media cleanup can be
              resumed after a reload. The saved source-video choice is{" "}
              {pendingHarvestDeletion.deleteSourceVideo ? "delete" : "keep"} and cannot be
              changed for this request.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry pending Harvest deletion cleanup"
              disabled={!listReady || actionBusy || deletingPermanently}
              onPress={() =>
                performRecordAction(() =>
                  runPermanentHarvestDeletion(pendingHarvestDeletion)
                )
              }
              style={[
                styles.secondary,
                (!listReady || actionBusy || deletingPermanently) && styles.disabled
              ]}
            >
              <Text style={styles.secondaryText}>
                {deletingPermanently ? "Checking Cleanup..." : "Retry Exact Cleanup"}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.filters}>
          {TOOL_FILTERS.map((filter) => {
            const active = toolType === filter.value;
            return (
              <Pressable
                key={filter.value || "all"}
                accessibilityRole="button"
                disabled={actionBusy}
                accessibilityState={{ selected: active, disabled: actionBusy }}
                onPress={() => {
                  if (!actionRef.current) setToolType(filter.value);
                }}
                style={[
                  styles.chip,
                  active && styles.chipOn,
                  actionBusy && styles.disabled
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card} accessibilityLiveRegion="polite">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh saved runs"
            accessibilityState={{ disabled: loading || actionBusy || !canReadRuns }}
            disabled={loading || actionBusy || !canReadRuns}
            onPress={() => void load()}
            style={[
              styles.secondary,
              (loading || actionBusy || !canReadRuns) && styles.disabled
            ]}
          >
            <Text style={styles.secondaryText}>
              {loading ? "Refreshing..." : listError ? "Retry" : "Refresh"}
            </Text>
          </Pressable>
          {loading ? <Text style={styles.cardText}>Loading saved runs...</Text> : null}
          {listError ? (
            <View>
              <Text style={styles.cardTitle}>Saved runs unavailable</Text>
              <Text style={styles.cardText}>{listError}</Text>
            </View>
          ) : null}
          {hasCurrentSnapshot && !listReady ? (
            <Text style={styles.cardText}>
              Showing previously loaded saved runs. Refresh to verify current records.
            </Text>
          ) : null}
          {actionBusy ? (
            <Text style={styles.cardText}>Working with the selected saved run...</Text>
          ) : null}
        </View>

        {selectedRun && hasCurrentSnapshot ? (
          <View
            style={[styles.selectedResult, !listReady && { display: "none" }]}
            accessibilityElementsHidden={!listReady}
            importantForAccessibility={listReady ? "auto" : "no-hide-descendants"}
            onLayout={(event) => {
              if (pendingFocusRunIdRef.current !== selectedRunId) return;
              pendingFocusRunIdRef.current = "";
              scrollRef.current?.scrollTo({
                y: Math.max(0, event.nativeEvent.layout.y - 12),
                animated: false
              });
            }}
          >
            <Text
              style={styles.selectedLabel}
              accessibilityLabel={`Opened exact saved tool result ${selectedRunId}`}
            >
              {targetToolRunId === selectedRunId
                ? "Opened from source link"
                : "Selected result"}
            </Text>
            {workspaceType === "personal" &&
            isTissueCultureRun(selectedRun) &&
            typeof selectedRun.inputs?.linkedGeneticsRecordId === "string" ? (
              <SavedTissueCultureGenetics
                key={`${selectedRunId}:${selectedRun.inputs.linkedGeneticsRecordId}`}
                id={selectedRun.inputs.linkedGeneticsRecordId}
                color={palette.text}
              />
            ) : null}
            <ToolResultSurface
              title={`${runTitle(selectedRun)} result`}
              status={selectedRun.status || "completed"}
              summary={selectedRun.summary || ""}
              metrics={metricsFor(selectedRun)}
              inputs={selectedRun.inputs || selectedRun.input || selectedRun.params || {}}
              outputs={displayOutputsFor(selectedRun)}
              notices={noticesFor(selectedRun)}
              details={
                String(selectedRun.toolType || selectedRun.toolName || "").replaceAll(
                  "-",
                  "_"
                ) === "soil_builder" ? (
                  <SoilMixResult outputs={displayOutputsFor(selectedRun)} />
                ) : isSpeciesCropRun(selectedRun) ? (
                  <PlantIdentificationResultDetails
                    outputs={displayOutputsFor(selectedRun)}
                  />
                ) : null
              }
              recommendations={selectedRun.recommendations || []}
              formulas={selectedRun.formulas || []}
              uncertainty={selectedRun.uncertainty || null}
              confidence={selectedRun.confidence || null}
              followUp={
                savedRunFollowUpAvailable(selectedRun) ? (
                  <ResultQuestionCard
                    sourceKey={`${selectedRunId}:immutable`}
                    suggestions={savedRunFollowUpQuestions(selectedRun)}
                    onSubmit={async (question) => {
                      const result = await runRecordAction(() =>
                        submitSavedRunFollowUp(question)
                      );
                      if (!result)
                        throw new Error(
                          "Wait for the current saved-run operation to finish."
                        );
                      return result;
                    }}
                  />
                ) : null
              }
              enableDefaultAskAI={
                !isIpmRun(selectedRun) && !isSpeciesCropRun(selectedRun)
              }
              actions={actions.map((action) => ({
                ...action,
                disabled: !listReady || actionBusy || action.disabled,
                onPress: async () => {
                  await runRecordAction(async () => action.onPress());
                }
              }))}
              feedback={feedback}
              copyPayload={selectedRun}
            />
            {selectedEvidenceReview?.inspectionViews?.length ? (
              <EvidenceReviewPanel review={selectedEvidenceReview} />
            ) : null}
            {diagnosisRetryHref ? (
              <View style={styles.editor}>
                <View style={styles.studyPanel}>
                  <Text style={styles.cardTitle}>Recheck with the saved photo</Text>
                  <Text style={styles.cardText}>
                    Reopen the exact private Diagnosis evidence without uploading it
                    again. The historical result stays unchanged, and no new analysis or
                    credit use starts until you press Run Diagnosis.
                  </Text>
                  <Link href={diagnosisRetryHref} asChild>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Re-run Diagnosis with saved evidence"
                      style={styles.primary}
                    >
                      <Text style={styles.primaryText}>Re-run with Saved Evidence</Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            ) : null}
            {ipmRetryHref ? (
              <View style={styles.editor}>
                <View style={styles.studyPanel}>
                  <Text style={styles.cardTitle}>Recheck with the saved scout media</Text>
                  <Text style={styles.cardText}>
                    Reopen the exact private IPM photos and extracted video frames. The
                    historical result stays unchanged, and no new analysis or credit use
                    starts until you choose an AI action.
                  </Text>
                  <Link href={ipmRetryHref} asChild>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Re-run IPM Scout with saved evidence"
                      style={styles.primary}
                    >
                      <Text style={styles.primaryText}>Re-run with Saved Evidence</Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            ) : null}
            {harvestRetryHref ? (
              <View style={styles.editor}>
                <View style={styles.studyPanel}>
                  <Text style={styles.cardTitle}>Recheck the saved harvest photos</Text>
                  <Text style={styles.cardText}>
                    Reopen the exact private Harvest evidence for this grow without
                    uploading it again. The historical result stays unchanged, and no new
                    analysis or credit use starts until you press Analyze Photos.
                  </Text>
                  <Link href={harvestRetryHref} asChild>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Re-run Harvest with saved evidence"
                      style={styles.primary}
                    >
                      <Text style={styles.primaryText}>Re-run with Saved Evidence</Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            ) : null}
            {isHarvestRun(selectedRun) ? (
              <View style={styles.editor}>
                {!showPermanentDelete ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Permanently delete this Harvest result"
                      accessibilityState={{
                        disabled: Boolean(pendingHarvestDeletion || !accountId)
                      }}
                      disabled={
                        actionBusy || Boolean(pendingHarvestDeletion || !accountId)
                      }
                      onPress={() => {
                        setShowPermanentDelete(true);
                        setPermanentDeleteConfirmed(false);
                        setDeleteSourceVideo(false);
                        setFeedback("");
                      }}
                      style={[
                        styles.secondary,
                        (pendingHarvestDeletion || !accountId) && styles.disabled
                      ]}
                    >
                      <Text style={styles.secondaryText}>
                        Permanently Delete Harvest Result...
                      </Text>
                    </Pressable>
                    {!accountId ? (
                      <Text style={styles.cardText}>
                        Sign in before permanently deleting a saved Harvest result.
                      </Text>
                    ) : pendingHarvestDeletion ? (
                      <Text style={styles.cardText}>
                        Finish the saved cleanup request above before permanently deleting
                        another Harvest result in this workspace.
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <View
                    style={styles.confirmationPanel}
                    accessibilityLabel="Confirm permanent Harvest result deletion"
                  >
                    <Text style={styles.cardTitle}>
                      Permanently delete this Harvest result?
                    </Text>
                    <Text style={styles.cardText}>
                      This cannot be undone. GrowPath removes the saved result, its
                      analysis receipts, retained inspection views, generated frames that
                      are safe to remove, and linked private analysis artifacts. Shared or
                      calibration-authorized evidence is retained only where required.
                    </Text>
                    <Text style={styles.label}>Private source video</Text>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: !deleteSourceVideo }}
                      accessibilityLabel="Keep the private source video"
                      disabled={actionBusy}
                      onPress={() => setDeleteSourceVideo(false)}
                      style={[
                        styles.secondary,
                        !deleteSourceVideo && styles.choiceSelected
                      ]}
                    >
                      <Text style={styles.secondaryText}>
                        {!deleteSourceVideo ? "✓ " : ""}Keep source video
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: deleteSourceVideo }}
                      accessibilityLabel="Delete the private source video"
                      disabled={actionBusy}
                      onPress={() => setDeleteSourceVideo(true)}
                      style={[
                        styles.secondary,
                        deleteSourceVideo && styles.choiceSelected
                      ]}
                    >
                      <Text style={styles.secondaryText}>
                        {deleteSourceVideo ? "✓ " : ""}Delete source video too
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: permanentDeleteConfirmed }}
                      accessibilityLabel="I understand permanent Harvest deletion cannot be undone"
                      disabled={actionBusy}
                      onPress={() =>
                        setPermanentDeleteConfirmed((confirmed) => !confirmed)
                      }
                      style={[
                        styles.secondary,
                        permanentDeleteConfirmed && styles.choiceSelected
                      ]}
                    >
                      <Text style={styles.secondaryText}>
                        {permanentDeleteConfirmed ? "✓ " : ""}I understand this result and
                        its private analysis history cannot be recovered
                      </Text>
                    </Pressable>
                    <View style={styles.buttonRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Confirm permanent Harvest deletion"
                        disabled={
                          actionBusy || !permanentDeleteConfirmed || deletingPermanently
                        }
                        onPress={() =>
                          performRecordAction(permanentlyDeleteSelectedHarvest)
                        }
                        style={[
                          styles.primary,
                          (!permanentDeleteConfirmed || deletingPermanently) &&
                            styles.disabled
                        ]}
                      >
                        <Text style={styles.primaryText}>
                          {deletingPermanently
                            ? "Deleting Permanently..."
                            : "Permanently Delete"}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={actionBusy || deletingPermanently}
                        onPress={() => {
                          setShowPermanentDelete(false);
                          setPermanentDeleteConfirmed(false);
                          setDeleteSourceVideo(false);
                        }}
                        style={styles.secondary}
                      >
                        <Text style={styles.secondaryText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            ) : null}
            {isSpeciesCropRun(selectedRun) ? (
              <View style={styles.editor}>
                {plantIdGrowHref ? (
                  <View style={styles.studyPanel}>
                    <Text style={styles.cardTitle}>Optionally start a grow</Text>
                    <Text style={styles.cardText}>
                      Keep this as a standalone Plant ID, or review a new grow prefilled
                      with the plant name, scientific candidate, aliases, and source Plant
                      ID. Nothing is created until you review and save the grow, and
                      Nature sharing stays separate.
                    </Text>
                    <Link href={plantIdGrowHref} asChild>
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel="Review and create a grow from this Plant ID"
                        style={styles.primary}
                      >
                        <Text style={styles.primaryText}>Review &amp; Create Grow</Text>
                      </Pressable>
                    </Link>
                  </View>
                ) : (
                  <View style={styles.studyPanel}>
                    <Text style={styles.cardTitle}>Grow creation needs an identity</Text>
                    <Text style={styles.cardText}>
                      This standalone finding stays saved. Correct or rerun the Plant ID
                      before creating a crop-specific grow from it.
                    </Text>
                  </View>
                )}
                {plantIdRetryHref ? (
                  <View style={styles.studyPanel}>
                    <Text style={styles.cardTitle}>Run the same evidence again</Text>
                    <Text style={styles.cardText}>
                      Reopen the exact saved photos and private source video without
                      uploading them again. Nothing is analyzed until you explicitly press
                      Identify Plant from Photos.
                    </Text>
                    <Link href={plantIdRetryHref} asChild>
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel="Re-run Plant ID with saved evidence"
                        style={styles.primary}
                      >
                        <Text style={styles.primaryText}>Re-run with Saved Evidence</Text>
                      </Pressable>
                    </Link>
                  </View>
                ) : null}
                <Text style={styles.label}>Correct this identification</Text>
                <Text style={styles.subtitle}>
                  Save the common identity you know. GrowPath preserves the rejected AI
                  draft, leaves the exact scientific species unverified, and asks for the
                  photos needed for a fresh review.
                </Text>
                <TextInput
                  accessibilityLabel="Corrected plant or crop name"
                  value={correctionDraft}
                  editable={listReady && !actionBusy}
                  onChangeText={setCorrectionDraft}
                  style={styles.input}
                  placeholder="Enter corrected common plant name"
                  placeholderTextColor={palette.textMuted}
                  selectionColor={palette.accent}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={actionBusy}
                  onPress={() => performRecordAction(saveIdentificationCorrection)}
                  style={[styles.primary, actionBusy && styles.disabled]}
                >
                  <Text style={styles.primaryText}>Save Identification Correction</Text>
                </Pressable>
              </View>
            ) : null}
            {isSpeciesCropRun(selectedRun) ? (
              <View style={styles.studyPanel}>
                <Text style={styles.cardTitle}>Private plant location</Text>
                <Text style={styles.cardText}>
                  Save an exact device location directly with this Plant ID. A Field Study
                  is optional. This private action never changes a Field Study or
                  publishes a Nature pin.
                </Text>
                {natureStatusLoading ? (
                  <ActivityIndicator color={palette.accent} />
                ) : natureObservationRecord ? (
                  <Text style={styles.statusText}>
                    Nature status:{" "}
                    {String(
                      natureObservationRecord.observation.publication?.status || "draft"
                    ).replace(/^./, (character) => character.toUpperCase())}
                  </Text>
                ) : (
                  <Text style={styles.statusText}>Nature status: Not published</Text>
                )}
                <Text style={styles.statusText}>
                  {fieldCoordinates
                    ? "Exact location saved privately · Not shared"
                    : "No device location saved"}
                </Text>
                <View style={styles.buttonRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Include current location privately with this saved Plant ID"
                    disabled={
                      actionBusy || capturingFieldLocation || savingFieldObservation
                    }
                    onPress={() => performRecordAction(capturePrivateFieldLocation)}
                    style={[
                      styles.secondary,
                      (capturingFieldLocation || savingFieldObservation) &&
                        styles.disabled
                    ]}
                  >
                    <Text style={styles.secondaryText}>
                      {capturingFieldLocation
                        ? "Reading Location..."
                        : fieldCoordinates
                          ? "Update Private Location"
                          : "Include Current Location Privately"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Check original saved photos or video for a private location"
                    disabled={
                      actionBusy ||
                      checkingPhotoMetadata ||
                      capturingFieldLocation ||
                      savingFieldObservation
                    }
                    onPress={() => performRecordAction(checkSavedPhotoLocation)}
                    style={[
                      styles.secondary,
                      (checkingPhotoMetadata ||
                        capturingFieldLocation ||
                        savingFieldObservation) &&
                        styles.disabled
                    ]}
                  >
                    <Text style={styles.secondaryText}>
                      {checkingPhotoMetadata
                        ? "Checking Original Media..."
                        : "Use Photo / Video Location"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showManualLocation }}
                    disabled={
                      actionBusy || capturingFieldLocation || savingFieldObservation
                    }
                    onPress={() => {
                      setShowManualLocation((value) => !value);
                      setManualLocationDraft(null);
                      setPrivateLocationFeedback("");
                    }}
                    style={[
                      styles.secondary,
                      (capturingFieldLocation || savingFieldObservation) &&
                        styles.disabled
                    ]}
                  >
                    <Text style={styles.secondaryText}>
                      {showManualLocation ? "Close Map" : "Place Pin on Map"}
                    </Text>
                  </Pressable>
                  {fieldCoordinates ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove private location from this saved Plant ID"
                      disabled={
                        actionBusy || capturingFieldLocation || savingFieldObservation
                      }
                      onPress={() => performRecordAction(removePrivateFieldLocation)}
                      style={[
                        styles.secondary,
                        (capturingFieldLocation || savingFieldObservation) &&
                          styles.disabled
                      ]}
                    >
                      <Text style={styles.secondaryText}>Remove Private Location</Text>
                    </Pressable>
                  ) : null}
                </View>
                {showManualLocation ? (
                  <View style={styles.confirmationPanel}>
                    <Text style={styles.cardText}>
                      Tap the map to stage the observation point. Review it, then save it
                      privately. A staged point does not change this Plant ID.
                    </Text>
                    <PrivateLocationPicker
                      value={manualLocationDraft || fieldCoordinates}
                      onChange={setManualLocationDraft}
                    />
                    {manualLocationDraft ? (
                      <View style={styles.buttonRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={actionBusy || capturingFieldLocation}
                          onPress={() =>
                            performRecordAction(saveManualPrivateFieldLocation)
                          }
                          style={[
                            styles.primary,
                            capturingFieldLocation && styles.disabled
                          ]}
                        >
                          <Text style={styles.primaryText}>
                            {capturingFieldLocation ? "Saving..." : "Save Private Pin"}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={actionBusy || capturingFieldLocation}
                          onPress={() => setManualLocationDraft(null)}
                          style={[
                            styles.secondary,
                            capturingFieldLocation && styles.disabled
                          ]}
                        >
                          <Text style={styles.secondaryText}>Discard Staged Pin</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {photoMetadataCandidate ? (
                  <View style={styles.studyPanel}>
                    <Text style={styles.cardTitle}>
                      {photoMetadataCandidate.hasLocation
                        ? "Private source-media location found"
                        : "Private source-media capture date found"}
                    </Text>
                    <Text style={styles.cardText}>
                      {photoMetadataCandidate.hasLocation
                        ? `The original ${photoMetadataCandidate.sourceAssetType || "media"} contains GPS${
                            metadataCalendarDate(photoMetadataCandidate)
                              ? ` and a ${metadataCalendarDate(photoMetadataCandidate)} capture date`
                              : ""
                          }. Applying it saves the exact location privately with this Plant ID. It does not create or publish a Nature pin.`
                        : `The original ${photoMetadataCandidate.sourceAssetType || "media"} contains a ${metadataCalendarDate(photoMetadataCandidate) || "retained"} capture date but no GPS. Applying it saves only the date with this Plant ID. It does not create or publish a Nature pin.`}
                    </Text>
                    <View style={styles.buttonRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          photoMetadataCandidate.hasLocation
                            ? "Apply the original media location privately"
                            : "Apply the original media capture date privately"
                        }
                        disabled={actionBusy || capturingFieldLocation}
                        onPress={() => performRecordAction(applySavedPhotoLocation)}
                        style={[
                          styles.primary,
                          capturingFieldLocation && styles.disabled
                        ]}
                      >
                        <Text style={styles.primaryText}>Apply Privately</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Discard the detected media location"
                        disabled={actionBusy || capturingFieldLocation}
                        onPress={() => {
                          setPhotoMetadataCandidate(null);
                          setPrivateLocationFeedback(
                            "Source-media location discarded. Nothing was saved or published."
                          );
                        }}
                        style={[
                          styles.secondary,
                          capturingFieldLocation && styles.disabled
                        ]}
                      >
                        <Text style={styles.secondaryText}>Discard</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
                {privateLocationFeedback ? (
                  <Text accessibilityRole="alert" style={styles.feedback}>
                    {privateLocationFeedback}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {workspaceType === "personal" && isSpeciesCropRun(selectedRun) ? (
              <View style={styles.studyPanel}>
                <Text style={styles.cardTitle}>Share this saved Plant ID to Nature</Text>
                <Text style={styles.cardText}>
                  Publish the existing identification and its retained photos without
                  rerunning AI. GrowPath keeps the exact coordinate private and shows an
                  approximate public pin only after you confirm below.
                </Text>
                <CalendarDateField
                  accessibilityLabel="Nature observation date"
                  label="Observation date"
                  value={natureDateDraft}
                  onChange={setNatureDateDraft}
                  optional={false}
                  placeholder="Choose the observation date"
                />
                <Text style={styles.label}>Public description</Text>
                <TextInput
                  accessibilityLabel="Nature public description"
                  value={natureNotesDraft}
                  editable={listReady && !actionBusy}
                  onChangeText={setNatureNotesDraft}
                  style={[styles.input, styles.textArea]}
                  multiline
                  placeholder="What did you observe at this location?"
                  placeholderTextColor={palette.textMuted}
                  selectionColor={palette.accent}
                />
                <Text style={styles.privacyWarning}>
                  Public description only: do not include names, a home address, private
                  property details, or precise directions to a sensitive species.
                </Text>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: naturePublishConfirmed }}
                  onPress={() => setNaturePublishConfirmed((current) => !current)}
                  style={[
                    styles.secondary,
                    naturePublishConfirmed && styles.choiceSelected
                  ]}
                >
                  <Text style={styles.secondaryText}>
                    {naturePublishConfirmed ? "✓ " : ""}Share an approximate public pin,
                    photos, identity, date, and description
                  </Text>
                </Pressable>
                {selectedRunIsCannabis ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: cannabisNatureConfirmed }}
                    onPress={() => setCannabisNatureConfirmed((current) => !current)}
                    style={[
                      styles.secondary,
                      cannabisNatureConfirmed && styles.choiceSelected
                    ]}
                  >
                    <Text style={styles.secondaryText}>
                      {cannabisNatureConfirmed ? "✓ " : ""}I understand this is a
                      Cannabis/hemp observation and deliberately want its obscured
                      location shown publicly
                    </Text>
                  </Pressable>
                ) : null}
                <View style={styles.buttonRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Publish saved Plant ID to Nature"
                    disabled={actionBusy || publishingNature || !fieldCoordinates}
                    onPress={() => performRecordAction(publishSavedRunToNature)}
                    style={[
                      styles.primary,
                      (publishingNature || !fieldCoordinates) && styles.disabled
                    ]}
                  >
                    <Text style={styles.primaryText}>
                      {publishingNature ? "Publishing..." : "Publish to Nature"}
                    </Text>
                  </Pressable>
                  <Link href="/field-observations" asChild>
                    <Pressable accessibilityRole="link" style={styles.secondary}>
                      <Text style={styles.secondaryText}>Open Nature Map</Text>
                    </Pressable>
                  </Link>
                  {natureObservationRecord?.observation.publication?.status ===
                  "published" ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Withdraw saved Plant ID from Nature"
                      disabled={actionBusy || publishingNature}
                      onPress={() => performRecordAction(withdrawSavedRunFromNature)}
                      style={[styles.secondary, publishingNature && styles.disabled]}
                    >
                      <Text style={styles.secondaryText}>Withdraw Nature Pin</Text>
                    </Pressable>
                  ) : null}
                </View>
                {!fieldCoordinates ? (
                  <Text style={styles.cardText}>
                    Add, recover, or place the private plant location above first.
                  </Text>
                ) : null}
                {natureFeedback ? (
                  <Text accessibilityRole="alert" style={styles.feedback}>
                    {natureFeedback}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {workspaceType === "personal" &&
            isSpeciesCropRun(selectedRun) &&
            fieldStudyId ? (
              <View style={styles.studyPanel}>
                <Text style={styles.cardTitle}>
                  Add this identification to a Field Study
                </Text>
                {fieldStudyLoading ? (
                  <ActivityIndicator color={palette.accent} />
                ) : fieldStudy ? (
                  <>
                    <Text style={styles.cardText}>
                      Save this historical result to {fieldStudy.title} as a private
                      draft. It will not appear on Nature unless you deliberately publish
                      it later.
                    </Text>
                    {fieldStudy.accessRole === "owner" ||
                    fieldStudy.accessRole === "editor" ? (
                      <>
                        <View style={styles.buttonRow}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={
                              capturingFieldLocation ||
                              savingFieldObservation ||
                              selectedRunAlreadyLinked
                            }
                            onPress={() =>
                              performRecordAction(savePrivateFieldObservation)
                            }
                            style={[
                              styles.primary,
                              (capturingFieldLocation ||
                                savingFieldObservation ||
                                selectedRunAlreadyLinked) &&
                                styles.disabled
                            ]}
                          >
                            <Text style={styles.primaryText}>
                              {selectedRunAlreadyLinked
                                ? "Already Linked"
                                : savingFieldObservation
                                  ? "Saving..."
                                  : "Save Private Observation"}
                            </Text>
                          </Pressable>
                        </View>
                        {selectedRunAlreadyLinked ? (
                          linkedObservationIsPublic ? (
                            <Text style={styles.feedback}>
                              This linked observation is published. Open the Field Study
                              to review or change its Nature location.
                            </Text>
                          ) : fieldCoordinates ? (
                            <>
                              <Text style={styles.cardText}>
                                Separate Field Study action: copy this exact coordinate to
                                the existing{" "}
                                {linkedObservationPrivacy === "collaborators"
                                  ? "study-team"
                                  : "private"}{" "}
                                draft. This does not create a duplicate or publish it to
                                Nature.
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                disabled={
                                  capturingFieldLocation || savingFieldObservation
                                }
                                onPress={() =>
                                  performRecordAction(
                                    copyPrivateLocationToLinkedFieldObservation
                                  )
                                }
                                style={[
                                  styles.secondary,
                                  (capturingFieldLocation || savingFieldObservation) &&
                                    styles.disabled
                                ]}
                              >
                                <Text style={styles.secondaryText}>
                                  {savingFieldObservation
                                    ? "Copying..."
                                    : linkedObservationPrivacy === "collaborators"
                                      ? "Copy Exact Location to Study Team"
                                      : "Copy Exact Location to Private Field Study Draft"}
                                </Text>
                              </Pressable>
                            </>
                          ) : (
                            <Text style={styles.cardText}>
                              Add a private Plant ID location above before copying it to
                              this linked Field Study draft.
                            </Text>
                          )
                        ) : null}
                      </>
                    ) : (
                      <Text style={styles.feedback}>
                        Only the study owner or an editor can add observations.
                      </Text>
                    )}
                    <Link href={`/home/personal/field-studies/${fieldStudyId}`} asChild>
                      <Pressable accessibilityRole="link">
                        <Text style={styles.context}>Open {fieldStudy.title}</Text>
                      </Pressable>
                    </Link>
                  </>
                ) : null}
                {fieldStudyFeedback ? (
                  <Text accessibilityRole="alert" style={styles.feedback}>
                    {fieldStudyFeedback}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <View style={styles.editor}>
              <Text style={styles.label}>Summary / note</Text>
              <TextInput
                value={summaryDraft}
                editable={listReady && !actionBusy}
                onChangeText={setSummaryDraft}
                multiline
                style={styles.input}
                placeholder="Add a short note for this saved run"
                placeholderTextColor={palette.textMuted}
                selectionColor={palette.accent}
              />
              <Pressable
                accessibilityRole="button"
                disabled={actionBusy}
                onPress={() => performRecordAction(saveSummary)}
                style={[styles.primary, actionBusy && styles.disabled]}
              >
                <Text style={styles.primaryText}>Save Note</Text>
              </Pressable>
            </View>
          </View>
        ) : hasCurrentSnapshot && feedback ? (
          <Text style={styles.feedback}>{feedback}</Text>
        ) : null}

        <PersonalFeedPlacement
          placement="middle"
          routeKey="personal_tools_saved_runs"
          longContent
        />

        <Text style={styles.sectionTitle}>Saved run history</Text>

        {loading && !hasCurrentSnapshot ? (
          <View style={styles.card}>
            <ActivityIndicator color={palette.accent} />
          </View>
        ) : hasCurrentSnapshot && runs.length ? (
          <View style={styles.list}>
            {runs.map((run) => {
              const active = selectedRunId && selectedRunId === idFor(run);
              return (
                <Pressable
                  key={idFor(run)}
                  accessibilityLabel={
                    active
                      ? `Selected saved tool run ${idFor(run)}`
                      : `Saved tool run ${idFor(run)}`
                  }
                  accessibilityRole="button"
                  disabled={!listReady || actionBusy}
                  accessibilityState={{ disabled: !listReady || actionBusy }}
                  onPress={() => void selectRun(run)}
                  style={[
                    styles.card,
                    active && styles.cardOn,
                    (!listReady || actionBusy) && styles.disabled
                  ]}
                >
                  <Text style={styles.cardTitle}>{runTitle(run)}</Text>
                  <Text style={styles.meta}>
                    {formatDate(run.createdAt)} | {run.growId || "No grow"}
                  </Text>
                  <Text style={styles.cardText} numberOfLines={2}>
                    {run.summary ||
                      JSON.stringify(run.outputs || run.result || {}).slice(0, 180)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : listReady ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>No saved runs</Text>
            <Text style={styles.cardText}>
              Run a tool and it will appear here as a saved ToolRun record.
            </Text>
          </View>
        ) : null}

        <PersonalFeedPlacement
          placement="bottom"
          routeKey="personal_tools_saved_runs"
          longContent
        />
      </ScrollView>
    </ScreenBoundary>
  );
}

export const createSavedToolRunsStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.page },
    content: { padding: 20, paddingBottom: 48, gap: 14 },
    header: { gap: 6 },
    title: { color: palette.text, fontSize: 24, fontWeight: "800" },
    subtitle: { color: palette.textMuted, lineHeight: 20 },
    context: { color: palette.link, fontWeight: "800" },
    filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    selectedResult: {
      gap: 12,
      borderWidth: 2,
      borderColor: palette.accent,
      borderRadius: radius.card,
      backgroundColor: palette.accentSoft,
      padding: 12
    },
    selectedLabel: { color: palette.link, fontSize: 12, fontWeight: "800" },
    sectionTitle: { color: palette.text, fontSize: 18, fontWeight: "800" },
    chip: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: palette.surface
    },
    chipOn: { borderColor: palette.accent, backgroundColor: palette.accent },
    chipText: { color: palette.text, fontSize: 12, fontWeight: "800" },
    chipTextOn: { color: palette.accentText },
    list: { gap: 10 },
    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted,
      padding: 12,
      gap: 5
    },
    cardOn: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
    cardTitle: { color: palette.text, fontWeight: "800" },
    cardText: { color: palette.textMuted, lineHeight: 19 },
    meta: { color: palette.textSoft, fontSize: 12, fontWeight: "700" },
    editor: { gap: 8 },
    studyPanel: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 10,
      padding: 12
    },
    confirmationPanel: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.borderSoft,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 10,
      padding: 10
    },
    buttonRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    statusText: { color: palette.textSoft, lineHeight: 20 },
    label: { color: palette.textSoft, fontSize: 12, fontWeight: "800" },
    input: {
      minHeight: 82,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      color: palette.text,
      padding: 10,
      textAlignVertical: "top"
    },
    textArea: { minHeight: 88 },
    privacyWarning: { color: palette.textMuted, fontSize: 12, lineHeight: 18 },
    primary: {
      alignSelf: "flex-start",
      borderRadius: radius.card,
      backgroundColor: palette.accent,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    primaryText: { color: palette.accentText, fontWeight: "800" },
    secondary: {
      alignSelf: "flex-start",
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    secondaryText: { color: palette.text, fontWeight: "800" },
    choiceSelected: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.accent
    },
    disabled: { opacity: 0.55 },
    feedback: { color: palette.textSoft, fontWeight: "700" }
  });
