import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { server } from "@/mocks/server";

vi.mock("@/helpers/timeouts", () => ({
	timeout300: (r: (value: unknown) => void) => r(undefined),
}));

import Exploring, { loader } from "./route";

describe("user route view", () => {
	it("lists every playlist of a user plus the special entries", async () => {
		// Openwhyd omits url/nbTracks for some playlists; none may be hidden.
		const pl = Array.from({ length: 64 }, (_, i) => ({
			id: i,
			name: `Playlist ${i}`,
			...(i < 21 ? { url: `/u/abc123/playlist/${i}`, nbTracks: i } : {}),
		}));
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json({
					id: "abc123",
					name: "Tester",
					nbPosts: 10,
					nbLikes: 5,
					pl,
				}),
			),
		);
		const router = createMemoryRouter(
			[
				{
					path: "/user",
					loader,
					HydrateFallback: () => null,
					element: <Exploring />,
				},
			],
			{ initialEntries: ["/user?q=abc123"] },
		);

		render(<RouterProvider router={router} />);

		await screen.findByText("Playlist 0");
		for (let i = 0; i < 64; i++) {
			expect(screen.getByText(`Playlist ${i}`)).toBeTruthy();
		}
		expect(screen.getAllByRole("link")).toHaveLength(64 + 3);
	});
});
