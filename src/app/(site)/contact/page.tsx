import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import { ContactForm } from "@/components/ContactForm";
import { BrushText } from "@/components/home/BrushText";
import { MediaImage } from "@/components/MediaImage";
import { SocialLinks } from "@/components/SocialIcon";
import { getSettings } from "@/lib/data";
import { CONTACT_COPY, aboutPhoto, whatsappUrl } from "@/lib/site-config";

export const metadata: Metadata = shareMetadata({
	title: "Contact",
	description: "Book a free call, message on WhatsApp, or send an enquiry about your wedding, event or shoot.",
	path: "/contact",
});

interface Way {
	id?: string;
	title: string;
	text: string;
	href: string;
	external: boolean;
	cursor: string;
}

/**
 * Contact: a headline beside the ways to reach Mridul (call, WhatsApp, email:
 * large numbered rows, each shown only when set in the admin), then the
 * enquiry form beside his photo and what happens next. No data beyond the
 * layout's settings.
 */
export default async function ContactPage() {
	const settings = await getSettings();
	const wa = whatsappUrl(settings.whatsapp);
	const photo = aboutPhoto(settings.aboutPhoto);

	const ways: Way[] = [
		...(settings.calendlyUrl
			? [{ id: "book", title: "Book a call", text: "A free 20-minute video call about your idea, dates and budget.", href: settings.calendlyUrl, external: true, cursor: "Book" }]
			: []),
		...(wa ? [{ title: "WhatsApp", text: "Quick question? Fastest for dates and availability.", href: wa, external: true, cursor: "Chat" }] : []),
		...(settings.contactEmail
			? [{ title: "Email", text: settings.contactEmail, href: `mailto:${settings.contactEmail}`, external: false, cursor: "Write" }]
			: []),
		{ id: "enquire", title: "Send an enquiry", text: "Tell me about your day with the form below.", href: "#enquiry", external: false, cursor: "Below" },
	];

	return (
		<div className="contact">
			<section className="contact-hero">
				<div className="contact-hero__text">
					<p className="home-kicker">Contact</p>
					<h1 className="home-headline contact-hero__heading">
						<BrushText text={CONTACT_COPY.heading} />
					</h1>
					<p className="contact-hero__lede">{CONTACT_COPY.lede}</p>
					<p className="contact-hero__status">
						<span className="contact-hero__dot" aria-hidden="true" />
						{CONTACT_COPY.reply}
					</p>
					<SocialLinks socials={settings.socials} className="contact-hero__socials" size={20} />
				</div>

				<ol className="contact-ways">
					{ways.map((w, i) => (
						<li key={w.title} id={w.id} className="contact-ways__item">
							<a
								className="contact-way"
								href={w.href}
								data-cursor={w.cursor}
								{...(w.external && { target: "_blank", rel: "noopener noreferrer" })}
							>
								<span className="contact-way__num" aria-hidden="true">
									{String(i + 1).padStart(2, "0")}
								</span>
								<span className="contact-way__body">
									<span className="contact-way__title">{w.title}</span>
									<span className="contact-way__text">{w.text}</span>
								</span>
								<span className="contact-way__arrow" aria-hidden="true">
									{w.href.startsWith("#") ? "↓" : "↗"}
								</span>
							</a>
						</li>
					))}
				</ol>
			</section>

			<section id="enquiry" className="contact-enquiry" aria-labelledby="enquiry-heading">
				<div className="contact-enquiry__side">
					<figure className="contact-print">
						<div className="contact-print__photo" style={{ "--focus": photo.focus } as React.CSSProperties}>
							<MediaImage media={photo.media} sizes="(min-width: 1000px) 320px, 60vw" className="contact-print__img" />
						</div>
						<figcaption>{settings.siteName}</figcaption>
					</figure>
					<div>
						<h2 id="enquiry-heading" className="about-section-title contact-enquiry__heading">
							<BrushText text={CONTACT_COPY.formHeading} />
						</h2>
						<ol className="contact-next">
							{CONTACT_COPY.steps.map((s, i) => (
								<li key={s.title}>
									<span className="contact-next__num">{String(i + 1).padStart(2, "0")}</span>
									<strong>{s.title}</strong>
									<p>{s.text}</p>
								</li>
							))}
						</ol>
					</div>
				</div>
				<div className="contact-enquiry__card">
					<ContactForm />
				</div>
			</section>
		</div>
	);
}
