# Changelog

## 0.1.3 (2026-12-12)

- Icons: the Cresva node, the Cresva Trigger and the Cresva API credential show the Cresva logo (dark mark on cream, 512 by 512) in place of the placeholder "C".

## 0.1.2 (2026-11-28)

- Node picker: the Node details panel shows the package's own description. n8n merges Cresva Trigger into the Cresva node in the picker and shows the trigger's description for both, so the trigger's description now describes the whole package (the Cresva node's actions, then the trigger events).
- Cresva Trigger, New Anomaly: each item leads with `summary`, a plain-language sentence about the anomaly (for example "CPA was $84.20 on 27 Nov 2026, about 3 times its usual level of $28.40. Severity: high."). The raw detector `note` is kept. When the API sends no `summary` (the API before its next release), `summary` falls back to `note`.

## 0.1.1

- Published from GitHub Actions with an npm provenance statement (0.1.0 was published without one).
- README: example workflows and a link to the Cresva API documentation.

## 0.1.0

- Cresva node: Ask a Question, Get Metrics, Find Creatives, Get Attribution, Get Forecast, Get Budget Recommendations, Get Many Brands.
- Cresva Trigger (polling): New Anomaly, New Report, Sync Starts Failing.
- Cresva API credential with a connection test.
