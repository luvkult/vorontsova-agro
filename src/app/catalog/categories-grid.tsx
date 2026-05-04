"use client";

import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { productsWord } from "@/lib/format";

type Child = {
  id: string;
  slug: string;
  name: string;
};

export type CategoryCard = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  productsCount: number;
  children: Child[];
};

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0.04 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function CategoriesGrid({ items }: { items: CategoryCard[] }) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-2 md:gap-6 lg:grid-cols-3"
    >
      {items.map((cat) => (
        <motion.div key={cat.id} variants={itemVariants} className="h-full">
          <article className="group relative flex h-full flex-col rounded-2xl border border-border bg-card p-4 sm:rounded-3xl sm:p-6 md:p-7 card-hover">
            <div className="flex items-start justify-between gap-2">
              <span className="heading-eyebrow text-[10px] sm:text-xs">
                {productsWord(cat.productsCount)}
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ochre sm:size-5" />
            </div>
            <h2 className="mt-6 font-heading text-base font-bold leading-tight hyphens-auto break-words sm:mt-8 sm:text-xl md:text-2xl">
              <Link
                href={`/catalog/${cat.slug}`}
                className="after:absolute after:inset-0"
              >
                {cat.name}
              </Link>
            </h2>
            {cat.description && (
              <p className="mt-2 hidden text-sm leading-relaxed text-muted-foreground sm:mt-3 sm:line-clamp-3 sm:block">
                {cat.description}
              </p>
            )}
            {cat.children.length > 0 && (
              <ul className="mt-4 hidden flex-wrap gap-1.5 sm:mt-5 sm:flex">
                {cat.children.slice(0, 5).map((child) => (
                  <li key={child.id}>
                    <Link
                      href={`/catalog/${child.slug}`}
                      className="relative z-10 inline-flex h-7 items-center rounded-full bg-secondary px-3 text-xs font-medium transition-colors hover:bg-foreground hover:text-background"
                    >
                      {child.name}
                    </Link>
                  </li>
                ))}
                {cat.children.length > 5 && (
                  <li className="inline-flex items-center px-3 py-1 text-xs text-muted-foreground">
                    + ещё {cat.children.length - 5}
                  </li>
                )}
              </ul>
            )}
          </article>
        </motion.div>
      ))}
    </motion.div>
  );
}
