"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ProductCarousel,
  ProductCarouselItem,
} from "@/components/product-carousel";
import { formatPrice } from "@/lib/money";

const KEY = "alex:recently-viewed";
const MAX = 10;

export type RecentlyViewedItem = {
  id: string;
  slug: string;
  name: string;
  imageUrl?: string;
  basePrice: number;
};

function read(): RecentlyViewedItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(items: RecentlyViewedItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
}

export function TrackView({ item }: { item: RecentlyViewedItem }) {
  useEffect(() => {
    const list = read().filter((i) => i.id !== item.id);
    list.unshift(item);
    write(list);
  }, [item]);
  return null;
}

export function RecentlyViewed({ excludeId }: { excludeId?: string }) {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const [inView, setInView] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    setItems(read().filter((i) => i.id !== excludeId));
  }, [excludeId]);

  // Lazy-mount via IntersectionObserver — until the section nears the
  // viewport we render only a placeholder, so the up-to-10 thumbnail
  // images never get fetched on PDPs the user doesn't scroll to.
  useEffect(() => {
    if (!mounted || inView) return;
    const target = sentinelRef.current;
    if (!target || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    io.observe(target);
    return () => io.disconnect();
  }, [mounted, inView]);

  if (!mounted || items.length === 0) return null;
  if (!inView) {
    return <div ref={sentinelRef} aria-hidden className="min-h-[1px]" />;
  }

  return (
    <ProductCarousel title="Вы недавно смотрели" itemMinWidth={200}>
      {items.map((item) => (
        <ProductCarouselItem key={item.id} className="h-full">
          <Link
            href={`/p/${item.slug}`}
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card card-hover"
          >
            <div className="relative aspect-[4/3] bg-secondary/40">
              {item.imageUrl && (
                <Image
                  src={item.imageUrl}
                  alt={item.name}
                  fill
                  sizes="240px"
                  className="object-cover"
                />
              )}
            </div>
            <div className="flex flex-1 flex-col p-3">
              {/* `min-h-8` reserves two lines of text for the title so cards
                  with single-line names don't shrink and break the grid's
                  visual rhythm. Price stays bottom-pinned via `mt-auto`. */}
              <p className="line-clamp-2 min-h-8 text-xs font-medium leading-snug">
                {item.name}
              </p>
              <p className="mt-auto pt-1 font-heading text-sm font-bold tabular-nums">
                {formatPrice(item.basePrice)}
              </p>
            </div>
          </Link>
        </ProductCarouselItem>
      ))}
    </ProductCarousel>
  );
}
