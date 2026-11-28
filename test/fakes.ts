import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';

// Synthetic Birchwell demo data in the shape the live API returns (checked
// against api.cresva.ai with a test key, 2026-11-28, live/cresva.live.mjs).
// Not real data.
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
		data: ids.map((id) => ({ id, metric: 'cpa', value: 84.2, z_score: 3.1, severity: 3, status: 'active', detected_at: '2026-11-27T06:00:00.000Z', summary: 'CPA was $84.20 on 27 Nov 2026, about 3 times its usual level of $28.40. Severity: high.', note: 'z=3.10 vs μ=28.40, σ=18.00' })),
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
	reports: {
		brand_id: BRAND_ID,
		data: [{ id: 'rep_2', type: 'weekly', date_range: '2026-11-17 to 2026-11-23', generated_at: '2026-11-24T08:00:00.000Z', download_url: null }],
		meta,
	},
	query: {
		question: 'What was ROAS by campaign last week?',
		brand_id: BRAND_ID,
		interpretation: {
			intent: 'table',
			metrics: ['spend', 'roas'],
			level: 'campaign',
			time: { start: '2026-11-20T00:00:00.000Z', end: '2026-11-27T00:00:00.000Z', grain: 'day' },
		},
		data: [{ entity_id: 'camp_birchwell_prospecting', spend: 4200, roas: 3.4 }],
		meta,
	},
	metrics: {
		brand_id: BRAND_ID,
		level: 'campaign',
		granularity: 'day',
		date_from: '2026-11-01',
		date_to: '2026-11-02',
		data: [{ entity_id: 'camp_birchwell_prospecting', entity_name: 'Birchwell Winter Sale - Prospecting', spend: 1200, revenue: 4300, roas: 3.58, cpa: 31.5, conversions: 38 }],
		totals: { spend: 1200, revenue: 4300, roas: 3.58, cpa: 31.5, conversions: 38 },
		meta,
	},
	creatives: {
		brand_id: BRAND_ID,
		currency: 'USD',
		data: [{ ad_id: 'ad_birchwell_0001', ad_name: 'Birchwell Winter Sale - Video', channel: 'meta', spend: 1240, impressions: 48000, clicks: 910, ctr: 0.019, cpc: 1.36, days_with_delivery: 18 }],
		meta,
	},
	forecast: {
		type: 'revenue',
		horizon_days: 7,
		granularity: 'daily',
		points: [{ date: '2026-11-29', predicted_value: 4200, confidence_interval: { low: 3700, high: 4700 } }],
		factors: [{ name: 'seasonality', impact_weight: 0.34 }],
		accuracy: { mape: 0.11, model: 'holt_winters' },
		meta,
	},
	attribution: {
		brand_id: BRAND_ID,
		metric: 'revenue',
		date_from: '2026-11-01',
		date_to: '2026-11-27',
		channels: [{ channel: 'meta', attributed_revenue: 14820, attributed_conversions: 124, platform_reported_revenue: 17150 }],
		model: 'simulated',
		meta,
	},
	recommendations: {
		brand_id: BRAND_ID,
		optimization_goal: 'maximize_roas',
		objective_used: 'maximize_roas',
		currency: 'USD',
		recommendations: [{ entity_id: 'camp_birchwell_prospecting', current_daily_budget: 500, recommended_daily_budget: 650, expected_change: { revenue: 1820, roas: 0.18 } }],
		data_quality: { weeks_of_history: 12, model: 'simulated' },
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
