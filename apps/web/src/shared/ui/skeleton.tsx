import { cn } from '@/shared/lib/cn';

// Neutral grey (muted), a loading convention independent of the brand palette (founder, D-203).
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

export { Skeleton };
