// raw-sql-unsafe: justified but still in the wrong file
export const q = (db: any, s: string) => db.$queryRawUnsafe(s);
