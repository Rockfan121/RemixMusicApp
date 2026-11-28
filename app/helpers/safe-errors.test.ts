// @vitest-environment node

import {
	isTimeoutError,
	readJsonOrNull,
	upstreamErrorResponse,
} from "@/helpers/safe-errors";

describe("isTimeoutError", () => {
	it.each([
		new DOMException("x", "TimeoutError"),
		new DOMException("x", "AbortError"),
		Object.assign(new Error("x"), { code: "ETIMEDOUT" }),
	])("detects %s", (error) => {
		expect(isTimeoutError(error)).toBe(true);
	});

	it.each([
		new Error("timeout in message only"),
		"TimeoutError",
		null,
		undefined,
		42,
		{},
	])("rejects %j", (error) => {
		expect(isTimeoutError(error)).toBe(false);
	});
});

describe("upstreamErrorResponse", () => {
	beforeEach(() => {
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	it("maps a generic failure to 502 and hides the message", async () => {
		const res = upstreamErrorResponse("ctx", new Error("secret"), "Generic");

		expect(res.status).toBe(502);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		expect(await res.json()).toEqual({ error: "Generic" });
	});

	it("maps a timeout to 504", () => {
		const res = upstreamErrorResponse(
			"ctx",
			new DOMException("x", "TimeoutError"),
			"Generic",
		);

		expect(res.status).toBe(504);
	});
});

describe("readJsonOrNull", () => {
	it("parses valid JSON", async () => {
		expect(await readJsonOrNull(Response.json({ a: 1 }))).toEqual({ a: 1 });
	});

	it("returns null for malformed JSON instead of throwing", async () => {
		expect(await readJsonOrNull(new Response("<html>oops"))).toBeNull();
	});
});
