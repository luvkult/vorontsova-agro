"use client";

import { motion, type Variants } from "framer-motion";
import { ProductCard } from "@/components/product-card";

export type CatalogItem = {
  id: string;
  slug: string;
  name: string;
  basePrice: number;
  comparePrice: number | null;
  isHit: boolean;
  isNew: boolean;
  ratingAvg: number;
  ratingCount: number;
  images: { url: string }[];
  brand: { name: string } | null;
  category: { name: string } | null;
  variants: { stock: number }[];
};

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04, delayChildren: 0.04 },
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

export function CatalogGrid({ items }: { items: CatalogItem[] }) {
  if (items.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-dashed border-border bg-card/40 p-12 text-center text-muted-foreground"
      >
        Ничего не нашлось. Попробуйте изменить фильтры.
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-3 xl:grid-cols-4"
    >
      {items.map((p) => {
        const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
        return (
          <motion.div key={p.id} variants={itemVariants} className="h-full">
            <ProductCard
              productId={p.id}
              slug={p.slug}
              name={p.name}
              basePrice={p.basePrice}
              comparePrice={p.comparePrice}
              imageUrl={p.images[0]?.url}
              brandName={p.brand?.name}
                categoryName={p.category?.name}
              ratingAvg={p.ratingAvg}
              ratingCount={p.ratingCount}
              isHit={p.isHit}
              isNew={p.isNew}
              inStock={totalStock > 0}
              stock={totalStock}
            />
          </motion.div>
        );
      })}
    </motion.div>
  );
}
