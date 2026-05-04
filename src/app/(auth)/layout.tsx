import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="container-page py-10 md:py-16 lg:py-20">
      <div className="mx-auto w-full max-w-md">
        <div className="flex justify-center">
          <BrandLogo size={48} />
        </div>
        <div className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-sm md:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
