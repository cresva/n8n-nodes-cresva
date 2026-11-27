/**
 * Live check: runs every Cresva node operation, every Cresva Trigger event and
 * the credential test against the real API with a TEST key, through the
 * node's own code, and compares each response's shape with test/fakes.ts.
 *
 * Never part of `npm test`. Runs only with CRESVA_LIVE_CHECK=1 and a
 * cresva_sk_test_ key in CRESVA_TEST_KEY:
 *   CRESVA_LIVE_CHECK=1 CRESVA_TEST_KEY="$(cat <key file>)" npm run live
 * The key is never printed: errors pass through redact().
 */
import { describe, expect, it } from 'vitest';
                                                                                                                               
import { CresvaApi } from '../credentials/CresvaApi.credentials';
import { Cresva } from '../nodes/Cresva/Cresva.node';
import { CresvaTrigger } from '../nodes/CresvaTrigger/CresvaTrigger.node';
import { fx } from '../test/fakes';

const KEY = process.env.CRESVA_TEST_KEY ?? '';
const enabled = process.env.CRESVA_LIVE_CHECK === '1' && KEY.startsWith('cresva_sk_test_');
const redact = (s         ) => String(s).split(KEY).join('[REDACTED]').replace(/Bearer\s+\S+/g, 'Bearer [REDACTED]');

// The credential's own authenticate block, applied the way n8n applies it.
const credential = new CresvaApi();
const authHeaders = ()                         => {
	const tpl = String((credential.authenticate.properties.headers               ).Authorization);
	return { Authorization: tpl.replace('={{$credentials.apiKey}}', KEY).replace(/^=/, '').replace('{{$credentials.apiKey}}', KEY) };
};

async function liveRequest(               name        , options                     ) {
	if (name !== 'cresvaApi') throw new Error(`unexpected credential ${name}`);
	const url = new URL(String(options.url));
	for (const [k, v] of Object.entries((options.qs ?? {})               )) url.searchParams.set(k, String(v));
	const res = await fetch(url, {
		method: options.method,
		headers: { ...authHeaders(), Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
		body: options.body ? JSON.stringify(options.body) : undefined,
	});
	const text = await res.text();
	let body          = text;
	try {
		body = JSON.parse(text);
	} catch {
		/* not JSON */
	}
	return { statusCode: res.status, body, headers: {}, statusMessage: res.statusText };
}

const node = { id: 'n1', name: 'Cresva', type: 'n8n-nodes-cresva.cresva', typeVersion: 1, position: [0, 0], parameters: {} };
const exec = (params             ) =>
	new Cresva().execute.call({
		getInputData: () => [{ json: {} }],
		getNodeParameter: (n        , _i        , fb          ) => (n in params ? params[n] : fb),
		getNode: () => node,
		continueOnFail: () => false,
		helpers: { httpRequestWithAuthentication: liveRequest },
	}                                );
const poll = (params             ) =>
	new CresvaTrigger().poll.call({
		getNodeParameter: (n        , fb          ) => (n in params ? params[n] : fb),
		getNode: () => node,
		getMode: () => 'manual',
		getWorkflowStaticData: () => ({}),
		helpers: { httpRequestWithAuthentication: liveRequest, returnJsonArray: (items               ) => items.map((json) => ({ json })) },
	}                             );

const typeOf = (v         ) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const shape = (v         , prefix = '', out                         = {}) => {
	const t = typeOf(v);
	if (prefix) out[prefix] = t;
	if (t === 'object') for (const [k, x] of Object.entries(v               )) shape(x, prefix ? `${prefix}.${k}` : k, out);
	if (t === 'array' && (v             ).length) shape((v             )[0], `${prefix}[]`, out);
	return out;
};
// `note` is sent by the production API (null when a detector wrote none) and
// left out by the test-key simulator (lib/api/v1/simulated.ts).
const REAL_MODE_ONLY = new Set(['note', 'data[].note']);
const differences = (live         , fixture         ) => {
	const a = shape(live);
	const b = shape(fixture);
	const out           = [];
	for (const k of Object.keys(b)) {
		if (!(k in a)) {
			if (!REAL_MODE_ONLY.has(k)) out.push(`missing live: ${k}`);
		} else if (a[k] !== b[k] && a[k] !== 'null' && b[k] !== 'null') out.push(`type ${k}: live ${a[k]}, fixture ${b[k]}`);
	}
	for (const k of Object.keys(a)) if (!(k in b)) out.push(`extra live: ${k}`);
	return out;
};
const json = async (p                                                     ) => {
	try {
		const r = await p;
		return r?.[0]?.[0]?.json ?? null;
	} catch (e) {
		throw new Error(redact((e         ).message));
	}
};

describe.skipIf(!enabled)('live: api.cresva.ai with a test key', () => {
	it('credential test: GET /v1/brands answers 200 with the key, 401 without a valid one', async () => {
		const t = credential.test.request;
		const ok = await fetch(`${t.baseURL}${t.url}`, { method: t.method, headers: authHeaders() });
		expect(ok.status).toBe(200);
		const bad = await fetch(`${t.baseURL}${t.url}`, { method: t.method, headers: { Authorization: 'Bearer cresva_sk_test_not_a_real_key' } });
		expect(bad.status).toBe(401);
		expect(await bad.json()).toEqual({ error: { code: 'unauthorized', message: expect.any(String) } });
	});

	const ops                                        = [
		['askQuestion', { operation: 'askQuestion', question: 'What was ROAS by campaign last week?' }, fx.query],
		['getMetrics', { operation: 'getMetrics', dateFrom: '2026-11-01', dateTo: '2026-11-07', metricsOptions: { level: 'campaign', granularity: 'day', limit: 50 } }, fx.metrics],
		['findCreatives', { operation: 'findCreatives', creativesOptions: { days: 30, limit: 50 } }, fx.creatives],
		['getForecast', { operation: 'getForecast', forecastType: 'revenue', forecastOptions: { horizon_days: 30, include_confidence: true } }, fx.forecast],
		['getAttribution', { operation: 'getAttribution', dateFrom: '2026-11-01', dateTo: '2026-11-27', attributionOptions: { metric: 'revenue' } }, fx.attribution],
		['getBudgetRecommendations', { operation: 'getBudgetRecommendations', optimizationGoal: 'maximize_roas', recommendationOptions: { total_budget: 5000, min_roas: 1 } }, fx.recommendations],
		['getBrands', { operation: 'getBrands' }, fx.brands.data[0]],
	];
	for (const [name, params, fixture] of ops) {
		it(`node: ${name}`, async () => {
			const live = await json(exec(params));
			expect(live).not.toBeNull();
			const d = differences(live, fixture);
			console.log(`${name}: ${d.length ? d.join('; ') : 'same shape'}`);
			expect(d.filter((x) => !x.startsWith('extra live'))).toEqual([]);
		});
	}

	it('node: brand dropdown (loadOptions getBrands)', async () => {
		const options = await new Cresva().methods.loadOptions.getBrands.call({
			getNode: () => node,
			helpers: { httpRequestWithAuthentication: liveRequest },
		}                                    );
		expect(options.length).toBeGreaterThan(0);
		expect(options[0]).toEqual({ name: expect.any(String), value: expect.any(String) });
	});

	const events                                        = [
		['newAnomaly', { event: 'newAnomaly' }, { ...fx.anomalies(['anom_1']).data[0], brand_id: 'x' }],
		['newReport', { event: 'newReport' }, { ...fx.reports.data[0], brand_id: 'x' }],
	];
	for (const [name, params, fixture] of events) {
		it(`trigger: ${name}`, async () => {
			const live = await json(poll(params));
			expect(live).not.toBeNull();
			const d = differences(live, fixture);
			console.log(`${name}: ${d.length ? d.join('; ') : 'same shape'}`);
			expect(d.filter((x) => !x.startsWith('extra live'))).toEqual([]);
		});
	}

	it('trigger: syncFailing (simulator has no failing platform, so the raw rows are checked)', async () => {
		expect(await poll({ event: 'syncFailing' })).toBeNull();
		const raw = await liveRequest('cresvaApi', { method: 'GET', url: 'https://api.cresva.ai/v1/sync' });
		expect(raw.statusCode).toBe(200);
		const d = differences((raw.body               ).data, (fx.sync(null)               ).data);
		console.log(`syncFailing rows: ${d.length ? d.join('; ') : 'same shape'}`);
		expect(d.filter((x) => !x.startsWith('extra live'))).toEqual([]);
	});

	it('errors: a refused field is named in the message', async () => {
		await expect(json(exec({ operation: 'findCreatives', creativesOptions: { days: 0 } }))).rejects.toThrow(
			/Cresva could not accept the request\. Cresva said: days/,
		);
	});
});
