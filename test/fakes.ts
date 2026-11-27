import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';

// Synthetic Birchwell demo data shaped like the published OpenAPI spec. Not real data.
export const BRAND_ID = 'brnd_birchwell_demo';
const meta = { request_id: 'req_test_0001', simulated: true };

export const fx = {
	brands: {
		data: [
			{ id: BRAND_ID, name: 'Birchwell', currency: 'USD', timezone: 'America/New_York', status: 'active', platforms: ['meta', 'google'] },
			{ id: 'brnd_birchwell_outlet', name: 'Birchwell Outlet', currency: 'USD', timezone: 'America/New_York', status: 'active', platforms: ['meta'] },
		],
		meta,
	},
	anomalies: (ids: string[]) => ({
		brand_id: BRAND_ID,
		data: ids.map((id) => ({ id, metric: 'cpa', value: 84.2, z_score: 3.1, severity: 3, status: 'active', detected_at: '2026-11-27T06:00:00.000Z' })),
		meta,
	}),
	sync: (metaLastSuccess: string | null, metaStatus = 'failing') => ({
		brand_id: BRAND_ID,
		data: [
			{ platform: 'google', last_attempt_at: '2026-11-27T10:00:00.000Z', last_successful_sync_at: '2026-11-27T10:00:00.000Z', data_fresh_as_of: '2026-11-26', consecutive_failures: 0, status: 'ok', last_error_code: null },
			{ platform: 'meta', last_attempt_at: '2026-11-27T10:00:00.000Z', last_successful_sync_at: metaLastSuccess, data_fresh_as_of: '2026-11-25', consecutive_failures: 3, status: metaStatus, last_error_code: 'token_expired' },
		],
		meta,
	}),
	query: {
		question: 'What was ROAS by campaign last week?',
		brand_id: BRAND_ID,
		interpretation: { intent: 'metric_breakdown', metrics: ['roas'], level: 'campaign', time: null },
		data: [{ campaign_name: 'Birchwell Winter Sale - Prospecting', roas: 3.4 }],
		meta,
	},
	error: (code: string, message: string, extra: IDataObject = {}) => ({ error: { code, message, ...extra } }),
};

export interface Reply {
	status?: number;
	body: unknown;
}

/** A recording stand-in for helpers.httpRequestWithAuthentication. */
export function fakeHttp(replies: Reply[]) {
	const calls: Array<{ credential: string; options: IHttpRequestOptions }> = [];
	const fn = async function (this: unknown, credential: string, options: IHttpRequestOptions) {
		calls.push({ credential, options });
		const next = replies.shift();
		if (!next) throw new Error(`Unexpected request ${options.method} ${options.url}`);
		return { statusCode: next.status ?? 200, body: next.body, headers: {}, statusMessage: '' };
	};
	return { fn, calls, pending: () => replies.length };
}

const node = { id: 'n1', name: 'Cresva', type: 'n8n-nodes-cresva.cresva', typeVersion: 1, position: [0, 0], parameters: {} };

/** Minimal IExecuteFunctions for one input item. */
export function execContext(params: IDataObject, replies: Reply[], opts: { continueOnFail?: boolean } = {}) {
	const http = fakeHttp(replies);
	const ctx = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
		getNode: () => node,
		continueOnFail: () => !!opts.continueOnFail,
		helpers: { httpRequestWithAuthentication: http.fn },
	};
	return { ctx, http };
}

/** Minimal IPollFunctions with workflow static data that survives between polls. */
export function pollContext(params: IDataObject, staticData: IDataObject, mode: 'trigger' | 'manual', replies: Reply[]) {
	const http = fakeHttp(replies);
	const ctx = {
		getNodeParameter: (name: string, fallback?: unknown) => (name in params ? params[name] : fallback),
		getNode: () => node,
		getMode: () => mode,
		getWorkflowStaticData: () => staticData,
		helpers: {
			httpRequestWithAuthentication: http.fn,
			returnJsonArray: (items: IDataObject[]) => items.map((json) => ({ json })),
		},
	};
	return { ctx, http };
}
