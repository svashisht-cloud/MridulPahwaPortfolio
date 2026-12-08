import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { getSettings } from "@/lib/data";
import { whatsappUrl } from "@/lib/site-config";

export const metadata: Metadata = {
	title: "Contact",
	description: "Book a call, message on WhatsApp, or send an enquiry.",
};

export default async function ContactPage() {
	const settings = await getSettings();
	const wa = whatsappUrl(settings.whatsapp);
	return (
		<div className="page-column contact">
			<h1 className="page-title">Contact</h1>
			<p className="contact__lede">
				Planning a shoot, a film, or something in between? Pick whichever is easiest. I usually reply within a day.
			</p>

			<div className="contact__options">
				{settings.contactEmail && (
					<section className="contact__card">
						<h2>Email me</h2>
						<a className="btn btn--dark" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>
					</section>
				)}
				{settings.calendlyUrl && (
					<section id="book" className="contact__card">
						<h2>Book a call with me</h2>
						<p>A free 20-minute video call to talk through your idea, dates and budget.</p>
						<a className="btn btn--dark" href={settings.calendlyUrl} target="_blank" rel="noopener noreferrer">
							Choose a time
						</a>
					</section>
				)}
				{wa && (
					<section className="contact__card">
						<h2>Message me on WhatsApp</h2>
						<p>Quick question? Reach me directly. Fastest for dates and availability.</p>
						<a className="btn btn--whatsapp" href={wa} target="_blank" rel="noopener noreferrer">
							<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
								<path
									fill="currentColor"
									d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.2z"
								/>
							</svg>
							Chat on WhatsApp
						</a>
					</section>
				)}
			</div>

			<section className="contact__form-wrap" aria-labelledby="enquiry-heading">
				<h2 id="enquiry-heading">Send an enquiry</h2>
				<ContactForm />
			</section>
		</div>
	);
}
