import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

export const API_BASE = 'https://api.cresva.ai';
export const API_KEYS_URL = 'https://cresva.ai/settings/api-keys';

type Ctx = IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions;

/** Drops undefined, null and empty strings so optional inputs are not sent. */
export function clean(obj: IDataObject | undefined): IDataObject | undefined {
	if (!obj) return undefined;
	const out: IDataObject = {};
	for (const [k, v] of Object.entries(obj)) {
		if (v === undefined || v === null || v === '') continue;
		out[k] = v;
	}
	return out;
}

/** Turns Cresva's error body into a message a workflow owner can act on. */
export function errorMessage(status: number, body: unknown): string {
	const err = ((body as IDataObject | undefined)?.error ?? {}) as IDataObject;
	const detail = typeof err.message === 'string' ? ` Cresva said: ${err.message}` : '';
	switch (status) {
		case 401:
			return `Invalid API key. Check the key or create a new one at ${API_KEYS_URL}.${detail}`;
		case 403:
			return `This API key cannot read that brand. Choose another brand or use a key that covers it.${detail}`;
		case 404:
			return `Not found.${detail}`;
		case 409:
			return `Cresva has no data for this yet. Nothing has been ingested or computed for this brand, so there is nothing to return. Try again once the brand has synced.${detail}`;
		case 429: {
			const retry = typeof err.retry_after === 'number' ? err.retry_after : 60;
			return `Cresva rate limit reached. Please retry later (in about ${retry} seconds).${detail}`;
		}
		case 400: {
			// The API names the field it refused. Only a brand refusal gets the brand hint.
			const brandHint = /brand/i.test(String(err.message ?? '')) ? ' If your account has more than one brand, choose a Brand.' : '';
			return `Cresva could not accept the request.${brandHint}${detail}`;
		}
		default:
			return `Cresva had an internal error (HTTP ${status}). Please retry later.${detail}`;
	}
}

export async function cresvaRequest(
	this: Ctx,
	method: IHttpRequestMethods,
	path: string,
	qs?: IDataObject,
	body?: IDataObject,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `${API_BASE}${path}`,
		qs: clean(qs),
		body: method === 'GET' ? undefined : clean(body),
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	const res = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'cresvaApi',
		options,
	)) as IN8nHttpFullResponse;
	if (res.statusCode >= 400) {
		throw new NodeOperationError(this.getNode(), errorMessage(res.statusCode, res.body), {
			description: `HTTP ${res.statusCode} from ${method} ${path}`,
		});
	}
	return res.body as IDataObject;
}

/** Accepts YYYY-MM-DD or an ISO datetime and returns YYYY-MM-DD, or null. */
export function toDate(value: unknown): string | null {
	const m = String(value ?? '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
	return m ? m[1] : null;
}
