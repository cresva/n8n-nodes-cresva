import type { INodeProperties } from 'n8n-workflow';

export const brandField: INodeProperties = {
	displayName: 'Brand Name or ID',
	name: 'brandId',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getBrands' },
	default: '',
	description:
		'The brand to read. Required when your account has more than one brand. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};
