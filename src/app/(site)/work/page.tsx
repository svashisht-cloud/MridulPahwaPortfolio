import { SplitLetters } from "@/components/fx/SplitLetters";
import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import { WorkBrowser } from "@/components/WorkBrowser";
import { listProjects } from "@/lib/data";

export const metadata: Metadata = shareMetadata({ title: "Projects", description: "Every wedding, event and shoot by Mridul Pahwa, in one place.", path: "/work" });

export default async function ProjectsPage() {
	return (
		<div className="work-page">
			<header className="work-page__head">
				<p className="home-kicker">Selected work</p>
				<h1 className="page-title">
					<SplitLetters text="Projects" />
				</h1>
			</header>
			<WorkBrowser projects={await listProjects()} filters />
		</div>
	);
}
