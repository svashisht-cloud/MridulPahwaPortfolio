import { SplitLetters } from "@/components/fx/SplitLetters";
import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkBrowser } from "@/components/WorkBrowser";
import { getCategory, listCategorySlugs } from "@/lib/data";

// Prerendered for every category with published work. A category that gains
// its first project later renders on its first request, then is cached.
// Anything without published work 404s (and the 404 is cached too).
export const dynamicParams = true;

export async function generateStaticParams() {
	return (await listCategorySlugs()).map((category) => ({ category }));
}

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const data = await getCategory((await params).category);
	return data
		? shareMetadata({
				title: `${data.category.name} portfolio`,
				description: data.category.description || undefined,
				path: `/portfolios/${data.category.slug}`,
			})
		: {};
}

export default async function CategoryPage({ params }: Props) {
	const data = await getCategory((await params).category);
	if (!data) notFound();
	return (
		<div className="work-page">
			<header className="work-page__head">
				<p className="home-kicker">
					<Link href="/portfolios">Portfolios</Link>
				</p>
				<h1 className="page-title">
					<SplitLetters text={data.category.name} />
				</h1>
				{data.category.description && <p className="home-lede">{data.category.description}</p>}
			</header>
			<WorkBrowser projects={data.projects} />
		</div>
	);
}
