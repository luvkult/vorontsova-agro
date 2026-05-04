"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type GalleryImage = {
  id: string;
  url: string;
  alt: string | null;
};

type Props = {
  images: GalleryImage[];
  productName: string;
  badges?: {
    discount: number | null;
    isHit: boolean;
    isNew: boolean;
  };
};

export function ProductGallery({ images, productName, badges }: Props) {
  const [active, setActive] = useState(0);
  const main = images[active] ?? images[0];
  const showThumbs = images.length > 1;

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-border bg-secondary/40">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={main?.id ?? "empty"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            {main && (
              <Image
                src={main.url}
                alt={main.alt ?? productName}
                fill
                // `priority` only on the first frame — when the user clicks a
                // thumbnail Next would otherwise emit duplicate preload hints
                // and a console warning on every swap.
                priority={active === 0}
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            )}
          </motion.div>
        </AnimatePresence>

        {badges && (
          <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
            {badges.discount && (
              <Badge className="h-auto rounded-md border-0 bg-red-600 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white shadow-sm">
                −{badges.discount}%
              </Badge>
            )}
            {badges.isHit && (
              <Badge className="h-auto rounded-md border-0 bg-ochre px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white shadow-sm">
                Хит
              </Badge>
            )}
            {badges.isNew && (
              <Badge className="h-auto rounded-md border-0 bg-emerald-600 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white shadow-sm">
                Новинка
              </Badge>
            )}
          </div>
        )}
      </div>

      {showThumbs && (
        <div className="flex flex-wrap gap-2">
          {images.map((img, i) => {
            const isActive = i === active;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Фото ${i + 1}`}
                aria-current={isActive}
                className={cn(
                  "relative size-20 shrink-0 overflow-hidden rounded-xl border bg-secondary/40 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isActive
                    ? "border-foreground shadow-md"
                    : "border-border opacity-70 hover:border-foreground/50 hover:opacity-100"
                )}
              >
                <Image
                  src={img.url}
                  alt={img.alt ?? productName}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
