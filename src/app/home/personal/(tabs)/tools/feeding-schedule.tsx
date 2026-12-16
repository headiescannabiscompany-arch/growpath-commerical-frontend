import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { generateSchedule } from "@/api/feeding";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import LockedToolCard from "@/features/personal/tools/LockedToolCard";
import {
  ToolPlantContextPicker,
  useToolPlantContext
} from "@/features/personal/tools/ToolPlantContextPicker";
import ToolResultSurface from "@/features/personal/tools/ToolResultSurface";
import {
  saveToolRunAndCreateLog,
  saveToolRunAndCreateTask,
  saveToolRunResult
} from "@/features/personal/tools/saveToolRunAndOpenJournal";
import {
  useFeedingReviewTask,
  type FeedingReviewTaskDraft
} from "@/features/personal/tools/useFeedingReviewTask";
import { reviewFeedingSchedule } from "@/features/personal/tools/feedingScheduleReview";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { askPersonalAssistant } from "@/api/personalAssistant";
import CalendarDateField from "@/components/forms/CalendarDateField";
import {
  calendarDay,
  getFeedingScheduleDraft,
  readableDay
} from "@/features/personal/tools/feedingScheduleDraft";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";
import { useOptionalAuth } from "@/auth/AuthContext";
import JournalSaveRecovery, {
  useJournalSaveRecovery
} from "@/features/personal/logs/JournalSaveRecovery";

function coerceParam(value?: string | string[]) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] || "";
  return "";
}

function optionalNumeric(value: string) {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function rowsFromSchedule(result: any): any[] {
  const schedule =
    result?.data?.schedule?.schedule ??
    result?.schedule?.schedule ??
    result?.data?.schedule ??
    result?.schedule ??
    [];
  return Array.isArray(schedule) ? schedule : [];
}

function notesFromSchedule(result: any) {
  return String(
    result?.data?.notes ||
      result?.notes ||
      result?.data?.schedule?.notes ||
      result?.schedule?.notes ||
      ""
  );
}

function feedingReviewTaskMetadata(riskLevel: string) {
  return {
    allDay: true,
    calendarType: "feeding_schedule_review",
    sourceStage: riskLevel === "high" ? "feeding_risk_review" : "feeding_schedule_review",
    reminderPlan: {
      channels: ["in_app"],
      reminders: [{ offsetMinutes: -12 * 60 }]
    }
  };
}

export default function FeedingScheduleToolScreen() {
  const params = useLocalSearchParams();
  const auth = useOptionalAuth();
  const accountId = auth?.user?.id || "";
  return (
    <FeedingScheduleForm
      key={JSON.stringify([accountId, params.growId, params.assistantDraftId])}
      accountId={accountId}
      token={auth?.token || null}
    />
  );
}

function FeedingScheduleForm({
  accountId,
  token
}: {
  accountId: string;
  token: string | null;
}) {
  const {
    growId: rawGrowId,
    plantId: rawPlantId,
    assistantDraftId
  } = useLocalSearchParams<{
    growId?: string | string[];
    plantId?: string | string[];
    assistantDraftId?: string | string[];
  }>();
  const growId = useMemo(() => coerceParam(rawGrowId), [rawGrowId]);
  const initialPlantId = useMemo(() => coerceParam(rawPlantId), [rawPlantId]);
  const plantContext = useToolPlantContext(growId, initialPlantId);
  const handoff = useMemo(
    () => getFeedingScheduleDraft(coerceParam(assistantDraftId), growId, accountId),
    [assistantDraftId, growId, accountId]
  );
  const entitlements = useEntitlements();
  const enabled = entitlements.can(CAPABILITY_KEYS.FEEDING_SCHEDULE);
  const { palette } = useAppTheme();
  const styles = useMemo(() => createFeedingScheduleStyles(palette), [palette]);
  const navigation = useNavigation();
  const router = useRouter();
  const personalTaskRoute = usePathname() === "/home/personal/tools/feeding-schedule";
  const taskScopeKey = JSON.stringify([
    accountId,
    growId,
    plantContext.plantId,
    enabled,
    personalTaskRoute
  ]);
  const taskScope = useMemo(
    () => ({
      active: true,
      revision: 0,
      navigation,
      key: taskScopeKey,
      signedIn: Boolean(token)
    }),
    [navigation, taskScopeKey, token]
  );
  useLayoutEffect(() => {
    taskScope.active = true;
    const removeBlur = navigation.addListener?.("blur", () => {
      taskScope.revision += 1;
    });
    return () => {
      taskScope.active = false;
      removeBlur?.();
    };
  }, [navigation, taskScope]);

  function captureTaskScope() {
    const revision = taskScope.revision;
    return () =>
      taskScope.active &&
      taskScope.revision === revision &&
      taskScope.navigation.isFocused?.() !== false;
  }

  const taskSave = useFeedingReviewTask(
    {
      accountId: personalTaskRoute ? accountId : "",
      token,
      growId,
      plantId: plantContext.plantId || null
    },
    captureTaskScope
  );

  const [productName, setProductName] = useState("Base nutrient");
  const [medium, setMedium] = useState("Soil");
  const [strainType, setStrainType] = useState("Photoperiod");
  const [currentStage, setCurrentStage] = useState("veg");
  const [experience, setExperience] = useState("Intermediate");
  const [weeks, setWeeks] = useState("12");
  const [inputEC, setInputEC] = useState("");
  const [runoffEC, setRunoffEC] = useState("");
  const [inputPH, setInputPH] = useState("");
  const [runoffPH, setRunoffPH] = useState("");
  const [waterSource, setWaterSource] = useState("");
  const [result, setResult] = useState<any>(null);
  const nextCalculation = useRef(0);
  const [resultRevision, setResultRevision] = useState(0);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [prefilling, setPrefilling] = useState(false);
  const [reviewedNotes, setReviewedNotes] = useState(handoff?.notes || "");
  const [planTitle, setPlanTitle] = useState(handoff?.title || "");
  const [logDate, setLogDate] = useState(calendarDay(handoff?.journalDate));
  const [dueDate, setDueDate] = useState(calendarDay(handoff?.reviewDueDate));
  const [plannedFeedDate, setPlannedFeedDate] = useState("");
  const [flowerStart, setFlowerStart] = useState("");
  const [flowerEnd, setFlowerEnd] = useState("");
  const [generatedInput, setGeneratedInput] = useState("");
  const [savedTargets, setSavedTargets] = useState({ log: "", task: "" });
  const reviewedRun = useRef({ key: "", id: "" });
  const logKey = useRef<string | undefined>(undefined);
  const recovery = useJournalSaveRecovery(growId);
  const savingLog = useRef(false);
  const [logSaving, setLogSaving] = useState(false);
  const engineInput = {
    nutrientData: { productName: productName.trim() },
    growMedium: medium.trim(),
    strainType: strainType.trim(),
    experience: experience.trim(),
    weeks: Number(weeks),
    stage: currentStage.trim(),
    inputEC: optionalNumeric(inputEC),
    runoffEC: optionalNumeric(runoffEC),
    inputPH: optionalNumeric(inputPH),
    runoffPH: optionalNumeric(runoffPH),
    waterSource: waterSource.trim()
  };
  const inputKey = JSON.stringify(engineInput);
  const calculationKey = personalTaskRoute
    ? JSON.stringify([
        inputKey,
        accountId,
        growId,
        plantContext.plantId,
        plantContext.toolRunContext
      ])
    : inputKey;
  const stale = Boolean(result && generatedInput !== calculationKey);
  const reviewDraft = {
    title: planTitle.trim() || `${productName.trim() || "Nutrient"} feeding schedule`,
    notes: reviewedNotes,
    journalDate: logDate,
    reviewDueDate: dueDate || null,
    nextPlannedFeedDate: plannedFeedDate || null,
    plannedFloweringStart: flowerStart || null,
    plannedFloweringEnd: flowerEnd || null,
    dateBasis: "Owner-reviewed planning dates; not completed feeding events",
    assistant: handoff
  };
  const saveKey = JSON.stringify({
    inputKey,
    reviewDraft,
    plantId: plantContext.plantId,
    revision: personalTaskRoute ? resultRevision : undefined
  });
  const currentSaveKey = useRef(saveKey);
  useLayoutEffect(() => {
    currentSaveKey.current = saveKey;
  }, [saveKey]);

  function captureReviewedTask() {
    const operationIsCurrent = captureTaskScope();
    return () => operationIsCurrent() && currentSaveKey.current === saveKey;
  }
  const reviewedOutput = { ...result, reviewedDraft: reviewDraft };
  const dateSummary = [
    "Planning record only; no feeding event is recorded.",
    `Next planned feeding: ${readableDay(plannedFeedDate)} (estimate; check plant response before feeding)`,
    `Review due: ${readableDay(dueDate)} (owner-selected plan)`,
    `Planned flowering window: ${readableDay(flowerStart)} to ${readableDay(flowerEnd)} (estimate, not observed dates)`,
    ...(handoff?.recordedDates || []).map(
      (item) => `${item.label}: ${readableDay(item.date)} [${item.sourceId}]`
    ),
    reviewedNotes
  ]
    .filter(Boolean)
    .join("\n");
  function checkSave() {
    if (!growId || !result)
      throw new Error("Select a grow and generate a schedule before saving.");
    if (stale)
      throw new Error("Inputs changed. Generate the schedule again before saving.");
    if (plantContext.plantId && !plantContext.selectedPlant)
      throw new Error(
        "Choose an available plant by name, retry plants, or select Whole grow."
      );
    if (flowerStart && flowerEnd && flowerEnd < flowerStart)
      throw new Error("The planned flowering end must be on or after its start.");
  }
  async function ensureReviewedRun(
    ...[isCurrent, writeToken]: [] | [() => boolean, string]
  ) {
    if (isCurrent && !isCurrent()) return null;
    if (reviewedRun.current.key === saveKey) return reviewedRun.current.id;
    const input = {
      growId,
      ...plantContext.toolRunContext,
      toolKey: "feeding-schedule",
      input: {
        ...engineInput,
        reviewedDraft: reviewDraft,
        ...(personalTaskRoute ? { reviewedFeedingTask: reviewTaskDraft } : {})
      },
      output: reviewedOutput
    };
    const saved =
      writeToken && isCurrent
        ? await saveToolRunResult(
            { ...input, workspaceType: "personal" },
            { token: writeToken, isCurrent }
          )
        : await saveToolRunResult(input);
    if (isCurrent && !isCurrent()) return null;
    if (!saved.ok) throw new Error(saved.error);
    reviewedRun.current = { key: saveKey, id: saved.toolRunId };
    return saved.toolRunId;
  }

  async function prefillFromGrow() {
    if (!growId || prefilling) return;
    const isCurrent = captureTaskScope();
    if (personalTaskRoute && !isCurrent()) return;
    setPrefilling(true);
    setFeedback("");
    try {
      const response = await askPersonalAssistant({
        growId,
        plantId: plantContext.plantId || undefined,
        context: {
          workflow: "feeding-schedule",
          requestedFields: [
            "productName",
            "medium",
            "strainType",
            "currentStage",
            "experience",
            "weeks",
            "inputEC",
            "runoffEC",
            "inputPH",
            "runoffPH",
            "waterSource"
          ]
        },
        message: `Prefill this Feeding Schedule from the selected grow/plant's saved nutrient or soil recipe, verified product guaranteed analysis, water profile and alkalinity, actual medium, stage, cultivar/provenance, prior feed/topdress events, pH/EC input and runoff trends, diagnoses, plant response, and harvest timing. Return JSON only with exactly these string keys: productName, medium, strainType, currentStage, experience, weeks, inputEC, runoffEC, inputPH, runoffPH, waterSource. Product/recipe, crop type, measurements, and water source must come from saved records; never invent them. experience is a user preference and must be blank unless the user already saved it. Do not infer a dose or schedule from visual symptoms. Consider nitrogen and carbon context, release timing, water chemistry, and K/Ca/Mg antagonism, but leave calculation to the nutrient engine. Leave unknowns blank.`
      });
      if (personalTaskRoute && !isCurrent()) return;
      const raw = String(response.reply || "");
      const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const parsed = JSON.parse(fenced?.[1] || raw.slice(raw.indexOf("{")));
      setProductName(String(parsed.productName ?? ""));
      setMedium(String(parsed.medium ?? ""));
      setStrainType(String(parsed.strainType ?? ""));
      setCurrentStage(String(parsed.currentStage ?? ""));
      setExperience(String(parsed.experience ?? ""));
      setWeeks(String(parsed.weeks ?? ""));
      setInputEC(String(parsed.inputEC ?? ""));
      setRunoffEC(String(parsed.runoffEC ?? ""));
      setInputPH(String(parsed.inputPH ?? ""));
      setRunoffPH(String(parsed.runoffPH ?? ""));
      setWaterSource(String(parsed.waterSource ?? ""));
      setResult(null);
      setFeedback(
        `AI suggested feeding inputs from the grow context. Verify them against your records before running the nutrient engine. Dates are not inferred.${response.missingInformation?.length ? ` Optional missing details: ${response.missingInformation.join(", ")}.` : ""}`
      );
    } catch (error: any) {
      if (!personalTaskRoute || isCurrent())
        setFeedback(error?.message || "AI could not prefill the feeding schedule.");
    } finally {
      setPrefilling(false);
    }
  }

  const scheduleRows = rowsFromSchedule(result);
  const notes = notesFromSchedule(result);
  const review = useMemo(
    () =>
      reviewFeedingSchedule({
        schedule: scheduleRows,
        productName: productName.trim(),
        medium,
        stage: currentStage,
        inputEC: inputEC.trim() ? Number(inputEC) : undefined,
        runoffEC: runoffEC.trim() ? Number(runoffEC) : undefined,
        inputPH: inputPH.trim() ? Number(inputPH) : undefined,
        runoffPH: runoffPH.trim() ? Number(runoffPH) : undefined,
        waterSource
      }),
    [
      currentStage,
      inputEC,
      medium,
      productName,
      runoffEC,
      inputPH,
      runoffPH,
      scheduleRows,
      waterSource
    ]
  );

  const reviewTaskDraft: FeedingReviewTaskDraft = {
    version: 1,
    dueDate,
    sourceStage:
      review.riskLevel === "high" ? "feeding_risk_review" : "feeding_schedule_review",
    description: [
      dateSummary,
      `Product: ${productName.trim() || "Unspecified"}`,
      `Medium: ${medium}`,
      `Stage: ${currentStage}`,
      `Risk: ${review.riskLevel}`,
      `Rows: ${scheduleRows.length}`,
      ...review.warnings.map((warning) => `Warning: ${warning}`),
      notes
    ]
      .filter(Boolean)
      .join("\n")
  };

  async function run() {
    if (!enabled || running) return;
    const isCurrent = captureTaskScope();
    if (personalTaskRoute && !isCurrent()) return;
    const revision = ++nextCalculation.current;
    if (personalTaskRoute) currentSaveKey.current = "";
    setRunning(true);
    setFeedback("");
    setResult(null);
    try {
      const response = await generateSchedule({
        growId: growId || undefined,
        ...plantContext.toolRunContext,
        nutrientData: { productName: productName.trim() },
        growMedium: medium.trim(),
        strainType: strainType.trim(),
        experience: experience.trim(),
        weeks: Number(weeks),
        stage: currentStage.trim(),
        inputEC: optionalNumeric(inputEC),
        runoffEC: optionalNumeric(runoffEC),
        inputPH: optionalNumeric(inputPH),
        runoffPH: optionalNumeric(runoffPH),
        waterSource: waterSource.trim()
      });
      if (personalTaskRoute && (!isCurrent() || nextCalculation.current !== revision))
        return;
      setResult(response);
      setResultRevision(revision);
      setGeneratedInput(calculationKey);
      if (!rowsFromSchedule(response).length) {
        setFeedback("The feeding endpoint returned no schedule rows.");
      }
    } catch (error: any) {
      if (!personalTaskRoute || isCurrent())
        setFeedback(error?.message || "Unable to generate feeding schedule.");
    } finally {
      if (nextCalculation.current === revision) setRunning(false);
    }
  }

  async function saveLog() {
    if (
      savingLog.current ||
      recovery.checking ||
      recovery.state?.logId ||
      recovery.state?.removed
    )
      return;
    savingLog.current = true;
    setLogSaving(true);
    try {
      if (recovery.state) {
        const earlier = await recovery.check();
        if (!earlier || earlier.status === "saved" || earlier.status === "removed")
          return;
      }
      await saveLogRecord();
      recovery.clear();
    } catch (failure: any) {
      if (logKey.current) recovery.failed(logKey.current, failure);
      setFeedback(
        failure?.message ||
          "The journal save could not be confirmed. Your draft is retained."
      );
    } finally {
      savingLog.current = false;
      setLogSaving(false);
    }
  }

  async function saveLogRecord() {
    checkSave();
    if (!calendarDay(logDate))
      throw new Error("Choose a journal entry date before saving this plan.");
    const input = {
      nutrientData: { productName: productName.trim() },
      growMedium: medium.trim(),
      strainType: strainType.trim(),
      experience: experience.trim(),
      weeks: Number(weeks),
      stage: currentStage.trim(),
      inputEC: optionalNumeric(inputEC),
      runoffEC: optionalNumeric(runoffEC),
      inputPH: optionalNumeric(inputPH),
      runoffPH: optionalNumeric(runoffPH),
      waterSource: waterSource.trim()
    };
    const toolRunId = await ensureReviewedRun();
    if (toolRunId === null) throw new Error("The reviewed run is no longer current.");
    const created = await saveToolRunAndCreateLog({
      toolRunId,
      clientSaveKey: logKey.current || (logKey.current = journalSaveKey()),
      growId,
      ...plantContext.toolRunContext,
      toolKey: "feeding-schedule",
      input: { ...input, reviewedDraft: reviewDraft },
      output: reviewedOutput,
      type: "note",
      date: logDate,
      title: reviewDraft.title,
      notes: [
        dateSummary,
        `Medium: ${medium}`,
        `Stage: ${currentStage}`,
        `Review risk: ${review.riskLevel}`,
        `Strain type: ${strainType}`,
        plantContext.selectedPlantContext
          ? `Plant: ${plantContext.selectedPlantContext.name || plantContext.selectedPlantContext.cropCommonName || "selected plant"}`
          : "",
        plantContext.selectedPlantContext?.scientificName
          ? `Species: ${plantContext.selectedPlantContext.scientificName}`
          : "",
        notes,
        ...review.warnings.map((warning) => `Warning: ${warning}`),
        ...scheduleRows.map(
          (row) =>
            `Week ${row.week ?? "?"}: ${row.stage || "stage"} - ${row.feed?.amountPerGallon || row.amount || "dose not specified"}`
        )
      ]
        .filter(Boolean)
        .join("\n"),
      tags: ["feeding", "ai_schedule"]
    });
    if (!created.ok) throw new Error(created.error);
    setSavedTargets((current) => ({ ...current, log: saveKey }));
    logKey.current = undefined;
    setFeedback(
      `Saved feeding plan to grow journal for ${readableDay(logDate)} (${plantContext.selectedPlant?.name || "Whole grow"}).`
    );
  }

  return (
    <ScreenBoundary
      title="Feeding Schedule Planner"
      showBack
      backFallbackHref="/home/personal/tools"
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Feeding Schedule Planner
        </Text>
        <Text style={styles.subtitle}>
          Build a conservative schedule and review EC, pH, runoff, medium, and crop-stage
          risks without using AI credits.
        </Text>
        <PersonalFeedPlacement
          placement="top"
          routeKey="personal_tools_feeding_schedule"
          longContent
        />
        {growId ? (
          <Text style={styles.context}>Grow: {handoff?.growName || growId}</Text>
        ) : null}
        <ToolPlantContextPicker
          showWhenEmpty
          plants={plantContext.plants}
          plantId={plantContext.plantId}
          selectedPlant={plantContext.selectedPlant}
          onSelect={plantContext.setPlantId}
          loading={plantContext.loading}
          error={plantContext.error}
          onRetry={plantContext.retry}
          description="Save this plan for Whole grow, or select an existing plant by name. A plant link is optional for this journal entry and review task."
        />

        {assistantDraftId && !handoff ? (
          <Text accessibilityRole="alert" style={styles.context}>
            This Assistant draft is no longer available in this session. Return to the
            Assistant and open Feeding Schedule again to carry it forward.
          </Text>
        ) : null}
        <View style={styles.aiCard}>
          <Text style={styles.aiTitle}>Review before saving</Text>
          <Text style={styles.aiText}>
            This is an unsaved plan. A saved plan is not evidence that feeding happened.
            No feeding or flowering dates are inferred from the journal entry date.
          </Text>
          {handoff ? (
            <Text style={styles.aiText}>
              From your Assistant conversation: {handoff.question}
            </Text>
          ) : null}
          {(handoff?.recordedDates || []).map((item, index) => (
            <Text key={index} style={styles.aiText}>
              {item.label}: {readableDay(item.date)}
            </Text>
          ))}
          {(handoff?.references || []).map((item, index) => (
            <Text key={`ref-${index}`} style={styles.aiText}>
              Assistant reference: {item.title}. Check the source record before accepting
              a date.
            </Text>
          ))}
          <Text style={styles.label}>Reviewed plan and corrections</Text>
          <TextInput
            accessibilityLabel="Feeding plan title"
            style={styles.input}
            value={planTitle}
            placeholder={`${productName.trim() || "Nutrient"} feeding schedule`}
            onChangeText={setPlanTitle}
          />
          <TextInput
            accessibilityLabel="Reviewed feeding plan"
            multiline
            style={styles.input}
            value={reviewedNotes}
            onChangeText={setReviewedNotes}
          />
          <CalendarDateField
            label="Journal entry date (required to save a log)"
            accessibilityLabel="Feeding journal entry date"
            value={logDate}
            onChange={setLogDate}
          />
          <CalendarDateField
            label="Review task due date (optional)"
            accessibilityLabel="Feeding review due date"
            value={dueDate}
            onChange={setDueDate}
            optional
          />
          <CalendarDateField
            label="Next planned feeding (estimate, optional)"
            accessibilityLabel="Next planned feeding date"
            value={plannedFeedDate}
            onChange={setPlannedFeedDate}
            optional
          />
          <CalendarDateField
            label="Planned flowering start (estimate, optional)"
            accessibilityLabel="Planned flowering start"
            value={flowerStart}
            onChange={setFlowerStart}
            optional
          />
          <CalendarDateField
            label="Planned flowering end (estimate, optional)"
            accessibilityLabel="Planned flowering end"
            value={flowerEnd}
            onChange={setFlowerEnd}
            optional
          />
          <Text style={styles.aiText}>
            Correct the planned window above. Saving retains these dates and your reviewed
            notes; it does not change recorded stage dates for the grow. Choose Save to
            Grow Log or Create Feeding Review Task below to confirm that action.
          </Text>
        </View>

        <View style={styles.aiCard}>
          <Text accessibilityRole="header" aria-level={2} style={styles.aiTitle}>
            AI grow-context prefill
          </Text>
          <Text style={styles.aiText}>
            Fill saved recipe, medium, water, stage, and pH/EC fields. The nutrient engine
            still calculates and reviews the schedule.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fill feeding schedule from grow"
            disabled={!growId || prefilling}
            onPress={prefillFromGrow}
            style={[styles.button, (!growId || prefilling) && styles.disabled]}
          >
            <Text style={styles.buttonText}>
              {prefilling ? "Reviewing grow..." : "Fill feeding schedule from grow"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Product or nutrient line</Text>
        <TextInput
          accessibilityLabel="Feeding product or nutrient line"
          style={styles.input}
          value={productName}
          onChangeText={setProductName}
        />
        <Text style={styles.label}>Grow medium</Text>
        <TextInput
          accessibilityLabel="Feeding grow medium"
          style={styles.input}
          value={medium}
          onChangeText={setMedium}
        />
        <Text style={styles.label}>Strain type</Text>
        <TextInput
          accessibilityLabel="Feeding strain type"
          style={styles.input}
          value={strainType}
          onChangeText={setStrainType}
        />
        <Text style={styles.label}>Current stage</Text>
        <TextInput
          accessibilityLabel="Feeding current stage"
          style={styles.input}
          value={currentStage}
          onChangeText={setCurrentStage}
        />
        <Text style={styles.label}>Experience</Text>
        <TextInput
          accessibilityLabel="Feeding experience"
          style={styles.input}
          value={experience}
          onChangeText={setExperience}
        />
        <Text style={styles.label}>Total weeks</Text>
        <TextInput
          accessibilityLabel="Feeding total weeks"
          style={styles.input}
          value={weeks}
          onChangeText={setWeeks}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Input EC</Text>
        <TextInput
          accessibilityLabel="Feeding input EC"
          style={styles.input}
          value={inputEC}
          onChangeText={setInputEC}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Runoff EC</Text>
        <TextInput
          accessibilityLabel="Feeding runoff EC"
          style={styles.input}
          value={runoffEC}
          onChangeText={setRunoffEC}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Input pH</Text>
        <TextInput
          accessibilityLabel="Feeding input pH"
          style={styles.input}
          value={inputPH}
          onChangeText={setInputPH}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Runoff pH</Text>
        <TextInput
          accessibilityLabel="Feeding runoff pH"
          style={styles.input}
          value={runoffPH}
          onChangeText={setRunoffPH}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Water source</Text>
        <TextInput
          accessibilityLabel="Feeding water source"
          style={styles.input}
          value={waterSource}
          onChangeText={setWaterSource}
          placeholder="RO, city, well, rain"
          placeholderTextColor={palette.textMuted}
        />

        {!enabled ? (
          <LockedToolCard
            title="Feeding Schedule Planner"
            capability={CAPABILITY_KEYS.FEEDING_SCHEDULE}
            description="Generate stage-aware feeding plans after this capability is enabled for the account."
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Generate feeding schedule"
          style={[styles.button, (!enabled || running) && styles.disabled]}
          disabled={!enabled || running}
          onPress={run}
        >
          <Text style={styles.buttonText}>
            {running ? "Generating..." : "Generate Schedule"}
          </Text>
        </Pressable>

        <PersonalFeedPlacement
          placement="middle"
          routeKey="personal_tools_feeding_schedule"
          longContent
        />

        <ToolResultSurface
          title="Feeding schedule"
          askAiBaseHref={
            entitlements.mode === "facility"
              ? "/home/facility/ai-ask"
              : "/home/personal/ai"
          }
          status={
            stale
              ? "INPUTS CHANGED — GENERATE AGAIN"
              : result
                ? savedTargets.log === saveKey || savedTargets.task === saveKey
                  ? "SAVED REVIEW"
                  : "UNSAVED RULE REVIEW"
                : "READY"
          }
          summary={notes || "Run the endpoint to generate a schedule."}
          metrics={[
            { key: "weeks", label: "Requested weeks", value: weeks || "0" },
            { key: "rows", label: "Schedule rows", value: String(scheduleRows.length) },
            { key: "medium", label: "Medium", value: medium || "Unspecified" },
            { key: "stage", label: "Stage", value: currentStage || "Unspecified" },
            {
              key: "risk",
              label: "Review risk",
              value: review.riskLevel.toUpperCase(),
              detail: `${review.warnings.length} warnings`
            }
          ]}
          details={
            scheduleRows.length ? (
              <View style={styles.rows}>
                {scheduleRows.slice(0, 8).map((row, index) => (
                  <Text key={`${row.week || index}`} style={styles.rowText}>
                    Week {row.week ?? index + 1}: {row.stage || "stage"} |{" "}
                    {row.feed?.amountPerGallon || row.amount || "dose pending"}
                  </Text>
                ))}
              </View>
            ) : undefined
          }
          assumptions={[
            "GrowPath's rule engine reviews the schedule without using AI credits.",
            ...review.warnings,
            ...review.recommendations,
            "Confirm product label rates, local regulations, runoff, EC, and plant response before applying."
          ]}
          actions={
            result && growId
              ? [
                  {
                    key: "save-log",
                    label: "Save to Grow Log",
                    onPress: saveLog,
                    disabled:
                      stale ||
                      logSaving ||
                      recovery.checking ||
                      Boolean(recovery.state?.logId || recovery.state?.removed) ||
                      savedTargets.log === saveKey ||
                      Boolean(assistantDraftId && !handoff),
                    pendingLabel: "Saving..."
                  },
                  {
                    key: "create-task",
                    label: "Create Feeding Review Task",
                    variant: "secondary",
                    pendingLabel: "Creating...",
                    onPress: async () => {
                      const isReviewed = captureReviewedTask();
                      if (personalTaskRoute && !isReviewed()) return;
                      checkSave();
                      if (personalTaskRoute) {
                        const saved = await taskSave.create(
                          reviewTaskDraft,
                          () =>
                            token
                              ? ensureReviewedRun(isReviewed, token)
                              : Promise.resolve(null),
                          isReviewed
                        );
                        if (!saved || !isReviewed()) return;
                      } else {
                        const toolRunId = await ensureReviewedRun();
                        if (!toolRunId) return;
                        const taskResult = await saveToolRunAndCreateTask({
                          toolRunId,
                          growId,
                          ...plantContext.toolRunContext,
                          toolKey: "feeding-schedule",
                          input: { ...engineInput, reviewedDraft: reviewDraft },
                          output: reviewedOutput,
                          title: "Review generated feeding schedule",
                          description: reviewTaskDraft.description,
                          priority: "medium",
                          dueDate: dueDate || undefined,
                          ...feedingReviewTaskMetadata(review.riskLevel)
                        });
                        if (!taskResult.ok) throw new Error(taskResult.error);
                      }
                      setSavedTargets((current) => ({ ...current, task: saveKey }));
                      setFeedback(
                        `Created feeding review task (${plantContext.selectedPlant?.name || "Whole grow"}); due ${readableDay(dueDate)}.`
                      );
                    },
                    disabled:
                      stale ||
                      (personalTaskRoute &&
                        (!taskSave.ready ||
                          taskSave.busy ||
                          Boolean(taskSave.recovery))) ||
                      savedTargets.task === saveKey ||
                      Boolean(assistantDraftId && !handoff)
                  }
                ]
              : []
          }
          feedback={feedback}
          contextMessage={!growId ? "Select a grow to save this schedule." : undefined}
        />
        {taskSave.recovery || taskSave.notice ? (
          <View style={{ gap: 8 }}>
            <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
              {taskSave.notice ||
                (taskSave.recovery?.status === "saved"
                  ? "Your earlier review task is saved."
                  : taskSave.recovery?.status === "removed"
                    ? "Your earlier review task was removed."
                    : taskSave.recovery?.status === "unconfirmed"
                      ? "No saved task is confirmed yet. You can retry the original reviewed plan."
                      : "Check the earlier review task before starting another.")}
            </Text>
            {taskSave.recovery?.status === "saved" ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (captureTaskScope()()) {
                    router.push(
                      `/home/personal/grows/${encodeURIComponent(growId)}/tasks` as any
                    );
                  }
                }}
              >
                <Text style={{ color: palette.link }}>Open grow tasks</Text>
              </Pressable>
            ) : null}
            {taskSave.recovery?.status === "saved" ||
            taskSave.recovery?.status === "removed" ? (
              <Pressable
                accessibilityRole="button"
                disabled={taskSave.busy}
                onPress={async () => {
                  if ((await taskSave.dismiss()) === "removed" && captureTaskScope()()) {
                    setSavedTargets((current) => ({ ...current, task: "" }));
                  }
                }}
              >
                <Text style={{ color: palette.link }}>Start another review task</Text>
              </Pressable>
            ) : taskSave.recovery ? (
              <Pressable
                accessibilityRole="button"
                disabled={taskSave.busy}
                onPress={() =>
                  taskSave.check(taskSave.recovery?.status === "unconfirmed")
                }
              >
                <Text style={{ color: palette.link }}>
                  {taskSave.busy
                    ? "Checking..."
                    : taskSave.recovery.status === "unconfirmed"
                      ? "Retry original task"
                      : "Check earlier task"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <JournalSaveRecovery
          recovery={recovery}
          busy={logSaving}
          onStartSeparate={() => {
            logKey.current = undefined;
            recovery.clear();
            setFeedback("");
          }}
        />

        <PersonalFeedPlacement
          placement="bottom"
          routeKey="personal_tools_feeding_schedule"
          longContent
        />
      </ScrollView>
    </ScreenBoundary>
  );
}

export const createFeedingScheduleStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { padding: 20, paddingBottom: 40, backgroundColor: palette.page, gap: 8 },
    title: { fontSize: 22, fontWeight: "800", color: palette.text },
    subtitle: { color: palette.textMuted, lineHeight: 20 },
    context: { color: palette.link, fontWeight: "800" },
    label: { color: palette.text, fontWeight: "800", marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      color: palette.text,
      padding: 10
    },
    button: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    buttonText: { color: palette.accentText, fontWeight: "800" },
    disabled: { opacity: 0.5 },
    rows: { gap: 5 },
    rowText: { color: palette.textMuted, lineHeight: 19 },
    aiCard: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    aiTitle: { color: palette.text, fontWeight: "800" },
    aiText: { color: palette.textMuted, lineHeight: 19 }
  });
