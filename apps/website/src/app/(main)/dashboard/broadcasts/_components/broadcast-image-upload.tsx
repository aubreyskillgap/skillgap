'use client';

import { ImagePlus, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Label } from '@/components/ui/label';
import { useUploadBroadcastImage } from '@/hooks/api/queries/use-broadcasts';

interface BroadcastImageUploadProps {
  value?: string;
  onChange: (url?: string) => void;
}

/**
 * Optional Cloudinary image upload (D-08). Mirrors the
 * `category-form-dialog.tsx` file-input block: a hidden input over a dashed
 * preview tile, client-side FileReader preview, and an icon-only remove button
 * with an accessible label. No external URL text field.
 */
export function BroadcastImageUpload({ value, onChange }: BroadcastImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(value ?? null);
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadBroadcastImage();

  // Re-sync when the form value changes externally (e.g. `form.reset()` after a
  // successful send) so the tile never shows a stale image (WR-08).
  useEffect(() => {
    setPreview(value ?? null);
  }, [value]);

  const handleFile = async (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);

    try {
      const result = await upload.mutateAsync(file);
      onChange(result.url);
    } catch {
      setPreview(null);
      onChange(undefined);
    }
  };

  const remove = () => {
    setPreview(null);
    onChange(undefined);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-32 w-full overflow-hidden rounded-lg border border-dashed bg-muted">
        {preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Broadcast preview" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={remove}
              aria-label="Remove image"
              className="absolute right-1 top-1 rounded-full bg-destructive p-1 text-destructive-foreground hover:bg-destructive/90"
            >
              <X className="h-3 w-3" />
            </button>
          </>
        ) : (
          <div className="flex h-full items-center justify-center">
            {upload.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            ) : (
              <ImagePlus className="h-8 w-8 text-muted-foreground" />
            )}
          </div>
        )}
        <input
          ref={inputRef}
          id="broadcast-image"
          type="file"
          accept="image/*"
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            void handleFile(file);
          }}
        />
      </div>
      <Label htmlFor="broadcast-image" className="cursor-pointer text-xs text-primary hover:underline">
        Upload image
      </Label>
      <p className="text-xs text-muted-foreground">Optional. PNG or JPG, shown in the notification.</p>
    </div>
  );
}
