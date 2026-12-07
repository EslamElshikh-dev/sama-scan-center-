// Verified administrative report, issued 2026-09-29. These values are a fixed snapshot,
// not a live provider response. Keep periods and provenance beside every comparison.
export const snapshot = {
  search: {
    through: "2026-09-29", clicks: 16, impressions: 741, ctr: 2.16, position: 7.71,
    week: { previous: { from: "2026-09-12", to: "2026-09-18", clicks: 10, impressions: 261 }, current: { from: "2026-09-19", to: "2026-09-25", clicks: 5, impressions: 342 } },
  },
  posts: { count: 13, callCta: 4, learnMoreCta: 9, through: "2026-09-29" },
} as const;
