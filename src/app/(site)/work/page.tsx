import { SplitLetters } from "@/components/fx/SplitLetters";
import type { Metadata } from "next";
import { WorkBrowser } from "@/components/WorkBrowser";
import { listProjects } from "@/lib/data";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
	return (
		<div className="work-page">
			<header className="work-page__head">
				<p className="home-kicker">Selected work</p>
				<h1 className="home-headline">
					<SplitLetters text="Projects" />
				</h1>
			</header>
			<WorkBrowser projects={await listProjects()} filters />
		</div>
	);
}
