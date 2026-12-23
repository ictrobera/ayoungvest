import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';

// Square crop for the profile photo (PP1.3-S15, PRF-07). Move the photo by dragging (mouse or one
// finger) or with the arrow keys; zoom with the slider, two fingers, or + and -. "Use as is" sends
// the original and the server crops the centre. The crop is drawn on a canvas, at most 1024 px,
// so even very large photos upload small.

const VIEW = 256; // the crop square on screen, in CSS px
const OUT_MAX = 1024;
const ZOOM_MAX = 3;
const STEP = 10;

type Crop = { x: number; y: number; zoom: number };
type Size = { w: number; h: number };

/** Keeps the photo covering the whole square. */
function clamp(crop: Crop, size: Size): Crop {
  const zoom = Math.min(Math.max(crop.zoom, 1), ZOOM_MAX);
  const scale = (VIEW / Math.min(size.w, size.h)) * zoom;
  const maxX = (size.w * scale - VIEW) / 2;
  const maxY = (size.h * scale - VIEW) / 2;
  return {
    zoom,
    x: Math.min(Math.max(crop.x, -maxX), maxX),
    y: Math.min(Math.max(crop.y, -maxY), maxY),
  };
}

/** The cropped square as a JPEG; the server turns it into WebP (S06). */
function render(image: HTMLImageElement, size: Size, crop: Crop): Promise<Blob | null> {
  const scale = (VIEW / Math.min(size.w, size.h)) * crop.zoom;
  const side = VIEW / scale;
  const out = Math.round(Math.min(OUT_MAX, side));
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const left = size.w / 2 - crop.x / scale - side / 2;
  const top = size.h / 2 - crop.y / scale - side / 2;
  canvas.getContext('2d')?.drawImage(image, left, top, side, side, 0, 0, out, out);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
}

export function CropDialog({
  file,
  onCancel,
  onDone,
}: {
  file: File;
  onCancel: () => void;
  onDone: (photo: Blob) => void;
}) {
  const { t } = useTranslation(['profile', 'common']);
  const imageRef = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, zoom: 1 });
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  // The photo's URL lives exactly as long as the <img>: made when it attaches, revoked when it
  // detaches (a React 19 ref clean-up). It sits in the dialog's portal, so an effect can run before it
  // exists, and a URL made once and revoked in an effect's clean-up broke under StrictMode, which
  // runs that clean-up at once in development: Save stayed disabled (D-685).
  const attachPhoto = useCallback(
    (image: HTMLImageElement | null) => {
      imageRef.current = image;
      if (!image) return;
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => {
        imageRef.current = null;
        URL.revokeObjectURL(url);
      };
    },
    [file],
  );

  const update = (next: Crop) => size && setCrop(clamp(next, size));
  const onKeyDown = (event: React.KeyboardEvent) => {
    const moves: Record<string, Partial<Crop>> = {
      ArrowLeft: { x: crop.x - STEP },
      ArrowRight: { x: crop.x + STEP },
      ArrowUp: { y: crop.y - STEP },
      ArrowDown: { y: crop.y + STEP },
      '+': { zoom: crop.zoom + 0.1 },
      '=': { zoom: crop.zoom + 0.1 },
      '-': { zoom: crop.zoom - 0.1 },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    update({ ...crop, ...move });
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const seen = pointersRef.current;
    const last = seen.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    if (seen.size === 2) {
      // Pinch: zoom by how much the distance between the two fingers changed.
      const other = [...seen.entries()].find(([id]) => id !== event.pointerId)![1];
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0) update({ ...crop, zoom: (crop.zoom * after) / before });
    } else {
      update({ ...crop, x: crop.x + now.x - last.x, y: crop.y + now.y - last.y });
    }
    seen.set(event.pointerId, now);
  };
  const release = (event: React.PointerEvent) => pointersRef.current.delete(event.pointerId);
  const save = async () => {
    const blob = imageRef.current && size ? await render(imageRef.current, size, crop) : null;
    onDone(blob ?? file);
  };
  const scale = size ? (VIEW / Math.min(size.w, size.h)) * crop.zoom : 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('profile:photo.cropTitle')}</DialogTitle>
          <DialogDescription>{t('profile:photo.cropHint')}</DialogDescription>
        </DialogHeader>
        <div
          role="group"
          tabIndex={0}
          aria-label={t('profile:photo.cropArea')}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          }}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
          className="relative mx-auto touch-none overflow-hidden rounded-md bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          style={{ width: VIEW, height: VIEW }}
        >
          <img
            ref={attachPhoto}
            alt=""
            draggable={false}
            onLoad={(event) =>
              setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })
            }
            className="absolute top-1/2 left-1/2 max-w-none select-none"
            style={
              size
                ? {
                    width: size.w * scale,
                    height: size.h * scale,
                    transform: `translate(calc(-50% + ${crop.x}px), calc(-50% + ${crop.y}px))`,
                  }
                : { visibility: 'hidden' }
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="crop-zoom">{t('profile:photo.zoom')}</Label>
          <input
            id="crop-zoom"
            type="range"
            min={1}
            max={ZOOM_MAX}
            step={0.01}
            value={crop.zoom}
            onChange={(event) => update({ ...crop, zoom: Number(event.target.value) })}
            className="h-11 w-full accent-primary"
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="button" variant="outline" onClick={() => onDone(file)}>
            {t('profile:photo.useAsIs')}
          </Button>
          <Button type="button" disabled={!size} onClick={() => void save()}>
            {t('profile:photo.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
