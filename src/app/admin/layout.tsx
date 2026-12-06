import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
	title: "Admin",
	robots: { index: false, follow: false },
};

/** The admin's own frame: no site header, footer or smooth scroll. */
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return children;
}
