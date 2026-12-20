// Demo mode: answers every /api/* request in the browser with generated data,
// so the site runs without the Flask backend or any database.
// Values are a pure function of (engine, channel, time), so live readings,
// history trends and historical snapshots always agree with each other.
import {
  ANALOG_CHANNELS,
  DEMO_ALARMS,
  DEMO_USERS,
  DEMO_VESSELS,
  DIGITAL_SIGNALS,
  engineSerial,
} from "./demoData";

const HOUR_MS = 3600000;
const LIVE_LAG_MS = 4000;
const MAX_TREND_POINTS = 400;
const RUNNING_HOURS_EPOCH = Date.UTC(2026, 0, 1);
const USERS_STORAGE_KEY = "drums-demo-users";
const CONFIG_STORAGE_KEY = "drums-demo-backend-config";

// ---------------------------------------------------------------- fleet model

const FLEET = DEMO_VESSELS.map((vessel, vesselIndex) => ({
  ...vessel,
  vesselIndex,
  engineList: vessel.engines.map((key, engineIndex) => ({
    key,
    label: key,
    serialNo: engineSerial(vesselIndex, key, engineIndex),
    engineIndex,
    isMain: key === "PORT" || key === "STBD",
    baseRunning: vessel.running.includes(key),
  })),
}));

const findVessel = (key) => FLEET.find((vessel) => vessel.key === key);
const findEngine = (vessel, key) => vessel?.engineList.find((engine) => engine.key === key);
const findEngineBySerial = (vessel, serialNo) =>
  vessel?.engineList.find((engine) => engine.serialNo === String(serialNo).trim());

const analogByName = new Map(ANALOG_CHANNELS.map((channel) => [channel.name.toUpperCase(), channel]));
const digitalByLabel = new Map(DIGITAL_SIGNALS.map((signal) => [signal.label.toUpperCase(), signal]));

// ------------------------------------------------------------ deterministic noise

const hashString = (text) => {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const random01 = (seed, step) => {
  let value = (seed ^ Math.imul(step | 0, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
};

// Smooth noise in [-1, 1]; `position` is time divided by the noise period.
const smoothNoise = (seed, position) => {
  const step = Math.floor(position);
  const fraction = position - step;
  const eased = fraction * fraction * (3 - 2 * fraction);
  const from = random01(seed, step);
  const to = random01(seed, step + 1);
  return (from + (to - from) * eased) * 2 - 1;
};

// ------------------------------------------------------------- engine signals

const engineSeed = (vessel, engine) => hashString(`${vessel.key}|${engine.key}`);

// Standby engines start for a few hours each day, so trends show starts and stops.
const isRunning = (vessel, engine, timeMs) => {
  if (engine.baseRunning) return true;
  const hour = new Date(timeMs).getUTCHours();
  return (hour + vessel.vesselIndex * 5 + engine.engineIndex * 3) % 24 < 5;
};

const loadFraction = (seed, timeMs) => {
  const phase = (seed % 1000) / 1000 * Math.PI * 2;
  const value =
    0.58 +
    0.17 * Math.sin((timeMs / (5.5 * HOUR_MS)) * Math.PI * 2 + phase) +
    0.07 * smoothNoise(seed, timeMs / 600000) +
    0.015 * smoothNoise(seed + 7, timeMs / 20000);
  return Math.min(0.93, Math.max(0.22, value));
};

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const CYLINDER_OFFSETS = [-9, 4, 12, -5, 1, -12];

const analogValues = (vessel, engine, timeMs) => {
  const seed = engineSeed(vessel, engine);
  const running = isRunning(vessel, engine, timeMs);
  const jitter = (salt, period = 15000) => smoothNoise(seed + salt, timeMs / period);
  const f = running ? loadFraction(seed, timeMs) : 0;
  const ratedKw = engine.isMain ? 580 : 560;
  const values = {};

  const airCycle = ((timeMs / (47 * 60000)) + (seed % 97) / 97) % 1;
  values.starting_air_mpa = round(2.95 - 0.5 * airCycle + 0.01 * jitter(31), 2);
  const runningShare = engine.baseRunning ? 0.92 : 0.22;
  values.running_hour_h = round(
    14000 + vessel.vesselIndex * 1700 + engine.engineIndex * 650 +
      ((timeMs - RUNNING_HOURS_EPOCH) / HOUR_MS) * runningShare,
    1
  );

  if (running) {
    values.engine_load_ekw = round(f * ratedKw, 1);
    values.engine_speed_rpm = round(engine.isMain ? 520 + 230 * f + 2 * jitter(2) : 900 + 2.5 * jitter(2, 4000), 1);
    CYLINDER_OFFSETS.forEach((offset, index) => {
      const shifted = CYLINDER_OFFSETS[(index + engine.engineIndex) % CYLINDER_OFFSETS.length];
      values[`no${index + 1}_temp_c`] = round(262 + 168 * f + shifted + 4 * jitter(10 + index), 1);
    });
    values.ex_gas_tc_in1_c = round(335 + 195 * f + 4 * jitter(20), 1);
    values.ex_gas_tc_in2_c = round(329 + 192 * f + 4 * jitter(21), 1);
    values.ex_gas_tc_out_c = round(238 + 128 * f + 3 * jitter(22), 1);
    values.fo_inlet_mpa = round(0.43 + 0.008 * jitter(23), 2);
    values.lo_inlet_mpa = round(0.44 + 0.04 * f + 0.006 * jitter(24), 2);
    values.lo_inlet_c = round(60.5 + 5 * f + 0.4 * jitter(25, 60000), 1);
    values.ht_cw_outlet_c = round(78.5 + 5 * f + 0.4 * jitter(26, 60000), 1);
    values.ht_cw_inlet_mpa = round(0.25 + 0.006 * jitter(27), 2);
    values.lt_cw_inlet_mpa = round(0.22 + 0.006 * jitter(28), 2);
  } else {
    values.engine_load_ekw = 0;
    values.engine_speed_rpm = 0;
    CYLINDER_OFFSETS.forEach((offset, index) => {
      values[`no${index + 1}_temp_c`] = round(47 + 1.5 * jitter(10 + index, 120000), 1);
    });
    values.ex_gas_tc_in1_c = round(52 + jitter(20, 120000), 1);
    values.ex_gas_tc_in2_c = round(51 + jitter(21, 120000), 1);
    values.ex_gas_tc_out_c = round(49 + jitter(22, 120000), 1);
    values.fo_inlet_mpa = round(0.39 + 0.005 * jitter(23), 2);
    values.lo_inlet_mpa = round(0.04 + 0.004 * jitter(24), 2);
    values.lo_inlet_c = round(46 + 0.5 * jitter(25, 120000), 1);
    values.ht_cw_outlet_c = round(63 + 0.6 * jitter(26, 120000), 1);
    values.ht_cw_inlet_mpa = round(0.18 + 0.004 * jitter(27), 2);
    values.lt_cw_inlet_mpa = round(0.17 + 0.004 * jitter(28), 2);
  }

  return values;
};

const digitalValue = (vessel, engine, signalId, timeMs) => {
  const running = isRunning(vessel, engine, timeMs);
  if (signalId === "engine_run") return running ? 1 : 0;
  if (signalId === "ready_to_start" || signalId === "priming_pump_run") return running ? 0 : 1;
  const minute = new Date(timeMs).getUTCMinutes();
  const alarm = DEMO_ALARMS.find(
    (item) => item.vessel === vessel.key && item.engine === engine.key && item.signal === signalId
  );
  return alarm && minute >= alarm.activeMinutes[0] && minute < alarm.activeMinutes[1] ? 1 : 0;
};

const channelValue = (vessel, engine, channelDescription, timeMs) => {
  const name = String(channelDescription).trim().toUpperCase();
  const analog = analogByName.get(name === "ENGINE LOAD" ? "LOAD" : name);
  if (analog) return { value: analogValues(vessel, engine, timeMs)[analog.id], unit: analog.unit };
  const digital = digitalByLabel.get(name);
  if (digital) return { value: digitalValue(vessel, engine, digital.id, timeMs), unit: "On/Off" };
  return null;
};

// ------------------------------------------------------------------ formatting

const pad = (value) => String(value).padStart(2, "0");
const formatUtc = (timeMs) => {
  const date = new Date(timeMs);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
};
const formatValue = (value) =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
const liveTimestamp = () => Math.floor((Date.now() - LIVE_LAG_MS) / 1000) * 1000;

// ------------------------------------------------------------------- payloads

const vesselListPayload = (includeLatestRange) => {
  const endMs = liveTimestamp();
  const vessels = FLEET.map((vessel) => ({
    value: vessel.key,
    label: vessel.label,
    database: "demo",
    latestDataTable: "demo_increment",
    latestRangeStartMs: includeLatestRange ? endMs - 24 * HOUR_MS : null,
    latestRangeEndMs: includeLatestRange ? endMs : null,
    engines: vessel.engineList.map(({ key, label, serialNo }) => ({ key, label, serialNo })),
  }));
  return { page: "vessel-config", vessels, meta: { count: vessels.length } };
};

const enginePayload = (vessel, engine, selectedTimestampMs) => {
  const latestMs = liveTimestamp();
  const snapshotMs = Number.isFinite(selectedTimestampMs)
    ? Math.min(latestMs, Math.floor(selectedTimestampMs / 1000) * 1000)
    : latestMs;
  const analog = analogValues(vessel, engine, snapshotMs);
  const analogRecords = ANALOG_CHANNELS.map((channel) => ({
    channelDescription: channel.name,
    value: String(analog[channel.id]),
    unit: channel.unit,
  }));
  const digitalSignals = DIGITAL_SIGNALS.map((signal) => ({
    ...signal,
    value: String(digitalValue(vessel, engine, signal.id, snapshotMs)),
    mapped: true,
    channelDescription: signal.label,
    unit: "On/Off",
  }));
  const values = {
    engine_label: engine.label,
    timestamp_text: formatUtc(snapshotMs),
    ...Object.fromEntries(ANALOG_CHANNELS.map((channel) => [channel.id, formatValue(analog[channel.id])])),
  };

  return {
    page: "engine",
    values,
    records: [
      ...analogRecords,
      ...digitalSignals.map(({ label, value }) => ({ channelDescription: label, value, unit: "On/Off" })),
    ],
    digitalSignals,
    channels: Object.fromEntries(
      ANALOG_CHANNELS.map((channel) => [channel.id, { channelDescription: channel.name, unit: channel.unit }])
    ),
    meta: {
      pollIntervalMs: 2000,
      vessel: { key: vessel.key, label: vessel.label, database: "demo", dataTable: "demo_history", latestDataTable: "demo_increment" },
      engine: { key: engine.key, label: engine.label, serialNo: engine.serialNo },
      latestTimestampMs: snapshotMs,
      latestTimestampLabel: `Timestamp: ${formatUtc(snapshotMs)}`,
      latestDataTimestampMs: latestMs,
      latestDataTimestampLabel: `Timestamp: ${formatUtc(latestMs)}`,
      selectedTimestampMs: Number.isFinite(selectedTimestampMs) ? selectedTimestampMs : null,
      matchedElementIds: ANALOG_CHANNELS.map((channel) => channel.id).sort(),
      matchedElementCount: ANALOG_CHANNELS.length,
      configuredElementCount: ANALOG_CHANNELS.length,
      snapshotRecordCount: analogRecords.length + digitalSignals.length,
      unmatchedChannels: [],
    },
  };
};

const resolveSerials = (vessel, serialNumbers) => {
  const engines = [...new Set(serialNumbers.map((serial) => serial.trim()).filter(Boolean))]
    .map((serial) => findEngineBySerial(vessel, serial));
  if (engines.length === 0) throw new HttpError(400, "At least one serialNo is required.");
  if (engines.some((engine) => !engine)) {
    throw new HttpError(400, "One or more serialNo values are not configured for the selected vessel.");
  }
  return engines;
};

const trendPayload = (params) => {
  const vessel = requireVessel(params.get("vessel"));
  const engines = resolveSerials(vessel, params.getAll("serialNo"));
  const channels = params.getAll("channelDescription").filter((name) => name.trim());
  if (channels.length === 0) throw new HttpError(400, "At least one channelDescription is required.");

  const latestMs = liveTimestamp();
  let endMs = params.get("endTime") ? Date.parse(params.get("endTime")) : latestMs;
  let startMs = params.get("startTime") ? Date.parse(params.get("startTime")) : endMs - 24 * HOUR_MS;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) throw new HttpError(400, "Invalid startTime or endTime.");
  if (startMs === endMs) throw new HttpError(400, "startTime and endTime must not be identical.");
  if (startMs > endMs) [startMs, endMs] = [endMs, startMs];
  if (endMs - startMs > 31 * 24 * HOUR_MS) throw new HttpError(400, "overview trend range must not exceed 31 days.");

  const lastMs = Math.min(endMs, latestMs);
  const stepMs = Math.max(30000, Math.ceil((endMs - startMs) / MAX_TREND_POINTS / 1000) * 1000);
  const records = [];
  for (let timeMs = Math.ceil(startMs / stepMs) * stepMs; timeMs <= lastMs; timeMs += stepMs) {
    for (const engine of engines) {
      for (const channelDescription of channels) {
        const reading = channelValue(vessel, engine, channelDescription, timeMs);
        if (!reading) continue;
        records.push({
          serialNo: engine.serialNo,
          channelDescription,
          timestampMs: timeMs,
          timestampLabel: formatUtc(timeMs),
          value: reading.value,
          engineKey: engine.key,
          engineLabel: engine.label,
        });
      }
    }
  }

  return {
    page: "overview-trend",
    vessel: vessel.key,
    serialNumbers: engines.map((engine) => engine.serialNo),
    records,
    meta: {
      database: "demo",
      dataTable: "demo_history",
      rangeStartMs: startMs,
      rangeEndMs: endMs,
      engines: engines.map(({ key, label, serialNo }) => ({ key, label, serialNo })),
      channelDescriptions: channels,
      maxPointsPerSeries: MAX_TREND_POINTS,
      bucketSeconds: stepMs / 1000,
      samplingMode: "demo",
    },
  };
};

const channelOptionsPayload = (params) => {
  const vessel = requireVessel(params.get("vessel"));
  const engines = resolveSerials(vessel, params.getAll("serialNo"));
  const channels = ANALOG_CHANNELS
    .map((channel) => ({ channelDescription: channel.name, unit: channel.unit }))
    .sort((a, b) => a.channelDescription.localeCompare(b.channelDescription));
  return {
    page: "overview-channel-options",
    vessel: vessel.key,
    serialNumbers: engines.map((engine) => engine.serialNo),
    channels,
    meta: { count: channels.length, database: "demo", channelTable: "demo_channel", engineCount: engines.length },
  };
};

// Each vessel drifts along its course so the map changes between visits.
const trackingPayload = () => {
  const now = Date.now();
  return FLEET.map((vessel) => {
    const { imo, mmsi, latitude, longitude, speed, course } = vessel.tracking;
    const observedMs = now - (3 + vessel.vesselIndex * 4) * 60000;
    // Small ±30 min swing keeps ships near their fixture position (and off land).
    const hoursIntoCycle = (((observedMs / HOUR_MS) % 2) - 1) / 2;
    const distanceDeg = (speed * hoursIntoCycle) / 60;
    const radians = (course * Math.PI) / 180;
    const position = {
      latitude: round(latitude + distanceDeg * Math.cos(radians), 5),
      longitude: round(longitude + (distanceDeg * Math.sin(radians)) / Math.cos((latitude * Math.PI) / 180), 5),
      speed,
      course,
      timestamp: new Date(observedMs).toISOString().replace(/\.\d+Z$/, "Z"),
      provider: "Demo AIS",
      received_at: new Date(now).toISOString(),
    };
    return {
      imo,
      mmsi,
      name: vessel.label.toUpperCase(),
      enabled: true,
      last_checked_at: position.received_at,
      position,
      ...position,
      position_available: true,
    };
  });
};

// ---------------------------------------------------------- users and config

const readStored = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback();
  } catch {
    return fallback();
  }
};
const writeStored = (key, value) => {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
};

const loadUsers = () => readStored(USERS_STORAGE_KEY, () => DEMO_USERS.map((user) => ({ ...user })));

const buildDemoConfig = () => ({
  overview_trend: { default_window_hours: 24, max_points_per_series: MAX_TREND_POINTS, channel_filter_unit_exclude: "On/Off" },
  engine_digital_signals: DIGITAL_SIGNALS,
  engine_digital_mappings: {
    daihatsu_de18: Object.fromEntries(DIGITAL_SIGNALS.map((signal) => [signal.id, [signal.label]])),
  },
  engine_svg_mappings: {
    daihatsu_de18: Object.fromEntries(ANALOG_CHANNELS.map((channel) => [channel.id, [channel.name]])),
  },
  vessels: Object.fromEntries(FLEET.map((vessel) => [vessel.key, {
    label: vessel.label,
    ship_name: vessel.label,
    database: "demo",
    channel_table: "demo_channel",
    latest_data_table: "demo_increment",
    data_table: "demo_history",
    engine_digital_mapping: "daihatsu_de18",
    engine_svg_mapping: "daihatsu_de18",
    engines: vessel.engineList.map(({ key, label, serialNo }) => ({ key, label, serialNo })),
  }])),
});

const configPayload = () => {
  const stored = readStored(CONFIG_STORAGE_KEY, () => null);
  const config = stored ?? buildDemoConfig();
  return { config, revision: String(hashString(JSON.stringify(config))) };
};

// -------------------------------------------------------------------- router

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const requireVessel = (key) => {
  const vessel = findVessel(String(key ?? "").trim());
  if (!vessel) throw new HttpError(400, `Unsupported vessel: ${key ?? ""}`);
  return vessel;
};

const readUserFromToken = (headers) => {
  const auth = headers.get("Authorization") ?? "";
  const [, username, role] = auth.replace(/^Bearer\s+/i, "").split(":");
  return username ? { username, role } : null;
};

const requireAdmin = (headers) => {
  const user = readUserFromToken(headers);
  if (!user) throw new HttpError(401, "Authentication is required.");
  if (user.role !== "admin") throw new HttpError(403, "Administrator access is required.");
  return user;
};

const route = async (method, url, headers, body) => {
  const path = url.pathname.replace(/\/+$/, "");
  const params = url.searchParams;

  if (method === "POST" && path === "/api/login") {
    const username = String(body?.username ?? "").trim();
    if (!username || !body?.password) throw new HttpError(400, "Username and password are required.");
    const known = loadUsers().find((user) => user.username.toLowerCase() === username.toLowerCase());
    const user = {
      username: known?.username ?? username,
      role: known?.role ?? (username.toLowerCase() === "admin" ? "admin" : "user"),
      createdAt: known?.createdAt ?? new Date().toISOString(),
    };
    return { token: `demo:${user.username}:${user.role}`, user };
  }

  if (path === "/api/users") {
    requireAdmin(headers);
    const users = loadUsers();
    if (method === "GET") return { users };
    if (method === "POST") {
      const username = String(body?.username ?? "").trim();
      const role = String(body?.role ?? "user").trim().toLowerCase();
      if (!username || !body?.password) throw new HttpError(400, "Username and password are required.");
      if (username.length < 3) throw new HttpError(400, "Username must be at least 3 characters long.");
      if (String(body.password).length < 4) throw new HttpError(400, "Password must be at least 4 characters long.");
      if (!["admin", "user"].includes(role)) throw new HttpError(400, "Role must be admin or user.");
      if (users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
        throw new HttpError(400, "Username already exists.");
      }
      const user = { username, role, createdAt: new Date().toISOString() };
      writeStored(USERS_STORAGE_KEY, [...users, user]);
      return [201, { user }];
    }
  }

  const userMatch = path.match(/^\/api\/users\/(.+)$/);
  if (method === "DELETE" && userMatch) {
    const current = requireAdmin(headers);
    const username = decodeURIComponent(userMatch[1]);
    const users = loadUsers();
    const user = users.find((item) => item.username.toLowerCase() === username.toLowerCase());
    if (!user) throw new HttpError(404, "User not found.");
    if (user.username.toLowerCase() === current.username.toLowerCase()) {
      throw new HttpError(400, "You cannot delete the account you are signed in with.");
    }
    writeStored(USERS_STORAGE_KEY, users.filter((item) => item !== user));
    return { user };
  }

  if (method === "GET" && (path === "/api/vessels/config" || path === "/api/overview/config")) {
    return vesselListPayload(params.get("includeLatestRange") !== "false");
  }

  if (method === "GET" && path === "/api/overview/channel-options") return channelOptionsPayload(params);
  if (method === "GET" && path === "/api/overview/trend") return trendPayload(params);

  if (method === "GET" && path === "/api/engine") {
    const vessel = requireVessel(params.get("vessel"));
    const engine = findEngine(vessel, String(params.get("engine") ?? "").trim());
    if (!engine) throw new HttpError(400, "Unsupported engine for the selected vessel.");
    const timestampMs = params.has("timestampMs") ? Number(params.get("timestampMs")) : NaN;
    return enginePayload(vessel, engine, timestampMs);
  }

  if (method === "GET" && path === "/api/tracking/vessels") return trackingPayload();

  if (method === "GET" && path === "/api/history/trend") {
    return { page: "history-trend", series: [], records: [], meta: { source: "demo" } };
  }

  if (path === "/api/admin/backend-config") {
    requireAdmin(headers);
    if (method === "GET") return configPayload();
    if (method === "PUT") {
      if (!body?.config || typeof body.config !== "object" || Array.isArray(body.config)) {
        throw new HttpError(400, "A JSON request object is required.");
      }
      if (body.revision !== configPayload().revision) {
        throw new HttpError(409, "Configuration changed since loading. Reload before saving.");
      }
      writeStored(CONFIG_STORAGE_KEY, body.config);
      return { ...configPayload(), restartScheduled: true };
    }
  }

  if (method === "GET" && path === "/api/admin/mapping-channels") {
    requireAdmin(headers);
    const vessel = requireVessel(params.get("vessel"));
    const channels = [
      ...ANALOG_CHANNELS.map((channel) => ({ channelDescription: channel.name, unit: channel.unit })),
      ...DIGITAL_SIGNALS.map((signal) => ({ channelDescription: signal.label, unit: "On/Off" })),
    ];
    return { vessel: vessel.key, serialNo: params.get("serialNo") ?? "", channels };
  }

  throw new HttpError(404, `Demo API has no route for ${method} ${path}`);
};

// ------------------------------------------------------------- fetch override

const jsonResponse = (status, payload) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });

const abortError = () => new DOMException("The operation was aborted.", "AbortError");

export function installMockApi() {
  if (typeof window === "undefined" || window.__drumsMockApiInstalled) return;
  window.__drumsMockApiInstalled = true;
  const realFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), window.location.origin);
    // Remote.It status is real data behind a real login, never simulated.
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")
      || url.pathname.startsWith("/api/remoteit/")) {
      return realFetch(input, init);
    }

    const signal = init.signal ?? request?.signal;
    const method = String(init.method ?? request?.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers ?? request?.headers);
    let body = null;
    try {
      const rawBody = init.body ?? (request && method !== "GET" ? await request.text() : null);
      body = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return jsonResponse(400, { error: "Request body must be JSON." });
    }

    // A short, varied delay so loading states look like a real server.
    await new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(abortError()); return; }
      const timer = setTimeout(resolve, 80 + Math.random() * 220);
      signal?.addEventListener("abort", () => { clearTimeout(timer); reject(abortError()); }, { once: true });
    });

    try {
      const result = await route(method, url, headers, body);
      const [status, payload] = Array.isArray(result) && typeof result[0] === "number" ? result : [200, result];
      return jsonResponse(status, payload);
    } catch (error) {
      if (error instanceof HttpError) return jsonResponse(error.status, { error: error.message });
      console.error("Demo API error:", error);
      return jsonResponse(500, { error: "Demo API failed to build a response." });
    }
  };
}

export const isMockApiEnabled = () => import.meta.env.VITE_USE_MOCK_API !== "false";
