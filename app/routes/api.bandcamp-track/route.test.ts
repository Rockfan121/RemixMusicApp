// @vitest-environment node

// Mock bandcamp-fetch before importing the loader so the vi.mock hoisting works
vi.mock("bandcamp-fetch", () => ({
	default: {
		track: {
			getInfo: vi.fn(),
		},
	},
}));

// Mock the 500ms delay so tests run instantly
vi.mock("@/helpers/timeouts", () => ({
	timeout500: (r: (value: unknown) => void) => r(undefined),
}));

import bcFetch from "bandcamp-fetch";
import { RouterContextProvider } from "react-router";
import { loader } from "./route";

function makeRequest(params: Record<string, string>) {
	const url = new URL("http://localhost/api/bandcamp-track");
	for (const [k, v] of Object.entries(params)) {
		url.searchParams.set(k, v);
	}
	return new Request(url.toString());
}

const mockGetInfo = vi.mocked(
	(bcFetch as unknown as { track: { getInfo: ReturnType<typeof vi.fn> } }).track
		.getInfo,
);

beforeEach(() => {
	mockGetInfo.mockReset();
});

describe("loader – missing query parameters", () => {
	it("returns 400 when both artist and track are missing", async () => {
		const res = await loader({
			request: makeRequest({}),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});
		expect(res.status).toBe(400);
		const body = await res.json();
		expect(body).toEqual({
			error: "Missing required query parameters: artist, track",
		});
		expect(mockGetInfo).not.toHaveBeenCalled();
	});

	it("returns 400 when only artist is provided", async () => {
		const res = await loader({
			request: makeRequest({ artist: "someartist" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});
		expect(res.status).toBe(400);
	});

	it("returns 400 when only track is provided", async () => {
		const res = await loader({
			request: makeRequest({ track: "some-track" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});
		expect(res.status).toBe(400);
	});
});

describe("loader – successful response", () => {
	it("returns 200 with track data when streamUrl is present", async () => {
		mockGetInfo.mockResolvedValue({
			streamUrl: "https://example.com/stream.mp3",
			duration: 180,
			name: "My Track",
			album: { name: "My Album" },
			imageUrl: "https://example.com/cover.jpg",
		});

		const res = await loader({
			request: makeRequest({ artist: "someartist", track: "some-track" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});

		expect(res.status).toBe(200);
		expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
		expect(mockGetInfo).toHaveBeenCalledWith({
			trackUrl: "https://someartist.bandcamp.com/track/some-track",
		});
		const body = await res.json();
		expect(body).toEqual({
			streamUrl: "https://example.com/stream.mp3",
			duration: 180,
			trackTitle: "My Track",
			albumTitle: "My Album",
			coverArt: "https://example.com/cover.jpg",
		});
	});

	it("uses 0 for duration and empty strings when optional fields are absent", async () => {
		mockGetInfo.mockResolvedValue({
			streamUrl: "https://example.com/stream.mp3",
			duration: undefined,
			name: "My Track",
			album: undefined,
			imageUrl: undefined,
		});

		const res = await loader({
			request: makeRequest({ artist: "someartist", track: "some-track" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});

		const body = await res.json();
		expect(body.duration).toBe(0);
		expect(body.albumTitle).toBe("");
		expect(body.coverArt).toBe("");
	});
});

describe("loader – no stream URL", () => {
	it("returns 404 when streamUrl is null/undefined", async () => {
		mockGetInfo.mockResolvedValue({
			streamUrl: null,
			duration: 180,
			name: "My Track",
		});

		const res = await loader({
			request: makeRequest({ artist: "someartist", track: "some-track" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});

		expect(res.status).toBe(404);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		const body = await res.json();
		expect(body).toEqual({
			error: "No stream URL available for this track",
		});
	});
});

describe("loader – bandcamp-fetch throws", () => {
	const callLoader = () =>
		loader({
			request: makeRequest({ artist: "someartist", track: "some-track" }),
			params: {},
			url: new URL("http://localhost/api/bandcamp-track"),
			pattern: "/api/bandcamp-track",
			context: new RouterContextProvider(),
		});

	beforeEach(() => {
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	it("returns 502 with a generic body that leaks no internal details", async () => {
		const internal = "connect ECONNREFUSED 10.0.0.5:443 (internal-db.corp)";
		mockGetInfo.mockRejectedValue(new Error(internal));

		const res = await callLoader();

		expect(res.status).toBe(502);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({
			error: "Unable to fetch track metadata",
		});
		expect(text).not.toContain("10.0.0.5");
		expect(text).not.toContain("internal-db");
	});

	it("logs the original error server-side", async () => {
		const error = new Error("boom");
		mockGetInfo.mockRejectedValue(error);

		await callLoader();

		expect(console.error).toHaveBeenCalledWith("[api.bandcamp-track]", error);
	});

	it("returns 504 for a timeout", async () => {
		mockGetInfo.mockRejectedValue(
			new DOMException("The operation timed out at 10.0.0.5", "TimeoutError"),
		);

		const res = await callLoader();

		expect(res.status).toBe(504);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		expect(await res.json()).toEqual({
			error: "Unable to fetch track metadata",
		});
	});

	it("returns 502 with the same generic body when a non-Error is thrown", async () => {
		mockGetInfo.mockRejectedValue("secret string error");

		const res = await callLoader();

		expect(res.status).toBe(502);
		const text = await res.text();
		expect(text).not.toContain("secret");
	});
});
