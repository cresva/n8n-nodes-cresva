import type { IDataObject, ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { cresvaRequest } from './transport';

export async function getBrands(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const body = await cresvaRequest.call(this, 'GET', '/v1/brands');
	const data = (Array.isArray(body.data) ? body.data : []) as IDataObject[];
	return data.map((b) => ({ name: String(b.name ?? b.id), value: String(b.id) }));
}
