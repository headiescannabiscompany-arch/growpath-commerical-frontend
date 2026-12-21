export type SourceReliabilityTier = "A" | "B" | "C" | "D";

export type SourceUseCase =
  | "diagnosis"
  | "ipm"
  | "soil_science"
  | "nutrient_chemistry"
  | "fertilizer_label"
  | "water_quality"
  | "cultivar_parentage"
  | "experimental_cross_reference"
  | "breeder_claim"
  | "lab_result"
  | "market_menu"
  | "consumer_review"
  | "commercial_product"
  | "legal_regulatory"
  | "device_api"
  | "post_harvest"
  | "grow_history"
  | "propagation"
  | "tissue_culture"
  | "course_media"
  | "education"
  | "qa_evaluation"
  | "photo_quality_guidance"
  | "platform_data_access"
  | "plant_identification"
  | "crop_lifecycle"
  | "subscription_billing";

export type SourceType =
  | "university_extension"
  | "government"
  | "peer_reviewed"
  | "lab_coa"
  | "manufacturer"
  | "breeder"
  | "dispensary_menu"
  | "forum"
  | "consumer_database"
  | "grower_media"
  | "seo_blog"
  | "internal_growpath_method"
  | "botanical_database"
  | "provider_documentation"
  | "user_observation";

export interface SourceRegistryEntry {
  id: string;
  name: string;
  domain?: string;
  sourceType: SourceType;
  reliabilityTier: SourceReliabilityTier;
  trustedFor: SourceUseCase[];
  notTrustedFor: SourceUseCase[];
  notes: string;
  requiresCrossCheck: boolean;
  preferredCrossCheckSources?: string[];
  lastReviewedAt?: string;
}

const horticulture = [
  "ipm",
  "soil_science",
  "nutrient_chemistry",
  "water_quality",
  "propagation",
  "education",
  "plant_identification",
  "crop_lifecycle"
] as SourceUseCase[];

export const sourceRegistry: SourceRegistryEntry[] = [
  {
    id: "metrc-maryland-plants-location-csv",
    name: "Metrc Maryland Support Bulletin MD_IB_0105",
    domain: "metrc.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["legal_regulatory"],
    notes:
      "Maryland Plants Location CSV column order, example ISO date and blank unused Sublocation. Confirm the active template in Maryland Metrc's Data Import Queue. The bulletin cannot verify a facility license, authentic labels or locations, upload success, or legal compliance.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-12-05"
  },
  {
    id: "metrc-maryland-plant-csv-examples",
    name: "Metrc Maryland plant action CSV examples",
    domain: "metrc.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["legal_regulatory"],
    notes:
      "Five provider examples establish example column order and values. Check each current Maryland upload type, required fields, license, tags, units and dates before use. Examples cannot establish state requirements, patient eligibility, valid records or an accepted import.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-12-17"
  },
  {
    id: "opal-zi-rozova-magiya-selection",
    name: "Opal Zi director's account of the Rozova Magiya selection",
    domain: "agrovestnik.com",
    sourceType: "breeder",
    reliabilityTier: "B",
    trustedFor: ["breeder_claim"],
    notTrustedFor: ["cultivar_parentage", "plant_identification"],
    notes:
      "Supports the reported selection from Bulgarian village-grown pink tomatoes. Cross-check cultivar identity against Bulgaria's official list and keep Sakata's separately registered hybrid distinct. No named parent lines or plant-level identity evidence.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-11-09"
  },
  {
    id: "stripe-subscription-cancellation-docs",
    name: "Stripe subscription cancellation documentation",
    domain: "docs.stripe.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["subscription_billing"],
    notTrustedFor: ["legal_regulatory", "consumer_review"],
    notes:
      "Authority for cancel_at_period_end and subscription lifecycle semantics only. It does not prove a recipient's live billing status, authorize cancellation, grant access, waive protected identities, or establish that GrowPath scheduling is released. Cross-check the exact authenticated provider state and app ledger.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-10-12"
  },
  {
    id: "missouri-botanical-garden-plant-finder",
    name: "Missouri Botanical Garden Plant Finder",
    domain: "missouribotanicalgarden.org",
    sourceType: "botanical_database",
    reliabilityTier: "A",
    trustedFor: ["plant_identification", "crop_lifecycle", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result"],
    notes:
      "Reviewed botanical habit and horticultural-use context. Tomato is documented as a tender herbaceous perennial commonly used as an annual; regional and cultivar-specific production timing requires extension cross-checking.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "extension-penn-state-tomato-production",
      "extension-minnesota-tomato-growing"
    ],
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "extension-penn-state-tomato-production",
    name: "Penn State Extension — Tomato Production",
    domain: "extension.psu.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for determinate versus indeterminate production habit and repeated fresh-market harvest context; timings remain production- and cultivar-specific.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-tomato-growing"],
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "extension-minnesota-tomato-growing",
    name: "University of Minnesota Extension — Growing Tomatoes",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for determinate concentrated ripening and indeterminate continued flowering and ripening until cold weather.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-penn-state-tomato-production"],
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "extension-minnesota-vegetable-planning",
    name: "University of Minnesota Extension — Vegetable Crop and Field Planning",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for region-specific tomato transplant-to-first-harvest ranges and cultivar-habit-dependent harvest windows. Minnesota values must not be universalized to other regions.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-tomato-growing"],
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "extension-minnesota-growing-basil",
    name: "University of Minnesota Extension — Growing Basil",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for sweet basil as a tender annual, repeated vegetative harvest, flowering effects, and frost-limited outdoor production. It does not establish a universal harvest day.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-vegetable-harvest"],
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-vegetable-harvest",
    name: "University of Minnesota Extension — Harvesting Home Garden Vegetables",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for crop-specific harvest state, including tender basil leaves. Storage estimates are not crop-lifecycle or field-harvest guarantees.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-growing-basil"],
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-growing-lettuce",
    name: "University of Minnesota Extension — Growing Lettuce, Endive and Radicchio",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for cool-season lettuce production, bolting risk, whole-plant versus repeated leaf harvest, and succession planting. Regional temperature guidance must not be universalized.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-strawberry-systems",
    name: "University of Minnesota Extension — Choosing a Strawberry Production System",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for the distinct perennial June-bearing and commonly annual day-neutral production systems, harvest windows, renovation, and replacement context.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-growing-strawberries"],
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-growing-strawberries",
    name: "University of Minnesota Extension — Growing Strawberries in the Home Garden",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for June-bearing, ever-bearing, and day-neutral flowering and harvest patterns, runner management, renovation, and winter protection.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["extension-minnesota-strawberry-systems"],
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-growing-apples",
    name: "University of Minnesota Extension — Growing Apples in the Home Garden",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for apple as a woody perennial with seasonal care, pollination requirements, rootstock-dependent size and years to bearing, annual pruning, thinning, and harvest context.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-penn-state-pothos-houseplant",
    name: "Penn State Extension — Pothos as a Houseplant",
    domain: "extension.psu.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for pothos as a long-lived tropical foliage houseplant, annual repotting context, pruning, and propagation by cuttings, layering, or division. It does not establish a universal growth rate or care schedule for every cultivar and environment.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-minnesota-marigolds",
    name: "University of Minnesota Extension — Marigolds",
    domain: "extension.umn.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for French, African, and Signet marigolds as ornamental annuals, seed versus transplant establishment, bloom through frost, and type-dependent size and use. Minnesota timing must not be universalized.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-penn-state-growing-microgreens",
    name: "Penn State Extension — Growing Microgreens",
    domain: "extension.psu.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for microgreens as short seed-to-cut tray cycles, species-dependent production time, single cutting, sanitation, and tray reuse after harvest. Published timing and yield examples are not guarantees for another cultivar or environment.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "extension-penn-state-mushroom-production",
    name: "Penn State Extension — Mushroom Production and Harvesting",
    domain: "extension.psu.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["crop_lifecycle", "education"],
    notTrustedFor: ["plant_identification", "legal_regulatory"],
    notes:
      "Reviewed for Agaricus bisporus production as a finite substrate cycle with spawn, colonization, casing, pinning, repeated flushes, and spent-substrate termination. Commercial timing and environmental values are system-specific rather than universal defaults.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-20"
  },
  {
    id: "openai-responses-structured-outputs-documentation",
    name: "OpenAI Responses API and Structured Outputs documentation",
    domain: "developers.openai.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access", "qa_evaluation"],
    notTrustedFor: [
      "diagnosis",
      "ipm",
      "lab_result",
      "legal_regulatory",
      "commercial_product"
    ],
    notes:
      "Provider authority for Responses request fields, image/PDF inputs, store:false, safety_identifier, and strict JSON-Schema Structured Outputs. It defines transport and response-shape controls only; it does not authorize a source, prove a model result true, replace GrowPath workspace authorization or deterministic calculations, or establish legal, accounting, tax, agronomic, or safety evidence.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-22"
  },
  {
    id: "meta-automated-data-collection-terms",
    name: "Meta Automated Data Collection Terms and Facebook Terms",
    domain: "facebook.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for Meta's permission boundary: automated collection is prohibited without prior express authorization. It does not grant content rights, creator permission, private-group access, or permission to use collected content for GrowPath QA or training.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-25"
  },
  {
    id: "youtube-player-documentation",
    name: "YouTube Embedded Players and API documentation",
    domain: "developers.google.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["course_media"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for player URL behavior and provider-side data-sharing constraints; not evidence that an individual video is available, embeddable, licensed, captioned, or suitable.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-22"
  },
  {
    id: "obs-browser-source-documentation",
    name: "OBS Browser Source documentation",
    domain: "obsproject.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access", "course_media"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for loading a URL as a browser-rendered stream source with configurable dimensions and CSS. It supports a transparent GrowPath chat overlay but does not supply authentication, moderation, giveaway eligibility, rights, or proof that a third-party picker consumed an entry.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "cloudflare-stream-live-documentation",
    name: "Cloudflare Stream Live and API documentation",
    domain: "developers.cloudflare.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access", "course_media"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for per-input RTMPS/SRT credentials, automatic recording, adaptive HLS/DASH and Stream Player delivery, lifecycle state, signed playback, allowed origins, webhooks, retention settings, and minute-based billing. It does not establish creator rights, host identity, GrowPath moderation or viewer authorization, content legality, intentional publication, or health beyond provider state. Keep account credentials server-only and treat each returned stream key as a private broadcaster secret.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "twitch-send-chat-message-documentation",
    name: "Twitch Send Chat Message documentation",
    domain: "dev.twitch.tv",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for Twitch chat-send identity, scopes, limits, message IDs, and drop reasons. A host or bot message does not become a distinct viewer identity for a platform-only giveaway picker.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "youtube-live-chat-message-documentation",
    name: "YouTube Live Chat Messages documentation",
    domain: "developers.google.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for YouTube live-chat listing and insertion, required OAuth scopes, active-chat constraints, and provider errors. Insertion does not prove that an outside giveaway picker accepted an entry.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "kick-streaming-obs-documentation",
    name: "Kick streaming and OBS documentation",
    domain: "help.kick.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access", "course_media"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority that Kick accepts major streaming applications including OBS and documents custom stream setup. It supports using the destination-neutral GrowPath Browser Source overlay in a Kick broadcast; it does not prove chat relay identity or outside-picker acceptance.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "discord-webhook-gateway-oauth-documentation",
    name: "Discord Webhooks, Gateway and OAuth2 documentation",
    domain: "docs.discord.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["platform_data_access"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for authorized incoming-channel webhooks, Gateway events and intents, privileged message-content restrictions, and OAuth2 identity/permissions. Use for explicit one-way live announcements; never expose webhook tokens, ingest private server chat without separately authorized need, or claim a webhook/app post represents an individual giveaway entrant.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-14"
  },
  {
    id: "crime-pays-but-botany-doesnt",
    name: "Crime Pays But Botany Doesn't",
    domain: "youtube.com",
    sourceType: "grower_media",
    reliabilityTier: "C",
    trustedFor: ["education", "qa_evaluation", "photo_quality_guidance"],
    notTrustedFor: ["plant_identification", "diagnosis", "ipm", "legal_regulatory"],
    notes:
      "Educational and QA context for field observation vocabulary, plant-family pattern recognition, morphology, ecology, and candidate discriminating questions. Do not copy or retain videos, audio, frames, transcripts, or thumbnails without creator permission. A host identification is not GrowPath ground truth and cannot solely support species confirmation, diagnosis, treatment, toxicity, edibility, or legal status.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "usda-plants-database",
      "kew-powo",
      "gbif-species-api",
      "inaturalist-observations",
      "extension-penn-state"
    ],
    lastReviewedAt: "2026-07-25"
  },
  {
    id: "usda-plants-database",
    name: "USDA NRCS PLANTS Database",
    domain: "plants.usda.gov",
    sourceType: "government",
    reliabilityTier: "A",
    trustedFor: ["plant_identification", "education"],
    notTrustedFor: ["diagnosis", "ipm", "consumer_review"],
    notes:
      "Government plant taxonomy, distribution, documentation, and representative-morphology context. Exact identification still requires adequate characters and appropriate keys or expert/herbarium confirmation within the record's scope.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-25"
  },
  {
    id: "gbif-species-api",
    name: "Global Biodiversity Information Facility Species and Occurrence APIs",
    domain: "gbif.org",
    sourceType: "botanical_database",
    reliabilityTier: "A",
    trustedFor: ["plant_identification", "education"],
    notTrustedFor: ["diagnosis", "ipm", "legal_regulatory"],
    notes:
      "Institutional taxonomy-backbone and occurrence-record context for candidate names and geographic plausibility. Individual occurrence identifications, coordinates, and dataset records retain their own evidence quality and must not be treated as visual species confirmation.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["kew-powo", "usda-plants-database"],
    lastReviewedAt: "2026-07-27"
  },
  {
    id: "kew-powo",
    name: "Royal Botanic Gardens, Kew — Plants of the World Online",
    domain: "powo.science.kew.org",
    sourceType: "botanical_database",
    reliabilityTier: "A",
    trustedFor: ["plant_identification", "education"],
    notTrustedFor: ["diagnosis", "ipm", "legal_regulatory"],
    notes:
      "Expert-reviewed vascular-plant names, synonymy, distribution, traits, and bibliography using the World Checklist of Vascular Plants backbone. It supports name and range checks, but the user's specimen still needs adequate diagnostic characters, an appropriate flora/key, herbarium evidence, or expert review.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["gbif-species-api", "usda-plants-database"],
    lastReviewedAt: "2026-07-27"
  },
  {
    id: "inaturalist-observations",
    name: "iNaturalist Observations and Community Identification",
    domain: "inaturalist.org",
    sourceType: "consumer_database",
    reliabilityTier: "C",
    trustedFor: ["plant_identification", "education", "qa_evaluation"],
    notTrustedFor: ["diagnosis", "ipm", "legal_regulatory"],
    notes:
      "Candidate occurrence, season, lookalike, cultivated-crop coverage, and community-identification lead. Collect and label research-grade wild and captive/cultivated casual observations separately. Needs ID, Research Grade, casual status, captive/cultivated status, or community agreement is not automatic GrowPath ground truth. Review the specific observation, evidence quality, location precision, taxon agreement, and photo license before use; never treat it as model-training permission.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["usda-plants-database", "kew-powo", "gbif-species-api"],
    lastReviewedAt: "2026-08-11"
  },
  {
    id: "wikimedia-commons-licensed-plant-media",
    name: "Wikimedia Commons licensed plant media",
    domain: "commons.wikimedia.org",
    sourceType: "consumer_database",
    reliabilityTier: "C",
    trustedFor: ["qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["plant_identification", "diagnosis", "ipm", "legal_regulatory"],
    notes:
      "Plant ID QA candidate media only. Verify every file page and admit only an individually reviewed CC0 1.0 or CC BY 4.0 file with creator, attribution, license link, source page, and original URL retained. Exclude incompatible or unclear rights. A filename, category, caption, or Commons placement is not botanical ground truth; independently review morphology and cross-check the taxon with Tier A sources.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["usda-plants-database", "kew-powo", "gbif-species-api"],
    lastReviewedAt: "2026-08-11"
  },
  {
    id: "vimeo-video-privacy-documentation",
    name: "Vimeo video privacy and oEmbed documentation",
    domain: "help.vimeo.com",
    sourceType: "provider_documentation",
    reliabilityTier: "B",
    trustedFor: ["course_media"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Provider authority for Vimeo privacy, domain restrictions, and unlisted privacy hashes; not evidence of an individual video's current availability, rights, or accessibility.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-22"
  },
  {
    id: "uc-ipm",
    name: "UC Integrated Pest Management",
    domain: "ipm.ucanr.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["ipm", "diagnosis", "education"],
    notTrustedFor: ["cultivar_parentage", "breeder_claim", "consumer_review"],
    notes:
      "Primary IPM and pest/disease principle source. The UC IPM Thrips and Powdery Mildew pages support separating silvering/stippling/scarring and black frass from superficial white-to-gray powdery growth; neither page turns one ambiguous photo into a confirmed diagnosis.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-08-06"
  },
  {
    id: "usda-aphis",
    name: "USDA APHIS",
    domain: "aphis.usda.gov",
    sourceType: "government",
    reliabilityTier: "A",
    trustedFor: ["ipm", "legal_regulatory", "education"],
    notTrustedFor: ["breeder_claim", "consumer_review"],
    notes:
      "Plant-health and regulatory authority within jurisdiction and publication scope.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-18"
  },
  ...[
    "cornell",
    "penn-state",
    "nc-state",
    "maryland",
    "oregon-state",
    "colorado-state",
    "clemson",
    "virginia-tech"
  ].map(
    (id): SourceRegistryEntry => ({
      id: `extension-${id}`,
      name: `${id.replaceAll("-", " ")} extension`,
      sourceType: "university_extension",
      reliabilityTier: "A",
      trustedFor: horticulture,
      notTrustedFor: ["cultivar_parentage", "breeder_claim", "market_menu"],
      notes: "Use within crop, climate, jurisdiction and publication scope.",
      requiresCrossCheck: false,
      lastReviewedAt: "2026-07-18"
    })
  ),
  {
    id: "nc-state-extension-cutting-propagation",
    name: "NC State Extension Gardener Handbook — Propagation",
    domain: "content.ces.ncsu.edu",
    sourceType: "university_extension",
    reliabilityTier: "A",
    trustedFor: ["propagation", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Supports general cutting-propagation principles: high humidity limits water loss, while rooting media should be clean, low fertility, well drained, and moisture retentive. It does not prove roots in an individual cutting or set a cannabis-specific completion day.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "hort-20250043-cannabis-cutting-environment",
    name: "Light, Temperature, and Relative Humidity Influence the Adventitious Rooting of Cannabis Stem Cuttings",
    domain: "hst-j.org",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["propagation", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Cannabis-cutting environment study using two Korean hemp cultivars. Use its tested light, temperature, and RH ranges as study context, not universal targets: cultivar response differed and combined environmental effects were not tested.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["nc-state-extension-cutting-propagation"],
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "usda-ars-hemp-tissue-culture-protocol-2025",
    name: "USDA ARS Hemp Germplasm Laboratory Tissue Culture Protocol",
    domain: "ars.usda.gov",
    sourceType: "government",
    reliabilityTier: "A",
    trustedFor: ["tissue_culture", "propagation", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Official 2025 hemp germplasm laboratory protocol supporting the Stage 0-4 workflow, sterile handling, contamination controls, rooting, and acclimation context. Its protocol values are not universal production targets or batch release evidence.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["frontiers-2021-drug-type-cannabis-tc"],
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "frontiers-2021-drug-type-cannabis-tc",
    name: "Drug-type cannabis micropropagation and cryopreservation study",
    domain: "frontiersin.org",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["tissue_culture", "propagation", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Primary drug-type cannabis tissue-culture research (DOI 10.3389/fpls.2021.732344) supporting genotype- and protocol-dependent media, contamination, rooting, acclimation, and recovery outcomes. It does not create universal targets or prove an individual batch clean.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["usda-ars-hemp-tissue-culture-protocol-2025"],
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "research:stack-2023-carmagnola-uso31-f2",
    name: "Stack et al. (2023), Horticulture Research 10(11), uhad207",
    domain: "doi.org",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["experimental_cross_reference"],
    notTrustedFor: [
      "cultivar_parentage",
      "breeder_claim",
      "plant_identification",
      "lab_result",
      "qa_evaluation",
      "commercial_product"
    ],
    notes:
      "DOI 10.1093/hr/uhad207, CC BY 4.0. Read-only Genetics Inventory citation and factual Carmagnola × USO-31 experimental F2 population labels only. Woods et al. (DOI 10.1093/genetics/iyab099) documents the original mapping population. Exclude article prose, figures and photos, seed-sale links, commercial genealogy, user plant identity, and model use.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-11-08"
  },
  {
    id: "pmc9404914-postharvest-review",
    name: "Postharvest Operations of Cannabis and Their Effect on Cannabinoid Content",
    domain: "pmc.ncbi.nlm.nih.gov",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Supports method-dependent drying variability and post-harvest process factors; does not establish one universal completion day.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "pmc10071647-trichome-maturation",
    name: "Glandular trichome development, morphology, and maturation in high-THC cannabis inflorescences",
    domain: "pmc.ncbi.nlm.nih.gov",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Primary CC BY 4.0 research supporting resolved gland-head morphology, clear/cloudy/brown class semantics, CIELAB translucency and red-score method context, and one annotated count example (83 clear, 96 milky, 52 brown). The annotated panel leaks class labels and is not a blind recognition input. Genotype, plant age, environment, asynchronous development, and stress limit transfer to a universal harvest threshold or whole-plant percentage.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc10610221-cannabis-life-cycle-trichomes",
      "pmc10648736-cannabis-phenotype-trichome-exemplars"
    ],
    lastReviewedAt: "2026-08-12"
  },
  {
    id: "pmc10610221-cannabis-life-cycle-trichomes",
    name: "Morphological Characterization of Cannabis sativa Throughout Its Complete Life Cycle",
    domain: "pmc.ncbi.nlm.nih.gov",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Primary CC BY 4.0 morphology research with resolved transparent, opaque/milky, and amber gland-head panels across the studied life cycle. It supports qualitative class and head-shape QA, not exact per-head percentages, a universal week-based harvest rule, or whole-plant inference.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc10071647-trichome-maturation",
      "pmc10648736-cannabis-phenotype-trichome-exemplars"
    ],
    lastReviewedAt: "2026-08-12"
  },
  {
    id: "pmc10648736-cannabis-phenotype-trichome-exemplars",
    name: "Comprehensive Phenotypic Characterization of Diverse Drug-Type Cannabis Varieties",
    domain: "pmc.ncbi.nlm.nih.gov",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Primary CC BY 4.0 phenotype research whose Supplementary Figure S3 supplies phone-macro clear, milky, and amber-plus-milky exemplars. The panels support qualitative class evaluation only; they contain no per-head percentage ground truth and do not establish universal harvest timing or whole-plant maturity.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc10071647-trichome-maturation",
      "pmc10610221-cannabis-life-cycle-trichomes"
    ],
    lastReviewedAt: "2026-08-12"
  },
  {
    id: "agriculture-2026-460-trichome-vision",
    name: "Estimating Cannabis Flower Maturity in Greenhouse Conditions Using Computer Vision",
    domain: "mdpi.com",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Primary CC BY 4.0 computer-vision research supporting an architecture that sharpness-filters 512x512 phone-macro patches, detects trichomes, classifies padded single-head crops, and evaluates detection separately from maturity classification. The paper does not publish a downloadable image dataset or trained weights; its study-specific metrics are not GrowPath accuracy evidence and cannot be transferred without independent evaluation.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc10071647-trichome-maturation",
      "pmc10648736-cannabis-phenotype-trichome-exemplars"
    ],
    lastReviewedAt: "2026-08-12"
  },
  {
    id: "hf-siccan-trichome-seed-unverified",
    name: "Dataset Tricomas de Microscopia - Semillero de Canamo y Cannabis",
    domain: "huggingface.co",
    sourceType: "consumer_database",
    reliabilityTier: "D",
    trustedFor: [],
    notTrustedFor: ["qa_evaluation", "post_harvest", "diagnosis", "education"],
    notes:
      "Discovery-only quarantine record. The repository declares CC BY 4.0 and contains 75 images, but its README reports approximately 25% current detection and identifies the lack of a labeled real-trichome dataset as the main limitation. Its file tree also contains OIP web-search assets without image-level creator provenance. Do not copy, label, train on, or score these files as GrowPath ground truth. A specific original image may be reconsidered only after image-level creator, license, capture, and label review.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc10071647-trichome-maturation",
      "pmc10648736-cannabis-phenotype-trichome-exemplars"
    ],
    lastReviewedAt: "2026-08-12"
  },
  {
    id: "pmid-6643-cannabis-storage-light",
    name: "The stability of cannabis and its preparations on storage",
    domain: "pubmed.ncbi.nlm.nih.gov",
    sourceType: "peer_reviewed",
    reliabilityTier: "A",
    trustedFor: ["post_harvest", "education"],
    notTrustedFor: ["legal_regulatory", "lab_result", "diagnosis"],
    notes:
      "Supports protecting cannabis material from light as a cannabinoid-quality measure; not a mold or safety determination.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "owner-observation-dry-window-2026-07-21",
    name: "Owner drying-window observation (2026-07-21)",
    sourceType: "user_observation",
    reliabilityTier: "B",
    trustedFor: ["post_harvest", "education"],
    notTrustedFor: ["lab_result", "legal_regulatory", "diagnosis"],
    notes:
      "Planning observation: controlled drying commonly targets 10-14 days; hot, fast, low-humidity drying may reach an endpoint in 5-7 days with quality concerns; longer than 14 days can occur but is not recommended as routine. Never use elapsed time alone as completion evidence.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "pmc9404914-postharvest-review",
      "pmid-6643-cannabis-storage-light"
    ],
    lastReviewedAt: "2026-07-21"
  },
  {
    id: "official-product-label",
    name: "Official product or safety label",
    sourceType: "manufacturer",
    reliabilityTier: "A",
    trustedFor: ["fertilizer_label", "nutrient_chemistry", "commercial_product"],
    notTrustedFor: ["consumer_review", "diagnosis"],
    notes:
      "Authoritative for the named label version, guaranteed analysis and legal/safety text; not proof of superiority.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "credible-lab-coa",
    name: "Credible batch-specific laboratory COA",
    sourceType: "lab_coa",
    reliabilityTier: "A",
    trustedFor: ["lab_result"],
    notTrustedFor: ["breeder_claim", "diagnosis", "consumer_review"],
    notes: "Valid only for the named lab, method, sample, batch and date.",
    requiresCrossCheck: false,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "manufacturer-site",
    name: "Manufacturer website or datasheet",
    sourceType: "manufacturer",
    reliabilityTier: "B",
    trustedFor: ["fertilizer_label", "device_api", "commercial_product"],
    notTrustedFor: ["consumer_review", "diagnosis"],
    notes:
      "Official specifications/claims; cross-check label, manual or independent performance evidence.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["official-product-label"],
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "breeder-site",
    name: "Official breeder website",
    sourceType: "breeder",
    reliabilityTier: "B",
    trustedFor: ["cultivar_parentage", "breeder_claim"],
    notTrustedFor: ["diagnosis", "lab_result", "consumer_review"],
    notes: "Treat parentage and timing as breeder claims, never guarantees.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "consumer-cultivar-database",
    name: "Consumer cultivar database",
    sourceType: "consumer_database",
    reliabilityTier: "C",
    trustedFor: ["consumer_review", "market_menu"],
    notTrustedFor: ["diagnosis", "nutrient_chemistry", "cultivar_parentage"],
    notes: "Lead and market-language source only.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["breeder-site", "credible-lab-coa"],
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "grower-forum",
    name: "Grow forum, Reddit, Discord or grower video",
    sourceType: "forum",
    reliabilityTier: "C",
    trustedFor: ["consumer_review", "education"],
    notTrustedFor: [
      "diagnosis",
      "legal_regulatory",
      "fertilizer_label",
      "cultivar_parentage"
    ],
    notes: "Anecdotal pattern/lead source. Preserve context and cross-check.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "facebook-grower-groups",
    name: "Facebook grower posts and groups",
    domain: "facebook.com",
    sourceType: "forum",
    reliabilityTier: "C",
    trustedFor: ["qa_evaluation", "photo_quality_guidance"],
    notTrustedFor: [
      "diagnosis",
      "ipm",
      "legal_regulatory",
      "fertilizer_label",
      "cultivar_parentage",
      "lab_result"
    ],
    notes:
      "Candidate question language, evidence leads, and photo-quality failure examples only. Do not scrape or collect automatically without Meta authorization. Do not use private-group content without group access plus creator permission. A post, comment consensus, like count, or image caption is not a confirmed diagnosis. Copy or retain media only after image-level rights, intended-use, privacy, and de-identification review; never use this source for model training.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: [
      "meta-automated-data-collection-terms",
      "uc-ipm",
      "usda-aphis",
      "growpath-method"
    ],
    lastReviewedAt: "2026-07-25"
  },
  {
    id: "usda-ars-image-gallery",
    name: "USDA Agricultural Research Service Image Gallery",
    domain: "ars.usda.gov",
    sourceType: "government",
    reliabilityTier: "A",
    trustedFor: ["qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Rights-cleared IPM evaluation candidates only when the individual asset is marked copyright-free/public domain. Preserve URL, ARS identifier, caption, photographer, original, and review date. Independently verify the organism, visible sign, host, and evaluation label; exclude assets marked otherwise or with ambiguous rights.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["uc-ipm", "usda-aphis", "growpath-method"],
    lastReviewedAt: "2026-08-08"
  },
  {
    id: "usda-ipm-images",
    name: "IPM Images / Bugwood via USDA Ag Data Commons",
    domain: "agdatacommons.nal.usda.gov",
    sourceType: "government",
    reliabilityTier: "A",
    trustedFor: ["qa_evaluation", "photo_quality_guidance", "education"],
    notTrustedFor: ["diagnosis", "lab_result", "legal_regulatory"],
    notes:
      "Government catalog context for public-domain pest, disease, damage, commodity, and biological-control media. Admit only assets with retained individual image page, credit, identifier, rights statement, host, visible sign, and reviewer-confirmed label; collection membership is not app-ready diagnostic ground truth.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["uc-ipm", "usda-aphis", "growpath-method"],
    lastReviewedAt: "2026-08-08"
  },
  {
    id: "inaturalist-licensed-ipm-media",
    name: "iNaturalist licensed observation images for IPM evaluation",
    domain: "inaturalist.org",
    sourceType: "botanical_database",
    reliabilityTier: "C",
    trustedFor: ["qa_evaluation", "photo_quality_guidance"],
    notTrustedFor: ["diagnosis", "ipm", "lab_result", "legal_regulatory"],
    notes:
      "Candidate organism shape, life-stage, host, and field-context media only. Commercial intake requires the individual photo's CC0 or CC BY license; preserve attribution and license metadata. Observation licenses and community/Research Grade status are not image rights or diagnostic ground truth. Exclude NC, ND, all-rights-reserved, missing-license, and ambiguous media.",
    requiresCrossCheck: true,
    preferredCrossCheckSources: ["uc-ipm", "usda-aphis", "growpath-method"],
    lastReviewedAt: "2026-08-08"
  },
  {
    id: "seo-affiliate-blog",
    name: "SEO or affiliate grow blog",
    sourceType: "seo_blog",
    reliabilityTier: "D",
    trustedFor: [],
    notTrustedFor: [
      "diagnosis",
      "ipm",
      "soil_science",
      "nutrient_chemistry",
      "legal_regulatory"
    ],
    notes: "Marketing context only unless independently verified.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "growpath-method",
    name: "GrowPathAI internal method",
    sourceType: "internal_growpath_method",
    reliabilityTier: "A",
    trustedFor: [
      "diagnosis",
      "ipm",
      "soil_science",
      "nutrient_chemistry",
      "grow_history",
      "education"
    ],
    notTrustedFor: ["lab_result", "legal_regulatory"],
    notes:
      "Workflow authority, not a substitute for measurements, labels, laboratories or regulators.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-18"
  },
  {
    id: "user-observation",
    name: "User observation or grow record",
    sourceType: "user_observation",
    reliabilityTier: "B",
    trustedFor: ["diagnosis", "ipm", "consumer_review", "grow_history", "education"],
    notTrustedFor: ["lab_result", "fertilizer_label", "legal_regulatory"],
    notes: "Primary evidence of what was observed; not automatic proof of cause.",
    requiresCrossCheck: true,
    lastReviewedAt: "2026-07-18"
  }
];

export function getSourceEntry(id: string) {
  return sourceRegistry.find((source) => source.id === id);
}

export function sourceSupportsUseCase(
  source: SourceRegistryEntry,
  useCase: SourceUseCase
) {
  return source.trustedFor.includes(useCase) && !source.notTrustedFor.includes(useCase);
}
