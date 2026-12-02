import {
	isValidIdentifier,
	isValidSearchQuery,
	normalizeApiPlaylists,
	normalizeSearchResponse,
	normalizeTrack,
	normalizeTracks,
	normalizeUserInfo,
	normalizeUserPlaylists,
} from "./openwhyd-validation";

const MINIMAL_TRACK = { _id: "id_1", name: "Song", eId: "/yt/abc" };

const FULL_TRACK = {
	...MINIMAL_TRACK,
	uId: "user1",
	uNm: "Tester",
	text: "nice",
	ctx: "bc",
	img: "https://example.com/a.jpg",
	pl: { id: 3, name: "Mine" },
	repost: { pId: "p1", uId: "u2", uNm: "Other" },
	order: 2,
	lov: ["u1", "u2"],
	nbR: 1,
	nbP: 4,
};

describe("request validators", () => {
	it.each([
		"../x",
		"%2f",
		"a/b",
		"a?x=1",
		"a#f",
		"a\r\nb",
		"",
		"a".repeat(65),
		undefined,
		null,
		5,
	])("rejects identifier %j", (value) => {
		expect(isValidIdentifier(value)).toBe(false);
	});

	it.each(["abc123", "5", "abc_5", "uAll", "track-2"])(
		"accepts identifier %j",
		(value) => {
			expect(isValidIdentifier(value)).toBe(true);
		},
	);

	it("accepts search text with special characters but not empty or overlong", () => {
		expect(isValidSearchQuery("a/b?c#d\r\n%2f ../")).toBe(true);
		expect(isValidSearchQuery("")).toBe(false);
		expect(isValidSearchQuery("a".repeat(257))).toBe(false);
		expect(isValidSearchQuery(undefined)).toBe(false);
	});
});

describe("normalizeTrack", () => {
	it("keeps a minimal valid track unchanged and adds no keys", () => {
		const result = normalizeTrack(MINIMAL_TRACK);

		expect(result).toEqual(MINIMAL_TRACK);
		expect(Object.keys(result ?? {}).sort()).toEqual(["_id", "eId", "name"]);
	});

	it("keeps a fully populated valid track unchanged", () => {
		expect(normalizeTrack(FULL_TRACK)).toStrictEqual(FULL_TRACK);
	});

	it("keeps missing optional fields missing", () => {
		const result = normalizeTrack({ ...MINIMAL_TRACK, uNm: "x" });

		expect(result).toStrictEqual({ ...MINIMAL_TRACK, uNm: "x" });
		expect(Object.hasOwn(result ?? {}, "img")).toBe(false);
	});

	it("drops optional fields with the wrong type", () => {
		const input = {
			...MINIMAL_TRACK,
			uId: 5,
			uNm: {},
			text: ["a"],
			ctx: null,
			img: 1,
			pl: { id: "3", name: "x" },
			repost: { pId: "p" },
			order: "1",
			lov: ["a", 2],
			nbR: Number.NaN,
			nbP: "4",
		};

		expect(normalizeTrack(input)).toStrictEqual(MINIMAL_TRACK);
	});

	it("drops an optional uId that is not a safe identifier", () => {
		expect(normalizeTrack({ ...MINIMAL_TRACK, uId: "../x" })).toStrictEqual(
			MINIMAL_TRACK,
		);
	});

	it.each([
		{ ...MINIMAL_TRACK, _id: 1 },
		{ ...MINIMAL_TRACK, _id: "../x" },
		{ ...MINIMAL_TRACK, _id: undefined },
		{ ...MINIMAL_TRACK, name: 5 },
		{ ...MINIMAL_TRACK, name: undefined },
		{ ...MINIMAL_TRACK, eId: "" },
		{ ...MINIMAL_TRACK, eId: null },
		{ _id: "id_1", name: "Song" },
	])("rejects a track with an invalid required field", (input) => {
		expect(normalizeTrack(input)).toBeNull();
	});

	it.each([null, undefined, 0, "track", true, [], [MINIMAL_TRACK]])(
		"rejects the non-object value %j",
		(input) => {
			expect(normalizeTrack(input)).toBeNull();
		},
	);

	it("rejects overlong required strings and drops overlong optional ones", () => {
		const long = "a".repeat(100_000);

		expect(normalizeTrack({ ...MINIMAL_TRACK, name: long })).toBeNull();
		expect(normalizeTrack({ ...MINIMAL_TRACK, eId: long })).toBeNull();
		expect(
			normalizeTrack({ ...MINIMAL_TRACK, uNm: long, text: long, img: long }),
		).toStrictEqual(MINIMAL_TRACK);
	});

	it("does not copy unknown fields", () => {
		const input = { ...FULL_TRACK, extra: "x", nested: { a: 1 } };

		expect(normalizeTrack(input)).toStrictEqual(FULL_TRACK);
	});

	it("does not leak prototype-like keys", () => {
		const input = JSON.parse(
			'{"_id":"id_1","name":"Song","eId":"/yt/abc","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"pl":{"id":1,"name":"x","__proto__":{"polluted":true}}}',
		);

		const result = normalizeTrack(input);

		expect(result).toStrictEqual({
			...MINIMAL_TRACK,
			pl: { id: 1, name: "x" },
		});
		expect(Object.hasOwn(result ?? {}, "__proto__")).toBe(false);
		expect(Object.hasOwn(result ?? {}, "constructor")).toBe(false);
		expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
		expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
	});

	it("ignores inherited properties", () => {
		const input = Object.create(MINIMAL_TRACK);

		expect(normalizeTrack(input)).toBeNull();
	});
});

describe("normalizeTracks", () => {
	it("drops invalid members and keeps valid ones in order", () => {
		const second = { ...MINIMAL_TRACK, _id: "id_2" };

		expect(
			normalizeTracks([MINIMAL_TRACK, null, 7, {}, "x", [], second]),
		).toStrictEqual([MINIMAL_TRACK, second]);
	});

	it.each([null, undefined, {}, "str", 5, { tracks: [MINIMAL_TRACK] }])(
		"returns an empty list for the non-array payload %j",
		(payload) => {
			expect(normalizeTracks(payload)).toEqual([]);
		},
	);
});

describe("normalizeApiPlaylists", () => {
	const playlist = {
		id: "abc_5",
		name: "Test",
		uId: "abc",
		uNm: "tester",
		plId: "5",
		nbTracks: 3,
	};

	it("keeps valid playlists and drops invalid ones", () => {
		expect(
			normalizeApiPlaylists([
				playlist,
				{ ...playlist, nbTracks: "3" },
				{ ...playlist, id: "../x" },
				{ error: "nope" },
				null,
			]),
		).toStrictEqual([playlist]);
	});

	it("does not copy unknown or prototype-like keys", () => {
		const input = JSON.parse(
			`{"id":"abc_5","name":"T","uId":"abc","uNm":"n","plId":"5","nbTracks":1,"__proto__":{"x":1},"constructor":"c"}`,
		);

		const [result] = normalizeApiPlaylists([input]);

		expect(Object.keys(result).sort()).toEqual(
			["id", "name", "nbTracks", "plId", "uId", "uNm"].sort(),
		);
	});
});

describe("normalizeUserPlaylists", () => {
	const entry = (id: unknown) => ({
		id,
		name: "P",
		url: "/u/a/playlist/x",
		nbTracks: 2,
	});

	it("drops non-object entries and keeps valid ones", () => {
		const valid = entry(5);

		expect(normalizeUserPlaylists([valid, 3, null])).toStrictEqual([valid]);
	});

	it("keeps an entry but drops an optional field of the wrong type", () => {
		const valid = entry(5);

		expect(normalizeUserPlaylists([{ ...valid, nbTracks: "2" }])).toStrictEqual(
			[{ id: 5, name: "P", url: valid.url }],
		);
	});

	it("keeps mixed numeric and string ids unchanged and in order", () => {
		const input = [entry(66), entry("3"), entry(0), entry("a_b-C")];

		expect(normalizeUserPlaylists(input)).toStrictEqual(input);
	});

	it("keeps string-only and number-only ids", () => {
		const strings = [entry("2"), entry("1")];
		const numbers = [entry(2), entry(1)];

		expect(normalizeUserPlaylists(strings)).toStrictEqual(strings);
		expect(normalizeUserPlaylists(numbers)).toStrictEqual(numbers);
	});

	it("does not merge the ids 5 and '5'", () => {
		const result = normalizeUserPlaylists([entry(5), entry("5")]);

		expect(result.map((p) => p.id)).toStrictEqual([5, "5"]);
	});

	it.each([
		null,
		undefined,
		true,
		{},
		["1"],
		"",
		"../x",
		"a/b",
		"a b",
		"x".repeat(65),
		-1,
		1.5,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		2 ** 53,
	])("rejects the id %j", (id) => {
		expect(normalizeUserPlaylists([entry(id)])).toStrictEqual([]);
	});
});

describe("normalizeUserInfo", () => {
	it("keeps a valid user unchanged", () => {
		const user = { id: "abc123", name: "Tester", nbPosts: 1, nbLikes: 2 };

		expect(normalizeUserInfo(user)).toStrictEqual(user);
	});

	it("keeps missing optional counts missing and drops wrong-typed ones", () => {
		expect(normalizeUserInfo({ id: "a", name: "T" })).toStrictEqual({
			id: "a",
			name: "T",
		});
		expect(
			normalizeUserInfo({ id: "a", name: "T", nbPosts: "1", nbLikes: null }),
		).toStrictEqual({ id: "a", name: "T" });
	});

	it("normalizes the embedded playlist list", () => {
		const pl = { id: 1, name: "P", url: "/x", nbTracks: 0 };

		expect(
			normalizeUserInfo({ id: "a", name: "T", pl: [pl, { id: "x" }] }),
		).toStrictEqual({ id: "a", name: "T", pl: [pl] });
	});

	it.each([
		null,
		[],
		"user",
		{ error: "not found" },
		{ id: "../x", name: "T" },
		{ id: "a", name: 5 },
	])("rejects %j", (value) => {
		expect(normalizeUserInfo(value)).toBeNull();
	});
});

describe("normalizeSearchResponse", () => {
	it("normalizes each list and drops invalid members", () => {
		const playlist = {
			id: "a_1",
			name: "P",
			url: "/u/a/playlist/1",
			nbTracks: 1,
			idParts: [1, 2],
		};
		const user = { _id: "u1", name: "U", lastTrack: MINIMAL_TRACK };

		const result = normalizeSearchResponse({
			results: {
				posts: [MINIMAL_TRACK, null],
				playlists: [playlist, { ...playlist, idParts: ["a", "b"] }],
				users: [user, { _id: "../x", name: "bad" }, "x"],
			},
		});

		expect(result).toStrictEqual({
			results: { posts: [MINIMAL_TRACK], playlists: [playlist], users: [user] },
		});
	});

	it("drops an invalid lastTrack but keeps the user", () => {
		const result = normalizeSearchResponse({
			results: { users: [{ _id: "u1", name: "U", lastTrack: { name: 1 } }] },
		});

		expect(result?.results.users).toStrictEqual([{ _id: "u1", name: "U" }]);
	});

	it("returns empty lists when results has no lists", () => {
		expect(normalizeSearchResponse({ results: {} })).toStrictEqual({
			results: { posts: [], playlists: [], users: [] },
		});
	});

	it.each([null, [], "x", {}, { results: null }, { results: [] }])(
		"returns null for the invalid envelope %j",
		(value) => {
			expect(normalizeSearchResponse(value)).toBeNull();
		},
	);
});
