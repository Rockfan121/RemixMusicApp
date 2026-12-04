import { MAX_PLAYLISTS } from "@/config.shared";
import type { ApiPlaylist } from "@/types/openwhyd-types";

export const RECENT_PLAYLISTS_KEY = "recentPlaylists";

/**
 * Adds a playlist to recent playlists in localStorage
 * If the playlist already exists, it will be moved to the front (most recent)
 * @param playlist The playlist to add
 */
export const addToRecentPlaylists = (playlist: ApiPlaylist): void => {
	try {
		// Get current playlists
		const recentPlaylists = getRecentPlaylists();

		// Remove the playlist if it already exists (to avoid duplicates)
		const filteredPlaylists = recentPlaylists.filter(
			(p) => p.id !== playlist.id,
		);

		// Add the new playlist to the beginning (most recent)
		filteredPlaylists.unshift(playlist);

		// Keep only the most recent MAX_PLAYLISTS
		const trimmedPlaylists = filteredPlaylists.slice(0, MAX_PLAYLISTS);

		// Save back to localStorage
		localStorage.setItem(
			RECENT_PLAYLISTS_KEY,
			JSON.stringify(trimmedPlaylists),
		);
	} catch (error) {
		console.error("Failed to add playlist to recent playlists:", error);
	}
};

// Stored data is untrusted (it can be edited or corrupted). Special playlists
// (all, hot, uAll, ...) legitimately have empty `uId`/`plId` and nbTracks -1.
const ID_FIELD = /^[A-Za-z0-9_-]{0,64}$/;
const MAX_TEXT_LENGTH = 256;
// ~600 B per entry * MAX_PLAYLISTS is far below this; larger values are junk.
const MAX_STORED_BYTES = 512 * 1024;

function isText(value: unknown): value is string {
	return typeof value === "string" && value.length <= MAX_TEXT_LENGTH;
}

function isIdField(value: unknown): value is string {
	return typeof value === "string" && ID_FIELD.test(value);
}

/**
 * Returns a fresh ApiPlaylist copied from `value` when it has the expected
 * shape, otherwise null. Copying only known fields drops any extra or
 * prototype-like keys.
 */
function toPlaylist(value: unknown): ApiPlaylist | null {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return null;
	}
	const { id, name, uId, uNm, plId, nbTracks } = value as Record<
		string,
		unknown
	>;
	if (
		!isIdField(id) ||
		id === "" ||
		!isText(name) ||
		!isIdField(uId) ||
		!isText(uNm) ||
		!isIdField(plId) ||
		typeof nbTracks !== "number" ||
		!Number.isFinite(nbTracks)
	) {
		return null;
	}
	return { id, name, uId, uNm, plId, nbTracks };
}

/**
 * Retrieves all recent playlists, ordered by most recent first.
 * Invalid JSON, a non-array value, oversized data or invalid entries are
 * ignored; at most MAX_PLAYLISTS valid entries are returned.
 * @returns Array of recent playlists
 */
export const getRecentPlaylists = (): ApiPlaylist[] => {
	try {
		const stored = localStorage.getItem(RECENT_PLAYLISTS_KEY);
		if (!stored || stored.length > MAX_STORED_BYTES) return [];
		const parsed: unknown = JSON.parse(stored);
		if (!Array.isArray(parsed)) return [];
		const playlists: ApiPlaylist[] = [];
		for (const item of parsed) {
			const playlist = toPlaylist(item);
			if (playlist) playlists.push(playlist);
			if (playlists.length === MAX_PLAYLISTS) break;
		}
		return playlists;
	} catch (error) {
		console.error("Error retrieving recent playlists:", error);
		return [];
	}
};
