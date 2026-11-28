import {
	MAX_FETCHED_ITEMS,
	MAX_FETCHED_LIKED_ITEMS,
	MAX_PLAYLISTS,
} from "@/config.shared";
import { readJsonOrNull } from "@/helpers/safe-errors";
import type { ApiPlaylist, Track, UserPlaylist } from "@/types/openwhyd-types";
import { PlaylistsIDs, PlaylistsNames } from "@/types/playlists-types";

const OPENWHYD_ORIGIN = "https://openwhyd.org";

/**
 * Thrown by the URL builders when an identifier, cursor, query or offset is
 * missing or malformed. The message never contains the rejected value.
 */
export class InvalidOpenwhydInputError extends Error {
	constructor(field: string) {
		super(`Invalid Openwhyd ${field}`);
		this.name = "InvalidOpenwhydInputError";
	}
}

// Accepted identifier characters, derived from the identifiers used by the
// app and its fixtures: Openwhyd user/post ids, numeric playlist ids, the
// composite `<userId>_<playlistId>`, the special playlist ids (all, hot, uAll,
// uLikes, uStream) and cursors such as "xyz789" or "track-2".
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_QUERY_LENGTH = 256;

function validId(value: string | undefined, field: string): string {
	if (typeof value !== "string" || !ID_PATTERN.test(value)) {
		throw new InvalidOpenwhydInputError(field);
	}
	return value;
}

function idSegment(value: string | undefined, field: string): string {
	return encodeURIComponent(validId(value, field));
}

// Image URLs are built during render, so they never throw: whatever the input,
// it stays a single encoded path segment on the Openwhyd origin.
function imgSegment(value: string | undefined): string {
	const encoded = encodeURIComponent(value ?? "");
	// "." and ".." (also as %2E) would be collapsed as dot segments by URL.
	return /^\.+$/.test(encoded) ? "unknown" : encoded;
}

function buildUrl(
	segments: string[],
	params: Record<string, string | number | undefined> = {},
): string {
	const url = new URL(OPENWHYD_ORIGIN);
	url.pathname = `/${segments.join("/")}`;
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined) query.set(key, String(value));
	}
	url.search = query.toString();
	return url.toString();
}

function cursorParam(afterId: string | undefined) {
	return afterId ? validId(afterId, "cursor") : undefined;
}

export function search(query: string | undefined) {
	if (
		typeof query !== "string" ||
		query.length === 0 ||
		query.length > MAX_QUERY_LENGTH
	) {
		throw new InvalidOpenwhydInputError("search query");
	}
	return buildUrl(["search"], { q: query, format: "json" });
}

export function apiPlaylist(
	userId: string | undefined,
	playlistId: string | undefined,
) {
	return buildUrl([
		"api",
		"playlist",
		`${idSegment(userId, "user id")}_${idSegment(playlistId, "playlist id")}`,
	]);
}

export function apiUser(userId: string | undefined) {
	return buildUrl(["api", "user", idSegment(userId, "user id")], {
		countPosts: "true",
		countLikes: "true",
	});
}

export function userListOfPlaylists(userId: string | undefined) {
	return buildUrl(["u", idSegment(userId, "user id"), "playlists"], {
		format: "json",
		limit: MAX_PLAYLISTS,
	});
}

export function userPlaylist(
	userId: string | undefined,
	playlistId: string | undefined,
	afterId?: string,
) {
	return buildUrl(
		[
			"u",
			idSegment(userId, "user id"),
			"playlist",
			idSegment(playlistId, "playlist id"),
		],
		{
			format: "json",
			limit: MAX_FETCHED_ITEMS - 1,
			after: cursorParam(afterId),
		},
	);
}

export function userImg(userId: string | undefined) {
	return buildUrl(["img", "user", imgSegment(userId)]);
}

export function playlistImg(playlist_Id: string | undefined) {
	return buildUrl(["img", "playlist", imgSegment(playlist_Id)]);
}

export function hotPlaylist(skip?: number) {
	if (skip !== undefined && !(Number.isSafeInteger(skip) && skip >= 0)) {
		throw new InvalidOpenwhydInputError("offset");
	}
	return buildUrl(["hot"], {
		format: "json",
		limit: MAX_FETCHED_ITEMS,
		skip: skip || undefined,
	});
}

export function allPlaylist(afterId?: string) {
	return buildUrl(["all"], {
		format: "json",
		limit: MAX_FETCHED_ITEMS,
		after: cursorParam(afterId),
	});
}

export function userLikesPlaylist(
	userId: string | undefined,
	afterId?: string,
) {
	return buildUrl(["u", idSegment(userId, "user id"), "likes"], {
		format: "json",
		after: cursorParam(afterId),
	});
}

export function userAllPlaylist(userId: string | undefined, afterId?: string) {
	return buildUrl(["u", idSegment(userId, "user id")], {
		format: "json",
		limit: MAX_FETCHED_ITEMS - 1,
		after: cursorParam(afterId),
	});
}

export function userStreamPlaylist(
	userId: string | undefined,
	afterId?: string,
) {
	return buildUrl(["stream"], {
		id: validId(userId, "user id"),
		format: "json",
		limit: MAX_FETCHED_ITEMS,
		after: cursorParam(afterId),
	});
}

/** Returns the built URL, or null when the input was rejected by a builder. */
export function tryBuild(build: () => string): string | null {
	try {
		return build();
	} catch (error) {
		if (error instanceof InvalidOpenwhydInputError) return null;
		throw error;
	}
}

// ---------------------------------------------------------------------------
// Typed fetch wrappers
// Feed routes throw for unavailable global feeds so their loaders can show their
// existing fallback. User and playlist lookups return null for unavailable or
// malformed upstream data so route loaders can render an empty/not-found state.
// ---------------------------------------------------------------------------

type UserInfo = {
	id: string;
	name: string;
	nbPosts: number;
	nbLikes: number;
};

/**
 * Fetches the hot-tracks playlist page.
 * Returns `{ tracks, hasMore }` where `tracks` is the flat array extracted
 * from the `{ tracks: [] }` envelope that Openwhyd returns for this endpoint.
 */

function throwErrorMessage(functionName: string, response: Response): never {
	throw new Error(
		`${functionName}: HTTP ${response.status} ${response.statusText}, ${response.url}`,
	);
}

export async function fetchHotPlaylist(skip?: number): Promise<{
	tracks: Track[];
	hasMore: boolean;
	raw: { tracks?: Track[] };
}> {
	const res = await fetch(hotPlaylist(skip));
	if (!res.ok) throwErrorMessage("fetchHotPlaylist", res);
	const data = (await res.json()) as { tracks?: Track[] };
	const tracks = data?.tracks ?? [];
	return {
		tracks,
		hasMore: Array.isArray(tracks) && tracks.length === MAX_FETCHED_ITEMS,
		raw: data,
	};
}

/**
 * Fetches the global "all tracks" (recent) playlist.
 */
export async function fetchAllPlaylist(afterId?: string): Promise<{
	tracks: Track[];
	hasMore: boolean;
}> {
	const res = await fetch(allPlaylist(afterId));
	if (!res.ok) throwErrorMessage("fetchAllPlaylist", res);
	const tracks = (await res.json()) as Track[];
	return {
		tracks,
		hasMore: Array.isArray(tracks) && tracks.length === MAX_FETCHED_ITEMS,
	};
}

/**
 * Fetches a specific user playlist by userId + playlistId.
 * Returns null if the playlist is inaccessible or Openwhyd returns its
 * non-JSON unavailable-playlist response.
 */
export async function fetchUserPlaylist(
	userId: string | undefined,
	playlistId: string | undefined,
	afterId?: string,
): Promise<{ tracks: Track[]; hasMore: boolean } | null> {
	const url = tryBuild(() => userPlaylist(userId, playlistId, afterId));
	if (!url) return null;
	const res = await fetch(url);
	if (!res.ok) return null;
	// Openwhyd responds with a non-JSON redirect page when a playlist is
	// unavailable, rather than a 404 status.
	const text = await res.text();
	let tracks: Track[];
	try {
		tracks = JSON.parse(text) as Track[];
	} catch {
		return null;
	}
	return {
		tracks,
		hasMore: Array.isArray(tracks) && tracks.length === MAX_FETCHED_ITEMS,
	};
}

/**
 * Fetches the /api/playlist/:userId_:playlistId metadata endpoint.
 * Returns null when the playlist does not exist or is unavailable.
 */
export async function fetchApiPlaylist(
	userId: string | undefined,
	playlistId: string | undefined,
): Promise<ApiPlaylist[] | null> {
	const url = tryBuild(() => apiPlaylist(userId, playlistId));
	if (!url) return null;
	const res = await fetch(url);
	if (!res.ok) return null;
	const data = await readJsonOrNull(res);
	return Array.isArray(data) ? (data as ApiPlaylist[]) : null;
}

/**
 * Fetches user info from /api/user/:userId.
 * Returns null when the user does not exist or is unavailable.
 */
export async function fetchUserInfo(
	userId: string | undefined,
): Promise<UserInfo | null> {
	const url = tryBuild(() => apiUser(userId));
	if (!url) return null;
	const res = await fetch(url);
	if (!res.ok) return null;
	const data = await readJsonOrNull(res);
	return typeof data === "object" && data !== null && !Array.isArray(data)
		? (data as UserInfo)
		: null;
}

/**
 * Fetches one of the three user special playlists (all / likes / stream).
 * Constructs and returns the typed `ApiPlaylist` descriptor together with tracks.
 * Returns null when the user is unavailable.
 */
export async function fetchUserSpecialPlaylist(
	userId: string | undefined,
	type: "all" | "likes" | "stream",
	afterId?: string,
): Promise<{
	playlistInfo: ApiPlaylist;
	tracks: Track[];
	hasMore: boolean;
} | null> {
	const userInfo = await fetchUserInfo(userId);
	if (!userInfo) return null;

	let tracksUrl: string | null;
	let playlistIdConst: string;
	let playlistName: string;
	let nbTracks: number;
	let hasMoreLimit: number;

	if (type === "all") {
		tracksUrl = tryBuild(() => userAllPlaylist(userId, afterId));
		playlistIdConst = PlaylistsIDs.UserAll;
		playlistName = PlaylistsNames.UserAll;
		nbTracks = userInfo.nbPosts;
		hasMoreLimit = MAX_FETCHED_ITEMS - 1;
	} else if (type === "likes") {
		tracksUrl = tryBuild(() => userLikesPlaylist(userId, afterId));
		playlistIdConst = PlaylistsIDs.UserLikes;
		playlistName = PlaylistsNames.UserLikes;
		nbTracks = userInfo.nbLikes;
		hasMoreLimit = MAX_FETCHED_LIKED_ITEMS;
	} else {
		tracksUrl = tryBuild(() => userStreamPlaylist(userId, afterId));
		playlistIdConst = PlaylistsIDs.UserStream;
		playlistName = PlaylistsNames.UserStream;
		nbTracks = -1;
		hasMoreLimit = MAX_FETCHED_ITEMS;
	}

	const playlistInfo: ApiPlaylist = {
		id: playlistIdConst,
		name: playlistName,
		uId: userInfo.id,
		uNm: userInfo.name,
		plId: "",
		nbTracks,
	};

	// An invalid cursor is treated like an unavailable page.
	const tracksRes = tracksUrl ? await fetch(tracksUrl) : null;
	if (!tracksRes?.ok) {
		return { playlistInfo, tracks: [], hasMore: false };
	}

	const data = await readJsonOrNull(tracksRes);
	const tracks = Array.isArray(data) ? (data as Track[]) : [];
	return {
		playlistInfo,
		tracks,
		hasMore: Array.isArray(tracks) && tracks.length === hasMoreLimit,
	};
}

/**
 * Fetches the list of user playlists.
 * Returns null when the user does not exist or is unavailable.
 */
export async function fetchUserListOfPlaylists(
	userId: string | undefined,
): Promise<UserPlaylist[] | null> {
	const url = tryBuild(() => userListOfPlaylists(userId));
	if (!url) return null;
	const res = await fetch(url);
	if (!res.ok) return null;
	const data = await readJsonOrNull(res);
	return Array.isArray(data) ? (data as UserPlaylist[]) : null;
}
