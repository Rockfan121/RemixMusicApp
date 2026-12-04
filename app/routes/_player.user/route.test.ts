// @vitest-environment node

import { HttpResponse, http } from "msw";
import { RouterContextProvider } from "react-router";
import { server } from "@/mocks/server";

vi.mock("@/helpers/timeouts", () => ({
	timeout300: (r: (value: unknown) => void) => r(undefined),
}));

import { loader } from "./route";

function runLoader(q?: string) {
	const url = new URL("http://localhost/user");
	if (q !== undefined) url.searchParams.set("q", q);
	return loader({
		request: new Request(url),
		params: {},
		url,
		pattern: "/user",
		context: new RouterContextProvider(),
	});
}

describe("user loader", () => {
	it("returns the Openwhyd user for a valid id", async () => {
		const user = { id: "abc123", name: "Tester", nbPosts: 1, nbLikes: 2 };
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(user),
			),
		);

		const res = await runLoader("abc123");

		expect(res).toEqual({ userRes: user, query: "abc123" });
	});

	it.each(["../x", "%2f", "a?b=1", "a#b", "a\r\nb", "a".repeat(65)])(
		"returns an empty result without any request for hostile id %j",
		async (q) => {
			const requests: string[] = [];
			server.use(
				http.get("https://openwhyd.org/*", ({ request }) => {
					requests.push(request.url);
					return HttpResponse.json({ id: "x" });
				}),
			);

			const res = await runLoader(q);

			expect(res.userRes).toEqual({});
			expect(requests).toEqual([]);
		},
	);

	it("returns an empty result when Openwhyd answers with non-JSON", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/api/user/:userId",
				() => new HttpResponse("<html>oops</html>"),
			),
		);

		const res = await runLoader("abc123");

		expect(res.userRes).toEqual({});
	});
});
