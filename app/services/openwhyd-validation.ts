import type {
	ApiPlaylist,
	SearchedPlaylist,
	SearchedUser,
	SearchResult,
	Track,
	UserPlaylist,
} from "@/types/openwhyd-types";

/** User from `/api/user/:id`. Only `id` and `name` are guaranteed. */
export type UserInfo = {
	id: string;
	name: string;
	nbPosts?: number;
	nbLikes?: number;
	pl?: UserPlaylist[];
};

// Accepted identifier characters, derived from the identifiers used by the
// app and its fixtures: Openwhyd user/post ids, numeric playlist ids, the
// composite `<userId>_<playlistId>`, the special playlist ids (all, hot, uAll,
// uLikes, uStream) and cursors such as "xyz789" or "track-2".
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const MAX_QUERY_LENGTH = 256;
const MAX_STRING_LENGTH = 2048;
const MAX_TEXT_LENGTH = 8192;
const MAX_LIST_ITEMS = 1000;
const MAX_LIKES = 10_000;

type PlainRecord = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Request-side validators (route params, query strings, cursors)
// ---------------------------------------------------------------------------

/** User ids, playlist ids and pagination cursors share one safe alphabet. */
export function isValidIdentifier(value: unknown): value is string {
	return typeof value === "string" && ID_PATTERN.test(value);
}

export function isValidSearchQuery(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= MAX_QUERY_LENGTH
	);
}

// ---------------------------------------------------------------------------
// Response-side normalizers
//
// Each normalizer validates an untrusted upstream value and copies only the
// known fields that have a valid type. They never add defaults or new keys,
// and never copy unknown keys (so `__proto__` or `constructor` cannot leak).
// A required field that is invalid rejects the whole record (null).
// ---------------------------------------------------------------------------

function asRecord(value: unknown): PlainRecord | null {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as PlainRecord)
		: null;
}

function own(record: PlainRecord, key: string): unknown {
	return Object.hasOwn(record, key) ? record[key] : undefined;
}

function isString(value: unknown, max = MAX_STRING_LENGTH): value is string {
	return typeof value === "string" && value.length <= max;
}

function isNonEmptyString(value: unknown): value is string {
	return isString(value) && value.length > 0;
}

function isNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isValidPlaylistId(value: unknown): value is number | string {
	return (
		(typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
		isValidIdentifier(value)
	);
}

function copyOptional(
	target: PlainRecord,
	source: PlainRecord,
	key: string,
	isValid: (value: unknown) => boolean,
) {
	const value = own(source, key);
	if (isValid(value)) target[key] = value;
}

function normalizeList<T>(
	value: unknown,
	normalizeItem: (item: unknown) => T | null,
): T[] {
	if (!Array.isArray(value)) return [];
	const items: T[] = [];
	for (const raw of value.slice(0, MAX_LIST_ITEMS)) {
		const item = normalizeItem(raw);
		if (item !== null) items.push(item);
	}
	return items;
}

function normalizePlaylistInfo(value: unknown) {
	const record = asRecord(value);
	if (!record) return null;
	const id = own(record, "id");
	const name = own(record, "name");
	return isNumber(id) && isString(name) ? { id, name } : null;
}

function normalizeRepostInfo(value: unknown) {
	const record = asRecord(value);
	if (!record) return null;
	const pId = own(record, "pId");
	const uId = own(record, "uId");
	const uNm = own(record, "uNm");
	return isString(pId) && isString(uId) && isString(uNm)
		? { pId, uId, uNm }
		: null;
}

/**
 * Validates one Openwhyd track. `_id`, `name` and `eId` are required; any
 * other known field is copied only when present and valid.
 */
export function normalizeTrack(value: unknown): Track | null {
	const record = asRecord(value);
	if (!record) return null;

	const _id = own(record, "_id");
	const name = own(record, "name");
	const eId = own(record, "eId");
	if (!isValidIdentifier(_id) || !isString(name) || !isNonEmptyString(eId)) {
		return null;
	}

	const track: PlainRecord = { _id, name, eId };
	copyOptional(track, record, "uId", isValidIdentifier);
	copyOptional(track, record, "uNm", isString);
	copyOptional(track, record, "text", (v) => isString(v, MAX_TEXT_LENGTH));
	copyOptional(track, record, "ctx", isString);
	copyOptional(track, record, "img", isString);
	copyOptional(track, record, "order", isNumber);
	copyOptional(track, record, "nbR", isNumber);
	copyOptional(track, record, "nbP", isNumber);
	copyOptional(
		track,
		record,
		"lov",
		(v) =>
			Array.isArray(v) && v.length <= MAX_LIKES && v.every((x) => isString(x)),
	);

	const pl = normalizePlaylistInfo(own(record, "pl"));
	if (pl) track.pl = pl;
	const repost = normalizeRepostInfo(own(record, "repost"));
	if (repost) track.repost = repost;

	return track as Track;
}

/** Normalizes a track array; non-arrays give an empty list, bad items are dropped. */
export function normalizeTracks(value: unknown): Track[] {
	return normalizeList(value, normalizeTrack);
}

/** Playlist descriptor from `/api/playlist/:id`; every field is required. */
export function normalizeApiPlaylist(value: unknown): ApiPlaylist | null {
	const record = asRecord(value);
	if (!record) return null;
	const id = own(record, "id");
	const name = own(record, "name");
	const uId = own(record, "uId");
	const uNm = own(record, "uNm");
	const plId = own(record, "plId");
	const nbTracks = own(record, "nbTracks");
	if (
		!isValidIdentifier(id) ||
		!isString(name) ||
		!isValidIdentifier(uId) ||
		!isString(uNm) ||
		!isValidIdentifier(plId) ||
		!isNumber(nbTracks)
	) {
		return null;
	}
	return { id, name, uId, uNm, plId, nbTracks };
}

export function normalizeApiPlaylists(value: unknown): ApiPlaylist[] {
	return normalizeList(value, normalizeApiPlaylist);
}

/**
 * Playlist entry from `/api/user/:id` or `/u/:userId/playlists`. Only `id`
 * and `name` are required. Openwhyd sends `id` as a number for newer
 * playlists and as a string for older ones, so both forms are accepted and
 * copied unchanged.
 */
export function normalizeUserPlaylist(value: unknown): UserPlaylist | null {
	const record = asRecord(value);
	if (!record) return null;
	const id = own(record, "id");
	const name = own(record, "name");
	if (!isValidPlaylistId(id) || !isString(name)) return null;

	const playlist: PlainRecord = { id, name };
	copyOptional(playlist, record, "url", isString);
	copyOptional(playlist, record, "nbTracks", isNumber);
	return playlist as UserPlaylist;
}

export function normalizeUserPlaylists(value: unknown): UserPlaylist[] {
	return normalizeList(value, normalizeUserPlaylist);
}

/** User from `/api/user/:id`. `id` and `name` are required, the rest optional. */
export function normalizeUserInfo(value: unknown): UserInfo | null {
	const record = asRecord(value);
	if (!record) return null;
	const id = own(record, "id");
	const name = own(record, "name");
	if (!isValidIdentifier(id) || !isString(name)) return null;

	const user: PlainRecord = { id, name };
	copyOptional(user, record, "nbPosts", isNumber);
	copyOptional(user, record, "nbLikes", isNumber);
	if (Array.isArray(own(record, "pl"))) {
		user.pl = normalizeUserPlaylists(own(record, "pl"));
	}
	return user as UserInfo;
}

function normalizeSearchedPlaylist(value: unknown): SearchedPlaylist | null {
	const record = asRecord(value);
	if (!record) return null;
	const id = own(record, "id");
	const name = own(record, "name");
	const url = own(record, "url");
	const nbTracks = own(record, "nbTracks");
	const idParts = own(record, "idParts");
	if (
		!isValidIdentifier(id) ||
		!isString(name) ||
		!isString(url) ||
		!isNumber(nbTracks) ||
		!Array.isArray(idParts) ||
		idParts.length !== 2 ||
		!idParts.every(isNumber)
	) {
		return null;
	}
	return { id, name, url, nbTracks, idParts: [...idParts] };
}

function normalizeSearchedUser(value: unknown): SearchedUser | null {
	const record = asRecord(value);
	if (!record) return null;
	const _id = own(record, "_id");
	const name = own(record, "name");
	if (!isValidIdentifier(_id) || !isString(name)) return null;

	const user: PlainRecord = { _id, name };
	const lastTrack = normalizeTrack(own(record, "lastTrack"));
	if (lastTrack) user.lastTrack = lastTrack;
	return user as SearchedUser;
}

/**
 * Validates the `/search?format=json` envelope. Returns null when `results`
 * is missing or not an object; otherwise each list is normalized.
 */
export function normalizeSearchResponse(
	value: unknown,
): { results: SearchResult } | null {
	const record = asRecord(value);
	const results = record ? asRecord(own(record, "results")) : null;
	if (!results) return null;
	return {
		results: {
			posts: normalizeTracks(own(results, "posts")),
			playlists: normalizeList(
				own(results, "playlists"),
				normalizeSearchedPlaylist,
			),
			users: normalizeList(own(results, "users"), normalizeSearchedUser),
		},
	};
}
