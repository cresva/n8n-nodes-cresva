# n8n verified community node: the submission (prepared 2026-11-28, not submitted)

Submit at https://creators.n8n.io/nodes once the steps under "Before
submitting" are done. Review can take up to four weeks.

## The text to paste

**Package:** n8n-nodes-cresva

**npm:** https://www.npmjs.com/package/n8n-nodes-cresva

**Repository:** https://github.com/cresva/n8n-nodes-cresva (public, MIT)

**Service:** Cresva (https://cresva.ai), one third-party service. API
documentation: https://cresva.ai/docs

**Summary:** A Cresva node and a Cresva Trigger. Cresva is an AI growth team
for ecommerce brands: it reads a brand's ad and store performance, detects
anomalies, forecasts results and recommends budget splits. The node asks
Cresva a question in plain language and reads metrics, creative
performance, attribution, forecasts, budget recommendations and brands. The
trigger polls for new anomalies, new reports and a platform sync that starts
failing (once per failure episode). Every operation reads; nothing changes a
budget or an ad account.

**Authentication:** one Cresva API key in a "Cresva API" credential, sent as
`Authorization: Bearer <key>`, tested with `GET /v1/brands`. A test key
(`cresva_sk_test_`) returns simulated data, so a reviewer can run every
operation without connecting an ad account.

**Build:** created with `@n8n/node-cli` (0.58.8), TypeScript, `n8n-node lint`
clean, no runtime dependencies (`n8n-workflow` is a peer dependency only),
no environment variables, no file reads or writes, English only. The trigger
is programmatic (polling); the node is programmatic.

## Checked against the verification guidelines (2026-11-28)

| Requirement | State |
|---|---|
| Name starts `n8n-nodes-` | yes |
| Keyword `n8n-community-node-package` | yes |
| `n8n` attribute lists nodes and credentials | yes (`strict: true`) |
| MIT license | yes (`LICENSE.md`, `"license": "MIT"`) |
| No runtime dependencies | yes |
| `@n8n/node-cli` 0.23.0 or later as a devDependency | yes, 0.58.8 |
| `npm run lint` passes | yes |
| No env vars, no filesystem | yes (searched `nodes/` and `credentials/`) |
| README with usage, examples and authentication | yes (examples added in 0.1.1) |
| npm repository URL matches the GitHub repository | yes |
| Repository public, git link works | yes |
| Published from GitHub Actions with provenance | **NO for 0.1.0** (published locally, no attestation). 0.1.1 is the fix. |
| npm author or maintainer matches the repository | **check**: the npm maintainer is a personal npm user; the package author is "Cresva". Make sure that npm user is a member of the `cresva` GitHub organisation, or add the organisation's npm user as a maintainer. |
| `npx @n8n/scan-community-package n8n-nodes-cresva` passes | **not run here**; run it after 0.1.1 is published |

## Before submitting (owner)

1. Push `main` of this repository (it is ahead of GitHub with the README and
   the 0.1.1 version).
2. Add the trusted publisher on npm (npm 11.15.0 or later; `--otp` is npm's
   one-time password option for accounts with two-factor authentication):

   ```
   npm trust github n8n-nodes-cresva --file publish.yml --repo cresva/n8n-nodes-cresva --allow-publish -y --otp=<code>
   ```

   (Or on npmjs.com: the package, Settings, Trusted Publisher, GitHub Actions,
   organization `cresva`, repository `n8n-nodes-cresva`, workflow `publish.yml`.)
3. Create a GitHub release with tag `v0.1.1`. `.github/workflows/publish.yml`
   checks the tag against `package.json`, lints, tests, builds and runs
   `npm publish --provenance --access public`.
4. Confirm the provenance: `npm view n8n-nodes-cresva@0.1.1 dist.attestations`
   prints an attestation (0.1.0 prints nothing).
5. Remove the stray `0.0.0-stage` version (published 2026-11-27T20:44:59Z;
   npm allows unpublishing within 72 hours, so until 2026-11-30T20:44:59Z,
   and after that only with a single maintainer, under 300 downloads a week
   and no dependents):

   ```
   npm unpublish n8n-nodes-cresva@0.0.0-stage --otp=<code>
   ```

   If npm refuses, deprecate it instead:

   ```
   npm deprecate n8n-nodes-cresva@0.0.0-stage "Not a release. Install n8n-nodes-cresva@latest." --otp=<code>
   ```

6. Optionally deprecate 0.1.0 so installs move to the provenance build:
   `npm deprecate n8n-nodes-cresva@0.1.0 "Use 0.1.1 or later." --otp=<code>`
7. Run `npx @n8n/scan-community-package n8n-nodes-cresva`, then submit the
   text above in the Creator Portal.
