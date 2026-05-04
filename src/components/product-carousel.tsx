"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  children: React.ReactNode;
  // Per-item width on desktop. Auto-shrinks on mobile.
  itemMinWidth?: number;
  className?: string;
};

// Horizontal scroll carousel — Wildberries / Ozon / Apple Store pattern.
// Drag/swipe on touch, arrows on desktop, scroll-snap for tidy stops.
// Doesn't care how many items: 1 fits, 20 still scrolls smoothly.
export function ProductCarousel({
  title,
  children,
  itemMinWidth = 240,
  className,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const update = () => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    update();
    const el = trackRef.current;
    if (!el) return;
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  function scrollBy(direction: 1 | -1) {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.max(itemMinWidth + 16, el.clientWidth * 0.85);
    el.scrollBy({ left: amount * direction, behavior: "smooth" });
  }

  return (
    <section className={cn("mt-16 md:mt-24", className)}>
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
          {title}
        </h2>
        <div className="hidden gap-2 md:flex">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!canScrollLeft}
            onClick={() => scrollBy(-1)}
            aria-label="Назад"
            className="size-10 rounded-full disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!canScrollRight}
            onClick={() => scrollBy(1)}
            aria-label="Вперёд"
            className="size-10 rounded-full disabled:opacity-40"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div
        ref={trackRef}
        className={cn(
          "mt-6 -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 md:gap-5",
          // Hide scrollbar visually; keyboard scroll still works.
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        )}
        style={
          {
            "--carousel-min": `${itemMinWidth}px`,
          } as React.CSSProperties
        }
      >
        {children}
      </div>
    </section>
  );
}

// Uniform wrapper for a single item — applies width + scroll-snap.
export function ProductCarouselItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "shrink-0 snap-start w-[60vw] sm:w-64 md:w-[var(--carousel-min,240px)]",
        className
      )}
    >
      {children}
    </div>
  );
}
