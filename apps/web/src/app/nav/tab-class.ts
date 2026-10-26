// Shared look of a bottom tab (links and the More button): icon over a 12 px label (never smaller)
// with no side padding and slightly tighter letter-spacing, so "Marketplace" and "Opportunities"
// fit a 72 px tab at 360 px, also when bold as the active tab (founder, 2026-10-26). Longer text
// (other languages) truncates with an ellipsis instead of overflowing (UI-06). At least 44 px tall.
export const TAB_CLASS =
  'flex h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 text-xs tracking-[-0.03em] text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset aria-[current=page]:font-medium aria-[current=page]:text-primary';
