import { notFound } from "next/navigation";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Reveal } from "@/components/motion/reveal";
import { db } from "@/lib/db";

const STATIC_SLUGS = ["about", "delivery", "warranty", "privacy", "offer"] as const;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return STATIC_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const page = await db.page.findUnique({ where: { slug } });
  if (!page) return { title: "Страница не найдена" };
  return {
    title: page.metaTitle ?? page.title,
    description: page.metaDescription ?? undefined,
  };
}

export default async function StaticPage({ params }: Props) {
  const { slug } = await params;
  const page = await db.page.findUnique({ where: { slug } });
  if (!page || !page.isPublished) notFound();

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>{page.title}</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Reveal as="article" className="mt-6 max-w-3xl">
        <h1 className="font-heading text-3xl font-bold tracking-tight md:text-5xl">
          {page.title}
        </h1>
        <div className="prose prose-neutral mt-8 max-w-none text-base leading-relaxed">
          {page.content.split("\n").map((para, i) => (
            <p key={i} className="mt-4 first:mt-0">
              {para}
            </p>
          ))}
        </div>
      </Reveal>
    </div>
  );
}
