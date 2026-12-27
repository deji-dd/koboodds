import { loadForwardConfig } from "../src/forward/config";
import { formatAlertDigest } from "../src/forward/format";
import { findValueAlerts } from "../src/forward/value-alert";
import { fetchEplOdds } from "../src/odds/the-odds-api";

const config = loadForwardConfig();
const snapshot = await fetchEplOdds({
	apiKey: config.oddsApiKey,
	baseUrl: config.oddsApiBaseUrl,
});
const nowMs = Date.parse(snapshot.fetchedAt);
const allAlerts = findValueAlerts(snapshot.events, nowMs);
const alerts = allAlerts.filter(
	(alert) => alert.expectedValue >= config.minimumEdge,
);
console.log(
	`Fetched ${snapshot.fetchedAt}; upcoming EPL events: ${
		snapshot.events.filter((event) => Date.parse(event.commence_time) > nowMs)
			.length
	}; picks above the +${(config.minimumEdge * 100).toFixed(1)}% edge filter: ${
		alerts.length
	} of ${allAlerts.length}; credits remaining: ${
		snapshot.quota.remaining ?? "unknown"
	}`,
);
if (alerts.length > 0) {
	console.log(formatAlertDigest(alerts, config.timeZone));
}
