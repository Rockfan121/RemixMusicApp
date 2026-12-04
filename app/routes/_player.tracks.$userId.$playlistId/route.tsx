import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useParams } from "react-router";
import TracksContainer from "@/components/table/tracks-container";
import TracksHeader from "@/components/table/tracks-header";
import TracksReplacement from "@/components/table/tracks-replacement";
import { title } from "@/config.shared";
import { timeout300 } from "@/helpers/timeouts";
import { fetchApiPlaylist, fetchUserPlaylist } from "@/services/openwhyd";
import { isValidIdentifier } from "@/services/openwhyd-validation";
import type { ApiPlaylist, Track } from "@/types/openwhyd-types";

//Fetch tracks from one of Openwhyd users playlists
export const loader = async ({ params, request }: LoaderFunctionArgs) => {
	const afterId = new URL(request.url).searchParams.get("after") ?? undefined;
	await new Promise(timeout300);
	const playlistInfo = await fetchApiPlaylist(params.userId, params.playlistId);

	if (!playlistInfo) {
		return {
			PLAYLIST_INFO: [] as ApiPlaylist[],
			TRACKS: [] as Track[],
			hasMore: false,
		};
	}

	await new Promise(timeout300);
	const userTracks = await fetchUserPlaylist(
		params.userId,
		params.playlistId,
		afterId,
	);

	if (!userTracks) {
		return {
			PLAYLIST_INFO: playlistInfo,
			TRACKS: [] as Track[],
			hasMore: false,
		};
	}

	return {
		PLAYLIST_INFO: playlistInfo,
		TRACKS: userTracks.tracks,
		hasMore: userTracks.hasMore,
	};
};

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
	if (typeof loaderData !== "undefined") {
		const info = loaderData.PLAYLIST_INFO?.[0];
		if (!info) {
			return [{ title: title("Playlist not found") }];
		}
		return [{ title: title(`${info.name} by ${info.uNm}`) }];
	}
	return [{ title: title("Playlist not found") }];
};

export default function TracksView() {
	const { PLAYLIST_INFO, TRACKS, hasMore } = useLoaderData<typeof loader>();
	const params = useParams();

	const info = PLAYLIST_INFO?.[0];

	if (!info) {
		// Invalid ids never reach Openwhyd; they are not echoed into links either.
		const userId = isValidIdentifier(params.userId) ? params.userId : "";
		const playlistId = isValidIdentifier(params.playlistId)
			? params.playlistId
			: "";
		const nonexistentPlaylist: ApiPlaylist = {
			// No playlist found - it doesn't exist
			id: `${userId}_${playlistId}`,
			name: "",
			uId: userId,
			uNm: "",
			plId: playlistId,
			nbTracks: 0,
		};

		return (
			<>
				<TracksHeader apiplaylistInfo={nonexistentPlaylist} />
				<TracksReplacement doesExist={false} />
			</>
		);
	}

	const playlistInfo: ApiPlaylist = {
		id: info.id,
		name: info.name,
		uId: info.uId,
		uNm: info.uNm,
		plId: info.plId,
		nbTracks: info.nbTracks,
	};

	return (
		<TracksContainer
			playlistInfo={playlistInfo}
			tracks={TRACKS}
			hasMore={hasMore}
		/>
	);
}
