import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import UpdatesPage, { createUpdatesStyles } from "@/app/updates";
import { PUBLIC_UPDATE_SECTIONS, PUBLIC_UPDATES_REVIEWED } from "@/config/publicUpdates";
import {
  PUBLIC_UPDATE_GROUPS,
  UPDATE_STATUS_LABELS,
  UPDATE_COUNTS,
  latestGroupRelease,
  recentPublicReleases,
  updateGroupSections
} from "@/config/publicUpdateGroups";
import { getThemePalette } from "@/theme/appTheme";
import { getRoutePolicy } from "@/navigation/routeAccess";
import { metadataForPathname } from "@/seo/publicRouteMetadata";

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockUpdatesFrom: string | undefined;

jest.mock("expo-router", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text } = require("react-native");
    return (
      <Text accessibilityRole="link" accessibilityHint={href}>
        {children}
      </Text>
    );
  },
  useLocalSearchParams: () => ({ from: mockUpdatesFrom }),
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: mockReplace })
}));

describe("public Updates page", () => {
  it("describes the Personal Growlink and Pulse setup safeguards as in testing", () => {
    const entry = PUBLIC_UPDATE_SECTIONS.flatMap((section) => [...section.entries])
      .find((item) => item.id === "website-grower-start-and-facility-hardware");
    expect(entry?.summary).toContain("In testing on the website, Personal growers need to choose a grow in Data Integrations before they can preview Growlink controllers or create a read-only Growlink source. In Dew Point Guard, choose Telemetry Source to see the Pulse API key field. Create Pulse Source is disabled when no device is selected.");
  });

  it("distinguishes Facility setup from a verified sensor reading", () => {
    const entry = PUBLIC_UPDATE_SECTIONS.flatMap((section) => [...section.entries])
      .find((item) => item.id === "website-grower-start-and-facility-hardware");
    expect(entry?.summary).toContain("On December 27, the Facility Integrations page added separate read-only setup choices for UbiBot and METER / ZENTRA alongside Pulse. Saving a TrolMaster key alone does not confirm device access. Check the device, grow and reading time before relying on imported data.");
    expect(entry?.summary).toContain("On the website, review how devices map to rooms and zones in your selected grow.");
    expect(entry?.summary).toContain("If the mapping changes or no longer matches that grow, you must review it again before creating or updating grow spaces.");
    expect(entry?.summary).toContain("In Facility Integrations, owners and managers can check the first saved reading from the latest successful Pulse, UbiBot or ZENTRA import for the selected grow. Compare the time and values with your device. Check any missing units with the provider.");
    expect(entry?.summary).toContain("In testing on the website, Facility Integrations previews up to three readings from a normalized Bluelab / Edenic or Grodan GroSens CSV for one probe. The file stays in your browser. This preview does not save readings or connect to a device. Original vendor exports still need testing.");
    expect(entry?.summary).not.toContain("Bluelab CSV imports");
  });

  it.each(["personal-more", undefined, "https://example.invalid"])(
    "only overrides ordinary Back for the Personal More source (%s)",
    (from) => {
      mockUpdatesFrom = from;
      try {
        const screen = render(<UpdatesPage />);
        fireEvent.press(screen.getByRole("button", { name: "Back" }));
        if (from === "personal-more") {
          expect(mockReplace).toHaveBeenCalledWith("/home/personal/more");
          expect(mockBack).not.toHaveBeenCalled();
        } else {
          expect(mockBack).toHaveBeenCalledTimes(1);
          expect(mockReplace).not.toHaveBeenCalled();
        }
      } finally {
        mockUpdatesFrom = undefined;
      }
    }
  );
  it("keeps released histories reachable and excludes private release data", () => {
    const ids = [
      "assistant-plant-harvest-lab-progress",
      "website-personal-task-reminders",
      "website-facility-course-inbox-access",
      "website-personal-timeline-pdf-download",
      "website-journal-text-queue",
      "website-personal-plant-lifecycle",
      "website-facility-waste-records",
      "website-personal-local-task-dates",
      "website-course-access-refresh",
      "website-assistant-grow-journal-fallback",
      "website-facility-plant-move-review",
      "shared-product-link-matching",
      "personal-journal-history-linked-names",
      "website-maryland-csv-pilot",
      "website-schedule-refresh-workspace",
      "website-schedule-calendar",
      "website-workspace-choice",
      "website-terms-company-information",
      "website-personal-grows-sign-in",
      "website-personal-plant-activities",
      "website-dew-point-history",
      "website-grow-records-assistant-draft",
      "website-personal-assistant-multiline",
      "website-checkout-return-billing",
      "website-order-status-recovery",
      "website-timeline-phone-downloads",
      "website-discovery-community-links",
      "commercial-marketing-product-lines",
      "website-navigation-and-draft-controls",
      "nutrient-mix-kitchen-measures",
      "commercial-lesson-video-removal",
      "genetics-catalogs-cross-planning",
      "assistant-feeding-schedule-review",
      "assistant-soil-water-lab-reports",
      "mobile-grow-tools-and-run-comparison",
      "mobile-plan-review-and-grow-setup",
      "mobile-grow-plans-and-automation",
      "mobile-grow-recovery-and-forum-reporting",
      "personal-home-grow-journal-shortcuts",
      "assistant-photo-privacy",
      "pink-magic-family-tree",
      "personal-home-grow-setup-recovery",
      "website-plan-signup",
      "assistant-photo-recovery",
      "plant-id-candidates-references",
      "creator-sharing-preview-repairs",
      "course-documents-delivery-check",
      "course-selling-rights-setup",
      "gardening-facility-information",
      "production-runtime-maintenance"
    ];
    for (const id of ids) {
      const notes = PUBLIC_UPDATE_SECTIONS.flatMap(s => s.entries).filter(e => e.id === id);
      expect(notes).toHaveLength(1);
      expect(PUBLIC_UPDATE_GROUPS.filter(g => g.entryIds.includes(id))).toHaveLength(1);
      expect(notes[0].summary).not.toMatch(/qa\.invalid|@gmail|dep-|srv-|operatorApprovalReference|policyId|[a-f0-9]{24}/);
    }
    expect(PUBLIC_UPDATES_REVIEWED).toBe("January 2, 2027");
    const releasedDay = new Date(2026, 11, 6, 12);
    const [nutrient, removeVideo] = recentPublicReleases(releasedDay);
    expect(nutrient.id).toBe("nutrient-mix-kitchen-measures");
    expect(nutrient.dateLabel).toBe("Released");
    expect(nutrient.date).toBe("December 6, 2026");
    expect(nutrient.summary).toContain("approximate cup and spoon measures");
    expect(nutrient.summary).toContain("compare rounded kitchen measures with weighed totals");
    expect(nutrient.summary).toContain("reopen a saved calculation");
    const appReview = PUBLIC_UPDATE_GROUPS.find(group => group.id === "app-review")!;
    expect(appReview.status).toBe("progress");
    expect(appReview.live).toContain("Nutrient Mix Builder on the website");
    expect(appReview.next).not.toContain("Nutrient");
    expect(appReview.next).not.toContain("Soil Mix");
    expect(appReview.next).toContain("app-store releases follow final acceptance");
    expect(updateGroupSections(appReview)[0].entries).toContain(nutrient);
    expect(latestGroupRelease(appReview, releasedDay)).toBe("December 6, 2026");
    expect(removeVideo.id).toBe("commercial-lesson-video-removal");
    expect(removeVideo.summary).toContain("the video and its availability note stay cleared");
    const courses = PUBLIC_UPDATE_GROUPS.find(group => group.id === "courses")!;
    expect(updateGroupSections(courses)[0].entries).toContain(removeVideo);
    expect(latestGroupRelease(courses, releasedDay)).toBe("December 6, 2026");
    const [genetics, assistant] = recentPublicReleases(new Date(2026, 11, 3, 12));
    expect(genetics.id).toBe("genetics-catalogs-cross-planning");
    expect(assistant.id).toBe("assistant-feeding-schedule-review");
    const now = new Date(2026, 10, 14, 12);
    const [mobileNote, growNote] = recentPublicReleases(now);
    expect(mobileNote.id).toBe("mobile-plan-review-and-grow-setup");
    expect(mobileNote.summary).toContain("tap Retry on plan review or in Profile → Upgrade Plans");
    expect(mobileNote.summary).toContain("Your billing interval stays selected");
    expect(mobileNote.summary).toContain("Choose or create a Facility to reach workspace billing");
    expect(mobileNote.summary).toContain("can’t confirm the photo update");
    expect(mobileNote.summary).toContain("open the Grow Dashboard to check your photos");
    const billingGroup = PUBLIC_UPDATE_GROUPS.find(group => group.id === "billing")!;
    expect(
      updateGroupSections(billingGroup)[0].entries.filter(
        (entry) => entry.id === mobileNote.id
      )
    ).toEqual([mobileNote]);
    expect(latestGroupRelease(billingGroup, now)).toBe("November 14, 2026");
    expect(growNote.id).toBe("mobile-grow-plans-and-automation");
    expect(growNote.summary).toContain("Compare plans in Grows or New Grow");
    expect(growNote.summary).toContain("the list that loaded stays visible");
    expect(growNote.summary).toContain("reload both lists for the same grow");
    const growsGroup = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    expect(latestGroupRelease(growsGroup, now)).toBe("November 14, 2026");
    const reviewedDay = new Date(2026, 10, 16, 12);
    const [comparisonNote, previousMobileNote, previousGrowNote] = recentPublicReleases(reviewedDay);
    expect(comparisonNote.id).toBe("mobile-grow-tools-and-run-comparison");
    expect(comparisonNote.date).toBe("November 15, 2026");
    expect(comparisonNote.summary).toContain("tap View result to reopen a saved run for that grow");
    expect(comparisonNote.summary).toContain("keeping your draft and reference grow");
    expect(comparisonNote.summary).toContain("In Safari on iPhone, VoiceOver announces which grows are selected");
    expect(previousMobileNote).toBe(mobileNote);
    expect(previousGrowNote).toBe(growNote);
    expect(updateGroupSections(growsGroup)[0].entries.filter(entry => [comparisonNote.id, growNote.id].includes(entry.id))).toEqual([comparisonNote, growNote]);
    expect(latestGroupRelease(growsGroup, reviewedDay)).toBe("November 15, 2026");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries.find(e => e.id === "course-documents-delivery-check")?.dateLabel).toBe("Verified");
  });

  it("shows the Assistant and Genetics releases in their existing partial milestones", () => {
    const screen = render(<UpdatesPage />);
    for (const [tab, id, latestId] of [
      ["AI Assistant", "assistant", "assistant-feeding-schedule-review"],
      ["Plant ID", "plant-id", "genetics-catalogs-cross-planning"]
    ]) {
      fireEvent.press(screen.getByRole("tab", { name: tab }));
      fireEvent.press(screen.getByRole("button", { name: `Show ${tab} detailed history` }));
      const group = PUBLIC_UPDATE_GROUPS.find(g => g.id === id)!;
      expect(group.status).toBe("partial");
      const note = updateGroupSections(group)[0].entries.find(entry => entry.id === latestId)!;
      expect(note.id).toBe(latestId);
      expect(screen.getAllByText(note.title).length).toBeGreaterThan(0);
    }
  });

  it("November catch-up keeps gift and backstage development out of release ages", () => {
    for (const id of ["course-gifts", "future-lives"]) {
      const group = PUBLIC_UPDATE_GROUPS.find(g => g.id === id)!;
      expect(group.status).toBe("progress");
      expect(latestGroupRelease(group, new Date("2026-11-04T18:00:00Z"))).toBeNull();
      expect(group.live).toMatch(/not available|unavailable/);
    }
    const gift = PUBLIC_UPDATE_SECTIONS.find(s => s.id === "testing")!.entries.find(e => e.id === "course-gifting")!;
    expect(gift.summary).toContain("original seven-day journey");
    expect(gift.summary).toContain("not available to customers");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries.map(e => e.id)).not.toContain(gift.id);
  });

  it("groups the released W10 corrections without closing genuine proof or device checks", () => {
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "public-website")!;
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "public-website-audit"
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 14, 2026");
    expect(notes[0].dateLabel).toBe("Released");
    for (const phrase of [
      "The October 8 release",
      "AI help explicit above its existing journal headline",
      "no-card and eligible-checkout details beside signup",
      "dated public plant observations",
      "Forum access still requires sign-in",
      "not customer reviews, usage counts or verified growing results",
      "Production Pricing passed a 375px browser layout check",
      "not physical-phone acceptance or a new native release",
      "Real-user testimonials are deferred"
    ]) {
      expect(notes[0].summary).toContain(phrase);
    }
    expect(notes[0].summary).not.toMatch(/84\/100|qa\.invalid|dep-|srv-|4c98ea81/);
    expect(group.status).toBe("partial");
    expect(group.entryIds.filter((id) => id === notes[0].id)).toHaveLength(1);
    expect(group.next).toContain("verify usage counts");
    expect(group.next).toContain("gather genuine outside endorsements");
    expect(latestGroupRelease(group, new Date("2026-10-14T20:00:00Z"))).toBe(
      "October 14, 2026"
    );
    expect(latestGroupRelease(group, new Date("2026-10-13T20:00:00Z"))).toBe(
      "October 12, 2026"
    );
  });

  it("removes the provider-switch roadmap while preserving existing commerce scopes", () => {
    const ids = PUBLIC_UPDATE_SECTIONS.flatMap(section => section.entries.map(entry => entry.id));
    expect(ids).not.toContain("payment-continuity-plan");
    expect(PUBLIC_UPDATE_GROUPS.map(group => group.id)).not.toContain("payment-roadmap");
    const screen = render(<UpdatesPage />);
    expect(screen.queryByRole("tab", { name: "Payment roadmap" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Billing & checkout" })).toBeTruthy();
    expect(ids).toEqual(expect.arrayContaining([
      "subscription-checkout", "facility-billing", "commerce-checkout",
      "commerce-refunds-sellers", "course-gifting", "live-creator-tips"
    ]));
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "billing")?.status).toBe("complete");
  });

  it("records the verified Tissue Culture release without completing Plant ID", () => {
    const released = PUBLIC_UPDATE_SECTIONS[0].entries;
    const testing = PUBLIC_UPDATE_SECTIONS.find(section => section.id === "testing")!;
    const note = released.find(entry => entry.id === "tissue-culture-owned-genetics")!;
    expect(note.dateLabel).toBe("Released");
    expect(note.date).toBe("December 12, 2026");
    expect(note.summary).toContain("on the website");
    expect(note.summary).toContain("when saved and reopened");
    expect(note.summary).toContain("typed source-line reference stays separate");
    expect(testing.entries.some(entry => entry.id === note.id)).toBe(false);
    const group = PUBLIC_UPDATE_GROUPS.find(item => item.id === "plant-id")!;
    expect(group.status).toBe("partial");
    expect(group.live).toContain("Tissue Culture records on the website");
    expect(group.next).not.toContain("Finish linking Tissue Culture");
    expect(latestGroupRelease(group, new Date(2026, 11, 12, 12))).toBe("December 12, 2026");
    expect(group.next).toContain("tentative candidate is not confirmed cultivar identity");
  });

  it("keeps the added product work out of released notes and release ages", () => {
    const expected = [
      ["offline-journal-drafts", "journals", "testing"],
      ["account-deletion-follow-up", "admin", "testing"]
    ];
    const released = PUBLIC_UPDATE_SECTIONS[0].entries.map(entry => entry.id);
    const recent = recentPublicReleases(new Date(2026, 11, 5, 12)).map(entry => entry.id);
    for (const [id, groupId, sectionId] of expected) {
      const section = PUBLIC_UPDATE_SECTIONS.find(item => item.id === sectionId)!;
      const note = section.entries.find(item => item.id === id)!;
      expect(note.date).toBe(id === "offline-journal-drafts" ? "December 16, 2026" : "December 5, 2026");
      expect(note.dateLabel).not.toBe("Released");
      expect(note.summary).toMatch(/not released|not published/);
      expect(note.summary).not.toMatch(/staging|QA|Pro access|Metrc|compliance|Stripe|authorized|permission|commit|Cloudflare/i);
      expect(PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(id)).map(group => group.id)).toEqual([groupId]);
      expect(released).not.toContain(id);
      expect(recent).not.toContain(id);
    }
    expect(recent).toEqual(["genetics-catalogs-cross-planning", "assistant-feeding-schedule-review", "assistant-soil-water-lab-reports"]);
    expect(latestGroupRelease(PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!, new Date(2026, 11, 5, 12))).toBe("November 15, 2026");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "shopping")?.next).not.toContain("campaign-copy consistency");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "shopping")?.live).toContain("matches its saved trial prices");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "app-review")?.next).toContain("app-store releases follow final acceptance");
  });
  it("closes the scoped inventory rollout while retaining evidence limits", () => {
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "inventory");
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "inventory-archive-export-safety"
    );
    expect(group?.status).toBe("complete");
    expect(group?.entryIds).toEqual(["inventory-archive-export-safety"]);
    expect(group?.next).toContain("Payment evidence remains Sandbox-only");
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 12, 2026");
    expect(notes[0].summary).toContain("Synthetic staging checks passed");
    expect(notes[0].summary).toContain(
      "October 9 archive and download release is retained"
    );
    expect(notes[0].summary).toContain(
      "stock-linked storefront checkout was enabled in production"
    );
    expect(notes[0].summary).toContain("deducted stock only once");
    expect(notes[0].summary).not.toContain("acceptance checks are still open");
    expect(group?.next).toContain("including test cleanup");
    expect(group?.next).toContain("The zero-stock test covered imports. It did not verify crash recovery.");
    expect(notes[0].summary).toContain("No real purchase was made");
    expect(notes[0].summary).toContain("cannot be recalled");
    expect(notes[0].summary).not.toMatch(/qa\.invalid|admin@|6ac950|6ac938|Erick|Rob/);
  });

  it("groups private Commercial lifecycle and accessibility without claiming public proof", () => {
    for (const id of ["commercial-trials-readiness", "commercial-evidence-readiness"]) {
      const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter((entry) => entry.id === id);
      expect(notes).toHaveLength(1);
      expect(notes[0].date).toBe("October 8, 2026");
      expect(notes[0].summary).toContain("selected state on web");
      expect(notes[0].summary).toContain("staging");
      expect(notes[0].summary).toContain("full reload");
      expect(notes[0].summary).not.toMatch(/qa\.invalid|acceptance-c|6ac82a|6ac82b/);
    }
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "shopping");
    expect(group?.status).toBe("partial");
    expect(
      PUBLIC_UPDATE_SECTIONS[0].entries.find(
        (entry) => entry.id === "commercial-evidence-readiness"
      )?.summary
    ).toContain("nothing was published");
  });

  it("groups campaign controls and timing while retaining handoff safeguards", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "campaign-feed-readiness"
    );
    expect(notes[0].summary).toContain(
      "Publishing waits for the current image preview to load"
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 9, 2026");
    expect(notes[0].summary).toContain("Nothing is automatically published");
    expect(notes[0].summary).toContain("unsaved form for review");
    expect(notes[0].summary).toContain(
      "unpublish standard Feed campaigns while retaining records and analytics"
    );
    expect(notes[0].summary).toContain(
      "fresh Feed and share-preview requests no longer show them"
    );
    expect(notes[0].summary).toContain(
      "Public author details exclude private account fields"
    );
    expect(notes[0].summary).toContain(
      "Campaign times follow the displayed device timezone"
    );
    expect(notes[0].summary).toContain("invalid or ambiguous clock-change times blocked");
    expect(notes[0].summary).not.toMatch(/qa\.invalid|acceptance-c|6ac8e088|6aa5967e/i);
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "shopping");
    expect(group?.status).toBe("partial");
    expect(group?.entryIds.filter((id) => id === "campaign-feed-readiness")).toHaveLength(
      1
    );
    expect(group?.live).toContain("unpublish while retaining records and analytics");
    expect(group?.live).toContain("scheduling follows the displayed timezone");
  });
  it("groups payout-status recovery without claiming another financial acceptance", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "store-directory-recovery"
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 5, 2026");
    expect(notes[0].summary).toContain(
      "unavailable verification from a disconnected account"
    );
    expect(notes[0].summary).toContain("checkout rules are unchanged");
    expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === "shopping")?.status).toBe(
      "partial"
    );
  });
  it("groups bounded seller acceptance without closing shopping or claiming sales", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "product-line-safety"
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 5, 2026");
    expect(notes[0].summary).toContain("without a duplicate technical route title");
    expect(notes[0].summary).toContain("Synthetic staging checks");
    expect(notes[0].summary).toContain("save/reload/restoration");
    expect(notes[0].summary).toContain("collection create/edit/archive");
    expect(notes[0].summary).toContain("product-link copying and reopening");
    expect(notes[0].summary).toContain("do not establish payment or sales results");
    expect(notes[0].summary).not.toMatch(/qa\.invalid|acceptance-c|6ac4531e/i);
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "shopping");
    expect(group?.status).toBe("partial");
    expect(group?.live).toContain(
      "On the website, choose Load more in Products, Offers & Trials to see more matches. " +
        "Each trial link in the catalog opens that trial in its store."
    );
    expect(group?.next).toContain("remaining seller and shopper journeys on mobile, including order handoffs");
    expect(group?.next).toContain("A larger storefront redesign is a separate proposal.");
    expect(group?.entryIds.filter((id) => id === "product-line-safety")).toHaveLength(1);
  });

  it("groups the bounded X repair and distinguishes other provider acceptance gaps", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "forum-share-readiness"
    );
    expect(note?.summary).toContain("X share text now fits the standard post limit");
    expect(note?.summary).toContain(
      "Full Copy Post text and saved content are unchanged"
    );
    expect(note?.summary).toContain("Later signed-in composer checks are recorded in the October 21 sharing update");
    expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === "app-review")?.status).toBe(
      "progress"
    );
  });
  it("groups grow-interest accessibility with app review without claiming full completion", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "forum-share-readiness"
    );
    expect(note?.summary).toContain("checked and expanded states");
    expect(note?.summary).toContain(
      "Space toggles a focused choice once without scrolling"
    );
    expect(note?.summary).toContain(
      "Other selected interests and existing Save actions are unchanged"
    );
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "app-review");
    expect(group?.status).toBe("progress");
    expect(group?.live).toContain("Space-key selection");
  });

  it("groups the Forum participation fix without closing broader app acceptance", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "forum-share-readiness"
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].date).toBe("October 5, 2026");
    expect(notes[0].summary).toContain("follow your individual access");
    expect(notes[0].summary).toContain(
      "independently of the selected Facility subscription"
    );
    expect(notes[0].summary).toContain(
      "Facility operational permissions and server posting rules are unchanged"
    );
    expect(notes[0].summary).toContain(
      "Copy Link, Copy Post and recipient paths remain checked"
    );
    expect(notes[0].summary).toContain("synthetic staging discussion");
    expect(notes[0].summary).toContain("closed without posting");
    expect(notes[0].summary).toContain(
      "not a claim about every social platform or phone share sheet"
    );
    const review = PUBLIC_UPDATE_GROUPS.find((group) => group.id === "app-review");
    expect(review?.status).toBe("progress");
    expect(review?.entryIds.filter((id) => id === "forum-share-readiness")).toHaveLength(
      1
    );
    expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === "courses")?.status).toBe(
      "partial"
    );
  });

  it("shows release age, updates after midnight and leaves unreleased plans undated", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 9, 5, 23, 59, 30));
    const screen = render(<UpdatesPage />);
    expect(screen.getAllByText(/Released today · 0 days ago/).length).toBeGreaterThan(0);
    act(() => jest.advanceTimersByTime(60_000));
    expect(screen.getAllByText(/Released 1 day ago/).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("tab", { name: "Course gifts" }));
    expect(screen.queryByText(/Latest release:/)).toBeNull();
    expect(screen.getAllByText("Not released yet").length).toBeGreaterThan(0);
    screen.unmount();
    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });
  it("groups the audit delta without claiming missing customer proof is complete", () => {
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "public-website");
    expect(group?.status).toBe("partial");
    expect(group?.live).toContain("founder portrait and story");
    expect(group?.live).toContain("Triple Bag Genetics, LLC");
    expect(group?.next).not.toContain("Clarify founder");
    expect(group?.entryIds.filter((id) => id === "public-website-audit")).toHaveLength(1);
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "public-website-audit"
    );
    expect(note?.date).toBe("October 14, 2026");
    expect(note?.summary).toContain("The October 8 release");
    expect(note?.summary).toContain("without promising savings");
    expect(note?.summary).toContain("still need real material");
    expect(note?.summary).toContain("labeled synthetic history answer");
    expect(note?.summary).toContain("without claiming to replace a compliance system");
  });
  it("records claim recovery without certifying every recipient or completing Admin", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "account-admin-controls"
    );
    expect(note?.date).toBe("October 8, 2026");
    expect(note?.dateLabel).toBe("Released");
    expect(note?.summary).toContain("Workspace ownership requirements remain unchanged");
    expect(note?.summary).toContain("does not claim every individual invitation");
    expect(PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "admin")?.status).toBe(
      "partial"
    );
  });
  it("closes feedback tooling without claiming genuine stories were collected", () => {
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "feedback");
    expect(group?.status).toBe("complete");
    expect(group?.live).toContain("separate publication permission");
    expect(group?.next).toContain("Collect genuine experiences");
    expect(group?.entryIds).toEqual(["public-feedback-retry", "private-feedback-collection"]);
    expect(group?.live).toContain("retry loading feedback");
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "private-feedback-collection"
    );
    expect(note?.summary).toContain(
      "genuine customer stories still need to be submitted"
    );
    expect(note?.summary).toContain("You can withdraw it later");
  });
  it("groups five synthetic stories and the bounded repairs without closing customer proof", () => {
    const id = "public-guided-story-walkthroughs";
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter((entry) => entry.id === id);
    expect(notes).toHaveLength(1);
    const note = notes[0];
    expect(note.dateLabel).toBe("Released");
    expect(note.date).toBe("October 12, 2026");
    expect(note.summary).toContain("The October 5 repairs remain");
    expect(note.summary).toContain("eligible paid Personal web PDFs");
    expect(note.summary).toContain("Commercial lead follow-up and inventory-linked care");
    expect(note.summary).toContain("ready hosted replays");
    expect(note.summary).toContain("copy update, not a new feature engine");
    expect(note.summary).toContain("Free, Pro, seller, creator and Facility");
    expect(note.summary).toContain("Labeled synthetic examples");
    expect(note.summary).toContain(
      "export preparation, protected-delivery readiness, author previews and recorded task history"
    );
    expect(note.summary).toContain(
      "from completed downloads, sales, learner access or physical work"
    );
    expect(note.summary).toContain("retain the selected Personal workspace");
    expect(note.summary).toContain("reference dates keep their saved calendar day");
    expect(note.summary).toContain(
      "response-assembly error affecting text-only AI answers"
    );
    expect(note.summary).toContain("Genuine, permissioned testimonials remain separate");
    expect(note.summary).toContain("Plan limits and privacy rules are unchanged");
    const group = PUBLIC_UPDATE_GROUPS.find((entry) => entry.id === "public-website");
    expect(group?.status).toBe("partial");
    expect(group?.entryIds.filter((entryId) => entryId === id)).toHaveLength(1);
    expect(group?.entryIds).toEqual(
      expect.arrayContaining([
        "public-product-screenshots",
        "public-journal-demo",
        "public-website-audit"
      ])
    );
    expect(group?.next).toContain("not customer outcome evidence");
    expect(group?.next).toContain("Advertising concepts remain unpublished drafts");
    expect(group?.next).toContain("no paid campaign or expanded tracking has launched");
  });
  it("groups Facility record recovery without claiming all Facility work complete", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "facility-dashboard-readiness"
    );
    expect(note?.summary).toContain("preserves unfinished room forms");
    expect(note?.summary).toContain("task edits and crop choices");
    expect(note?.summary).toContain("Readable tasks remain visible if team choices fail");
    expect(note?.summary).toContain("separate confirmation naming the saved task");
    expect(note?.summary).toContain("Back from a grow's task queue returns to that grow");
    expect(note?.summary).toContain("grow-detail Back opens the grow list");
    expect(note?.summary).toContain("distinguish creation from start dates");
    expect(note?.summary).toContain(
      "Grow-launched Plants, Journal, Inventory and SOP Library"
    );
    expect(note?.summary).toContain("Inventory and SOP Library remain Facility-wide");
    expect(note?.summary).toContain("Inventory detail now offers Retry");
    expect(note?.summary).toContain("SOP comparison now offers Retry");
    expect(note?.summary).toContain("SOP Library and Start Run now offer Refresh/Retry");
    expect(note?.summary).toContain(
      "Compliance overview now keeps unread counts unknown"
    );
    expect(note?.summary).toContain("archived history stays readable");
    expect(note?.summary).toContain("Reports now retain labeled summaries");
    expect(note?.summary).toContain(
      "Dashboard plant counts now recognize the returned plant records"
    );
    expect(note?.summary).toContain("Plants and Journal have visible Refresh/Retry");
    expect(note?.summary).toContain(
      "Inventory and SOP-run lists now distinguish unavailable reads from empty records"
    );
    expect(note?.summary).toContain("do not complete the broader Facility-role review");
    expect(note?.summary).toContain(
      "SOP detail no longer invents an Active run after a failed read"
    );
  });
  it("never dates the page earlier than its released notes", () => {
    const reviewed = Date.parse(PUBLIC_UPDATES_REVIEWED);
    expect(Number.isFinite(reviewed)).toBe(true);
    for (const entry of PUBLIC_UPDATE_SECTIONS[0].entries) {
      expect(Date.parse(entry.date)).toBeLessThanOrEqual(reviewed);
    }
  });
  it("limits the grouped setup note to readiness and retained inventory evidence", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-setup-readiness"
    );
    expect(note?.summary).toContain("Retry keeps unfinished forms");
    expect(note?.summary).toContain("unknown totals from zero stock");
    expect(note?.summary).toContain(
      "Calculations, permissions, publication rules and the existing layout stay unchanged"
    );
  });
  it("keeps the Product Trial read-recovery note separate from trial publication", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-trials-readiness"
    );
    expect(note?.date).toBe("October 8, 2026");
    expect(note?.summary).toContain("Retry keeps your unfinished form");
    expect(note?.summary).toContain(
      "Prices, artwork and publication rules stay unchanged"
    );
  });
  it("preserves evidence-run read recovery and distinguishes the private staging check", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-evidence-readiness"
    );
    expect(note?.summary).toContain("Retry preserves the unfinished form");
    expect(note?.summary).toContain(
      "Publication rules, saved evidence and AI credits are unchanged"
    );
  });
  it("groups bounded Commercial menu returns without implying provider integration", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-diagnosis-return"
    );
    expect(note?.summary).toContain("standalone Commercial Plant Diagnosis");
    expect(note?.date).toBe("October 6, 2026");
    expect(note?.summary).toContain(
      "External Channels and Public Links return to Commercial More"
    );
    expect(note?.summary).toContain(
      "does not connect an external account or edit a link"
    );
    expect(note?.summary).toContain("saved-run-linked navigation stays unchanged");
    expect(note?.summary).toContain(
      "No AI execution, credit, permission or layout changes"
    );
  });
  it("limits the task-readiness note to read recovery rather than task execution", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-tasks-readiness"
    );
    expect(note?.summary).toContain("Retry preserves your unfinished task");
    expect(note?.summary).toContain("separate feedback");
    expect(note?.summary).toContain(
      "Scheduling, completion, task links and the existing layout stay unchanged"
    );
  });
  it("describes the bounded Commercial Analytics presentation correction", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "commercial-analytics-snapshot"
    );
    expect(note?.summary).toContain("previously loaded activity");
    expect(note?.summary).toContain("recorded currencies stay separate");
    expect(note?.summary).toContain(
      "orders, payments, prices and the layout stay unchanged"
    );
  });
  it("keeps ongoing Lives development and later additions out of released work", () => {
    const later = PUBLIC_UPDATE_SECTIONS.find(section => section.id === "lives-planned")!;
    expect(later.description).toContain(
      "Guest/backstage development is underway"
    );
    expect(later.description).toContain("not available to customers");
    expect(later.entries.map((entry) => entry.id)).toEqual([
      "live-native-backstage",
      "live-host-safety",
      "live-creator-growth"
    ]);
    for (const entry of later.entries) {
      expect(entry.dateLabel).toBe(entry.id === "live-creator-growth"
        ? "Website improvements" : "Development reviewed");
      expect(PUBLIC_UPDATE_SECTIONS[0].entries.map((item) => item.id)).not.toContain(
        entry.id
      );
    }
    const screen = render(<UpdatesPage />);
    fireEvent.press(screen.getByRole("tab", { name: "Future Lives" }));
    fireEvent.press(
      screen.getByRole("button", { name: "Show Future Lives detailed history" })
    );
    expect(screen.queryByRole("header", { name: "Not started" })).toBeNull();
    expect(screen.getByRole("header", { name: "Working on it" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "On pause" })).toBeTruthy();
    expect(screen.getByText("Support a Live host")).toBeTruthy();
  });

  it("records the withdrawn tip proposal without changing guest or creator plans", () => {
    const later = PUBLIC_UPDATE_SECTIONS.find(
      (section) => section.id === "lives-planned"
    );
    const backstage = later?.entries.find((entry) => entry.id === "live-native-backstage");
    expect(backstage?.summary).toContain("unavailable to customers");
    expect(backstage?.summary).toContain("physical-device and six-person checks are still pending");
    const future = PUBLIC_UPDATE_GROUPS.find(group => group.id === "future-lives")!;
    expect(future.next).not.toMatch(/tips|tipping/i);
    expect(future.next).toContain("Creator showcases");
    expect(future.live).toContain("RSVP status checks");
    const growth = later?.entries.find(entry => entry.id === "live-creator-growth");
    expect(growth?.summary).toContain("copy a public session link");
    expect(growth?.summary).toContain("Live alert delivery still need testing");
    const paused = updateGroupSections(future).find(part => part.id === "paused");
    expect(paused?.entries).toEqual([
      expect.objectContaining({
        id: "live-creator-tips",
        dateLabel: "Removed from the roadmap",
        summary: expect.stringContaining("dropped plans for Live host tips")
      })
    ]);
  });

  it("describes campaign recovery without publication or pricing changes", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "campaign-feed-readiness"
    );
    expect(note?.summary).toContain("Retry campaigns");
    expect(note?.summary).toContain("does not publish anything");
    expect(note?.summary).toContain("server publication rules stay unchanged");
  });
  it("shows milestone summaries first and retains dated history within each tab", () => {
    const screen = render(<UpdatesPage />);
    expect(screen.getByRole("header", { name: "Updates" })).toBeTruthy();
    expect(screen.getByText(`Last updated ${PUBLIC_UPDATES_REVIEWED}`)).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Overview" }).props.accessibilityState.selected
    ).toBe(true);
    for (const group of PUBLIC_UPDATE_GROUPS) {
      expect(screen.getByRole("header", { name: group.title })).toBeTruthy();
      expect(screen.getByText(group.scope)).toBeTruthy();
    }
    expect(screen.queryByText("Larger journal photos and safer retries")).toBeNull();
    expect(screen.getByText(/promise of a release date/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Contact Support" }).props.accessibilityHint
    ).toBe("/support");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries.map((entry) => entry.id)).not.toContain(
      "course-gifting"
    );
    for (const group of PUBLIC_UPDATE_GROUPS) {
      fireEvent.press(screen.getByRole("tab", { name: group.tab }));
      expect(screen.getByText(UPDATE_STATUS_LABELS[group.status])).toBeTruthy();
      expect(screen.getByText(group.next)).toBeTruthy();
      const history = screen.getByRole("button", {
        name: `Show ${group.tab} detailed history`
      });
      expect(history.props.accessibilityState.expanded).toBe(false);
      expect(
        screen.getByRole("tab", { name: group.tab }).props.accessibilityState.selected
      ).toBe(true);
      fireEvent.press(history);
      expect(
        screen.getByRole("button", { name: `Hide ${group.tab} detailed history` }).props
          .accessibilityState.expanded
      ).toBe(true);
      for (const section of updateGroupSections(group)) {
        expect(screen.getByRole("header", { name: section.title })).toBeTruthy();
        for (const entry of section.entries) {
          expect(
            screen.getAllByRole("header", { name: entry.title }).length
          ).toBeGreaterThan(0);
          expect(
            screen.getAllByText(`${entry.dateLabel} ${entry.date}`, { exact: false })
              .length
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it("accounts for every update once by current status without promoting a whole milestone", () => {
    expect(UPDATE_COUNTS.map(({ title, count }) => [title, count])).toEqual([
      ["Not started", 1],
      ["On pause", 1],
      ["Working on it", 10],
      ["Done", 124]
    ]);
    const history = PUBLIC_UPDATE_GROUPS.flatMap(updateGroupSections);
    const ids = (id: string) =>
      history.filter((part) => part.id === id)
        .flatMap((part) => part.entries.map((note) => note.id)).sort();
    expect(ids("live")).toEqual(PUBLIC_UPDATE_SECTIONS[0].entries.map(note => note.id).sort());
    expect(ids("planned")).toEqual(["store-discovery-review"]);
    expect(ids("paused")).toEqual(["live-creator-tips"]);
    expect(ids("working")).toEqual([
      "account-deletion-follow-up",
      "course-gifting", "facility-records-manual-exports",
      "final-web-acceptance", "live-creator-growth", "live-host-safety", "live-native-backstage", "offline-journal-drafts",
      "recovery-release", "timeline-improvements"
    ]);
    expect(new Set(history.flatMap(part => part.entries.map(entry => entry.id))).size).toBe(136);
    expect(PUBLIC_UPDATE_GROUPS.filter(item => item.status === "complete")).toHaveLength(4);
    expect(PUBLIC_UPDATE_GROUPS).toHaveLength(14);
  });

  it("filters milestone notes and clears the selection without losing the release history", () => {
    const screen = render(<UpdatesPage />);
    const choose = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
    // Recent releases above the status filter may show a second copy of a title.
    const plantCards = () => screen.queryAllByRole("button", { name: "Record plant lifecycle actions in Personal Grows" });
    const wasteCards = () => screen.queryAllByRole("button", { name: "Save and reopen Facility waste records" });
    const recentPlants = plantCards().length;
    const recentWaste = wasteCards().length;
    choose("Not started, 1 update");
    expect(screen.queryByRole("button", { name: "Support a Live host" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Keep journal drafts when you are offline" })).toBeNull();
    choose("On pause, 1 update");
    expect(screen.getByText("1 update across 1 milestone")).toBeTruthy();
    choose("Support a Live host");
    expect(screen.getByText(/dropped plans for Live host tips/)).toBeTruthy();
    choose("Working on it, 10 updates");
    expect(screen.queryByRole("button", { name: "Support a Live host" })).toBeNull();
    const answers = () => screen.queryAllByRole("button", { name: "Plant harvest answers and lab comparisons" });
    const beforeAnswers = answers().length;
    expect(plantCards()).toHaveLength(recentPlants);
    expect(wasteCards()).toHaveLength(recentWaste);
    choose("Keep journal drafts when you are offline");
    expect(screen.getByText(/These phone features are not released/)).toBeTruthy();
    const checkoutNotes = () =>
      screen.queryAllByRole("button", { name: "Check your plan after checkout" });
    const beforeDone = checkoutNotes().length;
    const composerNotes = () => screen.queryAllByRole("button", { name: "Keep report rows when pasting into Personal Assistant" });
    const beforeComposer = composerNotes().length;
    choose("Done, 124 updates");
    expect(answers()).toHaveLength(beforeAnswers + 1);
    fireEvent.press(answers()[beforeAnswers]);
    expect(screen.getByText(/recorded whole-harvest weight/)).toBeTruthy();
    expect(plantCards()).toHaveLength(recentPlants + 1);
    expect(wasteCards()).toHaveLength(recentWaste + 1);
    fireEvent.press(plantCards()[recentPlants]);
    expect(screen.getByText(/Manicure records material removed/)).toBeTruthy();
    fireEvent.press(wasteCards()[recentWaste]);
    expect(screen.getByText(/Saving a waste record does not send a report to Metrc/)).toBeTruthy();
    expect(checkoutNotes()).toHaveLength(beforeDone + 1);
    expect(composerNotes()).toHaveLength(beforeComposer + 1);
    expect(screen.queryByText(/These phone features are not released/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Record a partial harvest, whole-plant harvest or plant destruction" })).toBeNull();
    expect(screen.getByRole("button", { name: "Larger journal photos and safer retries" })).toBeTruthy();
    choose("Show all");
    expect(plantCards()).toHaveLength(recentPlants);
    expect(wasteCards()).toHaveLength(recentWaste);
    expect(checkoutNotes()).toHaveLength(beforeDone);
    expect(composerNotes()).toHaveLength(beforeComposer);
    expect(screen.getByRole("button", { name: "View Courses milestone" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();
  });

  it("preserves every existing note exactly once without inventing history", () => {
    const original = PUBLIC_UPDATE_SECTIONS.flatMap((section) =>
      section.entries.map((entry) => entry.id)
    );
    const grouped = PUBLIC_UPDATE_GROUPS.flatMap((group) => group.entryIds);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual([...original].sort());
    expect(new Set(PUBLIC_UPDATE_GROUPS.map((group) => group.id)).size).toBe(
      PUBLIC_UPDATE_GROUPS.length
    );
  });

  it("distinguishes individual updates from milestones in the Working on it filter", () => {
    const screen = render(<UpdatesPage />);
    expect(screen.getByText("14 milestones · 10 in progress · 4 done")).toBeTruthy();
    expect(screen.getByText("A milestone can have several updates. Plans carry no promise of a release date.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Individual updates by status" })).toBeTruthy();
    const choose = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
    choose("Working on it, 10 updates");
    expect(screen.getByText("10 updates across 5 milestones")).toBeTruthy();
    expect(screen.getByRole("header", { name: "5 other milestones in progress" })).toBeTruthy();
    expect(screen.getByText(/no individual updates marked “Working on it”/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^View .+ milestone$/ })).toHaveLength(10);
    for (const tab of ["Website & plans", "Courses", "AI Assistant", "Plant ID", "Stores & shopping"]) {
      expect(screen.getByRole("button", { name: `View ${tab} milestone` })).toBeTruthy();
    }
    expect(screen.queryByRole("button", { name: "View Inventory milestone" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Further storefront experience improvements" })).toBeNull();
    choose("Not started, 1 update");
    expect(screen.getByText("1 update across 1 milestone")).toBeTruthy();
    expect(screen.queryByText("5 other milestones in progress")).toBeNull();
    expect(screen.queryByRole("button", { name: "View Courses milestone" })).toBeNull();
    expect(screen.getByRole("button", { name: "Further storefront experience improvements" })).toBeTruthy();
    choose("Show all");
    expect(screen.getAllByRole("button", { name: /^View .+ milestone$/ })).toHaveLength(14);
    expect(screen.queryByText("1 update across 1 milestone")).toBeNull();
  });

  it("opens an active milestone without a Working note and resets its filter on return", () => {
    const screen = render(<UpdatesPage />);
    const courses = PUBLIC_UPDATE_GROUPS.find((item) => item.id === "courses")!;
    fireEvent.press(screen.getByRole("button", { name: "Working on it, 10 updates" }));
    fireEvent.press(screen.getByRole("button", { name: "View Courses milestone" }));
    expect(screen.getByRole("tab", { name: "Courses" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText(courses.next)).toBeTruthy();
    expect(screen.getByText("Working on it")).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Overview" }));
    expect(screen.queryByText("5 other milestones in progress")).toBeNull();
    expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();
    expect(screen.getByRole("button", { name: "Working on it, 10 updates" }).props.accessibilityState.selected).toBe(false);
  });

  it("collapses history when switching groups and supports overview shortcuts", () => {
    const screen = render(<UpdatesPage />);
    fireEvent.press(screen.getByRole("button", { name: "View Courses milestone" }));
    expect(
      screen.getByRole("tab", { name: "Courses" }).props.accessibilityState.selected
    ).toBe(true);
    fireEvent.press(
      screen.getByRole("button", { name: "Show Courses detailed history" })
    );
    const courseTitle = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "course-media-playback-recovery"
    )!.title;
    expect(screen.getByText(courseTitle)).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Billing & checkout" }));
    expect(screen.queryByText(courseTitle)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Show Billing & checkout detailed history" })
        .props.accessibilityState.expanded
    ).toBe(false);
    fireEvent.press(screen.getByRole("tab", { name: "Courses" }));
    expect(
      screen.getByRole("button", { name: "Show Courses detailed history" }).props
        .accessibilityState.expanded
    ).toBe(false);
  });

  it("does not mark unfinished areas or future additions complete", () => {
    expect(
      PUBLIC_UPDATE_GROUPS.filter((group) => group.status === "complete").map(
        (group) => group.id
      )
    ).toEqual(["inventory", "feedback", "billing", "hosted-live"]);
    for (const id of ["courses", "shopping", "admin", "public-website"]) {
      expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === id)?.status).toBe(
        "partial"
      );
    }
    expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === "app-review")?.status).toBe(
      "progress"
    );
    for (const id of ["course-gifts", "future-lives"]) {
      expect(PUBLIC_UPDATE_GROUPS.find((group) => group.id === id)?.status).toBe(
        "progress"
      );
    }
  });

  it("records the scoped staging discussion check without completing all courses", () => {
    const courses = PUBLIC_UPDATE_GROUPS.find((group) => group.id === "courses")!;
    const receipt = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "course-media-playback-recovery"
    )!;
    expect(courses.status).toBe("partial");
    expect(courses.live).toContain("Course-to-discussion returns");
    expect(courses.live).toContain("bounded protected-document delivery have been verified");
    expect(courses.next).not.toContain("discussion handoffs");
    expect(receipt.summary).toContain("synthetic staging records");
    expect(receipt.summary).toContain("unpublished and archived");
    expect(receipt.summary).toContain(
      "A Facility-only course does not make its linked public discussion private."
    );
    expect(receipt.summary).not.toMatch(/qa\.invalid|6ac40[0-9a-f]+/);
  });

  it("groups creator profiles and discovery without claiming a new role or full acceptance", () => {
    const courses = PUBLIC_UPDATE_GROUPS.find((group) => group.id === "courses")!;
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries.filter(
      (entry) => entry.id === "course-builder-source-return"
    );
    expect(notes).toHaveLength(1);
    const note = notes[0];
    expect(courses.status).toBe("partial");
    expect(courses.live).toContain("Creator tools");
    expect(courses.live).toContain("private drafts separate from reviewed publication");
    expect(courses.next).toContain("general public document availability");
    expect(courses.next).toContain("mobile and sharing flows");
    expect(courses.next).not.toContain("accounts confirmed to have no prior videos");
    expect(courses.next).not.toContain("Ordinary Free/Pro hosted creator-profile checks");
    expect(courses.next).toContain("Course gifting is tracked separately");
    expect(note.date).toBe("October 9, 2026");
    expect(note.summary).toContain("No separate creator signup is required");
    expect(note.summary).toContain("optional setup for eligible paid sales");
    expect(note.summary).toContain("does not publish content or start a broadcast");
    expect(note.summary).toContain("The earlier Course Builder return fix remains");
    expect(note.summary).toContain("private drafts until reviewed publication");
    expect(note.summary).toContain("Later draft edits stay private");
    expect(note.summary).toContain("withdrawal removes published profile details");
    expect(note.summary).toContain("keeping the draft and existing videos");
    expect(note.summary).toContain("Copy Link omits editor parameters");
    expect(note.summary).toContain("Synthetic staging checks");
    expect(note.summary).toContain("On October 12, an ordinary Free account");
    expect(note.summary).toContain("synthetic draft save/reload, reviewed publication");
    expect(note.summary).toContain("copied-link viewing, public-read verification");
    expect(note.summary).toContain("withdrawal and blank-draft restoration");
    expect(note.summary).toContain(
      "evidence for the existing release, not a new feature"
    );
    expect(note.summary).toContain("Ordinary paid-Pro accounts");
    expect(note.summary).toContain("accounts confirmed to have no prior videos");
    expect(note.summary).toContain("native devices");
    expect(note.summary).not.toContain("Ordinary Free/Pro hosted checks");
    expect(note.summary).toContain("external social composers remain unverified");
    expect(note.summary).not.toMatch(/qa\.invalid|acceptance-a|acceptance-c|556705449/);
  });

  it("is public without requiring an entitlement and has public metadata", () => {
    expect(getRoutePolicy("/updates")).toBeNull();
    expect(metadataForPathname("/updates")).toMatchObject({
      title: "Updates | GrowPathAI",
      index: true
    });
  });

  it("records the website Timeline date release while retaining unfinished journal work", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(entry => entry.id === "timeline-calendar-date-exports")!;
    expect(note.dateLabel).toBe("Released");
    expect(note.date).toBe("December 12, 2026");
    expect(note.summary).toContain("HTML downloads on the website");
    expect(note.summary).toContain("A date saved as September 1 stays September 1");
    expect(PUBLIC_UPDATE_SECTIONS[1].entries.some(entry => entry.id === note.id)).toBe(false);
    const group = PUBLIC_UPDATE_GROUPS.find(item => item.id === "journals")!;
    expect(group.status).toBe("partial");
    expect(group.live).toContain("Website timeline HTML exports preserve saved calendar dates");
    expect(group.next).not.toContain("Calendar-date export corrections");
    expect(group.next).not.toContain("testing partial harvests");
    expect(group.live).toContain("record a partial harvest");
    expect(group.next).toContain("testing offline drafts");
    expect(group.next).not.toContain("queued text sending");
    expect(group.live).toContain("discard that text draft");
    expect(group.next).toContain("Other reported date mismatches");
    expect(group.next).toContain("We’ll verify PDF and CSV sharing in the Android and iPhone releases.");
    expect(latestGroupRelease(group, new Date(2026, 11, 12, 12))).toBe("December 12, 2026");
    expect(recentPublicReleases(new Date(2026, 11, 12, 12)).map(entry => entry.id)).toEqual([
      "product-label-clearing", "timeline-calendar-date-exports", "tissue-culture-owned-genetics"
    ]);
  });

  it("maps current TODO work to unreleased status without reopening verified releases", () => {
    const expected = [
  [
    "facility-records-manual-exports",
    "app-review"
  ]
];
    const testing = PUBLIC_UPDATE_SECTIONS.find(section => section.id === "testing")!;
    const released = PUBLIC_UPDATE_SECTIONS[0].entries;
    for (const [id, groupId] of expected) {
      const note = testing.entries.find(entry => entry.id === id)!;
      expect(note.date).toBe("January 2, 2027");
      expect(note.dateLabel).toBe("In testing");
      expect(note.summary).toContain("Maryland licensees still need to confirm room names");
      expect(note.summary).not.toMatch(/staging|QA|Pro access|Metrc|compliance|Stripe|operator|retention|commit|Cloudflare/i);
      expect(released.some(entry => entry.id === id)).toBe(false);
      expect(PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(id)).map(group => group.id)).toEqual([groupId]);
    }
    const shopping = PUBLIC_UPDATE_GROUPS.find(group => group.id === "shopping")!;
    const productLabel = released.find(entry => entry.id === "product-label-clearing")!;
    expect(productLabel.dateLabel).toBe("Released");
    expect(productLabel.date).toBe("December 12, 2026");
    expect(productLabel.summary).toContain("website’s Commercial product editor");
    expect(productLabel.summary).toContain("cleared label details stay blank after you save and reopen");
    expect(productLabel.summary).toContain("title, price and SKU stay as saved");
    expect(testing.entries.some(entry => entry.id === productLabel.id)).toBe(false);
    expect(PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(productLabel.id)).map(group => group.id)).toEqual(["shopping"]);
    expect(shopping.status).toBe("partial");
    expect(shopping.live).toContain("cleared product-label details stay blank");
    expect(shopping.next).not.toContain("Release the reviewed product-label clearing");
    expect(shopping.next).toContain("remaining seller and shopper journeys on mobile");
    expect(shopping.live).toContain("check the saved order status");
    expect(latestGroupRelease(shopping, new Date(2026, 11, 12, 12))).toBe("December 12, 2026");
    expect(testing.entries.some(entry => entry.id === "nutrient-mix-kitchen-measures")).toBe(false);
    expect(testing.entries.find(entry => entry.id === "facility-records-manual-exports")?.summary).toContain("do not provide direct external-system submission");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")?.status).toBe("partial");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "courses")?.live).toContain("stay cleared after saving and reopening");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "future-lives")?.status).toBe("progress");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "future-lives")?.next).toContain("microphone-only and camera-on");
    expect(recentPublicReleases(new Date(2026, 11, 6, 12)).map(entry => entry.id)).toEqual(["nutrient-mix-kitchen-measures", "commercial-lesson-video-removal", "genetics-catalogs-cross-planning"]);
  });

  it("records the signed-in website checkout return in Done Billing history", () => {
    const today = new Date(2026, 11, 16, 12);
    const recent = recentPublicReleases(today);
    expect(recent.map((entry) => entry.id)).toEqual([
      "website-personal-assistant-multiline",
      "website-checkout-return-billing",
      "website-order-status-recovery"
    ]);
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "website-checkout-return-billing"
    )!;
    expect(note).toEqual({
      id: "website-checkout-return-billing",
      title: "Check your plan after checkout",
      date: "December 16, 2026",
      dateLabel: "Released",
      summary:
        "When you return from Stripe to Offers on the website while signed in, choose “Check my plan in Billing” to see your current plan before trying checkout again."
    });
    const billing = PUBLIC_UPDATE_GROUPS.find((group) => group.id === "billing")!;
    const done = updateGroupSections(billing).find((section) => section.id === "live")!;
    expect(done.title).toBe("Done");
    expect(done.entries.filter((entry) => entry.id === note.id)).toEqual([note]);
    expect(latestGroupRelease(billing, today)).toBe(note.date);
    expect(latestGroupRelease(billing, new Date(2026, 11, 15, 12))).toBe(
      "November 14, 2026"
    );
  });

  it("keeps the Maryland pilot separate from direct filing and preserves the prior website releases", () => {
    const recent = recentPublicReleases(new Date(2026, 11, 20, 12));
    expect(recent.map(entry => entry.id)).toEqual([
      "website-maryland-csv-pilot",
      "website-schedule-refresh-workspace",
      "website-schedule-calendar"
    ]);
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(entry => entry.id === recent[0].id)).toBe(false);
    expect(recent[0].summary).toContain("primary Facility");
    expect(recent[0].summary).toContain("plant location, plant growth phase, immature batch growth phase, manicuring or harvest");
    expect(recent[0].summary).toContain("leave license numbers and plant records out of feedback");
    expect(recent[0].summary).not.toMatch(/retract accepted|confirmed by Metrc/i);
    expect(recent[0].summary).toContain("Correct rejected rows");
    expect(recent[0].summary).toContain("match the part number and count data rows from 1 after each header");
    expect(recent[0].summary).toContain("Edit only selected rows");
    expect(recent[0].summary).toContain("External reporting options and choose a task");
    expect(recent[0].summary).toContain("upload it yourself");
    expect(recent[0].summary).toContain("does not send records to Metrc");
    expect(recent[0].summary).toContain("licensee sandbox");
    expect(recent[0].summary).toContain("In testing on the website, choose Check a Plants Location CSV to find missing fields, duplicate labels and invalid dates. Your file stays in your browser. Passing this check does not mean Metrc has accepted your file.");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries[16].id).toBe("website-personal-grows-sign-in");
  });

  it("describes Schedule refresh on the website and keeps prior releases", () => {
    const recent = recentPublicReleases(new Date(2026, 11, 20, 12));
    const ids = ["website-maryland-csv-pilot", "website-schedule-refresh-workspace", "website-schedule-calendar"];
    expect(recent.map(entry => entry.id)).toEqual(ids);
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(entry => entry.id === ids[1])).toBe(false);
    expect(recent[1].title).toBe("Schedule waits for a refresh to finish");
    expect(recent[1].summary).toContain("On the website, Refresh waits until Schedule finishes loading");
    expect(recent[1].summary).toContain("earlier response from replacing newer tasks");
    expect(recent[1].summary).toContain("Refresh becomes available again when loading finishes");
    expect(recent[1].summary).not.toMatch(/changes access|grants access|restores your session/i);
    expect(PUBLIC_UPDATE_SECTIONS[0].entries[17].id).toBe("website-personal-plant-activities");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries[18].id).toBe("website-dew-point-history");
    expect(PUBLIC_UPDATE_SECTIONS[0].entries[17].date).toBe("December 20, 2026");
  });

  it("dates Schedule calendar corrections as website changes", () => {
    const dated = PUBLIC_UPDATE_SECTIONS[0].entries;
    const note = dated[15];
    expect(note.id).toBe("website-schedule-calendar");
    expect(note.summary).toContain("On the website");
    expect(note.summary).toContain("last day of February");
    expect(note.summary).toContain("your device’s date");
    expect(note.summary).toContain("start date printed on each card");
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(item => item.id === note.id)).toBe(false);
  });

  it("documents the Personal Grows sign-in link on its website release date", () => {
    const dated = PUBLIC_UPDATE_SECTIONS[0].entries;
    expect(dated[16].id).toBe("website-personal-grows-sign-in");
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(entry => entry.id === dated[16].id)).toBe(false);
    expect(dated[16].summary).toContain("Personal Grows on the website");
    expect(dated[16].summary).toContain("Sign in again");
    expect(dated[16].summary).toContain("Try again");
  });

  it("dates Personal grow activities as website Journal changes only", () => {
    const dated = PUBLIC_UPDATE_SECTIONS[0].entries;
    expect(dated[17].id).toBe("website-personal-plant-activities");
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(entry => entry.id === dated[17].id)).toBe(false);
    const dew = PUBLIC_UPDATE_SECTIONS[0].entries[18];
    expect(dew.id).toBe("website-dew-point-history");
    const journals = PUBLIC_UPDATE_GROUPS.find(g => g.id === "journals")!;
    const onlyDew = { ...journals, entryIds: [dew.id] };
    expect(latestGroupRelease(onlyDew, new Date(2026, 11, 20, 12))).toBe(dew.date);
    expect(latestGroupRelease(onlyDew, new Date(2026, 11, 19, 12))).toBeNull();
    expect(dew.summary).toContain("remaining readings");
    expect(dew.summary).toContain("temperature and humidity");
    expect(recentPublicReleases(new Date(2026, 11, 19, 12)).some(entry => entry.id === dew.id)).toBe(false);
    expect(dated[17].summary).toContain("Record a grow activity");
    expect(dated[17].summary).toContain("plant and inventory records stay unchanged");
  });

  it("shows the website grow draft in Done only after release and keeps Assistant partial", () => {
    const today = new Date(2026, 11, 17, 12);
    const prior = new Date(2026, 11, 16, 12);
    const [note, earlier] = recentPublicReleases(today);
    expect(note).toEqual({
      id: "website-grow-records-assistant-draft",
      title: "Review a grow before asking the Assistant",
      date: "December 17, 2026",
      dateLabel: "Released",
      summary:
        "On the website, open Grow records to add a Journal entry, review tasks or the timeline, or export a report. Choose Draft an AI grow check to open a question with that grow selected. You can edit it before choosing Send."
    });
    expect(earlier.id).toBe("website-personal-assistant-multiline");
    expect(recentPublicReleases(prior).some(entry => entry.id === note.id)).toBe(false);
    const assistant = PUBLIC_UPDATE_GROUPS.find(group => group.id === "assistant")!;
    expect(assistant.status).toBe("partial");
    expect(PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(note.id))).toEqual([assistant]);
    const done = updateGroupSections(assistant).find(section => section.id === "live")!;
    expect(done.title).toBe("Done");
    expect(done.entries.slice(0, 4)).toEqual([
      expect.objectContaining({ id: "assistant-plant-harvest-lab-progress" }),
      expect.objectContaining({ id: "website-assistant-grow-journal-fallback" }), note, earlier
    ]);
    expect(latestGroupRelease(assistant, today)).toBe(note.date);
  });

  it("records the website Personal Assistant composer in Done history", () => {
    const today = new Date(2026, 11, 16, 12);
    const prior = new Date(today);
    prior.setDate(prior.getDate() - 1);
    const [note] = recentPublicReleases(today);
    expect(note).toEqual({
      id: "website-personal-assistant-multiline",
      title: "Keep report rows when pasting into Personal Assistant",
      date: "December 16, 2026",
      dateLabel: "Released",
      summary:
        "In the Personal Assistant on the website, paste a report with its rows intact. Press Enter for a new line, then choose Send when you’re ready."
    });
    expect(recentPublicReleases(prior).some((entry) => entry.id === note.id)).toBe(false);
    const assistant = PUBLIC_UPDATE_GROUPS.find((group) => group.id === "assistant")!;
    expect(assistant.status).toBe("partial");
    const done = updateGroupSections(assistant).find((section) => section.id === "live")!;
    expect(done.title).toBe("Done");
    expect(done.entries.filter((entry) => entry.id === note.id)).toEqual([note]);
    expect(latestGroupRelease(assistant, today)).toBe(note.date);
    expect(PUBLIC_UPDATE_GROUPS.filter((group) => group.entryIds.includes(note.id))).toEqual([assistant]);
  });

  it("groups the scoped website releases while retaining unfinished work", () => {
    const recent = PUBLIC_UPDATE_SECTIONS.find(section => section.id === "live")!.entries;
    const testing = PUBLIC_UPDATE_SECTIONS.find(section => section.id === "testing")!.entries;
    for (const [id, groupId, status, date] of [
      ["website-personal-grows-sign-in", "app-review", "progress", "December 20, 2026"],
      ["website-personal-plant-activities", "journals", "partial", "December 20, 2026"],
      ["website-dew-point-history", "journals", "partial", "December 20, 2026"],
      ["website-schedule-calendar", "journals", "partial", "December 20, 2026"],
      ["website-maryland-csv-pilot", "app-review", "progress", "December 20, 2026"],
      ["website-schedule-refresh-workspace", "app-review", "progress", "December 20, 2026"],
      ["website-workspace-choice", "app-review", "progress", "December 20, 2026"],
      ["website-terms-company-information", "public-website", "partial", "December 16, 2026"],
      ["website-order-status-recovery", "shopping", "partial", "December 16, 2026"],
      ["website-timeline-phone-downloads", "journals", "partial", "December 16, 2026"],
      ["course-media-replacement-detachment", "courses", "partial", "December 15, 2026"],
      ["website-discovery-community-links", "app-review", "progress", "December 15, 2026"],
      ["website-navigation-and-draft-controls", "app-review", "progress", "December 15, 2026"],
      ["commercial-marketing-product-lines", "shopping", "partial", "December 15, 2026"],
      ["facility-external-plant-labels", "app-review", "progress", "December 15, 2026"],
      ["public-feedback-retry", "feedback", "complete", "December 15, 2026"],
      ["public-founder-company-information", "public-website", "partial", "December 15, 2026"],
      ["journal-newer-device-draft-preservation", "journals", "partial", "December 15, 2026"],
      ["soil-mix-calculation-follow-up", "app-review", "progress", "December 15, 2026"]
    ]) {
      const group = PUBLIC_UPDATE_GROUPS.find(item => item.id === groupId)!;
      const note = updateGroupSections(group)[0].entries.find(entry => entry.id === id);
      expect(note).toEqual(expect.objectContaining({ id, date, dateLabel: "Released" }));
      expect(group.status).toBe(status);
      expect(recent.filter(entry => entry.id === id)).toHaveLength(1);
      expect(testing.some(entry => entry.id === id)).toBe(false);
    }
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "app-review")?.next).toContain("Facility records and manual file exports");
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "courses")?.next).toContain("general public document availability and remaining mobile and sharing flows");
    const workspace = recent.find(entry => entry.id === "website-workspace-choice")!;
    expect(workspace.summary).toContain("Personal, Commercial and Facility when available");
    expect(workspace.summary).toContain("If Personal is your only available workspace, it opens directly");
    expect(workspace.summary).not.toMatch(/grants access|restores your session/i);
    const terms = recent.find(entry => entry.id === "website-terms-company-information")!;
    expect(terms.summary).toContain("Triple Bag Genetics, LLC as the GrowPathAI operator");
    expect(terms.summary).toContain("December 16, 2026 as the revision date");
    expect(terms.summary).not.toMatch(/transfer|effective date|account deletion/i);
    const order = recent.find(entry => entry.id === "website-order-status-recovery")!;
    expect(order.summary).toContain("Status unconfirmed");
    expect(order.summary).toContain("Check order status");
    const timeline = recent.find(entry => entry.id === "website-timeline-phone-downloads")!;
    expect(timeline.summary).toContain("Timeline HTML downloads from the website");
    expect(timeline.summary).toContain("long labels wrap and photos fit inside their cards");
    const navigation = recent.find(entry => entry.id === "website-discovery-community-links")!;
    expect(navigation.title).toBe("Open Nature from Home and Feed from Brand Forum");
    expect(navigation.summary).toContain("Personal Home globe to open Nature");
    expect(navigation.summary).toContain("Open Feed takes you to Feed / Campaigns");
    expect(navigation.summary).toContain("without creating a campaign");
    const controls = recent.find(entry => entry.id === "website-navigation-and-draft-controls")!;
    expect(controls.summary).toContain("scroll past Add Plant");
    expect(controls.summary).toContain("selected grow for assistive technology");
    expect(controls.summary).toContain("focused tab stays in view");
    expect(controls.summary).toContain("discard the selected text draft from this device");
    const seller = recent.find(entry => entry.id === "commercial-marketing-product-lines")!;
    expect(seller.title).toBe("Choose product lines by name in Marketing Planner");
    expect(seller.summary).toContain("including lines beyond the first four");
    expect(seller.summary).toContain("Saving a plan does not publish a Feed campaign");
    expect(seller.summary).toContain("add products to a draft collection");
    const shopping = PUBLIC_UPDATE_GROUPS.find(group => group.id === "shopping")!;
    expect(latestGroupRelease(shopping, new Date(2026, 11, 15, 12))).toBe(seller.date);
    const releaseDay = new Date(2026, 11, 16, 12);
    expect(latestGroupRelease(shopping, releaseDay)).toBe(order.date);
    expect(updateGroupSections(shopping)[0].entries.slice(0, 3)).toEqual([PUBLIC_UPDATE_SECTIONS[0].entries[11], order, seller]);
    const journals = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    expect(latestGroupRelease(journals, releaseDay)).toBe(timeline.date);
    const activity = recent.find(entry => entry.id === "website-personal-plant-activities")!;
    const dew = recent.find(entry => entry.id === "website-dew-point-history")!;
    const schedule = recent.find(entry => entry.id === "website-schedule-calendar")!;
    expect(updateGroupSections(journals)[0].entries.slice(0, 9)).toEqual([
      PUBLIC_UPDATE_SECTIONS[0].entries[3],
      PUBLIC_UPDATE_SECTIONS[0].entries[4],
      PUBLIC_UPDATE_SECTIONS[0].entries[5],
      PUBLIC_UPDATE_SECTIONS[0].entries[7],
      PUBLIC_UPDATE_SECTIONS[0].entries[12],
      schedule, activity, dew, timeline
    ]);
    expect(latestGroupRelease(journals, new Date(2026, 11, 20, 12))).toBe(activity.date);
    expect(testing.find(entry => entry.id === "facility-records-manual-exports")?.summary).toContain("manual CSV downloads");
    expect(testing.find(entry => entry.id === "offline-journal-drafts")?.summary).toContain("These phone features are not released");
  });

  it("includes the remaining public work without presenting it as released", () => {
    expect(PUBLIC_UPDATE_SECTIONS[2].entries.map((entry) => entry.id)).toEqual([
      "store-discovery-review"
    ]);
    expect(PUBLIC_UPDATE_SECTIONS[1].entries.map((entry) => entry.id)).toEqual([
      "facility-records-manual-exports",
      "offline-journal-drafts",
      "account-deletion-follow-up",
      "course-gifting",
      "recovery-release",
      "timeline-improvements",
      "final-web-acceptance"
    ]);
    expect(PUBLIC_UPDATE_SECTIONS[0].entries.map((entry) => entry.id)).toEqual([
      "assistant-plant-harvest-lab-progress",
      "website-personal-task-reminders",
      "website-facility-course-inbox-access",
      "website-personal-timeline-pdf-download",
      "website-journal-text-queue",
      "website-personal-plant-lifecycle",
      "website-facility-waste-records",
      "website-personal-local-task-dates",
      "website-course-access-refresh",
      "website-assistant-grow-journal-fallback",
      "website-facility-plant-move-review",
      "shared-product-link-matching",
      "personal-journal-history-linked-names",
      "website-maryland-csv-pilot",
      "website-schedule-refresh-workspace",
      "website-schedule-calendar",
      "website-personal-grows-sign-in",
      "website-personal-plant-activities",
      "website-dew-point-history",
      "website-workspace-choice",
      "website-grow-records-assistant-draft",
      "website-personal-assistant-multiline",
      "website-checkout-return-billing",
      "website-order-status-recovery",
      "website-timeline-phone-downloads",
      "website-terms-company-information",
      "course-media-replacement-detachment",
      "facility-external-plant-labels",
      "public-feedback-retry",
      "public-founder-company-information",
      "journal-newer-device-draft-preservation",
      "soil-mix-calculation-follow-up",
      "website-navigation-and-draft-controls",
      "commercial-marketing-product-lines",
      "website-discovery-community-links",
      "product-label-clearing",
      "timeline-calendar-date-exports",
      "tissue-culture-owned-genetics",
      "nutrient-mix-kitchen-measures",
      "commercial-lesson-video-removal",
      "genetics-catalogs-cross-planning",
      "assistant-feeding-schedule-review",
      "assistant-soil-water-lab-reports",
      "private-course-draft-files",
      "private-field-study-and-saved-run-locations",
      "admin-passkey-protection",
      "website-grower-start-and-facility-hardware",
      "mobile-grow-tools-and-run-comparison",
      "mobile-plan-review-and-grow-setup",
      "mobile-grow-plans-and-automation",
      "mobile-grow-recovery-and-forum-reporting",
      "personal-home-grow-journal-shortcuts",
      "assistant-photo-privacy",
      "pink-magic-family-tree",
      "personal-home-grow-setup-recovery",
      "website-plan-signup",
      "assistant-photo-recovery",
      "plant-id-candidates-references",
      "creator-sharing-preview-repairs",
      "course-documents-delivery-check",
      "course-selling-rights-setup",
      "gardening-facility-information",
      "production-runtime-maintenance",
      "inventory-archive-export-safety",
      "business-receipt-upload-readiness",
      "public-guided-story-walkthroughs",
      "public-product-screenshots",
      "public-journal-demo",
      "private-feedback-collection",
      "public-website-audit",
      "course-media-playback-recovery",
      "course-lesson-authoring-guards",
      "course-analytics-readiness",
      "commercial-course-list-readiness",
      "course-builder-source-return",
      "commercial-brand-profile-readiness",
      "commercial-setup-readiness",
      "commercial-trials-readiness",
      "commercial-evidence-readiness",
      "commercial-diagnosis-return",
      "commercial-tasks-readiness",
      "commercial-product-editor-readiness",
      "commercial-products-readiness",
      "commercial-analytics-snapshot",
      "hosted-studio-readiness",
      "marketing-planner-readiness",
      "campaign-feed-readiness",
      "seller-summary-readiness",
      "seller-offers-readiness",
      "commercial-dashboard-readiness",
      "storefront-dashboard-publication",
      "hosted-private-preview-replay",
      "purchased-library-readiness",
      "grow-list-readiness",
      "timeline-export-return",
      "general-crop-calendar-access",
      "live-gift-follow-up",
      "product-checkout-request-safety",
      "course-loading-readiness",
      "free-course-signup-return",
      "product-description-display",
      "discover-product-destinations",
      "product-interest-signin-return",
      "free-product-signup-return",
      "course-discovery-signin",
      "product-buy-signin-return",
      "product-line-safety",
      "store-directory-recovery",
      "shopping-browse-paths",
      "journal-large-photo-upload",
      "account-admin-controls",
      "admin-case-management",
      "timeline-mobile-heading",
      "grow-journal-completion",
      "timeline-photos-sharing",
      "profile-age-confirmation",
      "subscription-checkout",
      "facility-billing",
      "commerce-checkout",
      "commerce-refunds-sellers",
      "facility-dashboard-readiness",
      "video-library-readiness",
      "forum-share-readiness",
      "live-directory-readiness"
    ]);
  });

  it("bounds seller Analytics changes to read readiness without promising payouts", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "seller-summary-readiness"
    );
    expect(entry?.summary).toContain("waits for a successful load");
    expect(entry?.summary).toContain("refresh failures keep labeled previous results");
    expect(entry?.summary).toContain("not a payment-date ledger or payout statement");
    expect(entry?.summary).toContain(
      "checkout rules and the existing layout stay unchanged"
    );
    expect(entry?.summary).not.toMatch(/all commerce.*complete|payouts verified/i);
  });

  it("records private-host and signed-out replay proof without claiming the whole app complete", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "hosted-private-preview-replay"
    );
    expect(entry?.summary).toContain("Drafts remain private");
    expect(entry?.summary).toContain("replay played through to the end");
    expect(entry?.summary).toContain("played in a signed-out private browser");
    expect(entry?.summary).toContain("chat still required sign-in");
    expect(entry?.summary).toContain("the broader app review continues");
    expect(entry?.summary).not.toMatch(/all Live.*complete|public broadcast verified/i);
  });

  it("limits the purchased-library note to loading and deliberate read-only recovery", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "purchased-library-readiness"
    );
    expect(entry?.summary).toContain("confirmed-empty results stay separate");
    expect(entry?.summary).toContain("Retrying does not buy or download anything");
    expect(entry?.summary).toContain(
      "Existing purchases, payment rules, authorized downloads"
    );
  });

  it("separates unavailable grow data from real account limits and earlier New Grow work", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "grow-list-readiness"
    );
    expect(entry?.summary).toContain("successfully loaded records");
    expect(entry?.summary).toContain("Existing grow limits, permissions");
    const photoEntry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "journal-large-photo-upload"
    );
    expect(photoEntry?.summary).toContain("New Grow screen");
    expect(photoEntry?.summary).toContain("separate grow-list display correction");
  });

  it("groups verified Personal web PDF and HTML without closing other export scopes", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "timeline-export-return"
    );
    expect(entry?.summary).toContain("Personal grow");
    expect(entry?.summary).toContain("export is locked by your plan");
    expect(entry?.summary).toContain(
      "published shares, and the existing layout stay unchanged"
    );
    expect(entry?.summary).not.toMatch(/unlocks|all exports.*verified/i);
    expect(entry?.date).toBe("October 9, 2026");
    expect(entry?.summary).toContain("photos inside the HTML file");
    expect(entry?.summary).toContain("download a real PDF");
    expect(entry?.summary).toContain("Journal photos appear once");
    expect(entry?.summary).toContain("save no partial PDF");
    expect(entry?.summary).toContain("8 MiB");
    expect(entry?.summary).toContain("not a complete backup or compliance certificate");
    expect(entry?.summary).toContain(
      "Native PDF and separate Commercial export checks remain open"
    );
    expect(entry?.summary).toContain("native visual-timeline sharing remains text-only");
    expect(entry?.summary).not.toMatch(/yahoo|qa\.invalid|6a96ca5a|Triple Bag/i);
    const group = PUBLIC_UPDATE_GROUPS.find((item) => item.id === "journals");
    expect(group?.entryIds.filter((id) => id === "timeline-export-return")).toHaveLength(
      1
    );
    expect(group?.live).toContain("Personal web PDFs with saved photos");
    expect(group?.next).toContain("We’ll verify PDF and CSV sharing in the Android and iPhone releases.");
  });

  it("describes only the crop-calendar access correction", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "general-crop-calendar-access"
    );
    expect(entry?.summary).toContain("The selected grow stays attached");
    expect(entry?.summary).toContain("opening the planner does not generate tasks");
    expect(entry?.summary).not.toMatch(/all growers.*verified|all.*complete/i);
  });

  it("labels Live gift verification as a bounded Sandbox check, not a payment rollout", () => {
    expect(PUBLIC_UPDATE_SECTIONS[0].title).toBe("Recent updates");
    expect(PUBLIC_UPDATE_SECTIONS[0].description).toBe(
      "Released changes and completed checks. Each note states its scope."
    );
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "live-gift-follow-up"
    );
    expect(entry?.dateLabel).toBe("Sandbox check completed");
    expect(entry?.summary).toMatch(/one announcement visible to host and viewer/);
    expect(entry?.summary).toMatch(
      /retained after reload without exposing recipient details/
    );
    expect(entry?.summary).toMatch(/No real money moved/);
    expect(entry?.summary).toMatch(/existing payment and claim behavior is unchanged/);
    expect(entry?.summary).toMatch(
      /Broadcast-provider and outside-picker checks remain separate/
    );
    expect(entry?.summary).toMatch(/course gifting remains planned/);
    expect(entry?.summary).not.toMatch(
      /new payment rollout|all Live.*complete|production payment verified/i
    );
  });

  it("bounds checkout safety to client request handling without availability promises", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "product-checkout-request-safety"
    );
    expect(entry?.summary).toMatch(/overlapping checkout requests on the same page/);
    expect(entry?.summary).toMatch(/cannot open checkout or replace current feedback/);
    expect(entry?.summary).toMatch(/deliberate retry after the request finishes/);
    expect(entry?.summary).toMatch(
      /does not cancel an existing checkout or claim stock is available/
    );
    expect(entry?.summary).not.toMatch(
      /duplicate charges|guarantee|all shopping.*complete/i
    );
  });

  it("identifies the next task without claiming unfinished security work is live", () => {
    const underway = PUBLIC_UPDATE_SECTIONS[1].entries;
    const courseGifting = underway.find((entry) => entry.id === "course-gifting");
    expect(courseGifting?.summary).toContain("disabled production controls");
    expect(courseGifting?.summary).toContain("not available to customers yet");
    const recovery = underway.find((entry) => entry.id === "recovery-release");
    expect(recovery?.summary).toContain("passed automated checks and staging verification");
    expect(recovery?.summary).toContain("remain unfinished");
    const adminCheck = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (entry) => entry.id === "admin-passkey-protection"
    );
    expect(adminCheck?.dateLabel).toBe("Status confirmed");
    expect(adminCheck?.summary).toContain("limited to account identity");
    expect(
      underway.find((entry) => entry.id === "final-web-acceptance")?.summary
    ).toMatch(/Those checks are complete.*Android and iPhone before store submission/);
    const ids = PUBLIC_UPDATE_SECTIONS.flatMap((section) =>
      section.entries.map((entry) => entry.id)
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps unverified date and sharing follow-ups separate from live fixes", () => {
    const released = PUBLIC_UPDATE_SECTIONS[0].entries;
    const live = released.map(({ title, summary }) => `${title} ${summary}`).join("\n");
    expect(released.some((entry) => entry.id === "timeline-improvements")).toBe(false);
    const inReview = PUBLIC_UPDATE_SECTIONS[1].entries.find(
      (entry) => entry.id === "timeline-improvements"
    );
    expect(live).toMatch(/Facebook preview was verified live/);
    expect(live).toMatch(/published snapshot/);
    expect(live).not.toMatch(/calendar-date|all platforms|identity verified/i);
    expect(inReview?.dateLabel).toBe("Progress reviewed");
    expect(inReview?.date).toBe("January 1, 2027");
    expect(inReview?.summary).toContain(
      "On the website, the start date for a new Facility grow defaults to today in your time zone."
    );
    expect(inReview?.summary).toContain(
      "Personal Environment Review uses your local date for the Journal entry and the next day for the all-day task."
    );
    expect(inReview?.summary).toContain("In Android and iPhone simulator tests, a receiving app opened both PDF and CSV files after a five-second wait. The dates and file contents matched.");
    expect(inReview?.summary).toContain("removed its temporary copy about a minute after restart");
    expect(inReview?.summary).toContain("We still need to verify sharing in both mobile releases.");
    expect(inReview?.summary).toContain("other reported date mismatches");
  });

  it("bounds interest sign-in claims to the two released public product surfaces", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "product-interest-signin-return"
    );
    expect(entry?.summary).toMatch(/storefront cards and product details/);
    expect(entry?.summary).toMatch(
      /never records an answer or makes a purchase automatically/
    );
    expect(entry?.summary).toMatch(
      /Discover's product links are listed in their own release note/
    );
  });

  it("limits description changes to duplicate display without changing saved information", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "product-description-display"
    );
    expect(entry?.summary).toMatch(
      /identical description and short-description text only once/
    );
    expect(entry?.summary).toMatch(
      /Different text remains visible in its original order/
    );
    expect(entry?.summary).toMatch(
      /Saved product information, sharing, purchase-interest controls and checkout stay unchanged/
    );
  });

  it("bounds course loading claims without promising broader access", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "course-loading-readiness"
    );
    expect(entry?.summary).toMatch(/wait for sign-in and access checks/);
    expect(entry?.summary).toMatch(
      /Failed access checks show a separate recovery message/
    );
    expect(entry?.summary).toMatch(
      /permissions, enrollment and payment rules stay unchanged/
    );
  });

  it("bounds Discover navigation claims without changing trials or transactions", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "discover-product-destinations"
    );
    expect(entry?.summary).toMatch(/same saved product address/);
    expect(entry?.summary).toMatch(/catalog or plain sign-in/);
    expect(entry?.summary).toMatch(
      /Trial links and the existing browsing layout stay unchanged/
    );
    expect(entry?.summary).toMatch(/never submits interest or starts a purchase/);
  });

  it("groups cross-browser product signup with bounded Free evidence and no transactions", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "free-product-signup-return"
    );
    expect(entry?.date).toBe("October 12, 2026");
    expect(entry?.summary).toContain("matching-account sign-in");
    expect(entry?.summary).toContain("same or another browser for up to one hour");
    expect(entry?.summary).toContain("October 9 recovery fix is retained");
    expect(entry?.summary).toContain("previous link's result and account hint");
    expect(entry?.summary).toMatch(/never purchases or records interest automatically/);
    expect(entry?.summary).toContain(
      "Synthetic staging checks verified a Free product return"
    );
    expect(entry?.summary).toContain("reload and no repeat return after use");
    expect(entry?.summary).toContain(
      "Physical-phone and native-app checks remain separate"
    );
    expect(entry?.summary).toContain("unpaid Pro-choice return");
    expect(entry?.summary).not.toContain(
      "Other browsers and paid-plan signup remain separate"
    );
    const group = PUBLIC_UPDATE_GROUPS.find((item) => item.id === "shopping");
    expect(group?.status).toBe("partial");
    expect(group?.live).toContain("retains the product across browsers");
    expect(group?.entryIds.filter((id) => id === entry?.id)).toHaveLength(1);
    expect(entry?.summary).not.toMatch(/qa\.invalid|acceptance-c|6aa5967e|6aa2f5c5/);
    expect(
      PUBLIC_UPDATE_SECTIONS[0].entries.find(
        (item) => item.id === "product-buy-signin-return"
      )?.summary
    ).not.toMatch(/New-account verification remains a separate follow-up/);
  });

  it("limits course release wording to discovery and existing-account continuation", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "course-discovery-signin"
    );
    expect(entry?.summary).toMatch(/public previews/);
    expect(entry?.summary).toMatch(/without automatically enrolling or opening checkout/);
    expect(entry?.summary).toMatch(/course gifting remains separate work/);
    expect(entry?.summary).toMatch(
      /Free-account course signup is covered in its own release note/
    );
  });

  it("groups cross-browser course signup without promising paid access or full acceptance", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(
      (item) => item.id === "free-course-signup-return"
    );
    expect(entry?.date).toBe("October 12, 2026");
    expect(entry?.summary).toContain("matching-account sign-in");
    expect(entry?.summary).toContain("same or another browser for up to one hour");
    expect(entry?.summary).toContain("retains normal onboarding");
    expect(entry?.summary).toContain(
      "separate Return to course action alongside checkout"
    );
    expect(entry?.summary).toContain("selecting Pro does not activate paid access");
    expect(entry?.summary).toMatch(
      /never enrolls, purchases or unlocks paid lessons automatically/
    );
    expect(entry?.summary).toContain(
      "Synthetic staging checks verified an unpaid Pro-choice"
    );
    expect(entry?.summary).toContain(
      "retained return after reload and no repeat return after use"
    );
    expect(entry?.summary).toContain("Physical-phone and native-app checks");
    expect(entry?.summary).toContain(
      "active paid-Pro creator tools and course gifting remain separate"
    );
    expect(entry?.summary).not.toContain("Other browsers, paid-plan signup");
    const group = PUBLIC_UPDATE_GROUPS.find((item) => item.id === "courses");
    expect(group?.status).toBe("partial");
    expect(group?.live).toContain(
      "separate course return without activating paid access"
    );
    expect(group?.entryIds.filter((id) => id === entry?.id)).toHaveLength(1);
    expect(entry?.summary).not.toMatch(/qa\.invalid|acceptance-c|6aa5967e|6aa2f5c5/);
  });

  it.each(["day", "night"] as const)(
    "uses the existing %s palette and responsive width",
    (mode) => {
      const palette = getThemePalette(mode, mode === "night" ? "dark" : "light");
      const styles = createUpdatesStyles(palette);
      expect(styles.root.backgroundColor).toBe(palette.page);
      expect(styles.card.backgroundColor).toBe(palette.surface);
      expect(styles.title.color).toBe(palette.text);
      expect(styles.body.color).toBe(palette.textSoft);
      expect(styles.link.color).toBe(palette.link);
      expect(styles.content.width).toBe("100%");
      expect(styles.content.maxWidth).toBe(920);
      expect(styles.tabs.flexWrap).toBe("wrap");
      expect(styles.tab.minHeight).toBeGreaterThanOrEqual(44);
      expect(styles.selectedTabText.color).toBe(palette.accentText);
    }
  );

  it("contains no private account, provider, credential, or audit identifiers", () => {
    expect(JSON.stringify([PUBLIC_UPDATE_SECTIONS, PUBLIC_UPDATE_GROUPS])).not.toMatch(
      /@|qa\.invalid|cs_live_|cs_test_|acct_|cus_|whsec_|sk_live_|srv-|mongodb|vault|audit record|Erick|jcind|DPAPI|registryId|\b[a-f0-9]{24}\b/i
    );
  });
  it("records the verified website harvest and lab answers while keeping Assistant partial", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries[0];
    expect(note).toMatchObject({
      id: "assistant-plant-harvest-lab-progress",
      title: "Plant harvest answers and lab comparisons",
      date: "December 30, 2026",
      dateLabel: "Released"
    });
    expect(note.summary).toContain("On the website, choose a grow in Personal Assistant");
    expect(note.summary).toContain("recorded whole-harvest weight");
    expect(note.summary).toContain("paste a lab table");
    expect(note.summary).toContain("“less than” limits visible");
    expect(note.summary).toContain("skips the exact difference when units don’t match");
    expect(note.summary).not.toMatch(/phone|Android|iOS|photo|staging/i);
    const assistant = PUBLIC_UPDATE_GROUPS.find(group => group.id === "assistant")!;
    expect(assistant.status).toBe("partial");
    expect(assistant.entryIds.filter(id => id === note.id)).toHaveLength(1);
    expect(assistant.live).toContain("compare two samples in a pasted lab table");
    expect(updateGroupSections(assistant)[0].entries[0]).toBe(note);
    const day = new Date(note.date);
    expect(recentPublicReleases(day)[0]).toBe(note);
    expect(latestGroupRelease(assistant, day)).toBe(note.date);
    expect(PUBLIC_UPDATE_SECTIONS[1].entries.some(entry => entry.id === note.id)).toBe(false);
  });

  it("records linked names in Personal Journal History Links", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries[12];
    expect(note.id).toBe("personal-journal-history-linked-names");
    expect(note.date).toBe("December 22, 2026");
    expect(note.summary).toContain("name of the linked grow");
    expect(note.summary).toContain("Whole grow");
    expect(note.summary).not.toContain("plant names");
    const journals = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    expect(journals.status).toBe("partial");
    expect(journals.entryIds.filter(id => id === note.id)).toHaveLength(1);
  });

  it("shows the saved Journal day and local time in website Personal Timeline PDFs while phone sharing remains pending", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries[3];
    expect(note.id).toBe("website-personal-timeline-pdf-download");
    expect(note.title).toBe("See the saved Journal date in a Personal Timeline PDF");
    expect(note.dateLabel).toBe("Released");
    expect(note.date).toBe("December 26, 2026");
    expect(note.summary).toContain("On the website, your Personal Timeline PDF download waits for the complete file");
    expect(note.summary).toContain("with just a date");
    expect(note.summary).toContain("the day you chose alongside the local date and time");
    expect(note.summary).toContain("the previous day");
    expect(note.summary).not.toMatch(/phone|android|native|every date|all exports|checkout/i);
    const journals = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    expect(journals.status).toBe("partial");
    expect(journals.live).toContain("Personal Timeline downloads wait for the complete PDF");
    expect(journals.next).not.toContain("Journal dates in PDFs");
    const sections = updateGroupSections(journals);
    expect(sections[0].entries[0]).toBe(note);
    const working = sections.find(section => section.id === "working")!.entries;
    expect(working.some(entry => entry.id === note.id)).toBe(false);
    const pending = working.find(entry => entry.id === "timeline-improvements")!;
    expect(pending.summary).toContain("We still need to verify sharing in both mobile releases.");
    expect(pending.summary).not.toContain("how PDFs show a saved Journal date");
    const day = new Date(2026, 11, 26, 12);
    expect(recentPublicReleases(day)[0]).toBe(note);
    expect(latestGroupRelease(journals, day)).toBe(note.date);
    day.setDate(day.getDate() - 1);
    expect(recentPublicReleases(day)).not.toContain(note);
  });

  it("records the website Journal text queue while keeping Android and iPhone drafts pending", () => {
    const journals = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    const note = PUBLIC_UPDATE_SECTIONS[0].entries[4];
    expect(note.id).toBe("website-journal-text-queue");
    expect(note.date).toBe("December 26, 2026");
    expect(note.dateLabel).toBe("Released");
    expect(note.summary).toContain("Queue text entry");
    expect(note.summary).toContain("Save text draft on this device");
    expect(note.summary).toContain("As of December 31, the website waits until it verifies your account before showing or sending queued notes.");
    expect(journals.live).toContain("Queued notes stay hidden and unsent until the website verifies your account.");
    expect(note.summary).not.toMatch(/android|iphone|photo/i);
    expect(journals.status).toBe("partial");
    expect(journals.live).toContain("In Personal Journal on the website, you can queue a text entry to send when you reconnect or keep a draft in your browser.");
    expect(journals.next).toContain("testing offline drafts on Android and iPhone");
    const sections = updateGroupSections(journals);
    expect(sections[0].entries[1]).toBe(note);
    const pending = sections.find(section => section.id === "working")!.entries;
    expect(pending.find(entry => entry.id === "offline-journal-drafts")?.summary).toContain("These phone features are not released");
    expect(pending.some(entry => entry.id === note.id)).toBe(false);
  });

  it("describes website Personal space moves without redating the plant lifecycle release", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries.find(entry => entry.id === "website-personal-plant-lifecycle")!;
    expect(note.date).toBe("December 26, 2026");
    expect(note.dateLabel).toBe("Released");
    const [original, added] = note.summary.split(" Verified on ");
    expect(original).toContain("Ordinary Journal entries remain separate.");
    expect(added.startsWith("December 30, 2026. ")).toBe(true);
    expect(added).toContain("On the website, open Plants in a Personal grow and choose Spaces and batches.");
    expect(added).toContain("rooms, flowerbeds, tents and other spaces in that grow");
    expect(added).toContain("Moving one plant keeps it in the batch.");
    expect(added).toContain("Reuse the batch to move the remaining plants, then view each plant’s move history.");
    expect(added).not.toMatch(/Android|iPhone|mobile|phone|Metrc|cross-grow/i);
    const owners = PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(note.id));
    expect(owners.map(group => group.id)).toEqual(["journals"]);
    expect(owners[0].status).toBe("partial");
    expect(owners[0].live).toContain("a saved batch between spaces in one Personal grow without changing batch membership");
    expect(updateGroupSections(owners[0])[0].entries).toContain(note);
  });

  it("records Personal lifecycle and Facility waste releases separately", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries;
    const personal = notes.find(entry => entry.id === "website-personal-plant-lifecycle")!;
    const waste = notes.find(entry => entry.id === "website-facility-waste-records")!;
    expect(personal.summary).toContain("Choose View history");
    expect(personal.summary).toContain("Ordinary Journal entries remain separate.");
    expect(waste.summary).toContain("does not send a report to Metrc");
    expect(personal.date).toBe("December 26, 2026");
    expect(waste.date).toBe("December 26, 2026");
    expect(personal.dateLabel).toBe("Released");
    expect(waste.dateLabel).toBe("Released");
    expect(notes.slice(0, 12)).toEqual([
      expect.objectContaining({ id: "assistant-plant-harvest-lab-progress" }),
      expect.objectContaining({ id: "website-personal-task-reminders" }),
      expect.objectContaining({ id: "website-facility-course-inbox-access" }),
      expect.objectContaining({ id: "website-personal-timeline-pdf-download" }),
      expect.objectContaining({ id: "website-journal-text-queue" }),
      personal,
      waste,
      expect.objectContaining({ id: "website-personal-local-task-dates" }),
      expect.objectContaining({ id: "website-course-access-refresh" }),
      expect.objectContaining({ id: "website-assistant-grow-journal-fallback" }),
      expect.objectContaining({ id: "website-facility-plant-move-review" }),
      expect.objectContaining({ id: "shared-product-link-matching" })
    ]);
    expect(PUBLIC_UPDATE_GROUPS.filter(g => g.entryIds.includes(personal.id)).map(g => g.id)).toEqual(["journals"]);
    expect(PUBLIC_UPDATE_GROUPS.filter(g => g.entryIds.includes(waste.id)).map(g => g.id)).toEqual(["app-review"]);
    const pending = PUBLIC_UPDATE_SECTIONS.find(s => s.id === "testing")!.entries;
    expect(pending.find(e => e.id === "facility-records-manual-exports")?.summary).not.toContain("editable waste records");
    expect(pending.some(e => e.id === waste.id)).toBe(false);
    expect(PUBLIC_UPDATE_SECTIONS.find(section => section.id === "testing")!.entries.some(entry => entry.id === personal.id)).toBe(false);
  });

  it("records the four Facility plant CSV shortcuts without filing", () => {
    const note = PUBLIC_UPDATE_SECTIONS[0].entries[10];
    expect(note.id).toBe("website-facility-plant-move-review");
    expect(note.date).toBe("December 22, 2026");
    expect(note.summary).toContain("move, tagged plant growth phase, manicure or whole-plant harvest");
    expect(note.summary).toContain("does not change the plant or file a report");
    const facility = PUBLIC_UPDATE_GROUPS.find(group => group.id === "app-review")!;
    expect(facility.status).toBe("progress");
    expect(facility.entryIds.filter(id => id === note.id)).toHaveLength(1);
    const pending = PUBLIC_UPDATE_SECTIONS[1].entries.find(entry => entry.id === "facility-records-manual-exports")!;
    expect(pending.summary).not.toContain("checking shortcuts from Facility Plants");
    expect(pending.summary).toContain("record the date of a room move");
    expect(pending.summary).toContain("test the five pilot formats in their sandbox");
    expect(facility.live).toContain("correct just the rejected rows");
    expect(pending.summary).not.toContain("editable waste records");
    const released = updateGroupSections(facility)[0].entries;
    expect(released[2].id).toBe("website-facility-waste-records");
    expect(released[3]).toBe(note);
    expect(updateGroupSections(facility).find(section => section.id === "working")!.entries.some(entry => entry.id === "facility-records-manual-exports")).toBe(true);
  });

  it("records course access recovery without a second purchase", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(item => item.id === "website-course-access-refresh")!;
    expect(entry.title).toBe("Refresh course access before paying again");
    expect(entry.dateLabel).toBe("Released");
    expect(entry.date).toBe("December 26, 2026");
    expect(entry.summary).toContain("blocks another purchase");
    expect(entry.summary).toContain("Refresh Status");
    const owners = PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(entry.id));
    expect(owners.map(group => group.id)).toEqual(["courses"]);
    expect(owners[0].status).toBe("partial");
  });

  it("records selected grow Journal fallback without a second send", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries.find(item => item.id === "website-assistant-grow-journal-fallback")!;
    expect(entry.title).toBe("Keep Journal answers in the selected grow");
    expect(entry.dateLabel).toBe("Released");
    expect(entry.date).toBe("December 26, 2026");
    expect(entry.summary).toContain("latest entry loaded for the selected grow");
    expect(entry.summary).toContain("without sending it again");
    expect(entry.summary).toBe(
      "If the Personal Assistant cannot confirm a reply on the website, a Journal question can still show the latest entry loaded for the selected grow. The Assistant flags an uncertain task link and keeps your question without sending it again. Check AI usage before retrying. " +
        "As of December 27, the next task also comes from the selected grow. If task or Journal records are unavailable, the Assistant says so."
    );
    const owners = PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(entry.id));
    expect(owners.map(group => group.id)).toEqual(["assistant"]);
    expect(owners[0].status).toBe("partial");
  });

  it("keeps the website Notification Center correction limited to expired Facility course access", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries[2];
    expect(entry).toEqual({
      id: "website-facility-course-inbox-access",
      title: "Keep Personal notifications visible when Facility access expires",
      date: "December 27, 2026",
      dateLabel: "Released",
      summary: "On the website, when your access to a Facility workspace expires, Notification Center skips refreshing that workspace’s course events and keeps your Personal notifications visible."
    });
    expect(entry.summary).not.toMatch(/task|reminder|schedule|mobile|push|android|iphone/i);
    const owners = PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(entry.id));
    expect(owners.map(group => group.id)).toEqual(["app-review"]);
    expect(owners[0].status).toBe("progress");
    expect(updateGroupSections(owners[0])[0].entries[1]).toBe(entry);
    const day = new Date(2026, 11, 27, 12);
    expect(recentPublicReleases(day)[1]).toBe(entry);
    day.setDate(day.getDate() - 1);
    expect(recentPublicReleases(day)).not.toContain(entry);
  });

  it("records optional Personal inbox reminders and cancellation on the website only", () => {
    const entry = PUBLIC_UPDATE_SECTIONS[0].entries[1];
    expect(entry).toEqual({
      id: "website-personal-task-reminders",
      title: "Set an inbox reminder for a Personal task",
      date: "December 27, 2026",
      dateLabel: "Released",
      summary: "On the website, choose a local time for an optional reminder on a Personal task in an active grow. With task reminders enabled, it appears in Notification Center. To cancel a pending reminder, choose Edit reminder, then Cancel reminder."
    });
    expect(entry.summary).not.toMatch(/all tasks|every task|automatically|on time|device|mobile|push|android|iphone|email|course|facility|text message/i);
    const owners = PUBLIC_UPDATE_GROUPS.filter(group => group.entryIds.includes(entry.id));
    expect(owners.map(group => group.id)).toEqual(["app-review"]);
    expect(owners[0].status).toBe("progress");
    expect(updateGroupSections(owners[0])[0].entries[0]).toBe(entry);
    const day = new Date(2026, 11, 27, 12);
    expect(recentPublicReleases(day)[0]).toBe(entry);
    day.setDate(day.getDate() - 1);
    expect(recentPublicReleases(day)).not.toContain(entry);
  });

  it("records the verified shared product release without broadening scheduled alert claims", () => {
    const notes = PUBLIC_UPDATE_SECTIONS[0].entries;
    expect(notes[10].id).toBe("website-facility-plant-move-review");
    const product = notes.find(entry => entry.id === "shared-product-link-matching")!;
    expect(notes.some(entry => entry.id === "scheduled-inbox-labels")).toBe(false);
    expect(product.summary).toContain("Product not found");
    expect(notes[11]).toEqual(product);
    expect(PUBLIC_UPDATE_GROUPS.find(group => group.id === "shopping")?.entryIds).toContain(product.id);
    expect(product.dateLabel).toBe("Released");
    expect(UPDATE_COUNTS.find(item => item.title === "Done")?.count).toBe(124);
  });

  it("keeps the selected website releases in order and preserves pending checks", () => {
    const journals = PUBLIC_UPDATE_GROUPS.find(group => group.id === "journals")!;
    expect(journals.status).toBe("partial");
    const sections = updateGroupSections(journals);
    const calendarNote = PUBLIC_UPDATE_SECTIONS[0].entries[7];
    expect(calendarNote.id).toBe("website-personal-local-task-dates");
    expect(calendarNote.date).toBe("December 26, 2026");
    expect(calendarNote.dateLabel).toBe("Released");
    expect(calendarNote.summary).toContain("Today and Tomorrow follow your local calendar");
    expect(calendarNote.summary).not.toMatch(/push notification|automatic reminder|android|iphone/i);
    expect(sections[0].entries[2].id).toBe("website-personal-plant-lifecycle");
    expect(sections[0].entries[3]).toBe(calendarNote);
    expect(journals.live).toContain("New Personal tasks and tool plans on the website use local calendar dates.");
    const pending = sections.find(section => section.id === "working")!.entries;
    expect(pending.find(entry => entry.id === "timeline-improvements")?.summary).toContain("We still need to verify sharing in both mobile releases.");
    expect(pending.find(entry => entry.id === "offline-journal-drafts")?.summary).toContain("These phone features are not released");
    const today = new Date(2026, 11, 26, 12);
    const prior = new Date(2026, 11, 25, 12);
    expect(latestGroupRelease(journals, today)).toBe(calendarNote.date);
    expect(latestGroupRelease(journals, prior)).toBe("December 22, 2026");
    expect(recentPublicReleases(today)).toEqual(PUBLIC_UPDATE_SECTIONS[0].entries.slice(3, 6));
    expect(recentPublicReleases(prior)).toEqual(PUBLIC_UPDATE_SECTIONS[0].entries.slice(10, 13));
  });

});
