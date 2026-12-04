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
		// Real shape: 21 newer playlists with numeric ids (descending) followed
		// by 43 older ones with string ids.
		const pl = Array.from({ length: 64 }, (_, i) => {
			const id = 64 - i;
			return {
				id: i < 21 ? id : String(id),
				name: `Playlist ${id}`,
				url: `/u/abc123/playlist/${id}`,
				nbTracks: id,
			};
		});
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

		await screen.findByText("Playlist 64");
		for (let i = 1; i <= 64; i++) {
			expect(screen.getByText(`Playlist ${i}`)).toBeTruthy();
		}
		expect(screen.getAllByRole("link")).toHaveLength(64 + 3);
	});
});
