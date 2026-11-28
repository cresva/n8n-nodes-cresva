import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { getBrands } from '../Cresva/shared/brands';
import { brandField } from '../Cresva/shared/fields';
import { itemsFor, selectNew, type PollEvent, type PollState } from '../Cresva/shared/polling';
import { cresvaRequest } from '../Cresva/shared/transport';

export class CresvaTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Cresva Trigger',
		name: 'cresvaTrigger',
		icon: { light: 'file:cresva.svg', dark: 'file:cresva.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["event"]}}',
		// n8n's node picker merges this trigger into the Cresva node and shows THIS
		// description for both (useActionsGeneration: app.description =
		// trigger.description), so it describes the whole package, not only the
		// trigger. Pinned in test/cresva.test.ts.
		description:
			'Ask questions about ad performance, read metrics, creatives, forecasts, attribution and budget recommendations, and start workflows when Cresva detects an anomaly, generates a report or a sync starts failing',
		defaults: { name: 'Cresva Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'cresvaApi', required: true }],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				required: true,
				default: 'newAnomaly',
				options: [
					{ name: 'New Anomaly', value: 'newAnomaly', description: 'Triggers when a new anomaly is detected' },
					{ name: 'New Report', value: 'newReport', description: 'Triggers when a new report is generated' },
					{
						name: 'Sync Starts Failing',
						value: 'syncFailing',
						description: 'Triggers when a platform sync starts failing. Fires once per failure episode, and again only after a successful sync is followed by a new failure.',
					},
				],
			},
			brandField,
			{
				displayName: 'Anomaly Status',
				name: 'status',
				type: 'options',
				default: '',
				description: 'Only trigger on anomalies with this status',
				displayOptions: { show: { event: ['newAnomaly'] } },
				options: [
					{ name: 'Active', value: 'active' },
					{ name: 'Any', value: '' },
					{ name: 'Confirmed', value: 'confirmed' },
					{ name: 'False Positive', value: 'false_positive' },
					{ name: 'Resolved', value: 'resolved' },
				],
			},
			{
				displayName: 'Report Type',
				name: 'reportType',
				type: 'string',
				default: '',
				placeholder: 'weekly',
				description: 'Only trigger on reports of this type. Leave empty for any type.',
				displayOptions: { show: { event: ['newReport'] } },
			},
		],
	};

	methods = { loadOptions: { getBrands } };

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as PollEvent;
		const brand_id = this.getNodeParameter('brandId', '') as string;

		let body: IDataObject;
		if (event === 'newAnomaly') {
			body = await cresvaRequest.call(this, 'GET', '/v1/anomalies', {
				brand_id,
				status: this.getNodeParameter('status', '') as string,
				days: 30,
				limit: 50,
			});
		} else if (event === 'newReport') {
			body = await cresvaRequest.call(this, 'GET', '/v1/reports', {
				brand_id,
				type: this.getNodeParameter('reportType', '') as string,
				limit: 50,
			});
		} else {
			body = await cresvaRequest.call(this, 'GET', '/v1/sync', { brand_id });
		}

		// One remembered set per event and brand, so changing either starts fresh.
		const staticData = this.getWorkflowStaticData('node');
		const key = `${event}:${brand_id || 'default'}`;
		const states = (staticData.cresva ?? {}) as Record<string, PollState>;
		const { emit, state } = selectNew(itemsFor(event, body), states[key] ?? {}, this.getMode() === 'manual');
		states[key] = state;
		staticData.cresva = states as unknown as IDataObject;

		if (!emit.length) return null;
		return [this.helpers.returnJsonArray(emit)];
	}
}
