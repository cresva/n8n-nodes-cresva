import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { getBrands } from './shared/brands';
import { brandField } from './shared/fields';
import { cresvaRequest, toDate } from './shared/transport';

const show = (...operation: string[]) => ({ displayOptions: { show: { operation } } });

export class Cresva implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Cresva',
		name: 'cresva',
		icon: { light: 'file:cresva.svg', dark: 'file:cresva.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Ask questions about ad performance and read metrics, creatives, forecasts, attribution and budget recommendations',
		defaults: { name: 'Cresva' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'cresvaApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Brand', value: 'brand' },
					{ name: 'Budget Recommendation', value: 'budgetRecommendation' },
					{ name: 'Forecast', value: 'forecast' },
					{ name: 'Performance', value: 'performance' },
					{ name: 'Question', value: 'question' },
				],
				default: 'question',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['question'] } },
				options: [{ name: 'Ask', value: 'askQuestion', action: 'Ask a question', description: 'Ask a plain language question about ad performance' }],
				default: 'askQuestion',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['performance'] } },
				options: [
					{ name: 'Find Creatives', value: 'findCreatives', action: 'Find creatives', description: 'Per creative performance over recent days' },
					{ name: 'Get Attribution', value: 'getAttribution', action: 'Get attribution', description: 'Attributed performance by channel under your own model' },
					{ name: 'Get Metrics', value: 'getMetrics', action: 'Get metrics', description: 'Ad performance over a date range at any level' },
				],
				default: 'getMetrics',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['forecast'] } },
				options: [{ name: 'Get', value: 'getForecast', action: 'Get a forecast', description: 'Stored forecast with confidence intervals' }],
				default: 'getForecast',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['budgetRecommendation'] } },
				options: [
					{
						name: 'Get',
						value: 'getBudgetRecommendations',
						action: 'Get budget recommendations',
						description: 'Recommended budget changes. Recommends only, never changes any budget.',
					},
				],
				default: 'getBudgetRecommendations',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['brand'] } },
				options: [{ name: 'Get Many', value: 'getBrands', action: 'Get many brands', description: 'List the brands this API key can reach' }],
				default: 'getBrands',
			},
			{ ...brandField, ...show('askQuestion', 'findCreatives', 'getAttribution', 'getBudgetRecommendations', 'getForecast', 'getMetrics') },

			// Ask a Question
			{
				displayName: 'Question',
				name: 'question',
				type: 'string',
				typeOptions: { rows: 2 },
				required: true,
				default: '',
				placeholder: 'What was ROAS by campaign last week?',
				description: 'A question in plain language, up to 500 characters',
				...show('askQuestion'),
			},

			// Date range, shared by metrics and attribution
			{ displayName: 'Start Date', name: 'dateFrom', type: 'dateTime', required: true, default: '', description: 'First day to include', ...show('getMetrics', 'getAttribution') },
			{ displayName: 'End Date', name: 'dateTo', type: 'dateTime', required: true, default: '', description: 'Last day to include', ...show('getMetrics', 'getAttribution') },

			// Get Metrics
			{
				displayName: 'Options',
				name: 'metricsOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				...show('getMetrics'),
				options: [
					{ displayName: 'Granularity', name: 'granularity', type: 'options', default: 'day', options: [{ name: 'Day', value: 'day' }, { name: 'Hour', value: 'hour' }, { name: 'Month', value: 'month' }, { name: 'Week', value: 'week' }] },
					{ displayName: 'Level', name: 'level', type: 'options', default: 'account', options: [{ name: 'Account', value: 'account' }, { name: 'Ad', value: 'ad' }, { name: 'Ad Set', value: 'adset' }, { name: 'Campaign', value: 'campaign' }] },
					{ displayName: 'Limit', name: 'limit', type: 'number', typeOptions: { minValue: 1, maxValue: 500 }, default: 50, description: 'Max number of results to return' },
					{ displayName: 'Metrics', name: 'metrics', type: 'string', default: 'spend,revenue,roas,cpa,conversions', description: 'Comma-separated metric names' },
				],
			},

			// Find Creatives
			{
				displayName: 'Options',
				name: 'creativesOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				...show('findCreatives'),
				options: [
					{ displayName: 'Channel', name: 'channel', type: 'options', default: 'meta', options: [{ name: 'Google', value: 'google' }, { name: 'Meta', value: 'meta' }, { name: 'TikTok', value: 'tiktok' }] },
					{ displayName: 'Days', name: 'days', type: 'number', typeOptions: { minValue: 1, maxValue: 365 }, default: 30, description: 'How many recent days to cover' },
					{ displayName: 'Limit', name: 'limit', type: 'number', typeOptions: { minValue: 1, maxValue: 200 }, default: 50, description: 'Max number of results to return' },
				],
			},

			// Get Forecast
			{
				displayName: 'Forecast Type',
				name: 'forecastType',
				type: 'options',
				required: true,
				default: 'revenue',
				options: [{ name: 'CAC', value: 'cac' }, { name: 'Conversions', value: 'conversions' }, { name: 'Custom', value: 'custom' }, { name: 'Revenue', value: 'revenue' }, { name: 'ROAS', value: 'roas' }],
				...show('getForecast'),
			},
			{
				displayName: 'Options',
				name: 'forecastOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				...show('getForecast'),
				options: [
					{ displayName: 'Custom Metric', name: 'metric', type: 'string', default: '', description: 'Metric name, used only when Forecast Type is Custom' },
					{ displayName: 'Horizon Days', name: 'horizon_days', type: 'number', typeOptions: { minValue: 7, maxValue: 365 }, default: 30 },
					{ displayName: 'Include Confidence Interval', name: 'include_confidence', type: 'boolean', default: true, description: 'Whether to include the low and high bounds' },
				],
			},

			// Get Attribution
			{
				displayName: 'Options',
				name: 'attributionOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				...show('getAttribution'),
				options: [
					{ displayName: 'Channels', name: 'channels', type: 'string', default: '', placeholder: 'meta,google', description: 'Comma-separated channel filter' },
					{ displayName: 'Metric', name: 'metric', type: 'options', default: 'revenue', options: [{ name: 'CAC', value: 'cac' }, { name: 'CPA', value: 'cpa' }, { name: 'Purchases', value: 'purchases' }, { name: 'Revenue', value: 'revenue' }, { name: 'ROAS', value: 'roas' }, { name: 'Spend', value: 'spend' }] },
				],
			},

			// Get Budget Recommendations
			{
				displayName: 'Optimization Goal',
				name: 'optimizationGoal',
				type: 'options',
				default: 'maximize_revenue',
				options: [{ name: 'Maximize Revenue', value: 'maximize_revenue' }, { name: 'Maximize ROAS', value: 'maximize_roas' }, { name: 'Minimize CAC', value: 'minimize_cac' }],
				...show('getBudgetRecommendations'),
			},
			{
				displayName: 'Options',
				name: 'recommendationOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				...show('getBudgetRecommendations'),
				options: [
					{ displayName: 'Minimum ROAS', name: 'min_roas', type: 'number', default: 0 },
					{ displayName: 'Minimum Spend per Campaign', name: 'min_spend_per_campaign', type: 'number', default: 0 },
					{ displayName: 'Total Budget', name: 'total_budget', type: 'number', default: 0, description: "Total budget to spread, in the brand's currency" },
				],
			},
		],
	};

	methods = { loadOptions: { getBrands } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const brand_id = operation === 'getBrands' ? undefined : (this.getNodeParameter('brandId', i, '') as string);
				let body: IDataObject;

				const dateRange = () => {
					const date_from = toDate(this.getNodeParameter('dateFrom', i));
					const date_to = toDate(this.getNodeParameter('dateTo', i));
					if (!date_from || !date_to) {
						throw new NodeOperationError(this.getNode(), 'Start Date and End Date must be dates like 2026-11-01.', { itemIndex: i });
					}
					return { date_from, date_to };
				};

				switch (operation) {
					case 'askQuestion':
						body = await cresvaRequest.call(this, 'POST', '/v1/query', undefined, {
							question: this.getNodeParameter('question', i) as string,
							brand_id,
						});
						break;
					case 'getMetrics':
						body = await cresvaRequest.call(this, 'GET', '/v1/metrics', {
							brand_id,
							...dateRange(),
							...(this.getNodeParameter('metricsOptions', i, {}) as IDataObject),
						});
						break;
					case 'findCreatives':
						body = await cresvaRequest.call(this, 'GET', '/v1/creatives', {
							brand_id,
							...(this.getNodeParameter('creativesOptions', i, {}) as IDataObject),
						});
						break;
					case 'getForecast': {
						const o = this.getNodeParameter('forecastOptions', i, {}) as IDataObject;
						body = await cresvaRequest.call(this, 'GET', '/v1/forecasts', {
							brand_id,
							type: this.getNodeParameter('forecastType', i) as string,
							horizon_days: o.horizon_days,
							include_confidence: o.include_confidence === undefined ? undefined : String(o.include_confidence),
							metric: o.metric,
						});
						break;
					}
					case 'getAttribution':
						body = await cresvaRequest.call(this, 'GET', '/v1/attribution', {
							brand_id,
							...dateRange(),
							...(this.getNodeParameter('attributionOptions', i, {}) as IDataObject),
						});
						break;
					case 'getBudgetRecommendations': {
						const o = this.getNodeParameter('recommendationOptions', i, {}) as IDataObject;
						const constraints: IDataObject = {};
						if (o.min_spend_per_campaign) constraints.min_spend_per_campaign = o.min_spend_per_campaign;
						if (o.min_roas) constraints.min_roas = o.min_roas;
						body = await cresvaRequest.call(this, 'POST', '/v1/recommendations', undefined, {
							brand_id,
							optimization_goal: this.getNodeParameter('optimizationGoal', i, 'maximize_revenue') as string,
							total_budget: o.total_budget ? o.total_budget : undefined,
							constraints: Object.keys(constraints).length ? constraints : undefined,
						});
						break;
					}
					case 'getBrands': {
						const res = await cresvaRequest.call(this, 'GET', '/v1/brands');
						for (const b of (res.data as IDataObject[]) ?? []) out.push({ json: b, pairedItem: i });
						continue;
					}
					default:
						throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, { itemIndex: i });
				}
				out.push({ json: body, pairedItem: i });
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: i });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}
