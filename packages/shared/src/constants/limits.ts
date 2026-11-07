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
} as const);
