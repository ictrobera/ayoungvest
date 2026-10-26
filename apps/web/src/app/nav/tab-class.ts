// Shared look of a bottom tab (links and the More button): icon over a 12 px label (never smaller)
// with no side padding, so "Marketplace" fits a 72 px tab at 360 px; longer text truncates with an
// ellipsis instead of overflowing (UI-06). At least 44 px tall (ACC-A-01).
export const TAB_CLASS =
  'flex h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset aria-[current=page]:font-medium aria-[current=page]:text-primary';
