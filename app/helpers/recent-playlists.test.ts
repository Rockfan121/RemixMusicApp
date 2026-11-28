import { MAX_PLAYLISTS } from "@/config.shared";
import {
	addToRecentPlaylists,
	getRecentPlaylists,
	RECENT_PLAYLISTS_KEY,
} from "@/helpers/recent-playlists";
import type { ApiPlaylist } from "@/types/openwhyd-types";

function makePl(id: string, name = `Playlist ${id}`): ApiPlaylist {
	return { id, name, uId: "u1", uNm: "user1", plId: id, nbTracks: 5 };
}

/** Read persisted state directly from storage, bypassing getRecentPlaylists. */
function readStorage(): ApiPlaylist[] {
	return JSON.parse(
		localStorage.getItem(RECENT_PLAYLISTS_KEY) ?? "[]",
	) as ApiPlaylist[];
}

beforeEach(() => {
	localStorage.clear();
});

afterEach(() => {
	localStorage.clear();
	vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// getRecentPlaylists
// ---------------------------------------------------------------------------

describe("getRecentPlaylists", () => {
	it("returns an empty array when localStorage is empty", () => {
		expect(getRecentPlaylists()).toEqual([]);
	});

	it("returns the previously stored playlists", () => {
		const pl = makePl("abc123_1");
		localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify([pl]));
		expect(getRecentPlaylists()).toEqual([pl]);
	});

	it("returns an empty array when stored JSON is malformed", () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		localStorage.setItem(RECENT_PLAYLISTS_KEY, "not-valid-json{{{");
		expect(getRecentPlaylists()).toEqual([]);
		expect(error).toHaveBeenCalledOnce();
	});

	it.each([
		["an object instead of an array", '{"id":"a"}'],
		["a string", '"hello"'],
		["a number", "42"],
		["null", "null"],
		["an oversized payload", `["${"x".repeat(600 * 1024)}"]`],
	])("returns an empty array for %s", (_label, raw) => {
		localStorage.setItem(RECENT_PLAYLISTS_KEY, raw);

		const result = getRecentPlaylists();

		expect(result).toEqual([]);
	});

	it("drops invalid entries but keeps valid ones in order", () => {
		const valid1 = makePl("1");
		const valid2 = makePl("2");
		const special = {
			id: "uLikes",
			name: "Likes",
			uId: "u1",
			uNm: "user1",
			plId: "",
			nbTracks: -1,
		};
		const invalid = [
			null,
			42,
			"str",
			[],
			{},
			{ ...valid1, id: 5 },
			{ ...valid1, name: undefined },
			{ ...valid1, nbTracks: "5" },
			{ ...valid1, nbTracks: null },
			{ ...valid1, id: "" },
			{ ...valid1, id: "../x" },
			{ ...valid1, uId: "a/b" },
			{ ...valid1, plId: "1?x=1" },
			{ ...valid1, id: "a".repeat(65) },
			{ ...valid1, name: "n".repeat(257) },
		];
		localStorage.setItem(
			RECENT_PLAYLISTS_KEY,
			JSON.stringify([valid1, ...invalid, special, valid2]),
		);

		const result = getRecentPlaylists();

		expect(result).toEqual([valid1, special, valid2]);
	});

	it("returns at most MAX_PLAYLISTS entries, keeping the most recent", () => {
		const many = Array.from({ length: MAX_PLAYLISTS + 50 }, (_, i) =>
			makePl(String(i)),
		);
		localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(many));

		const result = getRecentPlaylists();

		expect(result).toHaveLength(MAX_PLAYLISTS);
		expect(result[0].id).toBe("0");
	});

	it("ignores extra and prototype-like keys", () => {
		const hostile = `[{"id":"1","name":"n","uId":"u","uNm":"x","plId":"1","nbTracks":1,"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"extra":"<script>"}]`;
		localStorage.setItem(RECENT_PLAYLISTS_KEY, hostile);

		const [playlist] = getRecentPlaylists();

		expect(Object.keys(playlist).sort()).toEqual([
			"id",
			"name",
			"nbTracks",
			"plId",
			"uId",
			"uNm",
		]);
		expect(Object.getPrototypeOf(playlist)).toBe(Object.prototype);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	it("returns an empty array when localStorage throws", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("denied");
		});

		expect(getRecentPlaylists()).toEqual([]);
	});
});

// ---------------------------------------------------------------------------
// addToRecentPlaylists
// ---------------------------------------------------------------------------

describe("addToRecentPlaylists", () => {
	it("adds a playlist to an empty list", () => {
		const pl = makePl("abc123_1");
		addToRecentPlaylists(pl);
		expect(readStorage()).toEqual([pl]);
	});

	it("prepends the new playlist (most-recent first)", () => {
		const pl1 = makePl("abc123_1");
		const pl2 = makePl("abc123_2");
		addToRecentPlaylists(pl1);
		addToRecentPlaylists(pl2);
		const result = readStorage();
		expect(result[0]).toEqual(pl2);
		expect(result[1]).toEqual(pl1);
	});

	it("moves an already-present playlist to the front", () => {
		const pl1 = makePl("abc123_1");
		const pl2 = makePl("abc123_2");
		addToRecentPlaylists(pl1);
		addToRecentPlaylists(pl2);
		// Add pl1 again — it should bubble to the top
		addToRecentPlaylists(pl1);
		const result = readStorage();
		expect(result[0]).toEqual(pl1);
		expect(result[1]).toEqual(pl2);
		expect(result).toHaveLength(2);
	});

	it("does not create duplicates", () => {
		const pl = makePl("abc123_1");
		addToRecentPlaylists(pl);
		addToRecentPlaylists(pl);
		expect(readStorage()).toHaveLength(1);
	});

	it(`trims the list to at most ${MAX_PLAYLISTS} entries`, () => {
		for (let i = 0; i < MAX_PLAYLISTS + 5; i++) {
			addToRecentPlaylists(makePl(`id_${i}`));
		}
		expect(readStorage()).toHaveLength(MAX_PLAYLISTS);
	});

	it("keeps the MAX_PLAYLISTS most-recently added entries", () => {
		for (let i = 0; i < MAX_PLAYLISTS + 2; i++) {
			addToRecentPlaylists(makePl(`id_${i}`));
		}
		const result = readStorage();
		// The last two added should be at the front
		expect(result[0].id).toBe(`id_${MAX_PLAYLISTS + 1}`);
		expect(result[1].id).toBe(`id_${MAX_PLAYLISTS}`);
	});
});
