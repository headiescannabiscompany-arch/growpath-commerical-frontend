import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ApiError } from "@/api/apiRequest";
import { confirmEmailVerification, type AuthUser } from "@/api/auth";
import { pendingSignupPlan } from "@/features/billing/pendingSignupPlan";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { parseSafeLoginReturnPath, safeLoginPath } from "@/utils/authReturnPath";
import {
  COMPLIMENTARY_CLAIM_PATH,
  hasPendingComplimentaryClaimContinuation
} from "@/utils/complimentaryClaimTokenStore";

type VerifyState = "checking" | "success" | "error";

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{
    token?: string | string[];
    next?: string | string[];
  }>();
  const safeNext = parseSafeLoginReturnPath(params.next);
  const token = useMemo(() => {
    const raw = params.token;
    return Array.isArray(raw) ? raw[0] || "" : raw || "";
  }, [params.token]);

  // Each link owns its result and account hint, including missing-token links.
  // A new token must not briefly display or reuse a previous account's success.
  return <VerificationResult key={token} token={token} safeNext={safeNext} />;
}

function VerificationResult({ token, safeNext }: { token: string; safeNext: string }) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = createVerifyEmailStyles(palette);

  const [state, setState] = useState<VerifyState>("checking");
  const [message, setMessage] = useState("Verifying your email address...");
  const [verifiedUser, setVerifiedUser] = useState<AuthUser | null>(null);
  const [complimentaryContinuation, setComplimentaryContinuation] = useState(false);
  const accountEmail = String(verifiedUser?.email || "");

  useEffect(() => {
    setComplimentaryContinuation(hasPendingComplimentaryClaimContinuation());
  }, []);

  useEffect(() => {
    let mounted = true;

    async function verify() {
      if (!token) {
        setState("error");
        setMessage("This verification link is missing a token.");
        return;
      }

      try {
        const response = await confirmEmailVerification(token);
        if (!mounted) return;
        setVerifiedUser(response.user ?? null);
        setState("success");
        setMessage("Your email is verified. You can sign in to GrowPath.");
      } catch (err: any) {
        if (!mounted) return;
        setState("error");
        if (err instanceof ApiError) {
          setMessage(err.message || "This verification link is invalid or expired.");
        } else {
          setMessage(err?.message || "This verification link is invalid or expired.");
        }
      }
    }

    void verify();

    return () => {
      mounted = false;
    };
  }, [token]);

  return (
    <View style={styles.root}>
      <View style={styles.panel}>
        <Text accessibilityRole="header" aria-level={1} style={styles.title}>
          Email verification
        </Text>
        {state === "checking" ? <ActivityIndicator color={palette.info} /> : null}
        <Text style={styles.message}>{message}</Text>
        {state === "success" && complimentaryContinuation ? (
          <Text style={styles.continuationMessage}>
            Your pending complimentary-access claim will resume after sign-in.
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go to sign in"
          onPress={() => {
            const next =
              safeNext ||
              (hasPendingComplimentaryClaimContinuation()
                ? COMPLIMENTARY_CLAIM_PATH
                : "");
            const loginPath = safeLoginPath(accountEmail, next);
            const reviewSignup =
              !next && accountEmail.trim() && pendingSignupPlan(verifiedUser);
            router.replace(
              (reviewSignup ? `${loginPath}&reviewSignup=1` : loginPath) as any
            );
          }}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Go to sign in</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const createVerifyEmailStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: palette.page,
      padding: 16
    },
    panel: {
      width: "100%",
      maxWidth: 420,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      padding: 22,
      gap: 14
    },
    title: {
      color: palette.text,
      fontSize: 22,
      fontWeight: "800"
    },
    message: {
      color: palette.textSoft,
      fontSize: 15,
      lineHeight: 22
    },
    continuationMessage: {
      color: palette.textSoft,
      fontSize: 14,
      fontWeight: "700",
      lineHeight: 20
    },
    button: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44,
      borderRadius: radius.card,
      backgroundColor: palette.info,
      paddingHorizontal: 16
    },
    buttonText: {
      color: palette.accentText,
      fontSize: 15,
      fontWeight: "700"
    }
  });
