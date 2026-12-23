import { Link } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { apiRequest } from "@/api/apiRequest";
import {
  CommercialCourse,
  createCommercialCourse,
  fetchCommercialCourses,
  fetchProductLines,
  ProductLine
} from "@/api/commercialWorkflows";
import { InlineError } from "@/components/InlineError";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import { type ThemePalette, useAppTheme } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { persistImageUri, resolveImageUri } from "@/utils/photoUploads";

type CourseForm = {
  title: string;
  description: string;
  thumbnailUrl: string;
  bannerUrl: string;
  category: string;
  growInterests: string;
  skillLevel: string;
  access: "free" | "paid" | "followers" | "customers" | "private";
  price: string;
  linkedProductIds: string;
  linkedProductLineIds: string;
  linkedGrowIds: string;
  linkedLiveIds: string;
  linkedVideoUrls: string;
  documentUrls: string;
  forumThreadId: string;
  moduleOutline: string;
  lessonOutline: string;
  quizOutline: string;
  taskChecklist: string;
};

const EMPTY_FORM: CourseForm = {
  title: "",
  description: "",
  thumbnailUrl: "",
  bannerUrl: "",
  category: "Product education",
  growInterests: "",
  skillLevel: "",
  access: "free",
  price: "",
  linkedProductIds: "",
  linkedProductLineIds: "",
  linkedGrowIds: "",
  linkedLiveIds: "",
  linkedVideoUrls: "",
  documentUrls: "",
  forumThreadId: "",
  moduleOutline: "",
  lessonOutline: "",
  quizOutline: "",
  taskChecklist: ""
};

const COURSE_ACCESS_OPTIONS: Array<{
  value: CourseForm["access"];
  label: string;
}> = [
  { value: "free", label: "Free" },
  { value: "paid", label: "Paid" },
  { value: "followers", label: "Followers only" },
  { value: "customers", label: "Customers only" },
  { value: "private", label: "Private" }
];

const COURSE_CATEGORY_OPTIONS = [
  "Product education",
  "Grow methods",
  "Plant care",
  "Live workshop",
  "Facility training"
];

function formatCourseLabel(value: unknown) {
  const normalized = String(value || "")
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  return normalized
    ? normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase()
    : "";
}

const FULL_COURSE_BUILDER_HREF = "/courses/create?from=%2Fhome%2Fcommercial%2Fcourses";

function splitList(value: string) {
  return value
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function feedCampaignIds(row: any) {
  return row?.linkedFeedCampaignIds || row?.linkedFeedPostIds || [];
}

function splitIds(value: string) {
  return splitList(value);
}

function courseId(course: CommercialCourse) {
  return course.id || course._id || course.title || "course";
}

function productLineId(line: ProductLine) {
  return String(line.id || line._id || line.name || "").trim();
}

function appendIdList(value: string, id: string) {
  if (!id) return value;
  const ids = splitIds(value);
  return ids.includes(id) ? ids.join(", ") : [...ids, id].join(", ");
}

function outlineItems(value: string, type: "module" | "lesson" | "task") {
  return splitList(value).map((title, index) => ({
    title,
    sortOrder: index + 1,
    status: "draft",
    ...(type === "lesson" ? { lessonType: "article" } : null),
    ...(type === "task"
      ? { sourceType: "course", priority: "normal", status: "open" }
      : null)
  }));
}

function quizItems(value: string) {
  return value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [question, ...options] = line
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean);
      return {
        title: question,
        question,
        options,
        sortOrder: index + 1,
        status: "draft"
      };
    });
}

function courseSetupWarnings(course: Partial<CommercialCourse>) {
  const warnings: string[] = [];
  if (!course.category?.trim()) warnings.push("add category");
  if (!course.description?.trim()) warnings.push("add description");
  if (!course.growInterests?.length) warnings.push("add grow interests");
  if (!course.modules?.length) warnings.push("add module");
  if (!course.lessons?.length) warnings.push("add lesson");
  if (course.access === "paid") {
    if (!Number(course.price)) warnings.push("add paid price");
  }
  return warnings;
}

function courseThumbnailUrl(course: Partial<CommercialCourse>) {
  return resolveImageUri(course.thumbnailUrl || course.bannerUrl || "");
}

function ActionLink({ href, label }: { href: string; label: string }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createCommercialCoursesStyles(palette), [palette]);

  return (
    <Link href={href as any} asChild>
      <Pressable accessibilityRole="button" style={styles.action}>
        <Text style={styles.actionText}>{label}</Text>
      </Pressable>
    </Link>
  );
}

export default function CommercialCoursesRoute() {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createCommercialCoursesStyles(palette), [palette]);
  const [courses, setCourses] = useState<CommercialCourse[]>([]);
  const [productLines, setProductLines] = useState<ProductLine[]>([]);
  const [form, setForm] = useState<CourseForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [readError, setReadError] = useState<any>(null);
  const [lineReadFailed, setLineReadFailed] = useState(false);
  const readInFlight = useRef(false);
  const mounted = useRef(true);
  const [saving, setSaving] = useState(false);
  const [creatingTaskForCourseId, setCreatingTaskForCourseId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<any>(null);

  const publishedCount = useMemo(
    () => courses.filter((course) => course.status === "published").length,
    [courses]
  );
  const paidCount = useMemo(
    () => courses.filter((course) => course.access === "paid").length,
    [courses]
  );
  const formWarnings = courseSetupWarnings({
    title: form.title,
    description: form.description,
    thumbnailUrl: form.thumbnailUrl,
    bannerUrl: form.bannerUrl,
    category: form.category,
    growInterests: splitList(form.growInterests),
    access: form.access,
    price:
      Number.isFinite(Number(form.price)) && Number(form.price) > 0
        ? Number(form.price)
        : 0,
    modules: outlineItems(form.moduleOutline, "module"),
    lessons: outlineItems(form.lessonOutline, "lesson")
  });

  async function loadCourses() {
    if (readInFlight.current) return;
    readInFlight.current = true;
    setLoading(true);
    setReadError(null);
    try {
      const [courseResult, lineResult] = await Promise.allSettled([
        fetchCommercialCourses(),
        fetchProductLines()
      ]);
      if (!mounted.current) return;
      setLineReadFailed(lineResult.status === "rejected");
      setProductLines(lineResult.status === "fulfilled" ? lineResult.value : []);
      if (courseResult.status === "rejected") throw courseResult.reason;
      setCourses(courseResult.value);
      setLoaded(true);
    } catch (err) {
      if (mounted.current) setReadError(err);
    } finally {
      readInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  useEffect(() => {
    mounted.current = true;
    loadCourses();
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submitCourse() {
    if (readInFlight.current || !form.title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const paidPrice = Number(form.price);
      if (form.access === "paid" && (!Number.isFinite(paidPrice) || paidPrice <= 0)) {
        throw new Error("Enter a positive paid-course price before creating the draft.");
      }
      const [thumbnailUrl, bannerUrl] = await Promise.all([
        persistImageUri(form.thumbnailUrl.trim()),
        persistImageUri(form.bannerUrl.trim())
      ]);
      await createCommercialCourse({
        title: form.title.trim(),
        description: form.description.trim(),
        thumbnailUrl: thumbnailUrl || undefined,
        bannerUrl: bannerUrl || undefined,
        category: form.category.trim() || "Product education",
        growInterests: splitList(form.growInterests),
        skillLevel: form.skillLevel.trim() || undefined,
        access: form.access,
        price: form.access === "paid" ? Math.round(paidPrice * 100) / 100 : 0,
        linkedProductIds: splitIds(form.linkedProductIds),
        linkedProductLineIds: splitIds(form.linkedProductLineIds),
        linkedTrialIds: splitIds(form.linkedGrowIds),
        linkedGrowIds: splitIds(form.linkedGrowIds),
        linkedLiveIds: splitIds(form.linkedLiveIds),
        linkedVideoUrls: splitList(form.linkedVideoUrls),
        documentUrls: splitList(form.documentUrls),
        forumThreadId: form.forumThreadId.trim() || undefined,
        modules: outlineItems(form.moduleOutline, "module"),
        lessons: outlineItems(form.lessonOutline, "lesson"),
        quizzes: quizItems(form.quizOutline),
        tasks: outlineItems(form.taskChecklist, "task")
      });
      setForm(EMPTY_FORM);
      await loadCourses();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  async function pickCourseImage(kind: "thumbnailUrl" | "bannerUrl") {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(
        new Error("Photo-library permission is required to upload a course image.")
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.85
    });
    if (result.canceled) return;
    const uri = result.assets.find((asset) => asset.uri)?.uri;
    if (uri) setForm((prev) => ({ ...prev, [kind]: uri }));
  }

  async function createCourseSetupTask(course: CommercialCourse, warnings: string[]) {
    const id = courseId(course);
    if (!id || !warnings.length || creatingTaskForCourseId) return;
    setCreatingTaskForCourseId(String(id));
    setFeedback("");
    setError(null);
    try {
      await apiRequest("/api/tasks", {
        method: "POST",
        body: {
          workspaceType: "commercial",
          title: `Complete course setup: ${course.title || "Course"}`,
          description: `Missing setup: ${warnings.join(", ")}.`,
          sourceType: "course",
          sourceId: String(id),
          sourceObjectId: String(id),
          allDay: true,
          calendarType: "course_setup_task",
          sourceStage: "course_setup_review",
          linkedCourseId: String(id),
          growInterests: course.growInterests || [],
          linkedProductIds: course.linkedProductIds || [],
          linkedProductLineIds: course.linkedProductLineIds || [],
          linkedTrialIds: course.linkedTrialIds || course.linkedGrowIds || [],
          linkedGrowIds: course.linkedGrowIds || [],
          linkedLiveIds: course.linkedLiveIds || [],
          linkedFeedCampaignIds: feedCampaignIds(course),
          linkedFeedPostIds: feedCampaignIds(course),
          linkedForumThreadId: course.forumThreadId,
          priority: warnings.some((warning) =>
            ["add lesson", "add module", "add paid price"].includes(warning)
          )
            ? "high"
            : "normal",
          status: "open",
          dueAt: new Date().toISOString().slice(0, 10),
          reminderPlan: { label: "24 hours before", channels: ["in_app"] }
        }
      });
      setFeedback(`Created setup task for ${course.title || "course"}.`);
    } catch (err) {
      setError(err);
    } finally {
      setCreatingTaskForCourseId("");
    }
  }

  return (
    <AppPage
      routeKey="commercial-courses"
      longContent
      header={
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.kicker}>Commercial workspace</Text>
            <Text style={styles.title}>Commercial Course Builder</Text>
            <Text style={styles.subtitle}>
              Commercial courses should teach product use, grow methods, plant care,
              seasonal gardening, and customer onboarding with products and trials
              attached.
            </Text>
          </View>
          <View style={styles.headerActions}>
            <ActionLink href="/courses" label="Open Course Catalog" />
            <ActionLink href={FULL_COURSE_BUILDER_HREF} label="Create Course" />
            <ActionLink href="/home/commercial/feed" label="Create Feed Campaign" />
            <ActionLink href="/home/commercial/products" label="Products" />
          </View>
        </View>
      }
    >
      <AppCard>
        <Text style={styles.cardTitle}>Create a course</Text>
        <Text style={styles.body}>
          All user types can create courses. Commercial courses should add storefront
          context: product use, grow methods, plant care, seasonal gardening, support, and
          customer onboarding.
        </Text>
        <View style={styles.metricGrid}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{loaded ? courses.length : "—"}</Text>
            <Text style={styles.metricLabel}>Courses</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{loaded ? publishedCount : "—"}</Text>
            <Text style={styles.metricLabel}>Published</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{loaded ? paidCount : "—"}</Text>
            <Text style={styles.metricLabel}>Paid</Text>
          </View>
        </View>
        {loading ? <Text style={styles.muted}>Loading commercial courses...</Text> : null}
        {loaded && (loading || readError) ? (
          <Text style={styles.muted}>
            {loading
              ? "Showing previously loaded courses while refreshing."
              : "Showing previously loaded courses. Refresh failed; retry for current records."}
          </Text>
        ) : null}
        {!loaded && readError ? (
          <Text style={styles.muted}>
            Commercial courses are unavailable. Retry to load saved courses.
          </Text>
        ) : null}
        {lineReadFailed && !loading ? (
          <Text style={styles.muted}>
            Product Line choices are unavailable. Retry to reload choices; your draft
            links are unchanged.
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            readError || lineReadFailed
              ? "Retry commercial courses"
              : "Refresh commercial courses"
          }
          disabled={loading || saving}
          onPress={loadCourses}
          style={[styles.action, loading || saving ? styles.disabled : null]}
        >
          <Text style={styles.actionText}>
            {readError || lineReadFailed ? "Retry" : "Refresh courses"}
          </Text>
        </Pressable>
        {feedback ? <Text style={styles.successText}>{feedback}</Text> : null}
        {error ? <InlineError error={error} /> : null}
        <View style={styles.actions}>
          <ActionLink href={FULL_COURSE_BUILDER_HREF} label="Open Full Course Builder" />
        </View>
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Create commercial course</Text>
        <Text style={styles.body}>
          For provider-aware GrowPath uploads, YouTube, Rumble, Vimeo, other video links,
          Twitch lives, shared Schedule, and Notification Center reminders, use the Full
          Course Builder. This quick form remains available for a lightweight commercial
          draft.
        </Text>
        <TextInput
          value={form.title}
          onChangeText={(title) => setForm((prev) => ({ ...prev, title }))}
          accessibilityLabel="Commercial course title"
          placeholder="Course title"
          placeholderTextColor={palette.textMuted}
          style={styles.input}
        />
        <Text style={styles.selectorLabel}>Course category</Text>
        <View
          style={styles.actions}
          accessibilityRole="radiogroup"
          accessibilityLabel="Commercial course category"
        >
          {COURSE_CATEGORY_OPTIONS.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`Set commercial course category to ${value}`}
              aria-checked={form.category === value}
              accessibilityState={{ checked: form.category === value, disabled: saving }}
              disabled={saving}
              onPress={() => setForm((prev) => ({ ...prev, category: value }))}
              style={[
                styles.action,
                form.category === value ? styles.actionSelected : null
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  form.category === value ? styles.actionTextSelected : null
                ]}
              >
                {value}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.formGrid}>
          <TextInput
            value={form.thumbnailUrl}
            onChangeText={(thumbnailUrl) =>
              setForm((prev) => ({ ...prev, thumbnailUrl }))
            }
            accessibilityLabel="Commercial course thumbnail URL"
            placeholder="Thumbnail image URL"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.bannerUrl}
            onChangeText={(bannerUrl) => setForm((prev) => ({ ...prev, bannerUrl }))}
            accessibilityLabel="Commercial course banner URL"
            placeholder="Banner image URL"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.growInterests}
            onChangeText={(growInterests) =>
              setForm((prev) => ({ ...prev, growInterests }))
            }
            accessibilityLabel="Commercial course grow interests"
            placeholder="Grow interests, comma separated"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.skillLevel}
            onChangeText={(skillLevel) => setForm((prev) => ({ ...prev, skillLevel }))}
            accessibilityLabel="Commercial course skill level"
            placeholder="Skill level"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
        </View>
        <TextInput
          value={form.description}
          onChangeText={(description) => setForm((prev) => ({ ...prev, description }))}
          accessibilityLabel="Commercial course description"
          multiline
          placeholder="What this course teaches and who it helps"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.textArea]}
        />
        <View style={styles.mediaTools}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Upload commercial course thumbnail"
            onPress={() => pickCourseImage("thumbnailUrl")}
            disabled={saving}
            style={[styles.mediaButton, saving && styles.disabled]}
          >
            <Text style={styles.mediaButtonText}>Upload thumbnail</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Upload commercial course banner"
            onPress={() => pickCourseImage("bannerUrl")}
            disabled={saving}
            style={[styles.mediaButton, saving && styles.disabled]}
          >
            <Text style={styles.mediaButtonText}>Upload banner</Text>
          </Pressable>
        </View>
        {form.thumbnailUrl || form.bannerUrl ? (
          <View style={styles.previewGrid}>
            {form.thumbnailUrl ? (
              <Image
                source={{ uri: resolveImageUri(form.thumbnailUrl) }}
                style={styles.thumbnailPreview}
                resizeMode="cover"
                accessibilityLabel="Commercial course thumbnail preview"
              />
            ) : null}
            {form.bannerUrl ? (
              <Image
                source={{ uri: resolveImageUri(form.bannerUrl) }}
                style={styles.bannerPreview}
                resizeMode="cover"
                accessibilityLabel="Commercial course banner preview"
              />
            ) : null}
          </View>
        ) : null}
        <View style={styles.formGrid}>
          <TextInput
            value={form.linkedProductIds}
            onChangeText={(linkedProductIds) =>
              setForm((prev) => ({ ...prev, linkedProductIds }))
            }
            accessibilityLabel="Commercial course linked products"
            placeholder="Linked product IDs, comma separated"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.linkedProductLineIds}
            onChangeText={(linkedProductLineIds) =>
              setForm((prev) => ({ ...prev, linkedProductLineIds }))
            }
            accessibilityLabel="Commercial course linked product lines"
            placeholder="Linked product line IDs, or choose below"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          {productLines.length ? (
            <View style={styles.lineSelector}>
              <Text style={styles.selectorLabel}>Choose Product Line</Text>
              <View style={styles.selectorActions}>
                {productLines.slice(0, 4).map((line) => {
                  const id = productLineId(line);
                  const name = line.name || "Product line";
                  const selected = splitIds(form.linkedProductLineIds).includes(id);
                  return (
                    <Pressable
                      key={`course-line-${id || name}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Use course product line ${name}`}
                      onPress={() =>
                        setForm((prev) => ({
                          ...prev,
                          linkedProductLineIds: appendIdList(
                            prev.linkedProductLineIds,
                            id
                          )
                        }))
                      }
                      style={[styles.action, selected && styles.actionSelected]}
                    >
                      <Text
                        style={[
                          styles.actionText,
                          selected ? styles.actionTextSelected : null
                        ]}
                      >
                        {name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <TextInput
            value={form.linkedGrowIds}
            onChangeText={(linkedGrowIds) =>
              setForm((prev) => ({ ...prev, linkedGrowIds }))
            }
            accessibilityLabel="Commercial course linked evidence runs"
            placeholder="Linked evidence run IDs"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.linkedLiveIds}
            onChangeText={(linkedLiveIds) =>
              setForm((prev) => ({ ...prev, linkedLiveIds }))
            }
            accessibilityLabel="Commercial course linked lives"
            placeholder="Linked live IDs"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.linkedVideoUrls}
            onChangeText={(linkedVideoUrls) =>
              setForm((prev) => ({ ...prev, linkedVideoUrls }))
            }
            accessibilityLabel="Commercial course linked videos"
            placeholder="Video URLs, comma or newline separated"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.documentUrls}
            onChangeText={(documentUrls) =>
              setForm((prev) => ({ ...prev, documentUrls }))
            }
            accessibilityLabel="Commercial course documents"
            placeholder="Document URLs, comma or newline separated"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.forumThreadId}
            onChangeText={(forumThreadId) =>
              setForm((prev) => ({ ...prev, forumThreadId }))
            }
            accessibilityLabel="Commercial course Forum Q&A thread"
            placeholder="Course discussion Forum/Q&A thread ID"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
          <TextInput
            value={form.price}
            onChangeText={(price) => setForm((prev) => ({ ...prev, price }))}
            accessibilityLabel="Commercial course price"
            keyboardType="decimal-pad"
            placeholder="Price if paid"
            placeholderTextColor={palette.textMuted}
            style={styles.input}
          />
        </View>
        {form.access === "paid" ? (
          <Text style={styles.muted}>
            Save the course price here. GrowPath verifies your Stripe payout connection
            when you publish and creates the Checkout price automatically; no Stripe IDs
            are required.
          </Text>
        ) : null}
        <TextInput
          value={form.moduleOutline}
          onChangeText={(moduleOutline) =>
            setForm((prev) => ({ ...prev, moduleOutline }))
          }
          accessibilityLabel="Commercial course module outline"
          multiline
          placeholder="Module outline, one per line"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.textArea]}
        />
        <TextInput
          value={form.lessonOutline}
          onChangeText={(lessonOutline) =>
            setForm((prev) => ({ ...prev, lessonOutline }))
          }
          accessibilityLabel="Commercial course lesson outline"
          multiline
          placeholder="Lesson outline, one per line"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.textArea]}
        />
        <TextInput
          value={form.quizOutline}
          onChangeText={(quizOutline) => setForm((prev) => ({ ...prev, quizOutline }))}
          accessibilityLabel="Commercial course quiz outline"
          multiline
          placeholder="Quiz question | option A | option B, one question per line"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.textArea]}
        />
        <TextInput
          value={form.taskChecklist}
          onChangeText={(taskChecklist) =>
            setForm((prev) => ({ ...prev, taskChecklist }))
          }
          accessibilityLabel="Commercial course task checklist"
          multiline
          placeholder="Course tasks/checklist, one per line"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.textArea]}
        />
        <View
          style={styles.actions}
          accessibilityRole="radiogroup"
          accessibilityLabel="Commercial course access"
        >
          {COURSE_ACCESS_OPTIONS.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`Set commercial course access to ${label}`}
              aria-checked={form.access === value}
              accessibilityState={{ checked: form.access === value }}
              onPress={() => setForm((prev) => ({ ...prev, access: value }))}
              style={[
                styles.action,
                form.access === value ? styles.actionSelected : null
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  form.access === value ? styles.actionTextSelected : null
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        {formWarnings.length ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>Course setup checklist</Text>
            <Text style={styles.warningText}>{formWarnings.join(" | ")}</Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create commercial course"
          disabled={loading || saving || !form.title.trim()}
          onPress={submitCourse}
          style={[
            styles.primaryAction,
            loading || saving || !form.title.trim() ? styles.disabled : null
          ]}
        >
          <Text style={styles.primaryActionText}>
            {saving ? "Creating..." : "Create Course"}
          </Text>
        </Pressable>
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Current commercial courses</Text>
        {courses.length ? (
          <View style={styles.list}>
            {courses.map((course) =>
              (() => {
                const closed = course.salesClosed === true;
                const warnings = closed ? [] : courseSetupWarnings(course);
                return (
                  <View key={courseId(course)} style={styles.courseRow}>
                    {courseThumbnailUrl(course) ? (
                      <Image
                        accessibilityLabel={`${course.title || "Course"} thumbnail`}
                        source={{ uri: courseThumbnailUrl(course) }}
                        style={styles.courseThumbnail}
                      />
                    ) : null}
                    <Text style={styles.courseTitle}>
                      {course.title || "Untitled course"}
                    </Text>
                    <Text style={styles.courseMeta}>
                      {[
                        formatCourseLabel(course.category),
                        formatCourseLabel(course.skillLevel),
                        closed ? "New sales are closed" : formatCourseLabel(course.access || "free"),
                        formatCourseLabel(course.status || "draft"),
                        course.growInterests?.length
                          ? `Interests: ${course.growInterests.join(", ")}`
                          : null,
                        course.linkedLiveIds?.length
                          ? `Lives: ${course.linkedLiveIds.join(", ")}`
                          : null
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {course.modules?.length ||
                    course.lessons?.length ||
                    course.quizzes?.length ||
                    course.tasks?.length ? (
                      <Text style={styles.courseMeta}>
                        {[
                          course.modules?.length
                            ? `${course.modules.length} modules`
                            : null,
                          course.lessons?.length
                            ? `${course.lessons.length} lessons`
                            : null,
                          course.quizzes?.length
                            ? `${course.quizzes.length} quizzes`
                            : null,
                          course.tasks?.length ? `${course.tasks.length} tasks` : null
                        ]
                          .filter(Boolean)
                          .join(" | ")}
                      </Text>
                    ) : null}
                    {course.description ? (
                      <Text style={styles.courseBody}>{course.description}</Text>
                    ) : null}
                    {warnings.length ? (
                      <View style={styles.warningBox}>
                        <Text style={styles.warningTitle}>Missing course setup</Text>
                        <Text style={styles.warningText}>{warnings.join(" | ")}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Create setup task for ${course.title || "course"}`}
                          disabled={creatingTaskForCourseId === String(courseId(course))}
                          onPress={() => createCourseSetupTask(course, warnings)}
                          style={[
                            styles.action,
                            creatingTaskForCourseId === String(courseId(course))
                              ? styles.disabled
                              : null
                          ]}
                        >
                          <Text style={styles.actionText}>
                            {creatingTaskForCourseId === String(courseId(course))
                              ? "Creating..."
                              : "Create Task"}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                    <View style={styles.actions}>
                      <ActionLink
                        href={`/home/commercial/courses/${encodeURIComponent(courseId(course))}?preview=1`}
                        label="Learner Preview"
                      />
                      {course.forumThreadId ? (
                        <ActionLink
                          href={`/forum/post?id=${encodeURIComponent(course.forumThreadId)}`}
                          label="Course Discussion"
                        />
                      ) : null}
                      <ActionLink
                        href={`/home/commercial/courses/${encodeURIComponent(courseId(course))}`}
                        label={closed ? "View Course" : "Edit Course"}
                      />
                    </View>
                  </View>
                );
              })()
            )}
          </View>
        ) : loaded && !loading && !readError ? (
          <Text style={styles.muted}>No commercial courses yet.</Text>
        ) : null}
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Product education</Text>
        <Text style={styles.body}>
          A commercial course should be able to teach exactly how to use a product,
          formula, plant line, or service and then route users to the correct public
          store/product/support destination.
        </Text>
        <Text style={styles.bullet}>
          Attach product IDs or product-line IDs to course metadata
        </Text>
        <Text style={styles.bullet}>
          Use trial results and evidence reports as lesson evidence
        </Text>
        <Text style={styles.bullet}>
          Announce course updates through linked feed campaigns
        </Text>
        <Text style={styles.bullet}>
          Send users back to public product pages and forum support threads
        </Text>
        <View style={styles.actions}>
          <ActionLink href="/home/commercial/trials" label="Product Trials" />
          <ActionLink href="/home/commercial/storefront" label="Storefront" />
          <ActionLink href="/home/commercial/feed" label="Create Feed Campaign" />
        </View>
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Free and paid courses</Text>
        <Text style={styles.body}>
          Free, Pro, commercial, and facility users can create courses. Commercial
          accounts should use pricing and access levels intentionally rather than hiding
          course creation behind a separate creator mode.
        </Text>
        <Text style={styles.bullet}>
          Free courses for product education, onboarding, and support
        </Text>
        <Text style={styles.bullet}>
          Paid courses for deeper training or professional programs
        </Text>
        <Text style={styles.bullet}>
          Public profiles and storefronts can surface related courses
        </Text>
        <Text style={styles.bullet}>
          Course announcements should link to products, trials, or storefronts when
          relevant
        </Text>
        <View style={styles.actions}>
          <ActionLink
            href="/courses/analytics?from=%2Fhome%2Fcommercial%2Fcourses"
            label="Course Analytics"
          />
          <ActionLink href="/courses" label="Open Course Catalog" />
        </View>
      </AppCard>
    </AppPage>
  );
}

export function createCommercialCoursesStyles(palette: ThemePalette) {
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
      justifyContent: "space-between"
    },
    headerText: {
      flex: 1,
      minWidth: 260
    },
    headerActions: {
      alignContent: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      maxWidth: 440
    },
    kicker: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    title: {
      color: palette.text,
      fontSize: 28,
      fontWeight: "900",
      marginTop: 4
    },
    subtitle: {
      color: palette.textMuted,
      fontSize: 15,
      lineHeight: 22,
      marginTop: 6
    },
    cardTitle: {
      color: palette.text,
      fontSize: 17,
      fontWeight: "900"
    },
    body: {
      color: palette.textMuted,
      fontSize: 14,
      lineHeight: 21,
      marginTop: 8
    },
    metricGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 12
    },
    metric: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      minWidth: 130,
      padding: 9
    },
    metricValue: {
      color: palette.text,
      fontSize: 18,
      fontWeight: "900"
    },
    metricLabel: {
      color: palette.textMuted,
      fontSize: 12,
      marginTop: 2
    },
    formGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8
    },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      flexGrow: 1,
      fontSize: 14,
      minWidth: 220,
      paddingHorizontal: 10,
      paddingVertical: 9,
      marginTop: 8
    },
    textArea: {
      minHeight: 82,
      textAlignVertical: "top"
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 12
    },
    mediaTools: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 12
    },
    mediaButton: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    mediaButtonText: {
      color: palette.accentText,
      fontSize: 13,
      fontWeight: "900"
    },
    previewGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginTop: 10
    },
    thumbnailPreview: {
      aspectRatio: 4 / 3,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      flexGrow: 1,
      minWidth: 180
    },
    bannerPreview: {
      aspectRatio: 16 / 7,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      flexGrow: 2,
      minWidth: 240
    },
    action: {
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 8
    },
    actionSelected: {
      backgroundColor: palette.accent
    },
    actionText: {
      color: palette.link,
      fontSize: 13,
      fontWeight: "900",
      textTransform: "capitalize"
    },
    actionTextSelected: {
      color: palette.accentText
    },
    lineSelector: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      flexGrow: 1,
      marginTop: 8,
      minWidth: 220,
      padding: 9
    },
    selectorLabel: {
      color: palette.link,
      fontSize: 11,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    selectorActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    warningBox: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 10,
      padding: 10
    },
    warningTitle: {
      color: palette.warning,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    warningText: {
      color: palette.warning,
      fontSize: 12,
      fontWeight: "800",
      marginTop: 4
    },
    successText: {
      color: palette.success,
      fontSize: 13,
      fontWeight: "800",
      marginTop: 8
    },
    primaryAction: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    primaryActionText: {
      color: palette.accentText,
      fontSize: 13,
      fontWeight: "900"
    },
    disabled: {
      opacity: 0.5
    },
    list: {
      gap: 10,
      marginTop: 12
    },
    courseRow: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 10
    },
    courseThumbnail: {
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      height: 120,
      marginBottom: 10,
      width: "100%"
    },
    courseTitle: {
      color: palette.text,
      fontSize: 15,
      fontWeight: "900"
    },
    courseMeta: {
      color: palette.textMuted,
      fontSize: 12,
      fontWeight: "700",
      marginTop: 3
    },
    courseBody: {
      color: palette.textMuted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 6
    },
    bullet: {
      color: palette.textSoft,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 6
    },
    muted: {
      color: palette.textMuted,
      fontSize: 13,
      marginTop: 10
    }
  });
}
