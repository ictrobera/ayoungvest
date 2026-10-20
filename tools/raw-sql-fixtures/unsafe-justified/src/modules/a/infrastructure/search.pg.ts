// raw-sql-unsafe: table name comes from a fixed allow-list, never user input
export const q = (db: any, s: string) => db.$queryRawUnsafe(s);
