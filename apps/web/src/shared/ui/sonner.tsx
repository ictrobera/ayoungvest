'use client';

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

import { toasterMounted } from './toast';

import { useTheme } from '@/shared/theme/ThemeProvider';

// 44 px touch targets for toast buttons (ACC-A-01); sonner's own are 24 px (PM0.3-S09).
const toastOptions: ToasterProps['toastOptions'] = {
  classNames: { actionButton: 'min-h-11', cancelButton: 'min-h-11' },
};

const Toaster = ({ ...props }: ToasterProps) => {
  // Our ThemeProvider replaces next-themes (PM0.3-S01).
  const { resolvedTheme } = useTheme();
  // Loaded on the first toast (M0.3 bundle follow-up, toast.tsx), which waits for this.
  useEffect(() => toasterMounted(), []);

  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />,
      }}
      toastOptions={toastOptions}
      style={
        {
          '--normal-bg': 'var(--card)',
          '--normal-text': 'var(--card-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
