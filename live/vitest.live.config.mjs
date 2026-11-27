// Config for the live check only. `npm test` never loads this file or the
// live directory: the default include matches *.test.ts and this is *.live.mjs.
export default {
	test: { include: ['live/**/*.live.mjs'], maxWorkers: 1, testTimeout: 30000 },
};
