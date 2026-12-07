/** Small line icons for the common social networks, matched by the setting's label; null when unknown. */
const PATHS: Record<string, React.ReactNode> = {
	instagram: (
		<>
			<rect x="3.5" y="3.5" width="17" height="17" rx="5" />
			<circle cx="12" cy="12" r="4" />
			<circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
		</>
	),
	youtube: (
		<>
			<rect x="2.5" y="5.5" width="19" height="13" rx="4" />
			<path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none" />
		</>
	),
	facebook: <path d="M14 8.5h2.5V5H14a4 4 0 0 0-4 4v2H8v3.5h2V21h3.5v-6.5H16l.5-3.5h-3V9.5a1 1 0 0 1 1-1z" />,
	linkedin: (
		<>
			<rect x="3.5" y="3.5" width="17" height="17" rx="2" />
			<path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13a2.5 2.5 0 0 1 5 0v3" />
		</>
	),
	vimeo: <path d="M3 8.5l1 1.2s2-1.5 2.6-.7c.6.7 2.6 8.6 3.4 9.8.8 1.3 2.5 1.2 4.1-.5C15.8 16.6 21 11 21 7.3c0-3.5-4.5-2.6-6.4 1.3 1.9-1.1 2.9.4 1.9 2.4-1 1.9-1.9 3.2-2.4 3.2s-.9-1.3-1.5-3.7C12 8 11.9 4 9.5 4.4 7.2 4.8 3 8.5 3 8.5z" />,
	behance: <path d="M3 6.5h5a2.6 2.6 0 0 1 0 5.2H3zM3 11.7h5.6a2.9 2.9 0 0 1 0 5.8H3zM14.5 13.5h6.5a3.25 3.25 0 1 0-1 2.6M15 7.2h4.5" />,
	tiktok: <path d="M14 3.5v11.2a3.3 3.3 0 1 1-3.3-3.3M14 3.5c.4 2.6 2.2 4.2 4.8 4.4" />,
	x: <path d="M4 4l16 16M20 4L4 20" />,
	twitter: <path d="M4 4l16 16M20 4L4 20" />,
};

export function SocialIcon({ label, size = 18 }: { label: string; size?: number }) {
	const path = PATHS[label.trim().toLowerCase()];
	if (!path) return null;
	return (
		<svg
			viewBox="0 0 24 24"
			width={size}
			height={size}
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			{path}
		</svg>
	);
}

/** Icon links (text when there is no icon for the label). */
export function SocialLinks({ socials, className, size }: { socials: { label: string; url: string }[]; className?: string; size?: number }) {
	if (socials.length === 0) return null;
	return (
		<ul className={className}>
			{socials.map((s) => (
				<li key={s.url + s.label}>
					<a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label} title={s.label}>
						<SocialIcon label={s.label} size={size} /> {!PATHS[s.label.trim().toLowerCase()] && <span>{s.label}</span>}
					</a>
				</li>
			))}
		</ul>
	);
}
