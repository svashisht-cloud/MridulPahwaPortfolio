import type { Metadata } from "next";
import { ADMIN_THEME_SCRIPT } from "@/lib/theme";
import "./admin.css";

export const metadata: Metadata = {
	title: "Admin",
	robots: { index: false, follow: false },
};

/** The admin's own frame: no site header, footer or smooth scroll. Its theme is set before it draws. */
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<>
			<script dangerouslySetInnerHTML={{ __html: ADMIN_THEME_SCRIPT }} />
			{children}
		</>
	);
}
