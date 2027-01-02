import { PUBLIC_UPDATE_SECTIONS } from "./publicUpdates";
import { releaseDay } from "@/utils/releaseAge";

// Curated public milestones, not a projection of the private operational TODO.
// Keep stable group IDs. Add small release receipts to the relevant group's
// history; update its summary at a substantial release or scoped completion.
export type UpdateGroup = {
  id: string;
  tab: string;
  title: string;
  status: "complete" | "partial" | "progress" | "planned";
  scope: string;
  live: string;
  next: string;
  entryIds: string[];
};

export const UPDATE_STATUS_LABELS = {
  complete: "Done",
  partial: "Working on it",
  progress: "Working on it",
  planned: "Not started"
};

export const PUBLIC_UPDATE_GROUPS: UpdateGroup[] = [
  {
    id: "inventory",
    tab: "Inventory",
    title: "Inventory records and audit exports",
    status: "complete",
    scope:
      "The existing Commercial and Facility inventory ledger, archive and audit-download safeguards, and the stock-linked storefront checkout rollout.",
    live: "Commercial Archive Item confirms the saved record, preserves unfinished edits on Cancel and retains audit history. Stocked items cannot be archived. Commercial and Facility audit exports discard pending results after leaving the screen; a fresh deliberate export remains available after the earlier request settles. Stock-linked storefront checkout is now enabled in production, with normal checkout reopened after readiness verification.",
    next: "Inventory rollout is complete, including test cleanup. Payment evidence remains Sandbox-only for these inventory checks. The zero-stock test covered imports. It did not verify crash recovery. Older-history checks did not measure capacity.",
    entryIds: ["inventory-archive-export-safety"]
  },
  {
    id: "feedback",
    tab: "Feedback",
    title: "Private feedback and optional customer stories",
    status: "complete",
    scope:
      "The feedback collection, exact-preview permission, Admin review and withdrawal workflow.",
    live: "Private feedback, optional protected photos, separate publication permission, Admin review and withdrawal are live. Test submissions are excluded from the public feed. Feedback is not sent for AI use. You can retry loading feedback on the About page.",
    next: "Collect genuine experiences and review permissioned stories. No customer quotes, results or endorsements have been invented; collecting them is separate from completing this workflow.",
    entryIds: ["public-feedback-retry", "private-feedback-collection"]
  },
  {
    id: "public-website",
    tab: "Website & plans",
    title: "Clearer public pages and plan information",
    status: "partial",
    scope:
      "Grower-focused public pages, exact plan allowances and direct signup from Pricing and the demo.",
    live: "Public pages explain plan limits, signup, sample journals and Facility features. The founder portrait and story are included. Home and About identify the founder and Triple Bag Genetics, LLC. Guided examples remain labeled synthetic.",
    next: "Collect permissioned grow stories and a real timeline, verify usage counts, and gather genuine outside endorsements. Samples are not customer outcome evidence. Advertising concepts remain unpublished drafts; no paid campaign or expanded tracking has launched.",
    entryIds: [
      "website-terms-company-information",
      "public-founder-company-information",
      "website-grower-start-and-facility-hardware",
      "website-plan-signup",
      "public-guided-story-walkthroughs",
      "public-product-screenshots",
      "public-journal-demo",
      "public-website-audit",
      "gardening-facility-information"
    ]
  },
  {
    id: "courses",
    tab: "Courses",
    title: "Course authoring and learning",
    status: "partial",
    scope: "Reliable course discovery, authoring, lesson media and learner journeys.",
    live: "Course discovery, authoring, media recovery and learner returns are live. Creator tools keep private drafts separate from reviewed publication. Course-to-discussion returns and bounded protected-document delivery have been verified. Choosing Pro offers a separate course return without activating paid access. Removed Commercial lesson videos and their availability notes stay cleared after saving and reopening. Commercial course lessons on the website keep saved library attachments, require a new review after replacement and preserve the library video when it is removed from the lesson.",
    next: "Finish general public document availability and remaining mobile and sharing flows. Course gifting is tracked separately.",
    entryIds: [
      "website-course-access-refresh",
      "course-media-replacement-detachment",
      "private-course-draft-files",
      "course-media-playback-recovery",
      "commercial-lesson-video-removal",
      "course-lesson-authoring-guards",
      "course-analytics-readiness",
      "commercial-course-list-readiness",
      "course-builder-source-return",
      "course-loading-readiness",
      "free-course-signup-return",
      "course-discovery-signin",
      "creator-sharing-preview-repairs",
      "course-documents-delivery-check",
      "course-selling-rights-setup"
    ]
  },
  {
    id: "assistant",
    tab: "AI Assistant",
    title: "Assistant answers and reviewed plans",
    status: "partial",
    scope: "Photo and report replies, recoverable drafts, and reviewed feeding plans.",
    live: "Photo requests keep recoverable drafts, and mobile scrolling reaches Send. Lab-report replies preserve report sections; text feeding-schedule replies can open in the planner for review before saving a note or task. On the website, Personal Assistant can show the recorded whole-harvest weight for a named plant and compare two samples in a pasted lab table.",
    next: "Improve photo-answer reliability and memory recovery, and compare report answers with independently measured samples. Identification and report interpretation remain subject to uncertainty.",
    entryIds: [
      "website-assistant-grow-journal-fallback",
      "assistant-plant-harvest-lab-progress",
      "website-grow-records-assistant-draft",
      "website-personal-assistant-multiline",
      "assistant-feeding-schedule-review",
      "assistant-soil-water-lab-reports",
      "assistant-photo-privacy",
      "assistant-photo-recovery"
    ]
  },
  {
    id: "plant-id",
    tab: "Plant ID",
    title: "Plant identification and genetics records",
    status: "partial",
    scope: "Tentative plant identification, source-bound references, seed libraries and cross planning.",
    live: "Plant ID keeps tentative candidates, alternatives and saved-result context. Plant Genetics and Cannabis Genetics provide searchable libraries, proposed pairings and recorded crosses with linked offspring. Tissue Culture records on the website keep a selected genetics-library link when saved and reopened.",
    next: "Extend reviewed references and independent identification evidence. A tentative candidate is not confirmed cultivar identity.",
    entryIds: ["tissue-culture-owned-genetics", "genetics-catalogs-cross-planning", "pink-magic-family-tree", "plant-id-candidates-references"]
  },
  {
    id: "shopping",
    tab: "Stores & shopping",
    title: "Shopping and seller workspaces",
    status: "partial",
    scope:
      "Finding products, returning to stores and using the existing Commercial tools.",
    live: "Browsing, product editing and checkout recovery are live. On the website, choose Load more in Products, Offers & Trials to see more matches. Each trial link in the catalog opens that trial in its store. Verified signup retains the product across browsers. Campaign owners can unpublish while retaining records and analytics, and scheduling follows the displayed timezone. The reviewed campaign copy now matches its saved trial prices. On the website, cleared product-label details stay blank after you save and reopen a product. Marketing Planner lets you choose a product line by name. Open Feed goes to Feed and Campaigns. If a fulfillment update loses its connection, check the saved order status before making another change.",
    next: "Check the remaining seller and shopper journeys on mobile, including order handoffs. A larger storefront redesign is a separate proposal.",
    entryIds: [
      "shared-product-link-matching",
      "website-order-status-recovery",
      "commercial-marketing-product-lines",
      "product-label-clearing",
      "business-receipt-upload-readiness",
      "commercial-brand-profile-readiness",
      "commercial-setup-readiness",
      "commercial-trials-readiness",
      "commercial-evidence-readiness",
      "commercial-diagnosis-return",
      "commercial-tasks-readiness",
      "commercial-product-editor-readiness",
      "commercial-products-readiness",
      "commercial-analytics-snapshot",
      "marketing-planner-readiness",
      "campaign-feed-readiness",
      "seller-summary-readiness",
      "seller-offers-readiness",
      "commercial-dashboard-readiness",
      "storefront-dashboard-publication",
      "purchased-library-readiness",
      "product-checkout-request-safety",
      "product-description-display",
      "discover-product-destinations",
      "product-interest-signin-return",
      "free-product-signup-return",
      "product-buy-signin-return",
      "product-line-safety",
      "store-directory-recovery",
      "shopping-browse-paths",
      "store-discovery-review"
    ]
  },
  {
    id: "journals",
    tab: "Grows & journals",
    title: "Grow journals and visual timeline fixes",
    status: "partial",
    scope:
      "Released Personal Home, grow navigation, journal photo and timeline improvements, plus offline drafts and remaining export work.",
    live: "Larger journal-photo handling, adding photos to older entries, clearer grow limits, duplicate-looking timeline cleanup, visual multi-point/photo sharing, Personal web PDFs with saved photos, portable HTML downloads, phone headings and safe return paths are live. Personal Home on the website brings grow setup and active-grow shortcuts above the feed and gives you a way to retry or sign in again when needed. Website timeline HTML exports preserve saved calendar dates. New Personal tasks and tool plans on the website use local calendar dates. Opening an earlier saved Personal Journal entry on the website keeps a newer draft on the device. You can discard that text draft without deleting a saved entry. Downloaded HTML timelines fit long labels and photos on narrow screens. Personal growers can choose a grow activity in a new website Journal entry. Dew Point Guard checks for remaining readings before you save a result. Website Schedule shows entries under the dates on their cards and keeps shorter months in view. Personal growers can record a partial harvest, whole-plant harvest or plant destruction and review the plant’s history on the website. On the website, you can move individual plants or a saved batch between spaces in one Personal grow without changing batch membership. In Personal Journal on the website, you can queue a text entry to send when you reconnect or keep a draft in your browser. Queued notes stay hidden and unsent until the website verifies your account. On the website, Personal Timeline downloads wait for the complete PDF. Entries saved with just a date show the chosen day alongside the local date and time.",
    next: "We’re testing offline drafts on Android and iPhone and how they reopen after you reconnect. We’ll verify PDF and CSV sharing in the Android and iPhone releases. Other reported date mismatches are still under review.",
    entryIds: [
      "website-personal-timeline-pdf-download",
      "website-journal-text-queue",
      "website-personal-plant-lifecycle",
      "website-personal-local-task-dates",
      "personal-journal-history-linked-names",
      "website-schedule-calendar",
      "website-personal-plant-activities",
      "website-dew-point-history",
      "website-timeline-phone-downloads",
      "journal-newer-device-draft-preservation",
      "timeline-calendar-date-exports",
      "offline-journal-drafts",
      "mobile-grow-tools-and-run-comparison",
      "mobile-grow-plans-and-automation",
      "mobile-grow-recovery-and-forum-reporting",
      "personal-home-grow-journal-shortcuts",
      "personal-home-grow-setup-recovery",
      "grow-list-readiness",
      "timeline-export-return",
      "general-crop-calendar-access",
      "journal-large-photo-upload",
      "timeline-mobile-heading",
      "grow-journal-completion",
      "timeline-photos-sharing",
      "profile-age-confirmation",
      "timeline-improvements"
    ]
  },
  {
    id: "billing",
    tab: "Billing & checkout",
    title: "Billing and purchase-flow release",
    status: "complete",
    scope:
      "The accepted subscription, workspace billing, checkout/recovery and purchase/refund release.",
    live: "Subscription and Facility checkout, purchase recovery, protected digital delivery and refund/seller-allocation handling are released. Financial test notes retain their original limits. The production runtime received its reviewed security update.",
    next: "Sandbox acceptance does not certify a real bank payout or every future payment use. Course gifting and other separately gated commerce additions are not included in this completed milestone.",
    entryIds: [
      "website-checkout-return-billing",
      "mobile-plan-review-and-grow-setup",
      "subscription-checkout",
      "facility-billing",
      "commerce-checkout",
      "commerce-refunds-sellers",
      "production-runtime-maintenance"
    ]
  },
  {
    id: "admin",
    tab: "Admin & recovery",
    title: "Admin safety and recovery",
    status: "partial",
    scope:
      "Account-management, complimentary access, private case controls and stronger recovery protection.",
    live: "Account-management, complimentary-access and private case controls are live. Independent approval, a scoped account-identity export and account restoration have been verified.",
    next: "Finish account-deletion changes and matching customer notices, recovery integration and backup verification. These improvements remain in progress.",
    entryIds: [
      "account-deletion-follow-up",
      "account-admin-controls",
      "admin-case-management",
      "recovery-release",
      "admin-passkey-protection"
    ]
  },
  {
    id: "hosted-live",
    tab: "Hosted Live",
    title: "Hosted Live playback and replay",
    status: "complete",
    scope:
      "The existing hosted transport, private-preview, stop/replay and readiness fixes.",
    live: "Private host previews and replay status are live. Production synthetic replay checks passed for the host and a signed-out viewer; chat still requires sign-in. Studio readiness and Retry are also released.",
    next: "This is not event-capacity certification or a native guest studio. Creators still use OBS, Camo or their chosen production tools. Guest features are still in testing and gift-announcement proof is Sandbox-only.",
    entryIds: [
      "hosted-studio-readiness",
      "hosted-private-preview-replay",
      "live-gift-follow-up",
      "live-directory-readiness"
    ]
  },
  {
    id: "app-review",
    tab: "App review",
    title: "Facility tools and mobile app review",
    status: "progress",
    scope: "Facility records, exports and checks across roles on Android and iPhone.",
    live: "Nutrient Mix Builder on the website supports pound-based dry batches, ingredient weights and approximate kitchen measures, with rounding comparisons, copied recipes and saved-calculation review. Grow-interest choices expose their checked state and support Space-key selection. Facility Plants on the website supports saving and clearing an external label while keeping the GrowPath tag. Website Soil Mix calculations show ingredient amounts and can be reopened from Saved Runs. The Maryland pilot lets eligible primary Facilities prepare five plant CSV formats for manual review. For Plants Location, you can correct just the rejected rows and download a new file. On the website, eligible owners and managers can open four of those forms directly from a plant. People with permission to edit Facility compliance records can save and reopen waste records on the website.",
    next: "Finish product work first, including more Facility records and manual file exports. Licensed Maryland testers can help verify the five pilot formats. Check sharing and sign-in on Android and iPhone. The website review is complete for the agreed features. Mobile app-store releases follow final acceptance.",
    entryIds: [
      "website-personal-task-reminders",
      "website-facility-course-inbox-access",
      "website-facility-waste-records",
      "website-facility-plant-move-review",
      "website-maryland-csv-pilot",
      "website-schedule-refresh-workspace",
      "website-workspace-choice",
      "website-discovery-community-links",
      "website-personal-grows-sign-in",
      "website-navigation-and-draft-controls",
      "facility-external-plant-labels",
      "nutrient-mix-kitchen-measures",
      "soil-mix-calculation-follow-up",
      "facility-records-manual-exports",
      "private-field-study-and-saved-run-locations",
      "facility-dashboard-readiness",
      "video-library-readiness",
      "forum-share-readiness",
      "final-web-acceptance"
    ]
  },
  {
    id: "course-gifts",
    tab: "Course gifts",
    title: "Gift a course",
    status: "progress",
    scope: "Buying a course for another person, separate from subscription gifts.",
    live: "Course gifting is in development and unavailable to customers. The planned flow covers purchase, invitation, claim, refund and renewal.",
    next: "Finish the remaining seller, customer-rights, record-handling and support requirements before a reviewed launch. Existing subscription gifts remain separate.",
    entryIds: ["course-gifting"]
  },
  {
    id: "future-lives",
    tab: "Future Lives",
    title: "In-app guests and creator tools",
    status: "progress",
    scope: "Joining a live show as a guest and planning future creator tools.",
    live: "Backstage is in development and unavailable to customers. Existing Live hosting and replay remain available. The website adds Copy Link, sign-in return, RSVP status checks and a separate optional task reminder.",
    next: "Finish microphone-only and camera-on guest playback and session cleanup before release, then the remaining device and group-session checks. Creator showcases, phone sharing and Live alert delivery still need testing.",
    entryIds: [
      "live-native-backstage",
      "live-host-safety",
      "live-creator-growth",
      "live-creator-tips"
    ]
  }
];

// Group progress and individual notes are independent. A released fix can
// belong to a milestone with other work still underway.
export const UPDATE_PROGRESS = [
  { id: "planned", title: "Not started" },
  { id: "paused", title: "On pause" },
  { id: "working", title: "Working on it" },
  { id: "live", title: "Done" }
] as const;

type ProgressId = (typeof UPDATE_PROGRESS)[number]["id"];
type UpdateEntry = (typeof PUBLIC_UPDATE_SECTIONS)[number]["entries"][number];

function noteProgress(section: string, entry: UpdateEntry): ProgressId {
  if (section === "live") return "live";
  if (section === "paused") return "paused";
  if (section === "planned" || entry.dateLabel === "Planned for later") return "planned";
  return "working";
}

const byProgress = PUBLIC_UPDATE_SECTIONS.flatMap((section) =>
  section.entries.map((entry) => ({ entry, status: noteProgress(section.id, entry) }))
);

export const UPDATE_COUNTS = UPDATE_PROGRESS.map(({ id, title }) => ({
  id,
  title,
  count: byProgress.filter((item) => item.status === id).length
}));

export function updateGroupSections(group: UpdateGroup) {
  const notes = byProgress.filter(({ entry }) => group.entryIds.includes(entry.id));
  // Keep the existing release history in its original order for date lookups.
  return UPDATE_PROGRESS.map(({ id, title }) => ({
    id,
    title,
    entries: notes.filter((item) => item.status === id).map((item) => item.entry)
  })).filter((section) => section.entries.length > 0)
    .sort((a, b) => Number(b.id === "live") - Number(a.id === "live"));
}

function releasedEntries(now: Date, group?: UpdateGroup) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  return PUBLIC_UPDATE_SECTIONS.filter((section) => section.id === "live")
    .flatMap((section) => section.entries)
    .flatMap((entry) => {
      if (group && !group.entryIds.includes(entry.id)) return [];
      const day = releaseDay(entry.date);
      return entry.dateLabel === "Released" && day !== null && day <= today
        ? [{ entry, day }]
        : [];
    })
    .sort((a, b) => b.day - a.day)
    .map(({ entry }) => entry);
}

export function recentPublicReleases(now = new Date()) {
  return releasedEntries(now).slice(0, 3);
}

export function latestGroupRelease(group: UpdateGroup, now = new Date()) {
  return releasedEntries(now, group)[0]?.date ?? null;
}
