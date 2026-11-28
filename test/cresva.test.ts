import { describe, expect, it } from 'vitest';
import type { IDataObject, IExecuteFunctions, ILoadOptionsFunctions, IPollFunctions } from 'n8n-workflow';
import { CresvaApi } from '../credentials/CresvaApi.credentials';
import { Cresva } from '../nodes/Cresva/Cresva.node';
import { CresvaTrigger } from '../nodes/CresvaTrigger/CresvaTrigger.node';
import { anomalyItem, episodeId, itemsFor, SEEN_CAP, selectNew } from '../nodes/Cresva/shared/polling';
import { errorMessage } from '../nodes/Cresva/shared/transport';
import { BRAND_ID, execContext, fx, pollContext } from './fakes';
import pkg from '../package.json';

const run = (params: IDataObject, replies: Array<{ status?: number; body: unknown }>, opts?: { continueOnFail?: boolean }) => {
	const { ctx, http } = execContext(params, replies, opts);
	const result = new Cresva().execute.call(ctx as unknown as IExecuteFunctions);
	return { result, http };
};

describe('credentials', () => {
	it('sends the key as a bearer token and tests against GET /v1/brands', () => {
		const c = new CresvaApi();
		expect(c.authenticate.properties.headers).toEqual({ Authorization: '=Bearer {{$credentials.apiKey}}' });
		expect(c.test.request).toMatchObject({ baseURL: 'https://api.cresva.ai', url: '/v1/brands', method: 'GET' });
		expect(c.properties[0].typeOptions).toEqual({ password: true });
	});
});

describe('error messages', () => {
	it('maps 401, 409 data_not_ready, 429 and 400 to messages a person can act on', () => {
		expect(errorMessage(401, fx.error('unauthorized', 'Unknown API key.'))).toMatch(/^Invalid API key\..*settings\/api-keys/);
		expect(errorMessage(409, fx.error('data_not_ready', 'No forecast yet.'))).toMatch(/no data for this yet.*No forecast yet\./);
		expect(errorMessage(429, fx.error('rate_limited', 'Slow down.', { retry_after: 30 }))).toMatch(/retry later \(in about 30 seconds\)/);
		expect(errorMessage(400, fx.error('invalid_request', 'This account has multiple brands. Pass brand_id to say which one you mean.'))).toMatch(/choose a Brand/);
		expect(errorMessage(400, fx.error('invalid_request', 'days: Too small: expected number to be >=1.'))).toBe(
			'Cresva could not accept the request. Cresva said: days: Too small: expected number to be >=1.',
		);
		expect(errorMessage(500, 'not json')).toMatch(/internal error \(HTTP 500\)/);
	});
});

describe('anomaly items', () => {
	it('lead with the plain-language summary and keep the raw note', () => {
		const [item] = itemsFor('newAnomaly', fx.anomalies(['anom_1']) as unknown as IDataObject);
		expect(Object.keys(item)[0]).toBe('summary');
		expect(item.summary).toBe('CPA was $84.20 on 27 Nov 2026, about 3 times its usual level of $28.40. Severity: high.');
		expect(item.note).toBe('z=3.10 vs μ=28.40, σ=18.00');
		expect(item.brand_id).toBe(BRAND_ID);
	});

	it('fall back to the note when the API sends no summary (the API before this release)', () => {
		const item = anomalyItem({ id: 'anom_1', metric: 'cpa', note: 'z=3.10 vs μ=28.40, σ=18.00' }, BRAND_ID);
		expect(item.summary).toBe('z=3.10 vs μ=28.40, σ=18.00');
		expect(anomalyItem({ id: 'anom_2', summary: '', note: null }, BRAND_ID).summary).toBeNull();
	});
});

describe('node picker text', () => {
	// n8n merges a trigger into its app node in the picker and shows the
	// TRIGGER's description for both (useActionsGeneration.ts:
	// app.description = trigger.description). So the trigger's description must
	// describe the package: the Cresva node's own actions, then the trigger.
	it('the trigger description covers the Cresva node first, then the trigger', () => {
		const action = new Cresva().description.description;
		const trigger = new CresvaTrigger().description.description;
		expect(trigger.startsWith('Ask questions about ad performance')).toBe(true);
		expect(action.startsWith('Ask questions about ad performance')).toBe(true);
		expect(trigger).toContain('detects an anomaly');
	});
});

describe('polling logic', () => {
	it('builds one id per sync failure episode', () => {
		const a = itemsFor('syncFailing', fx.sync('2026-11-26T04:00:00.000Z'));
		expect(a.map((i) => i.id)).toEqual([`${BRAND_ID}:meta:2026-11-26T04:00:00.000Z`]);
		const never = itemsFor('syncFailing', fx.sync(null));
		expect(never[0].id).toBe(`${BRAND_ID}:meta:never`);
		expect(itemsFor('syncFailing', fx.sync('2026-11-26T04:00:00.000Z', 'ok'))).toEqual([]);
		expect(episodeId(BRAND_ID, { platform: 'meta', last_successful_sync_at: 'x' })).toBe(`${BRAND_ID}:meta:x`);
	});

	it('remembers on the first live poll, then emits only unseen ids', () => {
		const first = selectNew([{ id: 'b' }, { id: 'a' }], {}, false);
		expect(first.emit).toEqual([]);
		const second = selectNew([{ id: 'c' }, { id: 'b' }, { id: 'a' }], first.state, false);
		expect(second.emit).toEqual([{ id: 'c' }]);
		expect(second.state.seen).toEqual(['c', 'b', 'a']);
	});

	it('a manual run returns the newest item and leaves state alone', () => {
		const out = selectNew([{ id: 'c' }, { id: 'b' }], { seen: ['b'] }, true);
		expect(out.emit).toEqual([{ id: 'c' }]);
		expect(out.state).toEqual({ seen: ['b'] });
	});

	it('caps the remembered ids', () => {
		const many = Array.from({ length: SEEN_CAP + 20 }, (_, i) => `old_${i}`);
		const out = selectNew([{ id: 'new' }], { seen: many }, false);
		expect(out.state.seen).toHaveLength(SEEN_CAP);
		expect(out.state.seen?.[0]).toBe('new');
	});
});

describe('Cresva Trigger', () => {
	const poll = (params: IDataObject, staticData: IDataObject, mode: 'trigger' | 'manual', body: unknown) => {
		const { ctx, http } = pollContext(params, staticData, mode, [{ body }]);
		return { out: new CresvaTrigger().poll.call(ctx as unknown as IPollFunctions), http };
	};

	it('New Anomaly: baseline, then one new anomaly, then nothing', async () => {
		const state: IDataObject = {};
		const params = { event: 'newAnomaly', brandId: BRAND_ID, status: 'active' };

		const p1 = poll(params, state, 'trigger', fx.anomalies(['anom_1']));
		expect(await p1.out).toBeNull();
		expect(p1.http.calls[0].credential).toBe('cresvaApi');
		expect(p1.http.calls[0].options).toMatchObject({
			method: 'GET',
			url: 'https://api.cresva.ai/v1/anomalies',
			qs: { brand_id: BRAND_ID, status: 'active', days: 30, limit: 50 },
		});

		const p2 = poll(params, state, 'trigger', fx.anomalies(['anom_2', 'anom_1']));
		expect((await p2.out)?.[0].map((i) => i.json.id)).toEqual(['anom_2']);

		const p3 = poll(params, state, 'trigger', fx.anomalies(['anom_2', 'anom_1']));
		expect(await p3.out).toBeNull();
	});

	it('Sync Starts Failing fires once per episode', async () => {
		const state: IDataObject = {};
		const params = { event: 'syncFailing', brandId: BRAND_ID };
		expect(await poll(params, state, 'trigger', fx.sync(null, 'ok')).out).toBeNull(); // baseline, all healthy
		const started = await poll(params, state, 'trigger', fx.sync('2026-11-26T04:00:00.000Z')).out;
		expect(started?.[0].map((i) => i.json.platform)).toEqual(['meta']);
		expect(await poll(params, state, 'trigger', fx.sync('2026-11-26T04:00:00.000Z')).out).toBeNull(); // still the same episode
		const again = await poll(params, state, 'trigger', fx.sync('2026-11-28T04:00:00.000Z')).out; // recovered, failed again
		expect(again?.[0]).toHaveLength(1);
	});

	it('a manual test run returns the newest item even on the first poll', async () => {
		const out = await poll({ event: 'newReport' }, {}, 'manual', fx.reports).out;
		expect(out?.[0][0].json).toMatchObject({ id: 'rep_2', brand_id: BRAND_ID });
	});
});

describe('Cresva node', () => {
	it('Ask a Question posts the question and brand with the Cresva credential', async () => {
		const { result, http } = run({ operation: 'askQuestion', brandId: BRAND_ID, question: 'What was ROAS by campaign last week?' }, [{ body: fx.query }]);
		const [[item]] = await result;
		expect(item.json.interpretation).toMatchObject({ level: 'campaign' });
		expect(http.calls[0].credential).toBe('cresvaApi');
		expect(http.calls[0].options).toMatchObject({
			method: 'POST',
			url: 'https://api.cresva.ai/v1/query',
			body: { question: 'What was ROAS by campaign last week?', brand_id: BRAND_ID },
		});
	});

	it('Get Metrics sends dates as YYYY-MM-DD and leaves the brand out when empty', async () => {
		const { result, http } = run(
			{ operation: 'getMetrics', brandId: '', dateFrom: '2026-11-01T00:00:00.000-05:00', dateTo: '2026-11-02', metricsOptions: { level: 'campaign' } },
			[{ body: fx.metrics }],
		);
		await result;
		expect(http.calls[0].options.qs).toEqual({ date_from: '2026-11-01', date_to: '2026-11-02', level: 'campaign' });
	});

	it('Get Budget Recommendations sends only the constraints that are set', async () => {
		const { result, http } = run(
			{ operation: 'getBudgetRecommendations', brandId: BRAND_ID, optimizationGoal: 'maximize_roas', recommendationOptions: { min_roas: 2 } },
			[{ body: fx.recommendations }],
		);
		await result;
		expect(http.calls[0].options.body).toEqual({ brand_id: BRAND_ID, optimization_goal: 'maximize_roas', constraints: { min_roas: 2 } });
	});

	it('Get Forecast with no forecast yet fails with the data not ready message', async () => {
		const { result } = run({ operation: 'getForecast', forecastType: 'roas', forecastOptions: {} }, [
			{ status: 409, body: fx.error('data_not_ready', 'No forecast has been computed for this brand.') },
		]);
		await expect(result).rejects.toThrow(/no data for this yet.*No forecast has been computed/);
	});

	it('continue on fail turns an invalid key into an error item instead of stopping', async () => {
		const { result } = run({ operation: 'findCreatives', creativesOptions: {} }, [{ status: 401, body: fx.error('unauthorized', 'Unknown API key.') }], { continueOnFail: true });
		const [[item]] = await result;
		expect(String(item.json.error)).toMatch(/Invalid API key/);
	});

	it('Get Many Brands returns one item per brand, and so does the dropdown', async () => {
		const { result } = run({ operation: 'getBrands' }, [{ body: fx.brands }]);
		expect((await result)[0].map((i) => i.json.name)).toEqual(['Birchwell', 'Birchwell Outlet']);

		const { ctx } = execContext({}, [{ body: fx.brands }]);
		const options = await new Cresva().methods.loadOptions.getBrands.call(ctx as unknown as ILoadOptionsFunctions);
		expect(options).toEqual([
			{ name: 'Birchwell', value: BRAND_ID },
			{ name: 'Birchwell Outlet', value: 'brnd_birchwell_outlet' },
		]);
	});
});

describe('package', () => {
	it('has no runtime dependencies', () => {
		expect((pkg as { dependencies?: object }).dependencies ?? {}).toEqual({});
		expect(pkg.license).toBe('MIT');
	});
});
