// One key per pair of members, whoever started (PP1.5): the two IDs, smaller first.
export const pairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);
