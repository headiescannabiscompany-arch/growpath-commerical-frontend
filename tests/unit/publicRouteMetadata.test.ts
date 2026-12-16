import "../fixtures/scopedJestDom";

import {
  applyPublicRouteMetadata,
  metadataForPathname,
  normalizePublicRoute
} from "@/seo/publicRouteMetadata";

describe("public route metadata", () => {
  it("fills the study shell identity from the route without indexing or retaining query data", () => {
    document.head.innerHTML =
      '<title>Field Study | GrowPathAI</title><meta name="robots" content="noindex,nofollow" />';
    applyPublicRouteMetadata(
      "/field-observations/woodland-study?private=not-for-sharing#note"
    );
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://growpathai.com/field-observations/woodland-study"
    );
    expect(
      document.querySelector('meta[property="og:url"]')?.getAttribute("content")
    ).toBe("https://growpathai.com/field-observations/woodland-study");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
      "noindex,nofollow"
    );
    expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(
      0
    );
    expect(document.head.innerHTML).not.toContain("not-for-sharing");
    applyPublicRouteMetadata("/field-observations");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
      "index,follow"
    );
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://growpathai.com/field-observations"
    );
  });
  it("shares the sample watering entry on Open Graph and Twitter and clears it when leaving the demo", () => {
    document.head.innerHTML = "";
    applyPublicRouteMetadata("/demo?growId=private#token");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://growpathai.com/demo"
    );
    const imageUrl = "https://growpathai.com/images/sample-basil-watering-share.jpg";
    for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      expect(document.querySelector(selector)?.getAttribute("content")).toBe(imageUrl);
    }
    expect(
      document.querySelector('meta[name="twitter:card"]')?.getAttribute("content")
    ).toBe("summary_large_image");
    for (const selector of [
      'meta[property="og:image:alt"]',
      'meta[name="twitter:image:alt"]'
    ]) {
      expect(document.querySelector(selector)?.getAttribute("content")).toContain(
        "synthetic September 4 watering entry recording 250 mL"
      );
    }
    applyPublicRouteMetadata("/about");
    expect(
      document.querySelector('meta[property="og:image"]')?.getAttribute("content")
    ).toBe("https://growpathai.com/favicon.ico");
    expect(
      document.querySelector('meta[name="twitter:card"]')?.getAttribute("content")
    ).toBe("summary");
  });
  it.each(["vs/growtrackr", "grow-journal-app"])(
    "gives the new audit page %s its own share/search metadata",
    (route) => {
      document.head.innerHTML = "";
      applyPublicRouteMetadata(`/${route}`);
      expect(metadataForPathname(`/${route}`).index).toBe(true);
      expect(document.title).not.toBe("GrowPathAI App");
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
        `https://growpathai.com/${route}`
      );
      expect(
        document.querySelector('meta[property="og:url"]')?.getAttribute("content")
      ).toBe(`https://growpathai.com/${route}`);
      expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    }
  );
  it("replaces price and FAQ schema when navigating without a reload", () => {
    document.head.innerHTML = "";
    applyPublicRouteMetadata("/pricing");
    const script = () =>
      document.querySelector('script[type="application/ld+json"]')?.textContent || "";
    expect(script()).toContain('"@type":"FAQPage"');
    expect(script()).toContain('"price":"100"');
    applyPublicRouteMetadata("/about");
    expect(script()).not.toContain("FAQPage");
    expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(
      1
    );
    applyPublicRouteMetadata("/home/personal");
    expect(script()).toBe("");
  });
  it("normalizes paths and returns the shared route-specific metadata", () => {
    expect(normalizePublicRoute("/facility-management/?source=test#top")).toBe(
      "facility-management"
    );
    expect(metadataForPathname("/pricing")).toMatchObject({
      title: "GrowPathAI Pricing and Plans",
      index: true
    });
    expect(metadataForPathname("/account/delete")).toMatchObject({
      title: "Delete Account | GrowPathAI",
      index: false
    });
  });

  it("fails closed for private or unknown application routes", () => {
    expect(metadataForPathname("/home/facility/dashboard")).toEqual(
      expect.objectContaining({ title: "GrowPathAI App", index: false })
    );
  });

  it("updates title, canonical, description, robots, and social metadata", () => {
    document.head.innerHTML = "";

    applyPublicRouteMetadata("/features");

    expect(document.title).toBe("GrowPathAI Features | Connected cultivation workflows");
    expect(
      document.querySelector('meta[name="description"]')?.getAttribute("content")
    ).toContain("connected planning");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
      "index,follow"
    );
    expect(
      document.querySelector('meta[property="og:title"]')?.getAttribute("content")
    ).toBe(document.title);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://growpathai.com/features"
    );

    applyPublicRouteMetadata("/home/personal");
    expect(document.title).toBe("GrowPathAI App");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
      "noindex,nofollow"
    );
  });

  it("uses the staging canonical origin and forces every route to noindex,nofollow", () => {
    const previousSiteUrl = process.env.EXPO_PUBLIC_SITE_URL;
    const previousTarget = process.env.EXPO_PUBLIC_WEB_EXPORT_TARGET;
    process.env.EXPO_PUBLIC_SITE_URL = "https://growpath-web-staging.onrender.com/";
    process.env.EXPO_PUBLIC_WEB_EXPORT_TARGET = "staging";
    document.head.innerHTML = "";

    try {
      applyPublicRouteMetadata("/features");
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
        "https://growpath-web-staging.onrender.com/features"
      );
      expect(
        document.querySelector('meta[property="og:url"]')?.getAttribute("content")
      ).toBe("https://growpath-web-staging.onrender.com/features");
      expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
        "noindex,nofollow"
      );
    } finally {
      if (previousSiteUrl === undefined) delete process.env.EXPO_PUBLIC_SITE_URL;
      else process.env.EXPO_PUBLIC_SITE_URL = previousSiteUrl;
      if (previousTarget === undefined) delete process.env.EXPO_PUBLIC_WEB_EXPORT_TARGET;
      else process.env.EXPO_PUBLIC_WEB_EXPORT_TARGET = previousTarget;
    }
  });
});
