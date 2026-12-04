const TIMEOUT_ERROR_NAMES = new Set(["TimeoutError", "AbortError"]);
const TIMEOUT_ERROR_CODES = new Set(["ETIMEDOUT", "ESOCKETTIMEDOUT"]);

/** True when an unknown thrown value looks like a timeout/abort. */
export function isTimeoutError(error: unknown): boolean {
	if (typeof error !== "object" || error === null) return false;
	const { name, code } = error as { name?: unknown; code?: unknown };
	return (
		(typeof name === "string" && TIMEOUT_ERROR_NAMES.has(name)) ||
		(typeof code === "string" && TIMEOUT_ERROR_CODES.has(code))
	);
}

/** Logs diagnostics server-side only; never sent to the client. */
export function logServerError(context: string, error: unknown): void {
	console.error(`[${context}]`, error);
}

/**
 * Builds a generic JSON error response for a failed upstream call:
 * 504 for timeouts, 502 otherwise. The body never contains the original
 * error text. Details are logged server-side.
 */
export function upstreamErrorResponse(
	context: string,
	error: unknown,
	publicMessage: string,
): Response {
	logServerError(context, error);
	return Response.json(
		{ error: publicMessage },
		{
			status: isTimeoutError(error) ? 504 : 502,
			headers: { "Cache-Control": "no-store" },
		},
	);
}

/** Parses a JSON body, returning null instead of throwing on malformed JSON. */
export async function readJsonOrNull(res: Response): Promise<unknown> {
	try {
		return await res.json();
	} catch {
		return null;
	}
}
