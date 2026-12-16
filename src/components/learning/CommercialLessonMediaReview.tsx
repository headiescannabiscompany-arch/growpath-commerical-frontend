import React, { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError } from "@/api/apiRequest";
import {
  type CommercialCourseLesson,
  saveCommercialLessonMediaReview
} from "@/api/commercialWorkflows";
import { useAuth } from "@/auth/AuthContext";
import { InlineError } from "@/components/InlineError";
import LessonMediaCard from "@/components/learning/LessonMediaCard";
import LessonMediaSourceEditor from "@/components/learning/LessonMediaSourceEditor";
import {
  lessonMediaDraftFromLesson,
  normalizeLessonMediaDraft
} from "@/features/learning/lessonMedia";
import { type ThemePalette, useAppTheme } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

type Props = {
  courseId: string;
  lessonId: string;
  sourceRevision: string;
  lesson: CommercialCourseLesson;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: (lesson: CommercialCourseLesson) => void;
  onReload: (signal: AbortSignal) => Promise<CommercialCourseLesson | null>;
};

export default function CommercialLessonMediaReview({
  courseId,
  lessonId,
  sourceRevision,
  lesson,
  disabled,
  onBusyChange,
  onCancel,
  onSaved,
  onReload
}: Props) {
  const auth = useAuth();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const authorId = auth.user?.id || auth.user?._id;
  const [session] = useState(() => ({ authorId, token: auth.token }));
  const [draft, setDraft] = useState(() => lessonMediaDraftFromLesson(lesson));
  const [showPlayback, setShowPlayback] = useState(false);
  const [pending, setPending] = useState<"save" | "reload" | null>(null);
  const [reloadRequired, setReloadRequired] = useState(false);
  const [issue, setIssue] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const savedMedia = normalizeLessonMediaDraft(
    lessonMediaDraftFromLesson(lesson)
  ).mediaSource;
  const activeSession = Boolean(
    authorId &&
    auth.token &&
    session.authorId === authorId &&
    session.token === auth.token
  );
  const busy = Boolean(pending) || disabled;

  useEffect(
    () => () => {
      const request = requestRef.current;
      if (request) {
        requestRef.current = null;
        request.abort();
        onBusyChange(false);
      }
    },
    [onBusyChange]
  );

  useEffect(() => {
    if (!activeSession) {
      requestRef.current?.abort();
      onCancel();
    }
  }, [activeSession, onCancel]);

  async function openSource() {
    if (!savedMedia) return;
    if (savedMedia.sourceType === "growpath_upload") {
      setShowPlayback(true);
      return;
    }
    try {
      await Linking.openURL(savedMedia.externalLinkFallback);
    } catch {
      setIssue("The saved video could not be opened. Try opening it again.");
    }
  }

  async function perform(action: "save" | "reload") {
    if (!activeSession || disabled || requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    setPending(action);
    setIssue("");
    onBusyChange(true);
    try {
      if (action === "reload") {
        const refreshed = await onReload(request.signal);
        if (!request.signal.aborted && refreshed) {
          setDraft(lessonMediaDraftFromLesson(refreshed));
          setShowPlayback(false);
          setReloadRequired(false);
        }
        return;
      }

      const result = await saveCommercialLessonMediaReview(
        courseId,
        lessonId,
        sourceRevision,
        {
          availabilityStatus: draft.availabilityStatus,
          availabilityNote: draft.availabilityNote,
          creatorRightsConfirmed: draft.creatorRightsConfirmed,
          captionsStatus: draft.captionsStatus,
          transcriptStatus: draft.transcriptStatus,
          textSummary: draft.textSummary,
          allowEmbed: draft.allowEmbed
        },
        request.signal
      );
      if (!request.signal.aborted) onSaved(result);
    } catch (error) {
      if (request.signal.aborted) return;
      if (action === "reload") {
        setIssue("The saved lesson could not be reloaded. Try reloading it again.");
      } else if (error instanceof ApiError && error.status === 409) {
        setShowPlayback(false);
        setReloadRequired(true);
        setIssue(
          "The saved video changed. Reload the lesson before reviewing its current video."
        );
      } else if (
        error instanceof ApiError &&
        (error.status === 400 || error.status === 422)
      ) {
        setIssue("The review could not be saved. Check the details below and try again.");
      } else {
        setShowPlayback(false);
        setReloadRequired(true);
        setIssue(
          "GrowPath could not confirm the review was saved. Reload the lesson to check its status."
        );
      }
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setPending(null);
        onBusyChange(false);
      }
    }
  }

  if (!activeSession || !savedMedia) return null;

  return (
    <View>
      {issue ? <InlineError title="Video review" message={issue} /> : null}
      {showPlayback ? <LessonMediaCard lesson={lesson} compact /> : null}
      <LessonMediaSourceEditor
        value={draft}
        onChange={setDraft}
        disabled={busy || reloadRequired}
        reviewMode={{ onOpenSource: openSource }}
      />
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => perform(reloadRequired ? "reload" : "save")}
          style={[styles.primaryAction, busy && styles.disabled]}
        >
          <Text style={styles.primaryText}>
            {reloadRequired
              ? pending === "reload"
                ? "Reloading…"
                : "Reload saved lesson"
              : pending === "save"
                ? "Saving review…"
                : "Save review"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onCancel}
          style={[styles.secondaryAction, busy && styles.disabled]}
        >
          <Text style={styles.secondaryText}>Cancel review</Text>
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(palette: ThemePalette) {
  return StyleSheet.create({
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    primaryAction: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      padding: 12
    },
    primaryText: { color: palette.accentText, fontWeight: "700" },
    secondaryAction: {
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      padding: 12
    },
    secondaryText: { color: palette.text, fontWeight: "700" },
    disabled: { opacity: 0.55 }
  });
}
