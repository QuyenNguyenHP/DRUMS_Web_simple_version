// Chart definitions shared by the Remote.It page (dark) and its PDF report (light).
import * as echarts from "echarts";

export const DARK = { surface: "#111e30", ink: "#e2e8f0", muted: "#a9bbce", grid: "#29394d", bar: "#338ced", quiet: "#64748b", good: "#0aac23", critical: "#dc3c3d" };
export const LIGHT = { surface: "#ffffff", ink: "#191919", muted: "#555555", grid: "#e7e7e7", bar: "#2370cd", quiet: "#9c9c9c", good: "#0aac23", critical: "#dc3c3d" };

export const offlineHours = (device, capturedAt) => (device.online || !device.lastReported
  ? null
  : Math.max(0, Math.floor((Date.parse(capturedAt) - Date.parse(device.lastReported)) / 3600000)));

export const formatOffline = (hours) => {
  if (hours === null) return "Unknown";
  const days = Math.floor(hours / 24);
  return `${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"} ${hours % 24} h`;
};

export const formatTime = (value) => (value
  ? new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
  : "Unknown");

// Offline first, most recently lost at the top: those are worth checking first.
export const sortDevices = (devices) => [...devices].sort((a, b) => a.online - b.online
  || (a.online ? 0 : (Date.parse(b.lastReported) || 0) - (Date.parse(a.lastReported) || 0))
  || a.name.localeCompare(b.name));

const NO_REASON = "Not filled in";
const BUCKETS = [["< 7 days", 168], ["7–30 days", 720], ["30–180 days", 4320], ["180–365 days", 8760], ["> 1 year", Infinity]];

export const summarize = (devices, capturedAt) => {
  const offline = sortDevices(devices.filter((device) => !device.online))
    .map((device) => ({ ...device, hours: offlineHours(device, capturedAt) }));
  const known = offline.filter((device) => device.hours !== null);

  const ages = BUCKETS.map(([label, limit], index) => ({
    label,
    count: known.filter(({ hours }) => hours < limit && (index === 0 || hours >= BUCKETS[index - 1][1])).length,
  }));
  if (known.length < offline.length) ages.push({ label: "Unknown", count: offline.length - known.length });

  const groups = new Map();
  let missing = 0;
  offline.forEach((device) => {
    const text = device.annotation?.reason?.trim();
    if (!text) { missing += 1; return; }
    const key = text.toLocaleLowerCase();
    const group = groups.get(key) ?? { label: text, count: 0 };
    group.count += 1;
    groups.set(key, group);
  });
  const ranked = [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const reasons = ranked.length > 5
    ? [...ranked.slice(0, 4), { label: "Other reasons", count: ranked.slice(4).reduce((sum, item) => sum + item.count, 0) }]
    : ranked;
  if (missing) reasons.push({ label: NO_REASON, count: missing, quiet: true });

  return { total: devices.length, online: devices.length - offline.length, offline: offline.length, known, ages, reasons };
};

const plural = (count) => `${count} ${count === 1 ? "device" : "devices"}`;
const base = (theme) => ({
  backgroundColor: theme.surface,
  textStyle: { fontFamily: "Arial, 'Noto Sans', sans-serif", color: theme.ink },
  aria: { enabled: true },
});
const tooltip = (theme, formatter) => ({
  trigger: "item",
  confine: true,
  // Reasons and names are typed by people: show them as text, never as HTML.
  formatter: (params) => echarts.format.encodeHTML(formatter(params)),
  backgroundColor: "#172c45",
  borderColor: "#3d5674",
  textStyle: { color: "#e2e8f0", fontSize: 13 },
});
const valueAxis = (theme) => ({ type: "value", minInterval: 1, splitNumber: 4, axisLabel: { color: theme.muted, fontSize: 12, hideOverlap: true }, splitLine: { lineStyle: { color: theme.grid } } });
const categoryAxis = (theme, data, label = {}) => ({ type: "category", data, axisTick: { show: false }, axisLine: { lineStyle: { color: theme.quiet } }, axisLabel: { color: theme.ink, fontSize: 12, interval: 0, ...label } });
const valueLabel = (theme, position) => ({ show: true, position, color: theme.ink, fontSize: 13, fontWeight: 600 });

const horizontalBars = (theme, rows, labelWidth, describe) => ({
  ...base(theme),
  tooltip: tooltip(theme, ({ dataIndex }) => describe(rows[dataIndex])),
  grid: { left: 8, right: 52, top: 8, bottom: 8, containLabel: true },
  xAxis: valueAxis(theme),
  yAxis: { ...categoryAxis(theme, rows.map((row) => row.label), { width: labelWidth, overflow: "truncate" }), inverse: true },
  series: [{
    type: "bar",
    barMaxWidth: 20,
    label: { ...valueLabel(theme, "right"), formatter: ({ value }) => value.toLocaleString("en-US") },
    data: rows.map((row) => ({ value: row.count, itemStyle: { color: row.quiet ? theme.quiet : theme.bar, borderRadius: [0, 4, 4, 0] } })),
  }],
});

export const statusOption = (summary, theme) => ({
  ...base(theme),
  tooltip: tooltip(theme, ({ name, value, percent }) => `${name}: ${plural(value)} (${Math.round(percent)}%)`),
  legend: { bottom: 0, icon: "circle", itemGap: 22, textStyle: { color: theme.ink, fontSize: 13 }, formatter: (name) => `${name}: ${name === "Online" ? summary.online : summary.offline}` },
  title: {
    text: summary.total ? `${Math.round((summary.online / summary.total) * 100)}%` : "–",
    subtext: "online",
    left: "center",
    top: "32%",
    itemGap: 2,
    textStyle: { color: theme.ink, fontSize: 32, fontWeight: 700 },
    subtextStyle: { color: theme.muted, fontSize: 13 },
  },
  series: [{
    type: "pie",
    radius: ["58%", "82%"],
    center: ["50%", "44%"],
    label: { show: false },
    emphasis: { scaleSize: 5 },
    itemStyle: { borderColor: theme.surface, borderWidth: 2 },
    data: [
      { name: "Online", value: summary.online, itemStyle: { color: theme.good } },
      { name: "Offline", value: summary.offline, itemStyle: { color: theme.critical } },
    ],
  }],
});

export const agesOption = (summary, theme) => ({
  ...base(theme),
  tooltip: tooltip(theme, ({ name, value }) => `${name}: ${plural(value)}`),
  grid: { left: 8, right: 8, top: 26, bottom: 8, containLabel: true },
  xAxis: categoryAxis(theme, summary.ages.map((row) => row.label.replace(" days", "\ndays").replace(" year", "\nyear"))),
  yAxis: valueAxis(theme),
  series: [{ type: "bar", barMaxWidth: 24, label: valueLabel(theme, "top"), itemStyle: { color: theme.bar, borderRadius: [4, 4, 0, 0] }, data: summary.ages.map((row) => row.count) }],
});

export const reasonsOption = (summary, theme) =>
  horizontalBars(theme, summary.reasons, 130, (row) => `${row.label}: ${plural(row.count)}`);

export const durationOption = (summary, theme) => horizontalBars(
  theme,
  summary.known.map((device) => ({ ...device, label: device.name, count: Math.floor(device.hours / 24) })),
  150,
  (row) => `${row.name}: offline ${formatOffline(row.hours)}${row.annotation?.reason ? ` – ${row.annotation.reason}` : ""}`,
);

export const durationHeight = (summary) => Math.max(120, summary.known.length * 32 + 44);
