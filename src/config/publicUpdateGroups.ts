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
  complete: "100% complete · milestone live",
  partial: "Partially live · work continues",
  progress: "In progress",
  planned: "Planned · not released"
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
    next: "This milestone's recorded checks and production rollout are complete, including test cleanup. Completed checks will not be repeated without a reproduced defect or an affected change. Payment evidence remains Sandbox-only; the zero-stock import check is not crash recovery, and older-history paging is not a volume benchmark. Broader app and device reviews remain separate.",
    entryIds: ["inventory-archive-export-safety"]
  },
  {
    id: "feedback",
    tab: "Feedback",
    title: "Private feedback and optional customer stories",
    status: "complete",
    scope:
      "The feedback collection, exact-preview permission, Admin review and withdrawal workflow.",
    live: "Private feedback, optional protected photos, separate publication permission, Admin review and withdrawal are live. Test submissions are excluded from the public feed. Feedback is not sent for AI use.",
    next: "Collect genuine experiences and review permissioned stories. No customer quotes, results or endorsements have been invented; collecting them is separate from completing this workflow.",
    entryIds: ["private-feedback-collection"]
  },
  {
    id: "public-website",
    tab: "Website & plans",
    title: "Clearer public pages and plan information",
    status: "partial",
    scope:
      "Grower-focused public pages, exact plan allowances and direct signup from Pricing and the demo.",
    live: "Home highlights Personal growers with Start here. Facility pages distinguish read-only telemetry from history imports and explain provider setup requirements. Grow-journal explanations connect each run's records to the next. The homepage includes Jay's supplied portrait and founder story. Exact plan limits, a conditional comparison with separate journal costs, larger public-page tap targets, three sourced comparisons and a grow-journal guide are live. Explore Free, Pro, Commercial and Facility highlights and labeled screenshots without signing up, then try the sample journal. Five guided stories show a plant journal, saved observations, seller presentation, a course preview and a Facility task, with clear evidence limits. Pricing links directly to the synthetic history answer and comparison. Facility pages distinguish daily room work from required compliance records; registration fields are larger on narrow screens. The homepage now names AI help above its journal headline. Home and Pricing put no-card and eligible-checkout details beside signup, and the homepage links to dated public observations, courses and Forum discussions. Public posts are not customer reviews or verified growing results. Approved feedback can appear separately. Updates counts days since each milestone's latest release, not its planning date. Plan prices stay unchanged.",
    next: "Collect grower stories and a real grow timeline with permission, verify usage counts, and gather genuine outside endorsements. Demo records remain labeled synthetic, not customer outcome evidence; the diagnosis input example remains separate from the shown history answer. Advertising concepts remain unpublished drafts; no paid campaign or expanded tracking has launched.",
    entryIds: [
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
    live: "Course discovery and sign-in returns, saved lesson editing safeguards, video switching and Retry, course-list recovery, analytics and builder navigation are live. Verified signup retains the course across browsers; choosing Pro offers a separate course return without activating paid access. Personal More groups existing courses, videos and Live Studio as Creator tools, without a separate signup or new permissions; eligible seller-payout setup stays separate. Personal creator profiles keep private drafts separate from reviewed publication, with withdrawal and clean sharing links. The course-to-discussion handoff passed a separate-learner staging check, including reload and test-course cleanup; discussion access rules are unchanged.",
    next: "Free and paid-Pro creator-profile checks, the recorded LinkedIn/Bluesky composers and bounded protected-document delivery are complete. General public document activation, accounts confirmed to have no prior videos, native devices and posted-recipient checks remain separate. Course gifting has its own launch review.",
    entryIds: [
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
    title: "Assistant photos and mobile recovery",
    status: "partial",
    scope: "Photo-request reliability, recoverable drafts, mobile scrolling and relevant answers.",
    live: "Mobile scrolling reaches Send. Failed requests retain the question and photos and explain uncertain credit outcomes. Ordinary photo answers use bounded image handling and clearer evidence instructions, without unrelated task or grow-builder shortcuts. Personal Assistant can read pasted lab results and report photos, preserve separate report sections, and ask for a clearer view of cropped readings. Text replies about feeding schedules can open in the planner for review before saving a note or task.",
    next: "Verify remaining live answer-quality and memory-recovery examples within an agreed request limit. Local safeguards do not establish physical-device behavior or universal image accuracy.",
    entryIds: [
      "assistant-feeding-schedule-review",
      "assistant-soil-water-lab-reports",
      "assistant-photo-privacy",
      "assistant-photo-recovery"
    ]
  },
  {
    id: "plant-id",
    tab: "Plant ID",
    title: "Plant identification and reference coverage",
    status: "partial",
    scope: "Photo-first tentative identification, alternatives, result recovery and reviewed botanical context.",
    live: "Photo-first identification preserves supported candidates and alternatives, saved-result provenance and a separately selected vision-model connection. Reviewed botanical records distinguish source information from visual hypotheses and user claims. Separate Plant Genetics and Cannabis Genetics catalogs support searchable seed libraries, proposed pairings, and recorded crosses with linked offspring in flowcharts.",
    next: "Extend reviewed reference coverage and independent accuracy evidence. A tentative candidate is not confirmed cultivar identity; development comparisons do not establish a universal accuracy score.",
    entryIds: ["genetics-catalogs-cross-planning", "pink-magic-family-tree", "plant-id-candidates-references"]
  },
  {
    id: "shopping",
    tab: "Stores & shopping",
    title: "Shopping and seller workspaces",
    status: "partial",
    scope:
      "Finding products, returning to stores and using the existing Commercial tools.",
    live: "Product browsing controls, searchable catalogs, full-store links, safer editing and checkout requests are live. Verified signup retains the product across browsers without starting a purchase or recording interest. Seller offers, orders-related summaries, dashboards, analytics, tasks and saved-record pages have clearer loading and recovery. Published products carry their saved details into campaign review without automatic publication. Campaign owners can unpublish while retaining records and analytics, and scheduling follows the displayed timezone. Payout-status failures no longer mislabel a seller as disconnected. Collection details have one clear page heading; saved-edit, archive and product-link checks are grouped in the collection update.",
    next: "Finish the remaining shopper and seller journey review and campaign-copy consistency. Further design changes will be reviewed separately; existing artwork, prices and purchase rules stay unchanged.",
    entryIds: [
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
    status: "complete",
    scope:
      "The released Personal Home, grow navigation, journal photo, timeline sharing and Personal web export improvements.",
    live: "Larger journal-photo handling, adding photos to older entries, clearer grow limits, duplicate-looking timeline cleanup, visual multi-point/photo sharing, Personal web PDFs with saved photos, portable HTML downloads, phone headings and safe return paths are live. Personal Home on the website brings grow setup and active-grow shortcuts above the feed and gives you a way to retry or sign in again when needed.",
    next: "Separate follow-ups remain for reported date mismatches, longer timelines, native PDF checks, Commercial exports and additional sharing destinations. They do not reopen the completed fixes above.",
    entryIds: [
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
    next: "Sandbox acceptance does not certify a real bank payout or every future payment use. Course gifting, creator tips and other separately gated commerce additions are not included in this completed milestone.",
    entryIds: [
      "mobile-plan-review-and-grow-setup",
      "subscription-checkout",
      "facility-billing",
      "commerce-checkout",
      "commerce-refunds-sellers",
      "production-runtime-maintenance"
    ]
  },
  {
    id: "payment-roadmap",
    tab: "Payment roadmap",
    title: "Payment continuity for buyers and sellers",
    status: "planned",
    scope:
      "A deferred alternative-provider review covering the existing subscription and seller workflows.",
    live: "Stripe remains the current provider; existing billing and checkout retain their recorded releases.",
    next: "Replacement-provider work is deferred unless a suitable materially cheaper option is selected. Any future migration requires supported categories, fees, seller settlement and preservation of existing purchases and history. Creator tips and course gifting remain separately reviewed additions.",
    entryIds: ["payment-continuity-plan"]
  },
  {
    id: "admin",
    tab: "Admin & recovery",
    title: "Admin safety and recovery",
    status: "partial",
    scope:
      "Account-management, complimentary access, private case controls and stronger recovery protection.",
    live: "Account-management and complimentary-access controls, private case-management tools and passkey setup are available. Complimentary Facility invitations now check the verified recipient before workspace ownership and offer clearer account-switching recovery. Ownership requirements are unchanged. Individual invitations still require confirmation. A live test verified independent approval, an identity-only local export and account restoration.",
    next: "Production recovery integration and verification remain open.",
    entryIds: [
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
    next: "This is not event-capacity certification or a native guest studio. Creators still use OBS, Camo or their chosen production tools. Backstage and creator-support features have their own later roadmap; gift-announcement proof is Sandbox-only.",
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
    title: "Final all-role app review",
    status: "progress",
    scope:
      "One gap-based review across visitors, personal users, sellers, Facility roles and Admin.",
    live: "Finished corrections are grouped in their own milestones. Grow-interest choices now report their checked state and support Space-key selection. Existing passed tests are reused rather than treating every feature as unfinished again.",
    next: "Finish the genuinely uncovered journeys, responsive and accessibility checks, role boundaries and final owner walkthrough. This is not a claim that the whole app is complete.",
    entryIds: [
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
    live: "Course gifts are unavailable to customers. Staging checks covered purchase, invitation, claim, refund and renewal with test data. Production gifting is off.",
    next: "Finish applicable seller, policy and data-disposition requirements, a legitimate positive support case and reviewed production activation. Preserve completed acceptance; existing subscription gifts remain separate.",
    entryIds: ["course-gifting"]
  },
  {
    id: "future-lives",
    tab: "Future Lives",
    title: "In-app guests and creator tools",
    status: "progress",
    scope: "Guest/backstage development and separately deferred creator tools.",
    live: "Backstage is still in development and unavailable to customers. Private rehearsals with generated media verified talkback shutdown, guest playback after admission, and cleanup for the playback rehearsal. Existing Live hosting and replay are available.",
    next: "Finish staging verification, the remaining provider cleanup, and checks on physical devices, in six-person sessions, and with OBS and XSplit. Broader creator tools and tips remain planned. Tips require provider eligibility and reviewed terms.",
    entryIds: [
      "live-native-backstage",
      "live-host-safety",
      "live-creator-growth",
      "live-creator-tips"
    ]
  }
];

export function updateGroupSections(group: UpdateGroup) {
  return PUBLIC_UPDATE_SECTIONS.map((section) => ({
    ...section,
    entries: section.entries.filter((entry) => group.entryIds.includes(entry.id))
  })).filter((section) => section.entries.length > 0);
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
