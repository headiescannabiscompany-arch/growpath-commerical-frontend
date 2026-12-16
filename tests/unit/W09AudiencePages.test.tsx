import React from "react";
import { render } from "@testing-library/react-native";
import { AppState, StyleSheet } from "react-native";
import { Link } from "expo-router";
import PublicLandingPage from "@/components/marketing/PublicLandingPage";
import shots from "@/components/marketing/productScreenshots.json";
import { getPublicTestimonials } from "@/api/testimonials";

jest.mock("@/api/testimonials", () => ({
  getPublicTestimonials: jest.fn(() => new Promise(() => {}))
}));

describe("W09 audience destinations", () => {
  beforeEach(() => {
    jest.mocked(getPublicTestimonials).mockImplementation(() => new Promise(() => {}));
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
  });

  it("keeps the existing nursery propagation and selection features discoverable", async () => {
    const screen = await render(<PublicLandingPage page="nurseries-breeders" />);
    expect(screen.getByText("Propagation")).toBeTruthy();
    expect(screen.getByText("Selection")).toBeTruthy();
    expect(screen.getByText(/mother-plant, clone and tissue-culture/)).toBeTruthy();
    expect(
      screen.getByText(/genetics notes, phenotype scores, stress and recovery/)
    ).toBeTruthy();
  });

  it("does not require video or a Commercial subscription for every course", async () => {
    const screen = await render(<PublicLandingPage page="creators-educators" />);
    expect(
      screen.getByText(/All users can create free or paid courses within plan limits/)
    ).toBeTruthy();
    expect(screen.getByText("Publish courses on every plan")).toBeTruthy();
    expect(
      screen.getByText(/Video is optional; text lessons are supported too/)
    ).toBeTruthy();
  });

  it("preserves recurring work and inventory usage in the Facility narrative", async () => {
    const screen = await render(<PublicLandingPage page="facility-management" />);
    expect(screen.getByText(/Assign recurring work/)).toBeTruthy();
    expect(screen.getByText(/record inventory usage/)).toBeTruthy();
  });

  it("preserves product organization and community paths in the store narrative", async () => {
    const screen = await render(<PublicLandingPage page="grow-stores" />);
    expect(screen.getByText(/product lines, product pages, links, inventory context/)).toBeTruthy();
    expect(screen.getByText(/Forum Q&A for customer questions and Feed campaigns/)).toBeTruthy();
  });

  it("preserves permitted course source material and viewer-controlled reminders", async () => {
    const screen = await render(<PublicLandingPage page="creators-educators" />);
    expect(screen.getByText(/grow timelines, logs, photos, recipes, tool results, and forum answers/)).toBeTruthy();
    expect(screen.getByText(/you own or have permission to share/)).toBeTruthy();
    expect(screen.getByText(/eligible viewers can RSVP and use in-app reminders/)).toBeTruthy();
  });

  it("explains the accepted Personal result-to-journal-to-task loop without autonomous action", async () => {
    const screen = await render(<PublicLandingPage page="personal-grower" />);
    expect(screen.getByText("Turn advice into a next step")).toBeTruthy();
    expect(screen.getByText(/choose Save to Grow Log or Create Task/)).toBeTruthy();
    expect(screen.getByText(/reopen the source/)).toBeTruthy();
    expect(screen.getByText(/You choose the action/)).toBeTruthy();
    expect(screen.getByText(/credit allowance/)).toBeTruthy();
  });

  it("describes the accepted Personal web PDF without claiming an original-photo backup", async () => {
    const screen = await render(<PublicLandingPage page="personal-grower" />);
    expect(screen.getByText(/Personal web workspace/)).toBeTruthy();
    expect(screen.getByText(/On an eligible paid plan/)).toBeTruthy();
    expect(screen.getByText(/timeline PDF with dated notes and permitted photos/)).toBeTruthy();
    expect(screen.getByText(/CSV and viewer-friendly HTML/)).toBeTruthy();
    expect(screen.getByText(/Review the included records before sharing/)).toBeTruthy();
    expect(screen.getByText(/not a complete original-photo backup/)).toBeTruthy();
  });

  it("explains crop-aware planning and reviewed historical imports without universal device control", async () => {
    const screen = await render(<PublicLandingPage page="personal-grower" />);
    expect(screen.getByText(/uncertain details marked Not sure/)).toBeTruthy();
    expect(screen.getByText(/review the proposed dates before creating tasks/)).toBeTruthy();
    expect(screen.getByText("Bring your controller history with you")).toBeTruthy();
    expect(screen.getByText(/selected Personal grow/)).toBeTruthy();
    expect(screen.getByText(/timezone and column mapping first/)).toBeTruthy();
    expect(screen.getByText(/does not promise live connection or control of every device/)).toBeTruthy();
  });

  it("explains learner continuity without granting Forum access through a private course", async () => {
    const screen = await render(<PublicLandingPage page="creators-educators" />);
    expect(screen.getByText("Keep learning connected")).toBeTruthy();
    expect(screen.getByText(/Learners with access/)).toBeTruthy();
    expect(screen.getByText(/mark them complete and return to saved progress/)).toBeTruthy();
    expect(screen.getByText(/follow Open Discussion/)).toBeTruthy();
    expect(screen.getByText(/visibility and participation rules apply separately/)).toBeTruthy();
    expect(screen.getByText(/does not make its linked discussion private/)).toBeTruthy();
  });

  it("surfaces accepted Commercial follow-up and care work without automatic outreach or fulfillment", async () => {
    const screen = await render(<PublicLandingPage page="commercial-cultivation" />);
    expect(screen.getByText(/Use Business Desk to save a lead/)).toBeTruthy();
    expect(screen.getByText(/care history linked to the relevant inventory item and lot/)).toBeTruthy();
    expect(screen.getByText(/does not reserve stock or complete an order/)).toBeTruthy();
    expect(screen.getByText(/does not contact anyone automatically/)).toBeTruthy();
  });

  it("explains hosted replay without turning private drafts public or replacing OBS", async () => {
    const screen = await render(<PublicLandingPage page="creators-educators" />);
    expect(screen.getByText(/OBS or another compatible encoder/)).toBeTruthy();
    expect(screen.getByText(/When its recording is ready/)).toBeTruthy();
    expect(screen.getByText(/replay for viewers who missed the broadcast/)).toBeTruthy();
    expect(screen.getByText(/Draft sessions stay private/)).toBeTruthy();
    expect(screen.getByText(/published replays follow the session's access rules/)).toBeTruthy();
    expect(screen.getByText(/hosting allowance/)).toBeTruthy();
  });

  it.each([
    ["personal-grower", "free", "See the Free plant journal"],
    ["grow-journal-app", "pro", "See the Pro grow-record workflow"],
    ["commercial-cultivation", "seller", "See the seller workflow"],
    ["grow-stores", "seller", "See the seller workflow"],
    ["creators-educators", "creator", "See the creator workflow"],
    ["facility-management", "facility", "See the Facility team workflow"],
    ["nurseries-breeders", "facility", "See shared team records"]
  ] as const)("opens the matching public story from %s", async (page, story, label) => {
    const dimensions = jest
      .spyOn(require("react-native"), "useWindowDimensions")
      .mockReturnValue({ width: 375, height: 812, scale: 1, fontScale: 1 });
    try {
      const screen = await render(<PublicLandingPage page={page} />);
      const storyLinks = screen.queryAllByRole("link", {
        name: label
      });

      expect(storyLinks).toHaveLength(1);
      expect(storyLinks[0].props.href).toBe(`/demo?story=${story}`);
      expect(StyleSheet.flatten(storyLinks[0].props.style)).toEqual(
        expect.objectContaining({ width: "100%", minHeight: 44 })
      );
      expect(screen.queryByText("Explore features")).toBeNull();
    } finally {
      dimensions.mockRestore();
    }
  });

  it.each(["commercial-cultivation", "grow-stores"] as const)(
    "shows Commercial evidence and its accurate full-size destination on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      const commercial = shots.find((shot) => shot.id === "commercial")!;
      const facility = shots.find((shot) => shot.id === "facility")!;

      expect(screen.getByLabelText(commercial.alt)).toBeTruthy();
      expect(screen.getByText(commercial.caption)).toBeTruthy();
      expect(commercial.caption).toContain("synthetic QA fixtures");
      expect(commercial.caption).toContain("not real sales, customer reviews");
      expect(screen.queryByLabelText(facility.alt)).toBeNull();
      const fullSize = screen.getByRole("link", {
        name: "Open full-size Commercial offers screenshot"
      });
      expect(fullSize.props.href).toBe(commercial.image);
      // The native host keeps the href but does not expose the web-only target.
      const fullSizeLinkProps = jest.mocked(Link).mock.calls.find(
        ([props]) => props.href === fullSize.props.href
      )?.[0];
      expect(fullSizeLinkProps?.target).toBe("_blank");
    }
  );
});

// Restore the real Link renderer for these public-page assertions only.
beforeEach(() => {
  const router = jest.requireMock<typeof import("expo-router")>("expo-router");
  const { Link: ActualLink } = jest.requireActual<Pick<typeof router, "Link">>(
    "expo-router/build/link/Link"
  );
  jest.spyOn(router, "Link").mockImplementation((props) => React.createElement(ActualLink, props));
});
