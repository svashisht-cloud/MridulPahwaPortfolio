import type { Metadata } from "next";
import { ProjectGrid } from "@/components/ProjectGrid";
import { getPublishedProjects } from "@/lib/projects";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
	return (
		<div className="page-column">
			<h1 className="page-title">Projects</h1>
			<ProjectGrid projects={getPublishedProjects()} />
		</div>
	);
}
