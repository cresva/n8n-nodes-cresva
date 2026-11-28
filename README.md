# n8n-nodes-cresva

n8n community nodes for [Cresva](https://cresva.ai), the AI growth team for ecommerce brands. Ask plain language questions about ad performance across Meta, Google and TikTok, read metrics, creatives, forecasts, attribution and budget recommendations, and start workflows when Cresva detects an anomaly, generates a report or a platform sync starts failing.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Example workflows](#example-workflows) · [Limits](#limits) · [API documentation](#api-documentation)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) and install `n8n-nodes-cresva`.

The package has no runtime dependencies.

## Credentials

1. Create an API key at [cresva.ai/settings/api-keys](https://cresva.ai/settings/api-keys).
2. In n8n, create a **Cresva API** credential and paste the key.

Keys starting `cresva_sk_live_` read your real data. Keys starting `cresva_sk_test_` return simulated data, which is useful for building a workflow before connecting an ad account. The credential test lists your brands (`GET /v1/brands`).

## Operations

Every operation takes a **Brand**, chosen from a dropdown of the brands your key can reach. It is required when your account has more than one brand.

| Resource | Operation | API call |
|---|---|---|
| Question | Ask | `POST /v1/query` |
| Performance | Get Metrics | `GET /v1/metrics` |
| Performance | Find Creatives | `GET /v1/creatives` |
| Performance | Get Attribution | `GET /v1/attribution` |
| Forecast | Get | `GET /v1/forecasts` |
| Budget Recommendation | Get | `POST /v1/recommendations` (recommends only, never changes any budget) |
| Brand | Get Many | `GET /v1/brands` |

Errors come back as plain messages: an invalid key says so, a forecast that does not exist yet says there is no data for it yet, and a rate limit asks you to retry later. Turn on the node's **Retry On Fail** setting to retry automatically.

## Trigger

**Cresva Trigger** polls on the schedule you set in n8n.

| Event | Fires |
|---|---|
| New Anomaly | once per newly detected anomaly, optionally filtered by status |
| New Report | once per newly generated report, optionally filtered by type |
| Sync Starts Failing | once per failure episode for each platform. It fires again only after a successful sync is followed by a new failure. |

The first poll after a workflow is activated records what already exists and emits nothing, so activating a workflow does not replay history. A manual test run returns the newest item so there is something to map.

## Example workflows

These use Birchwell, Cresva's synthetic demo brand. A test key (`cresva_sk_test_`) returns the same kind of simulated data, so each one can be built before an ad account is connected.

1. **Tell the team when Birchwell's CPA jumps.** Cresva Trigger, event New Anomaly, brand Birchwell. Add an IF node that keeps anomalies of severity 3 or more, then a Slack or email node that posts the metric, its value and the detector's note.
2. **File every new Birchwell report.** Cresva Trigger, event New Report, brand Birchwell. Add a Google Sheets node that appends a row with the report's type, date range and when it was generated, so the account history keeps itself.
3. **Ask a question every Monday.** A Schedule Trigger set to Monday at 09:00, then the Cresva node, resource Question, operation Ask, brand Birchwell, question "What was ROAS by channel last week?". Send the returned rows to your team.
4. **Hear about a failing sync once.** Cresva Trigger, event Sync Starts Failing, brand Birchwell, then a notification node. It fires once per failure episode, not on every poll.
5. **Get a budget split to review.** The Cresva node, resource Budget Recommendation, operation Get, brand Birchwell. The node only recommends: it changes no budget, and any change is made and approved in Cresva.

## Limits

These come from the Cresva API today:

- No webhooks, so the trigger polls.
- No `updated_at` field, so there is no "updated item" trigger.
- No `since` or cursor parameter; the trigger remembers the ids it has seen.
- Report `download_url` is always empty, so New Report cannot attach the file.

Coming to the Cresva API (built, not released yet). This integration does not use any of it until it is live, and keeps polling as described above:

- **`GET /v1/me`**: the key's id, type (live or test), company and the brands it reaches. A cheaper connection test than `GET /v1/brands`.
- **A documented brand order**: `GET /v1/brands` returns brands by `created_at`, oldest first, then by id.
- **`updated_at` and a change feed** on `GET /v1/anomalies`, `GET /v1/reports` and `GET /v1/brands`: pass `updated_since` or the `next_cursor` from the last page, and get every row created or changed since, oldest first, with none repeated or skipped. That makes "updated item" triggers possible.
- **A working `download_url`** on reports: a link to the PDF that works for 15 minutes without the key, and stops working at once if the key is revoked.
- **Webhooks**: endpoints added in Cresva under Settings, Company, Webhooks receive `anomaly.created`, `report.generated` and `sync.failing`, signed with a `Cresva-Signature` header (HMAC-SHA256 over the timestamp and body), retried for about a day. Triggers could then be instant instead of polling.

## API documentation

The nodes call the Cresva public API at `https://api.cresva.ai`. Its documentation, including authentication, rate limits and errors, is at [cresva.ai/docs](https://cresva.ai/docs), and every endpoint is in the [API reference](https://cresva.ai/docs/reference).

## Development

```
npm install
npm run lint
npm test
npm run build
```

Tests run against fixtures with a recording stand in for n8n's HTTP helper. They never reach the network. Sample data uses the synthetic Birchwell demo brand.

## License

[MIT](LICENSE.md)
