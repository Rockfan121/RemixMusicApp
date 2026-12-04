import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { server } from "@/mocks/server";
import { PlayerContext } from "@/types/player-context";

vi.mock("@/helpers/timeouts", () => ({
	timeout300: (r: (value: unknown) => void) => r(undefined),
}));

import TracksView, { loader } from "./route";

const NOT_FOUND_TEXT = "This playlist doesn't exist";
const PLAYLIST_INFO = [
	{
		id: "abc123_5",
		name: "My Playlist",
		uId: "abc123",
		uNm: "testuser",
		plId: "5",
		nbTracks: 1,
	},
];

function renderRoute(path: string) {
	const router = createMemoryRouter(
		[
			{
				path: "/tracks/:userId/:playlistId",
				loader,
				HydrateFallback: () => null,
				element: (
					<PlayerContext.Provider value={{ callback: vi.fn(), recentPl: [] }}>
						<TracksView />
					</PlayerContext.Provider>
				),
			},
		],
		{ initialEntries: [path] },
	);
	render(<RouterProvider router={router} />);
}

function mockUpstream(apiPlaylistResponse: () => Response) {
	const requests: string[] = [];
	server.use(
		http.get("https://openwhyd.org/*", ({ request }) => {
			requests.push(request.url);
			return HttpResponse.json([]);
		}),
		http.get("https://openwhyd.org/api/playlist/:id", () =>
			apiPlaylistResponse(),
		),
	);
	return requests;
}

describe("playlist route view", () => {
	it.each(["../x", "a b", "a".repeat(65)])(
		"shows the not-found view without any request for invalid id %j",
		async (id) => {
			const requests = mockUpstream(() => HttpResponse.json(PLAYLIST_INFO));

			await renderRoute(`/tracks/${encodeURIComponent(id)}/5`);

			expect(await screen.findByText(NOT_FOUND_TEXT)).toBeTruthy();
			expect(requests).toEqual([]);
		},
	);

	it.each([
		["an empty array", () => HttpResponse.json([])],
		["an error object", () => HttpResponse.json({ error: "not found" })],
		["a 404", () => new HttpResponse(null, { status: 404 })],
		["non-JSON", () => new HttpResponse("<html></html>")],
	])(
		"shows the not-found view when the playlist API returns %s",
		async (_label, respond) => {
			mockUpstream(respond);

			await renderRoute("/tracks/abc123/999");

			expect(await screen.findByText(NOT_FOUND_TEXT)).toBeTruthy();
		},
	);

	it("shows the playlist for valid data", async () => {
		server.use(
			http.get("https://openwhyd.org/api/playlist/:id", () =>
				HttpResponse.json(PLAYLIST_INFO),
			),
			http.get("https://openwhyd.org/u/:userId/playlist/:playlistId", () =>
				HttpResponse.json([{ _id: "t1", name: "Track One", eId: "/yt/x" }]),
			),
		);

		await renderRoute("/tracks/abc123/5");

		expect(await screen.findByText("Track One")).toBeTruthy();
		expect(screen.queryByText(NOT_FOUND_TEXT)).toBeNull();
	});
});
