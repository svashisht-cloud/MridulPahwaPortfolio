import type { Metadata } from "next";
import { ProjectGrid } from "@/components/ProjectGrid";
import { listProjects } from "@/lib/data";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
	return (
		<div className="page-column">
			<h1 className="page-title">Projects</h1>
			<ProjectGrid projects={await listProjects()} />
		</div>
	);
}
