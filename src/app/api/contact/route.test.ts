import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const { env, send } = vi.hoisted(() => {
	const send = vi.fn();
	return { send, env: { SEND_EMAIL: { send }, CONTACT_FROM_EMAIL: "", CONTACT_TO_EMAIL: "" } };
});
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env }) }));

const enquiry = () => new Request("https://portfolio.test/api/contact", {
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify({ name: "Riya", email: "riya@customer.test", message: "Is your studio available next month?" }),
});

describe("enquiry delivery", () => {
	beforeEach(() => {
		env.CONTACT_FROM_EMAIL = "site@studio.test";
		env.CONTACT_TO_EMAIL = "inbox@studio.test";
		send.mockReset();
	});

	it("exposes availability and sends an enquiry with the visitor as reply-to", async () => {
		expect(await (await GET()).json()).toEqual({ available: true });
		expect((await POST(enquiry())).status).toBe(200);
		expect(send).toHaveBeenCalledWith(expect.objectContaining({
			from: { email: "site@studio.test", name: "Portfolio contact form" },
			to: "inbox@studio.test", replyTo: { email: "riya@customer.test", name: "Riya" },
		}));
	});

	it.each(["", "bad-address", "contact@example.com"])("disables delivery for an unconfigured sender %j", async (address) => {
		env.CONTACT_FROM_EMAIL = address;
		expect(await (await GET()).json()).toEqual({ available: false });
		expect((await POST(enquiry())).status).toBe(503);
		expect(send).not.toHaveBeenCalled();
	});
});
