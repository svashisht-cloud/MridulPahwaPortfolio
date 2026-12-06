import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectGrid } from "@/components/ProjectGrid";
import { getCategories, getCategory } from "@/lib/projects";

// Static: one page per category with published work; anything else 404s.
export const dynamicParams = false;

export function generateStaticParams() {
	return getCategories().map((c) => ({ category: c.slug }));
}

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const c = getCategory((await params).category);
	return c ? { title: `${c.label} portfolio` } : {};
}

export default async function CategoryPage({ params }: Props) {
	const category = getCategory((await params).category);
	if (!category) notFound();
	return (
		<div className="page-column">
			<p className="page-kicker">
				<Link href="/portfolios">Portfolios</Link>
			</p>
			<h1 className="page-title">{category.label}</h1>
			<ProjectGrid projects={category.projects} />
		</div>
	);
}
