import React from "react";

import PublicInfoPage from "@/components/PublicInfoPage";
import { SUPPORT_CONTACTS } from "@/config/supportContacts";

export default function PrivacyPage() {
  return (
    <PublicInfoPage
      title="Privacy Policy"
      updated="January 1, 2027"
      intro="GrowPath collects only the information needed to provide account access, cultivation records, diagnostics, subscriptions, support, and compliance workflows."
      sections={[
        {
          title: "Information We Collect",
          body: "We collect account details, profile information, grow logs, plant photos, facility records, support requests, and technical usage data. Payment details are processed by Stripe; GrowPath does not store full card numbers."
        },
        {
          title: "How We Use Information",
          body: "We use information to operate the app, secure accounts, provide grow and facility tools, process subscriptions, improve reliability, respond to support, and meet legal obligations."
        },
        {
          title: "Sharing",
          body: "We do not sell personal information. We share data with service providers such as hosting, database, payment, monitoring, email, analytics, and AI providers only as needed to run GrowPath."
        },
        {
          title: "External AI Processing",
          body: "OpenAI processes requests for some GrowPathAI features. Depending on the feature, we may send your question or notes, photos, video stills or documents you select, and relevant plant, grow, or workspace details to OpenAI to generate a response. Some requests include an account-derived identifier. On iPhone and iPad, Assistant and photo diagnosis ask for permission before sending each request to OpenAI. Choosing Cancel stops that OpenAI request. Adding evidence can upload it to GrowPathAI before the permission prompt. For Assistant and photo diagnosis, GrowPathAI strips embedded GPS metadata from image copies prepared for OpenAI. The original upload can still contain that metadata."
        },
        {
          title: "Public Website Analytics",
          body: "We use HeyCatch to understand visits and selected navigation clicks on our public marketing pages. This integration does not identify your GrowPath account or send your email, name, form contents, journals, feedback, payment activity, or Admin/Vault activity. It removes query strings and fragments from recorded page URLs, uses anonymous session identifiers, and honors your browser's Do Not Track setting. Analytics are not required to use GrowPath."
        },
        {
          title: "Plant ID camera on Android",
          body: "On Android 9 and earlier, Take photo can ask for Camera and Storage. Allowing Storage can let GrowPath read and write files in shared storage. You can choose Add Photos instead. Confirming a camera photo uploads it to GrowPath for review. You decide when to run identification."
        },
        {
          title: "Phone notifications",
          body: "If you allow alerts in the mobile app, GrowPath links a device token to your account. Expo helps deliver alerts through Apple on iPhone and iPad or Google on Android. During setup, you may see a GrowPath device verification alert. You do not need to enter a code. To keep inbox alerts without phone notifications, open Notifications, turn off Device push and select Save notification settings."
        },
        {
          title: "Journal photo drafts",
          body: "The mobile app keeps unsent Journal photo drafts on your device. Replacing the device or removing the app can erase those drafts. Saving a draft does not post it. If you tried to send an entry, a photo may have uploaded to GrowPath before the entry finished saving. Discarding the draft removes only the copy on your device."
        },
        {
          title: "Your Choices",
          body: "You can request an account export or account deletion from your profile privacy controls. Some records may be retained where required for security, legal, tax, billing, or compliance reasons."
        },
        {
          title: "Contact",
          body: `For privacy questions or data-rights requests, contact ${SUPPORT_CONTACTS.privacy}. For legal notices, use ${SUPPORT_CONTACTS.legal}. For security reports, use ${SUPPORT_CONTACTS.security}.`
        }
      ]}
    />
  );
}
