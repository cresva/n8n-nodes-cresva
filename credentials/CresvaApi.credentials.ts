import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class CresvaApi implements ICredentialType {
	name = 'cresvaApi';

	displayName = 'Cresva API';

	icon: Icon = { light: 'file:../nodes/Cresva/cresva.svg', dark: 'file:../nodes/Cresva/cresva.dark.svg' };

	documentationUrl = 'https://github.com/cresva/n8n-nodes-cresva#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Create a key at https://cresva.ai/settings/api-keys. Keys starting cresva_sk_live_ read real data; keys starting cresva_sk_test_ return simulated data.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// There is no dedicated "who am I" endpoint, so the test lists the brands
	// the key can reach. A rejected key answers 401.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.cresva.ai',
			url: '/v1/brands',
			method: 'GET',
		},
	};
}
