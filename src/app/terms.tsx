import React from "react";
import { Link, type Href } from "expo-router";

import PublicInfoPage from "@/components/PublicInfoPage";
import { SUPPORT_CONTACTS } from "@/config/supportContacts";
import { useAppTheme } from "@/theme/appTheme";

export default function TermsPage() {
  const { palette } = useAppTheme();
  return (
    <PublicInfoPage
      title="Terms of Service"
      updated="November 6, 2026"
      intro="These terms govern access to GrowPath apps, websites, APIs, subscriptions, AI tools, and facility workflows."
      sections={[
        {
          title: "Platform Operator",
          body: `GrowPathAI is operated by John Collins, a sole proprietor in Maryland, United States. Business and legal-notice address: 14328 Twig Rd, Silver Spring, MD 20905, United States. Email: ${SUPPORT_CONTACTS.legal}. Interactive Framework Builders LLC is planned and has not yet been formed. Independent creators supply their own seller details for their courses.`
        },
        {
          title: "Use of GrowPath",
          body: "You are responsible for using GrowPath lawfully and for keeping your account credentials secure. GrowPath is a software tool and does not replace professional legal, compliance, cultivation, medical, or financial advice."
        },
        {
          title: "Subscriptions and Billing",
          body: `Payments are processed through the billing provider shown at checkout. For billing, cancellation or refund questions, contact ${SUPPORT_CONTACTS.billing}. These terms and any manual review do not limit your right to a refund, cancellation or other remedy required by applicable law. Facility and commercial features may require an active paid plan.`
        },
        {
          title: "Who Sells Courses",
          body: `Independent creators sell their own courses through GrowPathAI. GrowPathAI hosts the marketplace and sells its own courses and subscriptions. A creator's public profile name is not verified legal seller information. For seller, course-access or purchase questions, contact ${SUPPORT_CONTACTS.general}. This description does not limit any refund, cancellation or other remedy required by applicable law.`
        },
        {
          title: "User Content",
          body: "You retain ownership of the content you add to GrowPath. You grant GrowPath permission to store, process, display, and transmit that content as needed to provide the service."
        },
        {
          title: "AI Outputs",
          body: "AI and diagnostic outputs are informational and may be incomplete or incorrect. Confirm important decisions with direct observation, testing, qualified experts, and applicable regulations."
        },
        {
          title: "Service Changes",
          body: "GrowPath may update features, policies, pricing, or these terms. Continued use after changes means you accept the updated terms."
        },
        {
          title: "Contact",
          body: `For terms, legal, or account notices, contact ${SUPPORT_CONTACTS.legal}. For general account support, use ${SUPPORT_CONTACTS.general}.`
        }
      ]}
    >
      <Link
        href={"/course-withdrawal" as Href}
        accessibilityRole="link"
        style={{
          color: palette.link,
          paddingVertical: 16,
          fontWeight: "700",
          textDecorationLine: "underline"
        }}
      >
        Withdraw from a course contract / Vertrag widerrufen
      </Link>
    </PublicInfoPage>
  );
}
