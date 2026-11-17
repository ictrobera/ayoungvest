// Numeric limits (plan §2.1, §13.1 item 11). Nested objects are frozen too (PM0.1-S01 decision).
const deepFreeze = <T extends object>(value: T): Readonly<T> => {
  for (const nested of Object.values(value)) {
    if (nested && typeof nested === 'object') deepFreeze(nested as object);
  }
  return Object.freeze(value);
};

export const limits = deepFreeze({
  pagination: { defaultLimit: 20, maxLimit: 50 },
  http: { jsonBodyLimitBytes: 102_400 },
  // Identity (PM P1.1-S02, ACC-01): password length in Unicode code points; display name length.
  auth: { passwordMin: 10, passwordMax: 128, nameMax: 100 },
  // Profiles (PP1.3-S01, PRF-01, PRF-02): field lengths in characters, and count caps enforced
  // on the server (D-i).
  profile: {
    nameMax: 100,
    headlineMax: 120,
    bioMax: 2_000,
    statusLineMax: 100,
    cityMax: 100,
    links: { max: 10, labelMax: 60, urlMax: 2_048 },
    skills: { max: 30, nameMax: 60 },
    languagesMax: 15,
    tagsPerKindMax: 15,
    experiencesMax: 50,
    educationsMax: 50,
    publicationsMax: 100,
    entryTitleMax: 150,
    entryDescriptionMax: 1_000,
  },
  // Projects (PP1.6-S01, PRJ-01, PRJ-04, PRJ-05; D-295 A-2): lengths in characters, counts and
  // file sizes enforced on the server.
  project: {
    titleMax: 120,
    summaryMax: 160,
    longTextMax: 2_000, // problem, solution, target users
    evidenceMax: 3_000,
    cityMax: 100,
    links: { max: 10, labelMax: 60, urlMax: 2_048 },
    extraSectorsMax: 2, // plus the one required primary sector
    supportNeededMax: 11,
    impactTagsMax: 5,
    skillsMax: 20,
    imagesMax: 10,
    documentsMax: 3,
    fileBytesMax: 10 * 1024 * 1024,
  },
  /** Project teams (PP1.7-S01, PRJ-10–12, A-1). The team cap itself is server config (TEAM_CAP). */
  team: {
    roleTitleMax: 80,
    joinMessageMax: 500,
    declineNoteMax: 200,
    contributionMax: 300,
  },
  /**
   * Posts, project updates and comments (PP1.8-S01, NET-05, NET-07, PRJ-08). Mention caps and
   * retention periods are server config (MENTIONS_PER_ITEM, MENTIONS_PER_DAY, ...).
   */
  content: {
    postMax: 3_000,
    updateMax: 3_000,
    commentMax: 2_000,
    linksPerPost: 5,
    linkUrlMax: 2_048,
    imagesPerItem: 4,
    imageBytesMax: 10 * 1024 * 1024,
    featuredMax: 10,
  },
} as const);
