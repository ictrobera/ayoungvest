// A dependency the API needs to serve requests (PM0.2-S07). `check` rejects when it is unreachable.
export interface DependencyProbe {
  readonly name: string;
  check(): Promise<void>;
}
