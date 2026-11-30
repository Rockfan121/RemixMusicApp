// @vitest-environment node

import { HttpResponse, http } from "msw";
import { MAX_FETCHED_ITEMS, MAX_PLAYLISTS } from "@/config.shared";
import { server } from "@/mocks/server";
import {
	allPlaylist,
	apiPlaylist,
	apiUser,
	fetchAllPlaylist,
	fetchApiPlaylist,
	fetchHotPlaylist,
	fetchUserInfo,
	fetchUserListOfPlaylists,
	fetchUserPlaylist,
	fetchUserSpecialPlaylist,
	hotPlaylist,
	InvalidOpenwhydInputError,
	playlistImg,
	search,
	userAllPlaylist,
	userImg,
	userLikesPlaylist,
	userListOfPlaylists,
	userPlaylist,
	userStreamPlaylist,
} from "@/services/openwhyd";

describe("apiPlaylist", () => {
	it("returns the correct API URL", () => {
		expect(apiPlaylist("abc123", "5")).toBe(
			"https://openwhyd.org/api/playlist/abc123_5",
		);
	});

	it("rejects undefined userId and playlistId", () => {
		expect(() => apiPlaylist(undefined, undefined)).toThrow(
			InvalidOpenwhydInputError,
		);
	});
});

describe("apiUser", () => {
	it("returns the correct user API URL with query params", () => {
		expect(apiUser("abc123")).toBe(
			"https://openwhyd.org/api/user/abc123?countPosts=true&countLikes=true",
		);
	});
});

describe("userListOfPlaylists", () => {
	it("returns the correct URL with limit", () => {
		expect(userListOfPlaylists("abc123")).toBe(
			`https://openwhyd.org/u/abc123/playlists?format=json&limit=${MAX_PLAYLISTS}`,
		);
	});
});

describe("userPlaylist", () => {
	it("returns the base URL when afterId is omitted", () => {
		expect(userPlaylist("abc123", "5")).toBe(
			`https://openwhyd.org/u/abc123/playlist/5?format=json&limit=${MAX_FETCHED_ITEMS - 1}`,
		);
	});

	it("appends &after= when afterId is provided", () => {
		expect(userPlaylist("abc123", "5", "xyz")).toBe(
			`https://openwhyd.org/u/abc123/playlist/5?format=json&limit=${MAX_FETCHED_ITEMS - 1}&after=xyz`,
		);
	});
});

describe("userImg", () => {
	it("returns the correct user image URL", () => {
		expect(userImg("abc123")).toBe("https://openwhyd.org/img/user/abc123");
	});
});

describe("playlistImg", () => {
	it("returns the correct playlist image URL", () => {
		expect(playlistImg("abc123_5")).toBe(
			"https://openwhyd.org/img/playlist/abc123_5",
		);
	});
});

describe("hotPlaylist", () => {
	it("returns the base URL without skip", () => {
		expect(hotPlaylist()).toBe(
			`https://openwhyd.org/hot?format=json&limit=${MAX_FETCHED_ITEMS}`,
		);
	});

	it("appends &skip= when skip is provided", () => {
		expect(hotPlaylist(100)).toBe(
			`https://openwhyd.org/hot?format=json&limit=${MAX_FETCHED_ITEMS}&skip=100`,
		);
	});

	it("omits &skip= when skip is 0", () => {
		// skip=0 is falsy, so the base URL is returned
		expect(hotPlaylist(0)).toBe(
			`https://openwhyd.org/hot?format=json&limit=${MAX_FETCHED_ITEMS}`,
		);
	});
});

describe("allPlaylist", () => {
	it("returns the base URL without afterId", () => {
		expect(allPlaylist()).toBe(
			`https://openwhyd.org/all?format=json&limit=${MAX_FETCHED_ITEMS}`,
		);
	});

	it("appends &after= when afterId is provided", () => {
		expect(allPlaylist("xyz")).toBe(
			`https://openwhyd.org/all?format=json&limit=${MAX_FETCHED_ITEMS}&after=xyz`,
		);
	});
});

describe("userLikesPlaylist", () => {
	it("returns the base URL without afterId", () => {
		expect(userLikesPlaylist("abc123")).toBe(
			"https://openwhyd.org/u/abc123/likes?format=json",
		);
	});

	it("appends &after= when afterId is provided", () => {
		expect(userLikesPlaylist("abc123", "xyz")).toBe(
			"https://openwhyd.org/u/abc123/likes?format=json&after=xyz",
		);
	});
});

describe("userAllPlaylist", () => {
	it("returns the base URL without afterId", () => {
		expect(userAllPlaylist("abc123")).toBe(
			`https://openwhyd.org/u/abc123?format=json&limit=${MAX_FETCHED_ITEMS - 1}`,
		);
	});

	it("appends &after= when afterId is provided", () => {
		expect(userAllPlaylist("abc123", "xyz")).toBe(
			`https://openwhyd.org/u/abc123?format=json&limit=${MAX_FETCHED_ITEMS - 1}&after=xyz`,
		);
	});
});

describe("userStreamPlaylist", () => {
	it("returns the base URL without afterId", () => {
		expect(userStreamPlaylist("abc123")).toBe(
			`https://openwhyd.org/stream?id=abc123&format=json&limit=${MAX_FETCHED_ITEMS}`,
		);
	});

	it("appends &after= when afterId is provided", () => {
		expect(userStreamPlaylist("abc123", "xyz")).toBe(
			`https://openwhyd.org/stream?id=abc123&format=json&limit=${MAX_FETCHED_ITEMS}&after=xyz`,
		);
	});
});

describe("search", () => {
	it("returns the correct search URL", () => {
		expect(search("hello world")).toBe(
			"https://openwhyd.org/search?q=hello+world&format=json",
		);
	});

	it("rejects an undefined, empty or oversized query", () => {
		expect(() => search(undefined)).toThrow(InvalidOpenwhydInputError);
		expect(() => search("")).toThrow(InvalidOpenwhydInputError);
		expect(() => search("a".repeat(257))).toThrow(InvalidOpenwhydInputError);
	});

	it.each([
		"a&format=xml",
		"x#fragment",
		"../../admin",
		"a/b?c=1",
		"line1\r\nInjected: header",
		"café 音楽",
		"100%",
	])("keeps hostile query %j inside a single q parameter", (query) => {
		const url = new URL(search(query));

		expect(url.origin).toBe("https://openwhyd.org");
		expect(url.pathname).toBe("/search");
		expect(url.hash).toBe("");
		expect([...url.searchParams.keys()]).toEqual(["q", "format"]);
		expect(url.searchParams.get("q")).toBe(query);
	});
});

const HOSTILE_IDS = [
	"../x",
	"..",
	".",
	"%2f",
	"%2F..%2F",
	"a/b",
	"a\\b",
	"a?x=1",
	"a#frag",
	"a&b=c",
	"abc\r\nHost: evil.example",
	"abc def",
	"",
	"a".repeat(65),
	"idé",
	"@evil.example",
];

describe("identifier validation", () => {
	it.each([
		"abc123",
		"5",
		"abc123_5",
		"uAll",
		"track-2",
		"xyz789",
		"a".repeat(64),
	])("accepts the valid identifier %j", (id) => {
		expect(() => userPlaylist(id, id, id)).not.toThrow();
		expect(() => apiUser(id)).not.toThrow();
	});

	it.each(HOSTILE_IDS)(
		"rejects hostile identifier %j in every builder",
		(id) => {
			const builders = [
				() => apiPlaylist(id, "5"),
				() => apiPlaylist("abc123", id),
				() => apiUser(id),
				() => userListOfPlaylists(id),
				() => userPlaylist(id, "5"),
				() => userPlaylist("abc123", id),
				() => userLikesPlaylist(id),
				() => userAllPlaylist(id),
				() => userStreamPlaylist(id),
			];
			for (const build of builders) {
				expect(build).toThrow(InvalidOpenwhydInputError);
			}
		},
	);

	it.each(HOSTILE_IDS.filter((id) => id !== ""))(
		"rejects hostile cursor %j",
		(id) => {
			expect(() => userPlaylist("abc123", "5", id)).toThrow(
				InvalidOpenwhydInputError,
			);
			expect(() => allPlaylist(id)).toThrow(InvalidOpenwhydInputError);
			expect(() => userStreamPlaylist("abc123", id)).toThrow(
				InvalidOpenwhydInputError,
			);
		},
	);

	it("does not echo the rejected value in the error message", () => {
		const act = () => apiUser("../secret?token=1");

		expect(act).toThrow(InvalidOpenwhydInputError);
		expect(act).not.toThrow(/secret/);
	});

	it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
		"rejects the invalid hot offset %s",
		(skip) => {
			expect(() => hotPlaylist(skip)).toThrow(InvalidOpenwhydInputError);
		},
	);
});

describe("image URLs", () => {
	it.each(["../x", "%2f", "a/b?x=1#f", "..", "a\r\nb", undefined])(
		"keep %j as one path segment on openwhyd.org",
		(id) => {
			for (const href of [userImg(id), playlistImg(id)]) {
				const url = new URL(href);

				expect(url.origin).toBe("https://openwhyd.org");
				expect(url.pathname.split("/")).toHaveLength(4);
				expect(url.search).toBe("");
				expect(url.hash).toBe("");
			}
		},
	);
});

// ---------------------------------------------------------------------------
// Fetch wrappers
// ---------------------------------------------------------------------------

function makeTracks(count: number) {
	return Array.from({ length: count }, (_, i) => ({
		_id: `id_${i}`,
		name: `Track ${i}`,
		eId: `/yt/id${i}`,
	}));
}

const USER_INFO = {
	id: "abc123",
	name: "testuser",
	nbPosts: 10,
	nbLikes: 5,
};

describe("fetchHotPlaylist", () => {
	it("returns tracks and hasMore=false when fewer than MAX_FETCHED_ITEMS tracks", async () => {
		const tracks = makeTracks(5);
		server.use(
			http.get("https://openwhyd.org/hot", () => HttpResponse.json({ tracks })),
		);
		const result = await fetchHotPlaylist();
		expect(result.tracks).toEqual(tracks);
		expect(result.hasMore).toBe(false);
	});

	it("returns hasMore=true when exactly MAX_FETCHED_ITEMS tracks", async () => {
		const tracks = makeTracks(MAX_FETCHED_ITEMS);
		server.use(
			http.get("https://openwhyd.org/hot", () => HttpResponse.json({ tracks })),
		);
		const { hasMore } = await fetchHotPlaylist();
		expect(hasMore).toBe(true);
	});

	it("passes skip to the API", async () => {
		let receivedSkip: string | null = null;
		server.use(
			http.get("https://openwhyd.org/hot", ({ request }) => {
				receivedSkip = new URL(request.url).searchParams.get("skip");
				return HttpResponse.json({ tracks: [] });
			}),
		);
		await fetchHotPlaylist(20);
		expect(receivedSkip).toBe("20");
	});

	it("throws on non-200 response", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/hot",
				() => new HttpResponse(null, { status: 500 }),
			),
		);
		await expect(fetchHotPlaylist()).rejects.toThrow("fetchHotPlaylist");
	});
});

describe("fetchAllPlaylist", () => {
	it("returns tracks and hasMore=false for a partial page", async () => {
		const tracks = makeTracks(3);
		server.use(
			http.get("https://openwhyd.org/all", () => HttpResponse.json(tracks)),
		);
		const result = await fetchAllPlaylist();
		expect(result.tracks).toEqual(tracks);
		expect(result.hasMore).toBe(false);
	});

	it("returns hasMore=true for a full page", async () => {
		const tracks = makeTracks(MAX_FETCHED_ITEMS);
		server.use(
			http.get("https://openwhyd.org/all", () => HttpResponse.json(tracks)),
		);
		const { hasMore } = await fetchAllPlaylist();
		expect(hasMore).toBe(true);
	});

	it("passes afterId to the API", async () => {
		let receivedAfter: string | null = null;
		server.use(
			http.get("https://openwhyd.org/all", ({ request }) => {
				receivedAfter = new URL(request.url).searchParams.get("after");
				return HttpResponse.json([]);
			}),
		);
		await fetchAllPlaylist("xyz");
		expect(receivedAfter).toBe("xyz");
	});

	it("throws on non-200 response", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/all",
				() => new HttpResponse(null, { status: 503 }),
			),
		);
		await expect(fetchAllPlaylist()).rejects.toThrow("fetchAllPlaylist");
	});
});

describe("fetchUserPlaylist", () => {
	it("returns tracks for a normal JSON response", async () => {
		const tracks = makeTracks(3);
		server.use(
			http.get("https://openwhyd.org/u/:userId/playlist/:playlistId", () =>
				HttpResponse.json(tracks),
			),
		);
		const result = await fetchUserPlaylist("abc123", "5");
		expect(result?.tracks).toEqual(tracks);
		expect(result?.hasMore).toBe(false);
	});

	it("forwards afterId and reports another page for a full response", async () => {
		const tracks = makeTracks(MAX_FETCHED_ITEMS);
		let receivedAfter: string | null = null;
		server.use(
			http.get(
				"https://openwhyd.org/u/:userId/playlist/:playlistId",
				({ request }) => {
					receivedAfter = new URL(request.url).searchParams.get("after");
					return HttpResponse.json(tracks);
				},
			),
		);

		const result = await fetchUserPlaylist("abc123", "5", "last-track");

		expect(receivedAfter).toBe("last-track");
		expect(result).toEqual({ tracks, hasMore: true });
	});

	it("returns null when the response is non-200", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/u/:userId/playlist/:playlistId",
				() => new HttpResponse(null, { status: 404 }),
			),
		);
		const result = await fetchUserPlaylist("abc123", "5");
		expect(result).toBeNull();
	});

	it("returns null when the response is not JSON", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/u/:userId/playlist/:playlistId",
				() =>
					new HttpResponse("moved to /some-other-page", {
						status: 200,
						headers: { "Content-Type": "text/plain" },
					}),
			),
		);
		const result = await fetchUserPlaylist("abc123", "5");
		expect(result).toBeNull();
	});
});

describe("fetchApiPlaylist", () => {
	it("returns the parsed playlist array on success", async () => {
		const playlist = [
			{
				id: "abc123_5",
				name: "Test",
				uId: "abc123",
				uNm: "testuser",
				plId: "5",
				nbTracks: 3,
			},
		];
		server.use(
			http.get("https://openwhyd.org/api/playlist/:id", () =>
				HttpResponse.json(playlist),
			),
		);
		const result = await fetchApiPlaylist("abc123", "5");
		expect(result).toEqual(playlist);
	});

	it("returns null on non-200 response", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/api/playlist/:id",
				() => new HttpResponse(null, { status: 404 }),
			),
		);
		const result = await fetchApiPlaylist("abc123", "5");
		expect(result).toBeNull();
	});
});

describe("fetchUserInfo", () => {
	it("returns user info on success", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
		);
		const result = await fetchUserInfo("abc123");
		expect(result).toEqual(USER_INFO);
	});

	it("returns null on non-200 response", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/api/user/:userId",
				() => new HttpResponse(null, { status: 404 }),
			),
		);
		const result = await fetchUserInfo("abc123");
		expect(result).toBeNull();
	});
});

describe("fetchUserSpecialPlaylist", () => {
	it("returns null when the user is not found", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/api/user/:userId",
				() => new HttpResponse(null, { status: 404 }),
			),
		);
		const result = await fetchUserSpecialPlaylist("abc123", "all");
		expect(result).toBeNull();
	});

	it("returns playlistInfo and tracks for type 'all'", async () => {
		const tracks = makeTracks(MAX_FETCHED_ITEMS - 1);
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get("https://openwhyd.org/u/:userId", () =>
				HttpResponse.json(tracks),
			),
		);
		const result = await fetchUserSpecialPlaylist("abc123", "all");
		expect(result).toEqual({
			playlistInfo: {
				id: "uAll",
				name: "All tracks",
				uId: "abc123",
				uNm: "testuser",
				plId: "",
				nbTracks: 10,
			},
			tracks,
			hasMore: true,
		});
	});

	it("returns likes metadata, full-page state, and forwards afterId", async () => {
		const tracks = makeTracks(21);
		let receivedAfter: string | null = null;
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get("https://openwhyd.org/u/:userId/likes", ({ request }) => {
				receivedAfter = new URL(request.url).searchParams.get("after");
				return HttpResponse.json(tracks);
			}),
		);
		const result = await fetchUserSpecialPlaylist(
			"abc123",
			"likes",
			"last-like",
		);
		expect(receivedAfter).toBe("last-like");
		expect(result).toEqual({
			playlistInfo: {
				id: "uLikes",
				name: "Likes",
				uId: "abc123",
				uNm: "testuser",
				plId: "",
				nbTracks: 5,
			},
			tracks,
			hasMore: true,
		});
	});

	it("returns playlistInfo and tracks for type 'stream'", async () => {
		const tracks = makeTracks(3);
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get("https://openwhyd.org/stream", () => HttpResponse.json(tracks)),
		);
		const result = await fetchUserSpecialPlaylist("abc123", "stream");
		expect(result?.tracks).toEqual(tracks);
		expect(result).toEqual({
			playlistInfo: {
				id: "uStream",
				name: "Stream",
				uId: "abc123",
				uNm: "testuser",
				plId: "",
				nbTracks: -1,
			},
			tracks,
			hasMore: false,
		});
	});

	it("returns empty tracks and hasMore=false when the tracks endpoint fails", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get(
				"https://openwhyd.org/u/:userId",
				() => new HttpResponse(null, { status: 503 }),
			),
		);
		const result = await fetchUserSpecialPlaylist("abc123", "all");
		expect(result?.tracks).toEqual([]);
		expect(result?.hasMore).toBe(false);
	});
});

describe("fetchUserListOfPlaylists", () => {
	it("returns the parsed playlist list on success", async () => {
		const playlists = [
			{ id: 5, name: "My Playlist", url: "/pl/5", nbTracks: 10 },
		];
		server.use(
			http.get("https://openwhyd.org/u/:userId/playlists", () =>
				HttpResponse.json(playlists),
			),
		);
		const result = await fetchUserListOfPlaylists("abc123");
		expect(result).toEqual(playlists);
	});

	it("returns null on non-200 response", async () => {
		server.use(
			http.get(
				"https://openwhyd.org/u/:userId/playlists",
				() => new HttpResponse(null, { status: 404 }),
			),
		);
		const result = await fetchUserListOfPlaylists("abc123");
		expect(result).toBeNull();
	});
});

describe("fetch wrappers with malformed upstream bodies", () => {
	const html = () =>
		new HttpResponse("<html>moved</html>", {
			headers: { "Content-Type": "text/html" },
		});

	it("returns null instead of throwing for non-JSON or wrong-shaped lookups", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", html),
			http.get("https://openwhyd.org/api/playlist/:id", () =>
				HttpResponse.json({ not: "an array" }),
			),
			http.get("https://openwhyd.org/u/:userId/playlists", () =>
				HttpResponse.json("string"),
			),
		);

		const results = await Promise.all([
			fetchUserInfo("abc123"),
			fetchApiPlaylist("abc123", "5"),
			fetchUserListOfPlaylists("abc123"),
		]);

		expect(results).toEqual([null, null, null]);
	});

	it("returns an empty page when a special playlist body is not JSON", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get("https://openwhyd.org/u/:userId", html),
		);

		const result = await fetchUserSpecialPlaylist("abc123", "all");

		expect(result?.tracks).toEqual([]);
		expect(result?.hasMore).toBe(false);
	});
});

describe("fetch wrappers with invalid input", () => {
	function recordRequests() {
		const requests: string[] = [];
		server.use(
			http.get("https://openwhyd.org/*", ({ request }) => {
				requests.push(request.url);
				return HttpResponse.json([]);
			}),
		);
		return requests;
	}

	it("returns null without any request for invalid ids", async () => {
		const requests = recordRequests();

		const results = await Promise.all([
			fetchUserInfo("../x"),
			fetchApiPlaylist("abc123", "5/../6"),
			fetchUserPlaylist("abc123", undefined),
			fetchUserListOfPlaylists("a?b=c"),
			fetchUserSpecialPlaylist("%2f", "likes"),
		]);

		expect(results).toEqual([null, null, null, null, null]);
		expect(requests).toEqual([]);
	});

	it("returns null for an invalid cursor on a user playlist", async () => {
		const requests = recordRequests();

		const result = await fetchUserPlaylist("abc123", "5", "x&y=1");

		expect(result).toBeNull();
		expect(requests).toEqual([]);
	});

	it("returns an empty page for an invalid cursor on a special playlist", async () => {
		const requests = recordRequests();
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
		);

		const result = await fetchUserSpecialPlaylist("abc123", "stream", "../x");

		expect(result?.tracks).toEqual([]);
		expect(result?.hasMore).toBe(false);
		expect(requests).toEqual([]); // only the mocked user lookup was made
	});

	it("keeps the feed contract: rejects for an invalid cursor or offset", async () => {
		const requests = recordRequests();

		await expect(fetchAllPlaylist("a b")).rejects.toThrow(
			InvalidOpenwhydInputError,
		);
		await expect(fetchHotPlaylist(-1)).rejects.toThrow(
			InvalidOpenwhydInputError,
		);
		expect(requests).toEqual([]);
	});
});

describe("fetch wrappers with malformed records", () => {
	const good = { _id: "id_1", name: "Good", eId: "/yt/a" };

	it("drops invalid tracks, keeps valid ones and ignores prototype-like keys", async () => {
		const polluted = JSON.parse(
			'{"_id":"id_2","name":"P","eId":"/yt/b","__proto__":{"x":1},"constructor":"c"}',
		);
		const body = [
			good,
			null,
			5,
			{ _id: 1, name: "bad", eId: "/yt/c" },
			polluted,
		];
		server.use(
			http.get("https://openwhyd.org/all", () => HttpResponse.json(body)),
			http.get("https://openwhyd.org/hot", () =>
				HttpResponse.json({ tracks: body }),
			),
			http.get("https://openwhyd.org/u/:userId/playlist/:playlistId", () =>
				HttpResponse.json(body),
			),
		);
		const expected = [good, { _id: "id_2", name: "P", eId: "/yt/b" }];

		const all = await fetchAllPlaylist();
		const hot = await fetchHotPlaylist();
		const playlist = await fetchUserPlaylist("abc123", "5");

		expect(all.tracks).toStrictEqual(expected);
		expect(hot.tracks).toStrictEqual(expected);
		expect(hot.raw).toStrictEqual({ tracks: expected });
		expect(playlist?.tracks).toStrictEqual(expected);
	});

	it("keeps pagination based on the upstream page size", async () => {
		const page = [...makeTracks(MAX_FETCHED_ITEMS - 1), null];
		server.use(
			http.get("https://openwhyd.org/all", () => HttpResponse.json(page)),
		);

		const { tracks, hasMore } = await fetchAllPlaylist();

		expect(tracks).toHaveLength(MAX_FETCHED_ITEMS - 1);
		expect(hasMore).toBe(true);
	});

	it.each([{}, "text", 5, null])(
		"returns empty feeds for the non-array payload %j",
		async (payload) => {
			server.use(
				http.get("https://openwhyd.org/all", () => HttpResponse.json(payload)),
				http.get("https://openwhyd.org/hot", () => HttpResponse.json(payload)),
			);

			expect(await fetchAllPlaylist()).toEqual({ tracks: [], hasMore: false });
			const hot = await fetchHotPlaylist();
			expect(hot.tracks).toEqual([]);
			expect(hot.hasMore).toBe(false);
		},
	);

	it("returns null for a user playlist payload that is not an array", async () => {
		server.use(
			http.get("https://openwhyd.org/u/:userId/playlist/:playlistId", () =>
				HttpResponse.json({ tracks: [good] }),
			),
		);

		expect(await fetchUserPlaylist("abc123", "5")).toBeNull();
	});

	it("returns an empty special playlist for a non-array tracks payload", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json(USER_INFO),
			),
			http.get("https://openwhyd.org/u/:userId", () =>
				HttpResponse.json({ not: "array" }),
			),
		);

		const result = await fetchUserSpecialPlaylist("abc123", "all");

		expect(result?.tracks).toEqual([]);
		expect(result?.hasMore).toBe(false);
	});

	it("returns null for user and playlist payloads missing required fields", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json({ error: "user not found" }),
			),
			http.get("https://openwhyd.org/api/playlist/:id", () =>
				HttpResponse.json([{ error: "no playlist" }, null]),
			),
		);

		expect(await fetchUserInfo("abc123")).toBeNull();
		expect(await fetchApiPlaylist("abc123", "5")).toBeNull();
	});

	it("keeps only valid entries of a user's playlist list", async () => {
		const valid = { id: 5, name: "P", url: "/pl/5", nbTracks: 1 };
		server.use(
			http.get("https://openwhyd.org/u/:userId/playlists", () =>
				HttpResponse.json([valid, { id: "5" }, null]),
			),
		);

		expect(await fetchUserListOfPlaylists("abc123")).toStrictEqual([valid]);
	});

	it("does not expose unknown user fields", async () => {
		server.use(
			http.get("https://openwhyd.org/api/user/:userId", () =>
				HttpResponse.json({ ...USER_INFO, email: "x@example.com" }),
			),
		);

		expect(await fetchUserInfo("abc123")).toStrictEqual(USER_INFO);
	});
});
