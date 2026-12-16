import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ApiError } from "@/api/apiRequest";
import { requestEmailVerification } from "@/api/auth";
import {
  consumeAccountShopperContinuation,
  readAccountShopperContinuation
} from "@/api/shopperContinuation";
import { useAuth } from "@/auth/AuthContext";
import AuthAutofillStyle from "@/components/auth/AuthAutofillStyle";
import LegalLinks from "@/components/LegalLinks";
import { SUPPORT_CONTACTS } from "@/config/supportContacts";
import { pendingSignupPlan } from "@/features/billing/pendingSignupPlan";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import {
  parseShopperSignupReturnPath,
  parseSafeLoginReturnPath
} from "@/utils/authReturnPath";
import { parseClaimReturnPath } from "@/utils/claimReturnPath";
import { COMPLIMENTARY_CLAIM_PATH } from "@/utils/complimentaryClaimTokenStore";
import {
  consumeShopperSignupContinuation,
  readShopperSignupContinuation,
  type ShopperSignupContinuation
} from "@/utils/shopperProductContinuation";

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string | string[];
    reset?: string | string[];
    next?: string | string[];
    reviewSignup?: string | string[];
  }>();
  const auth = useAuth();
  const { palette } = useAppTheme();
  const styles = createLoginStyles(palette);
  const claimNext = parseClaimReturnPath(params.next);
  const safeNext = parseSafeLoginReturnPath(params.next);
  const entitlementClaimNext =
    claimNext || (safeNext === COMPLIMENTARY_CLAIM_PATH ? COMPLIMENTARY_CLAIM_PATH : "");
  const registrationNext =
    entitlementClaimNext || parseShopperSignupReturnPath(params.next);
  const initialEmail = String(
    Array.isArray(params.email) ? params.email[0] || "" : params.email || ""
  );
  const reviewSignupEmail =
    params.reviewSignup === "1" && typeof params.email === "string"
      ? params.email.trim().toLowerCase()
      : "";
  const signupPlan = reviewSignupEmail ? pendingSignupPlan(auth.user) : null;
  const resetResult = Array.isArray(params.reset) ? params.reset[0] : params.reset;

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);
  const [shopperResume, setShopperResume] = useState<{
    attempt: number;
    email: string;
    snapshot: ShopperSignupContinuation | null;
  } | null>(null);
  const mounted = useRef(true);
  const attempt = useRef(0);
  const inFlight = useRef(false);
  const resumeToken = useRef<string | null>(null);
  const resumeStarted = useRef(0);
  const resumeGeneration = useRef<number | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const sessionKey = JSON.stringify([
    auth.token,
    auth.user?.id,
    auth.user?.email,
    auth.isAuthed,
    auth.meStatus,
    auth.isHydrating,
    safeNext,
    reviewSignupEmail,
    signupPlan
  ]);
  const sessionScope = useRef({ key: sessionKey, generation: 0 });
  if (sessionScope.current.key !== sessionKey) {
    sessionScope.current = {
      key: sessionKey,
      generation: sessionScope.current.generation + 1
    };
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      attempt.current += 1;
      activeRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!shopperResume || shopperResume.attempt !== attempt.current) return;
    const finish = () => {
      setShopperResume(null);
      inFlight.current = false;
      setSubmitting(false);
    };
    if (
      resumeStarted.current === shopperResume.attempt &&
      resumeGeneration.current !== sessionScope.current.generation
    ) {
      activeRequest.current?.abort();
      finish();
      if (safeNext) router.replace(safeNext as any);
      else setErrMsg("Unable to verify this sign-in. Please try again.");
      return;
    }
    // login() can resolve even when /me fails. A saved destination is not proof
    // of authentication; wait for this deliberate sign-in's verified session.
    const changedSession =
      resumeToken.current !== null && resumeToken.current !== auth.token;
    if (auth.token && resumeToken.current === null) resumeToken.current = auth.token;
    if (!changedSession && (auth.isHydrating || auth.meStatus === "loading")) return;
    const verified =
      !changedSession &&
      !safeNext &&
      auth.isAuthed &&
      Boolean(auth.token) &&
      auth.meStatus === "ready" &&
      auth.user?.email?.trim().toLowerCase() === shopperResume.email;
    if (!verified) {
      activeRequest.current?.abort();
      finish();
      if (safeNext) router.replace(safeNext as any);
      else if (shopperResume.snapshot || changedSession)
        setErrMsg("Unable to verify this sign-in. Please try again.");
      else router.replace("/account/workspace" as any);
      return;
    }
    if (resumeStarted.current === shopperResume.attempt) return;
    resumeStarted.current = shopperResume.attempt;
    const generation = sessionScope.current.generation;
    resumeGeneration.current = generation;
    const token = auth.token!;
    const controller = new AbortController();
    activeRequest.current = controller;
    const current = () =>
      mounted.current &&
      !controller.signal.aborted &&
      attempt.current === shopperResume.attempt &&
      sessionScope.current.generation === generation;
    void (async () => {
      let serverRecord;
      try {
        serverRecord = await readAccountShopperContinuation(token, controller.signal);
      } catch {
        // Optional recovery must not prevent login or the accepted local fallback.
      }
      if (!current()) return;
      if (serverRecord) {
        if (serverRecord.plan !== "free") {
          finish();
          // Keep the intent until the shopper deliberately chooses Return in the walkthrough.
          router.replace({
            pathname: "/onboarding/guilds",
            params: {
              next: "/onboarding/walkthroughs",
              plan: serverRecord.plan,
              mode: serverRecord.mode
            }
          } as any);
          return;
        }
        let consumed = null;
        try {
          consumed = await consumeAccountShopperContinuation(
            serverRecord,
            token,
            controller.signal
          );
        } catch {
          // An uncertain consume is never automatically retried or treated as success.
        }
        if (!current()) return;
        finish();
        router.replace((consumed?.path || "/account/workspace") as any);
        return;
      }
      // A newer local signup must not be consumed or adopted by this attempt.
      const savedPath =
        shopperResume.snapshot && consumeShopperSignupContinuation(shopperResume.snapshot)
          ? shopperResume.snapshot.path
          : "";
      // A review hint cannot select a plan or follow a different account.
      const reviewPlan =
        !shopperResume.snapshot && reviewSignupEmail === shopperResume.email
          ? signupPlan
          : null;
      const destination =
        savedPath ||
        (reviewPlan ? `/offers?signupPlan=${reviewPlan}` : "/account/workspace");
      finish();
      router.replace(destination as any);
    })();
  }, [
    shopperResume,
    auth.isHydrating,
    auth.isAuthed,
    auth.meStatus,
    auth.token,
    auth.user?.email,
    auth.user?.id,
    reviewSignupEmail,
    signupPlan,
    safeNext,
    router
  ]);

  const canSubmit = useMemo(() => {
    return email.trim().length > 3 && password.length > 0 && !submitting;
  }, [email, password, submitting]);

  async function onSubmit() {
    if (inFlight.current || !email.trim() || !password) return;
    inFlight.current = true;
    const currentAttempt = ++attempt.current;
    resumeToken.current = null;
    activeRequest.current?.abort();
    let awaitingSession = false;
    setErrMsg(null);
    setVerificationMsg(null);
    setSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const snapshot = !safeNext ? readShopperSignupContinuation(normalizedEmail) : null;
      await auth.login(normalizedEmail, password);
      if (!mounted.current || currentAttempt !== attempt.current) return;
      if (!safeNext) {
        awaitingSession = true;
        setShopperResume({ attempt: currentAttempt, email: normalizedEmail, snapshot });
        return;
      }
      router.replace((safeNext || "/account/workspace") as any);
    } catch (e: any) {
      if (!mounted.current || currentAttempt !== attempt.current) return;
      if (e instanceof ApiError) {
        setErrMsg(loginErrorMessage(e));
        if (e.code === "EMAIL_NOT_VERIFIED") {
          setVerificationEmail(email.trim().toLowerCase());
        }
      } else {
        setErrMsg(e?.message || "Login failed");
      }
    } finally {
      if (mounted.current && currentAttempt === attempt.current && !awaitingSession) {
        inFlight.current = false;
        setSubmitting(false);
      }
    }
  }

  async function onResendVerification() {
    const targetEmail = verificationEmail || email.trim().toLowerCase();
    if (!targetEmail || resendingVerification) return;

    setVerificationMsg(null);
    setResendingVerification(true);
    try {
      const response = await requestEmailVerification(targetEmail);
      if (response.emailSent === false) {
        setVerificationMsg(
          `Verification email delivery is not available right now. Email ${SUPPORT_CONTACTS.general} for account access help.`
        );
        return;
      }
      setVerificationMsg(
        response.emailSent
          ? "A new verification email was accepted for delivery."
          : "If that account exists, verification instructions will be sent."
      );
    } catch (e: any) {
      setVerificationMsg(e?.message || "Unable to request a verification email.");
    } finally {
      setResendingVerification(false);
    }
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <AuthAutofillStyle />
      <View style={styles.shell}>
        <View style={styles.visualPanel}>
          <View style={styles.bannerFrame}>
            <Image
              source={require("../../assets/banner.png")}
              style={styles.bannerImage}
              resizeMode="cover"
            />
          </View>
        </View>

        <View style={styles.formCard}>
          <View style={styles.brandBlock}>
            <View style={styles.logoMark}>
              <Image
                source={require("../../assets/icon.png")}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.brand}>GrowPath</Text>
            <Text style={styles.tagline}>
              A gardener-built hub for grows, soil, tools, courses, and community.
            </Text>
          </View>

          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            Sign in
          </Text>
          {resetResult === "success" ? (
            <Text style={styles.successMessage}>
              Password updated. Sign in with your new password.
            </Text>
          ) : null}

          <TextInput
            accessibilityLabel="Email address"
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="Email"
            placeholderTextColor={palette.textMuted}
            value={email}
            onChangeText={setEmail}
          />

          <TextInput
            accessibilityLabel="Password"
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={palette.textMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={onSubmit}
            returnKeyType="go"
          />

          {errMsg ? <Text style={styles.error}>{errMsg}</Text> : null}
          {verificationEmail ? (
            <View style={styles.verificationBox}>
              <Text style={styles.verificationText}>
                Check your inbox for the GrowPath verification link.
              </Text>
              {verificationMsg ? (
                <Text style={styles.verificationNote}>{verificationMsg}</Text>
              ) : null}
              <Pressable
                onPress={onResendVerification}
                disabled={resendingVerification}
                accessibilityRole="button"
                accessibilityLabel="Resend verification email"
                style={[
                  styles.secondaryButton,
                  resendingVerification && styles.buttonDisabled
                ]}
              >
                {resendingVerification ? (
                  <ActivityIndicator color={palette.accent} />
                ) : (
                  <Text style={styles.secondaryButtonText}>
                    Resend verification email
                  </Text>
                )}
              </Pressable>
            </View>
          ) : null}

          <Pressable
            onPress={onSubmit}
            disabled={!canSubmit}
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            style={[styles.button, !canSubmit && styles.buttonDisabled]}
          >
            {submitting ? (
              <ActivityIndicator color={palette.accentText} />
            ) : (
              <Text style={styles.buttonText}>Sign in</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({
                pathname: "/register",
                params: registrationNext ? { next: registrationNext } : undefined
              } as any)
            }
            accessibilityRole="button"
            accessibilityLabel="Create account"
            style={styles.linkBtn}
          >
            <Text style={styles.linkText}>Create account</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({
                pathname: "/forgot-password",
                params: {
                  ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
                  ...(safeNext ? { next: safeNext } : {})
                }
              } as any)
            }
            accessibilityRole="button"
            accessibilityLabel="Forgot password"
            style={styles.linkBtnTight}
          >
            <Text style={styles.linkText}>Forgot password?</Text>
          </Pressable>

          <LegalLinks />
        </View>
      </View>
    </ScrollView>
  );
}

function loginErrorMessage(error: ApiError) {
  const backendMessage = error.data?.error?.message || error.data?.message;
  if (error.code === "EMAIL_NOT_VERIFIED") {
    return backendMessage || "Please verify your email address before signing in.";
  }

  if (
    error.code === "NETWORK_ERROR" ||
    error.code === "OFFLINE" ||
    error.code === "TIMEOUT" ||
    error.code === "API_URL_NOT_CONFIGURED" ||
    (typeof error.status === "number" && error.status >= 500)
  ) {
    return `Unable to reach GrowPath right now. Check your connection and try again. If it keeps happening, email ${SUPPORT_CONTACTS.general}.`;
  }

  return backendMessage || error.message || "Invalid email or password";
}

export const createLoginStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: palette.page },
    content: {
      alignItems: "center",
      flexGrow: 1,
      justifyContent: "center",
      padding: 16
    },
    shell: {
      alignItems: "center",
      gap: 18,
      maxWidth: 720,
      width: "100%"
    },
    visualPanel: { maxWidth: 680, width: "100%" },
    bannerFrame: {
      width: "100%",
      aspectRatio: 1.42,
      alignSelf: "center",
      borderRadius: radius.card,
      overflow: "hidden",
      backgroundColor: palette.surfaceMuted
    },
    bannerImage: {
      width: "100%",
      height: "100%"
    },
    brandBlock: {
      alignItems: "center",
      paddingBottom: 18
    },
    logoMark: {
      width: 72,
      height: 72,
      borderRadius: radius.card,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border
    },
    logo: {
      width: 58,
      height: 58
    },
    brand: {
      color: palette.text,
      fontSize: 32,
      fontWeight: "800"
    },
    tagline: {
      color: palette.textSoft,
      fontSize: 15,
      fontWeight: "600",
      marginTop: 6
    },
    formCard: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 24,
      maxWidth: 460,
      width: "100%"
    },
    title: { fontSize: 24, fontWeight: "800", marginBottom: 16, color: palette.text },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      color: palette.text,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderRadius: radius.card,
      marginBottom: 12
    },
    error: { color: palette.danger, marginBottom: 12, fontWeight: "600" },
    successMessage: {
      color: palette.success,
      fontSize: 13,
      fontWeight: "800",
      marginBottom: 12
    },
    verificationBox: {
      borderWidth: 1,
      borderColor: palette.info,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      padding: 12,
      marginBottom: 12,
      gap: 8
    },
    verificationText: {
      color: palette.info,
      fontSize: 13,
      fontWeight: "700",
      lineHeight: 18
    },
    verificationNote: {
      color: palette.textSoft,
      fontSize: 13,
      lineHeight: 18
    },
    button: {
      paddingVertical: 12,
      borderRadius: radius.card,
      alignItems: "center",
      backgroundColor: palette.accent
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { fontWeight: "800", color: palette.accentText },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.info,
      borderRadius: radius.card,
      borderWidth: 1,
      minHeight: 40,
      justifyContent: "center",
      paddingHorizontal: 12
    },
    secondaryButtonText: { fontWeight: "800", color: palette.link },
    linkBtn: { marginTop: 14, alignItems: "center" },
    linkBtnTight: { marginTop: 8, alignItems: "center" },
    linkText: { fontWeight: "800", color: palette.link }
  });
