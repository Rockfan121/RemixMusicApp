// @vitest-environment node

import { HttpResponse, http } from "msw";
import { RouterContextProvider } from "react-router";
import { server } from "@/mocks/server";

vi.mock("@/helpers/timeouts", () => ({
	timeout300: (r: (value: unknown) => void) => r(undefined),
}));

import { loader } from "./route";

function runLoader(query: string) {
	const url = new URL("http://localhost/exploring/x");
	return loader({
		request: new Request(url),
		params: { query },
		url,
		pattern: "/exploring/:query",
		context: new RouterContextProvider(),
	});
}

describe("exploring loader", () => {
	it("passes the search text as one encoded q parameter", async () => {
		let received: URL | undefined;
		server.use(
			http.get("https://openwhyd.org/search", ({ request }) => {
				received = new URL(request.url);
				return HttpResponse.json({ results: {} });
			}),
		);

		await runLoader("rock&format=xml#x");

		expect(received?.searchParams.get("q")).toBe("rock&format=xml#x");
		expect(received?.searchParams.get("format")).toBe("json");
		expect(received?.hash).toBe("");
	});

	it.each(["", "a".repeat(257)])(
		"returns an empty response without a request for invalid query %j",
		async (query) => {
			const requests: string[] = [];
			server.use(
				http.get("https://openwhyd.org/*", ({ request }) => {
					requests.push(request.url);
					return HttpResponse.json({});
				}),
			);

			const res = await runLoader(query);

			expect(res.response).toEqual({});
			expect(requests).toEqual([]);
		},
	);
});
