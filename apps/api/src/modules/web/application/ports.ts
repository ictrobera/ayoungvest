// The web app's built files on the same server (PP1.14-Y5, D-666).
export type WebDist = {
  /** index.html, or null when it can't be read. */
  index(): Promise<string | null>;
  /** The web's security headers, or null when the file is missing or malformed. */
  headers(): Promise<Record<string, string> | null>;
};
