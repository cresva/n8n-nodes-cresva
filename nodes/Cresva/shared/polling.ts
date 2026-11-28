import type { IDataObject } from 'n8n-workflow';

export type PollEvent = 'newAnomaly' | 'newReport' | 'syncFailing';

export interface PollState {
	seen?: string[];
}

/** How many ids each trigger remembers. The API returns at most 50 per poll. */
export const SEEN_CAP = 500;

/**
 * The sync API reports each platform's current status, not an event. The id is
 * built from the platform and its last successful sync, so it stays the same
 * for one failure episode and changes only after a successful sync.
 */
export function episodeId(brandId: string, row: IDataObject): string {
	return `${brandId}:${String(row.platform)}:${(row.last_successful_sync_at as string | null) ?? 'never'}`;
}

/** Turns a raw API response into the items one event emits, each with an id. */
export function itemsFor(event: PollEvent, body: IDataObject): IDataObject[] {
	const brandId = String(body.brand_id ?? '');
	const data = (Array.isArray(body.data) ? body.data : []) as IDataObject[];
	if (event === 'syncFailing') {
		return data
			.filter((row) => row.status === 'failing')
			.map((row) => {
				const id = episodeId(brandId, row);
				return { id, failure_episode_id: id, brand_id: brandId, ...row };
			});
	}
	if (event === 'newAnomaly') return data.map((row) => anomalyItem(row, brandId));
	return data.map((row) => ({ ...row, brand_id: brandId }));
}

/**
 * An anomaly as the trigger emits it: `summary`, the API's plain-language
 * sentence, comes first so it is what a workflow maps by default. The API adds
 * `summary` from the release after 2026-11-28; until then (and for any row
 * without one) it falls back to the detector's raw `note`. `note` is kept as is.
 */
export function anomalyItem(row: IDataObject, brandId: string): IDataObject {
	const summary =
		typeof row.summary === 'string' && row.summary.trim() !== ''
			? row.summary
			: typeof row.note === 'string'
				? row.note
				: null;
	const rest: IDataObject = { ...row };
	delete rest.summary;
	return { summary, ...rest, brand_id: brandId };
}

/**
 * Picks the items not seen before and returns the next state.
 *
 * First run in a live workflow: remember everything and emit nothing, so
 * activating a workflow does not replay history. A manual test run emits the
 * newest item so there is something to map, and does not change state.
 */
export function selectNew(
	items: IDataObject[],
	state: PollState,
	manual: boolean,
): { emit: IDataObject[]; state: PollState } {
	if (manual) return { emit: items.slice(0, 1), state };
	const ids = items.map((i) => String(i.id));
	if (!state.seen) return { emit: [], state: { seen: ids.slice(0, SEEN_CAP) } };
	const seen = new Set(state.seen);
	const emit = items.filter((i) => !seen.has(String(i.id)));
	const next = [...ids, ...state.seen.filter((id) => !ids.includes(id))].slice(0, SEEN_CAP);
	return { emit, state: { seen: next } };
}
