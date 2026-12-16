import React from "react";
import { render } from "@testing-library/react-native";
import { AppState } from "react-native";
import PublicLandingPage from "@/components/marketing/PublicLandingPage";
import marketing from "@/components/marketing/publicMarketing.json";
import { PLAN_LIMITS } from "@/config/planLimits";
import { FREE_POLICY } from "@/config/freePolicy";
import { getPublicTestimonials } from "@/api/testimonials";

jest.mock("@/components/marketing/PublicCommunityActivity", () => () => null);

jest.mock("@/api/testimonials", () => ({
  getPublicTestimonials: jest.fn(() => new Promise(() => {}))
}));

describe("HeyCatch audit corrections", () => {
  it.each(["home", "about"] as const)(
    "renders the confirmed founder and product attribution on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      const rendered = JSON.stringify(screen.toJSON());
      expect(rendered).toContain("John Collins, who goes by Jay, founded GrowPathAI.");
      expect(rendered).toContain("GrowPathAI is a product of Triple Bag Genetics, LLC.");
      expect(rendered).not.toMatch(
        /Triplebag Genetics|registered in Maryland|sole proprietor|Interactive Framework Builders/i
      );
      expect(screen.getByLabelText("Jay, founder of GrowPathAI")).toBeTruthy();
      expect(rendered).not.toContain("Exploring the Growing Universe");
      expect(
        screen
          .getAllByRole("link")
          .some((link) => link.props.href === "https://youtube.com/@etgujay")
      ).toBe(false);
    }
  );
  it.each(["home", "pricing"] as const)(
    "keeps factual reassurance with the primary signup action on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      expect(screen.getByText(marketing.ctaReassurance)).toBeTruthy();
      expect(marketing.ctaReassurance).toContain("Eligible paid checkout");
      expect(marketing.ctaReassurance).toContain("does not store full card numbers");
      expect(marketing.ctaReassurance).not.toMatch(
        /guarantee|approved by Stripe|risk.free/i
      );
    }
  );
  it("names storefront sales and protected downloads without promising payment approval", async () => {
    const screen = await render(<PublicLandingPage page="grow-stores" />);
    expect(
      screen.getByRole("header", { name: "Product sales and order follow-up" })
    ).toBeTruthy();
    expect(
      screen.getByRole("header", {
        name: "Downloadable offers have their own sales view"
      })
    ).toBeTruthy();
    expect(
      screen.getByText(/Payment confirmation does not mean the product has shipped/)
    ).toBeTruthy();
    expect(
      screen.getByText(/Offer summaries are not a bank payout statement/)
    ).toBeTruthy();
    expect(screen.getByText(/product and buyer eligibility still apply/)).toBeTruthy();
    expect(marketing.pages.pricing.sections[2].body).toContain(
      "storefront product sales, downloadable offers, orders"
    );
    expect(marketing.pages.pricing.sections[2].body).toContain(
      "seller and product eligibility"
    );
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /Interactive Framework Builders|Dart Bank|bank-approved|instant cashout/
    );
  });
  it("keeps Personal creators separate from Commercial seller features", async () => {
    const screen = await render(<PublicLandingPage page="creators-educators" />);
    expect(
      screen.getByText(/You do not need Commercial or a separate creator signup/)
    ).toBeTruthy();
    expect(
      screen.getByText(/supported content and verified seller payment readiness/)
    ).toBeTruthy();
    expect(marketing.pages["commercial-cultivation"].sections[2].body).toContain(
      "My Storefront Offers"
    );
  });
  it("links public plant findings and Forum groups from the relevant Features cards", async () => {
    const screen = await render(<PublicLandingPage page="features" />);
    const links = screen.getAllByRole("link");
    for (const [href, label] of [
      ["/field-observations", "Explore publicly shared plant findings"],
      ["/communities", "Browse Forum groups by crop and workflow"]
    ]) {
      const matching = links.filter((link) => link.props.href === href);
      expect(matching).toHaveLength(1);
      expect(matching[0].props.children).toBe(label);
    }
    expect(links.some((link) => link.props.href === "/feed")).toBe(false);
  });
  it.each(["home", "about"] as const)(
    "shows the supplied founder profile without tracking parameters on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      const links = screen
        .getAllByRole("link")
        .filter((link) => link.props.href === marketing.founder.socialUrl);
      expect(links).toHaveLength(1);
      expect(links[0].props.children).toBe("Jay on LinkedIn");
      expect(links[0].props.href).not.toContain("?");
    }
  );
  it("keeps the existing headline and states the repeatable-result benefit", () => {
    expect(marketing.pages.home.title).toBe("The grow journal that remembers every run.");
    expect(marketing.pages.home.intro).toContain(
      "repeat what worked — the way serious growers do"
    );
  });
  it("links reviewed output from Pro pricing and the payments FAQ without a refund promise", async () => {
    const screen = await render(<PublicLandingPage page="pricing" />);
    const previewLinks = screen
      .getAllByRole("link")
      .filter((link) => link.props.href === "/demo?story=pro");
    expect(previewLinks).toHaveLength(2);
    expect(previewLinks[0].props.children).toBe(
      "Preview a history answer and grow comparison — no signup"
    );
    expect(screen.getAllByText(/Actual app output using synthetic records/)).toHaveLength(
      2
    );
    expect(JSON.stringify(screen.toJSON())).toContain(
      "we do not promise an unconditional money-back guarantee"
    );
  });
  it("introduces Facility from the homepage through crop-neutral daily work", async () => {
    const screen = await render(<PublicLandingPage page="home" />);
    const facility = marketing.pages.home.sections.find(
      (section) => section.title === "Facilities"
    )!;
    expect(screen.getByText(facility.body)).toBeTruthy();
    expect(facility.body).toContain("tasks, SOP checklists, and handoffs");
    expect(facility.body).toContain("vegetables, flowers, or other crops");
    expect(facility.body).not.toMatch(/METRC|cannabis/i);
    expect(facility.href).toBe("/facility-management");
  });
  it("leads the Facility page with horticulture team operations rather than METRC", async () => {
    const screen = await render(<PublicLandingPage page="facility-management" />);
    const facility = marketing.pages["facility-management"];
    expect(screen.getByText("For horticulture teams")).toBeTruthy();
    expect(screen.getByText(facility.intro)).toBeTruthy();
    expect(facility.intro).toContain("assign it to the right person");
    expect(facility.intro).toContain("vegetable, flower, nursery");
    expect([facility.eyebrow, facility.title, facility.intro].join(" ")).not.toMatch(
      /METRC|cannabis/i
    );
  });
  it("explains the separate METRC connection and its current limits after daily operations", async () => {
    const screen = await render(<PublicLandingPage page="facility-management" />);
    const sections = marketing.pages["facility-management"].sections;
    const metrcIndex = sections.findIndex(
      (section) => section.title === "Where METRC fits"
    );
    expect(metrcIndex).toBeGreaterThan(
      sections.findIndex((section) => section.title === "Environmental context")
    );
    expect(screen.getByRole("header", { name: "Where METRC fits" })).toBeTruthy();
    expect(screen.getByText(sections[metrcIndex].body)).toBeTruthy();
    expect(sections[metrcIndex].body).toContain("Licensed cannabis facilities");
    expect(sections[metrcIndex].body).toContain(
      "general Facility workflows do not require a METRC connection"
    );
    expect(sections[metrcIndex].body).toContain("planned, not live");
    expect(sections[metrcIndex].body).toContain(
      "provider access, jurisdiction review, and runtime verification remain outstanding"
    );
    expect(sections[metrcIndex].body).toContain("JSON, not METRC submissions");
    expect(sections[metrcIndex].body).toContain(
      "does not replace your required compliance system or certify compliance"
    );
  });
  it.each(["home", "personal-grower", "pricing", "about"] as const)(
    "reuses one dynamic, empty-by-default feedback surface on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      expect(getPublicTestimonials).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Feedback from growers")).toBeNull();
      expect(screen.queryByText("Most popular")).toBeNull();
    }
  );
  it("anchors Pro against a user's own tool spend without an invented saving", async () => {
    const screen = await render(<PublicLandingPage page="pricing" />);
    expect(screen.getByText(marketing.pricingAlternativeAnchor)).toBeTruthy();
    expect(marketing.pricingAlternativeAnchor).toContain("Your savings depend");
  });
  beforeEach(() => {
    jest.mocked(getPublicTestimonials).mockImplementation(() => new Promise(() => {}));
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
  });

  it("preserves the founder's book-first origin with crop-neutral wording", async () => {
    const screen = await render(<PublicLandingPage page="about" />);
    expect(screen.getByText(marketing.founder.historyNote)).toBeTruthy();
    for (const section of marketing.founder.historySections) {
      expect(screen.getByText(section.title)).toBeTruthy();
      expect(screen.getByText(section.body)).toBeTruthy();
    }
    const copy = JSON.stringify(screen.toJSON());
    expect(copy).toContain("idea of a choose-your-own-adventure book");
    expect(copy).toContain("I may have had the original concept earlier");
    expect(copy).not.toMatch(/Jorge Cervantes|LAWNS framework|\bcannabis\b|bud shots/i);
    expect(copy).toContain("photos, observations, watering, feeding and environmental records");
  });
  it.each(["about", "creators-educators"] as const)(
    "crop-neutral public copy omits cannabis references on %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      expect(JSON.stringify(screen.toJSON())).not.toMatch(
        /\b(?:cannabis|marijuana|hemp|thc|cbd)\b|bud shots|Jorge Cervantes|LAWNS framework|Exploring the Growing Universe/i
      );
      // These are not grower landing pages; assert their own rendered heading.
      expect(screen.getByText(marketing.pages[page].title)).toBeTruthy();
    }
  );

  it("uses a personal-grower hero and scope limits without outcome promises", async () => {
    const screen = await render(<PublicLandingPage page="home" />);
    expect(screen.getByText("The grow journal that remembers every run.")).toBeTruthy();
    expect(
      screen.getByText(
        "Free account. No payment card required. Your content stays yours."
      )
    ).toBeTruthy();
    expect(screen.getByText(marketing.scope)).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).toContain("Explore the grow journal");
  });
  it("keeps published allowances aligned with existing plan limits", () => {
    for (const p of marketing.plans) {
      const plan = PLAN_LIMITS[p.id as "free" | "pro" | "commercial" | "facility"];
      expect(p.grows).toBe(plan.maxGrows);
      expect(p.plants).toBe(plan.maxPlants);
      expect(p.paidCourses).toBe(plan.maxPaidCourses);
      expect(p.lessons).toBe(plan.maxLessonsPerCourse);
      expect(p.annual).toBe(p.monthly * 10);
    }
    expect(marketing.plans[0].credits).toBe(FREE_POLICY.aiCreditsPerWeek);
  });
  it("shows pricing FAQs and a recommendation, never invented popularity", async () => {
    const screen = await render(<PublicLandingPage page="pricing" />);
    for (const f of marketing.pricingFaq) expect(screen.getByText(f.title)).toBeTruthy();
    expect(screen.getByText("Recommended for growing beyond Free")).toBeTruthy();
    expect(screen.queryByText("Most popular")).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain("unlimited AI");
  });
  it("keeps the founder identity without the cited show promotion or invented proof", async () => {
    const screen = await render(<PublicLandingPage page="about" />);
    expect(JSON.stringify(screen.toJSON())).not.toContain(
      "Watch Exploring the Growing Universe on YouTube"
    );
    expect(marketing.founder.showUrl).toBe("");
    const links = screen.getAllByRole("link");
    expect(links.some((link) => link.props.href === "https://youtube.com/@etgujay")).toBe(false);
    expect(links.some((link) => link.props.href === "/contact")).toBe(true);
    expect(links.every((link) => typeof link.props.href !== "string" || link.props.href.length > 0)).toBe(true);
    expect(marketing.founder.photo).toBe("/images/founder-jay.jpg");
    expect(marketing.founder.photoAlt).toBe("Jay, founder of GrowPathAI");
    expect(screen.getByText(marketing.founder.story)).toBeTruthy();
    expect(marketing.founder.socialUrl).toBe(
      "https://www.linkedin.com/in/johnabrahamcollins1979"
    );
    expect(JSON.stringify(screen.toJSON())).toContain("Jay on LinkedIn");
    expect(marketing.proof.stories).toEqual([]);
    expect(marketing.proof.verifiedGrowerCount).toBeNull();
  });
  it.each(["vs/plntrk", "vs/grow-with-jane"] as const)(
    "offers source-linked comparisons at %s",
    async (page) => {
      const screen = await render(<PublicLandingPage page={page} />);
      expect(screen.getByText(marketing.pages[page].title)).toBeTruthy();
      expect(
        marketing.pages[page].sections.some((s) => s.href.startsWith("https://"))
      ).toBe(true);
    }
  );
});

// Restore the installed native Link renderer for these public-page checks.
beforeEach(() => {
  const router = jest.requireMock<typeof import("expo-router")>("expo-router");
  const { Link: ActualLink } = jest.requireActual<Pick<typeof router, "Link">>(
    "expo-router/build/link/Link"
  );
  jest.spyOn(router, "Link").mockImplementation((props) => React.createElement(ActualLink, props));
});
