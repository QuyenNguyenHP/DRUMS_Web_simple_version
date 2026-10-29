import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import NavigationSidebar from "../components/NavigationSidebar";
import { fetchBackendConfig, fetchMappingChannels, saveBackendConfig } from "../services/authApi";

const fieldClass = "rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-400";

const MappingEditor = ({ authToken, config, onChange }) => {
  const [mappingType, setMappingType] = useState("digital");
  const [profileName, setProfileName] = useState("truong_minh");
  const [vesselKey, setVesselKey] = useState("");
  const [engineKey, setEngineKey] = useState("");
  const [channels, setChannels] = useState([]);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [channelError, setChannelError] = useState("");
  const field = mappingType === "digital" ? "engine_digital_mapping" : "engine_svg_mapping";
  const sharedSection = mappingType === "digital" ? "engine_digital_mappings" : "engine_svg_mappings";
  const profileNames = Object.keys(config?.[sharedSection] ?? {});
  const vesselKeys = Object.entries(config?.vessels ?? {})
    .filter(([, item]) => item[field] === profileName ||
      (item.engines ?? []).some((engine) => engine[field] === profileName))
    .map(([key]) => key);
  const vessel = config?.vessels?.[vesselKey];
  const engines = vessel?.engines ?? [];
  const selectedEngine = engines.find((engine) => engine.key === engineKey);

  useEffect(() => {
    if (!profileNames.includes(profileName)) setProfileName(profileNames[0] ?? "");
  }, [profileNames.join("|"), profileName]);

  useEffect(() => {
    if (!vesselKeys.includes(vesselKey)) {
      setVesselKey(vesselKeys[0] ?? "");
      setEngineKey("");
    }
  }, [profileName, vesselKeys.join("|"), vesselKey]);

  useEffect(() => {
    if (!vesselKey) return undefined;
    let active = true;
    setLoadingChannels(true);
    setChannelError("");
    fetchMappingChannels(authToken, { vessel: vesselKey, serialNo: selectedEngine?.serialNo })
      .then((payload) => { if (active) setChannels(Array.isArray(payload?.channels) ? payload.channels : []); })
      .catch((cause) => { if (active) { setChannels([]); setChannelError(cause.message); } })
      .finally(() => { if (active) setLoadingChannels(false); });
    return () => { active = false; };
  }, [authToken, vesselKey, selectedEngine?.serialNo]);

  const target = useMemo(() => ({
    field, sharedSection, profile: profileName,
    mapping: config?.[sharedSection]?.[profileName] ?? {},
  }), [config, field, sharedSection, profileName]);

  const rows = useMemo(() => {
    if (!target) return [];
    if (mappingType === "digital") return (config.engine_digital_signals ?? []).map((signal) => ({
      key: signal.id, label: signal.label, detail: signal.address, aliases: target.mapping?.[signal.id] ?? [],
    }));
    return Object.entries(target.mapping ?? {}).map(([key, aliases]) => ({
      key, label: key.replaceAll("_", " "), detail: "SVG", aliases,
    }));
  }, [config, mappingType, target]);
  const affectedVessels = vesselKeys.map((key) => config.vessels[key].label || key);

  const updateMapping = (rowKey, channelDescription) => {
    const next = structuredClone(config);
    const mapping = next[target.sharedSection][target.profile];
    mapping[rowKey] = channelDescription ? [channelDescription] : [];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-1 text-sm text-slate-300">Mapping type
          <select className={fieldClass} value={mappingType} onChange={(event) => { setMappingType(event.target.value); setProfileName(""); }}>
            <option value="digital">Digital status</option><option value="svg">Engine SVG</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm text-slate-300">Fleet / company profile
          <select className={fieldClass} value={profileName} onChange={(event) => { setProfileName(event.target.value); setVesselKey(""); setEngineKey(""); }}>
            {profileNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-slate-300">Channel source vessel
          <select className={fieldClass} value={vesselKey} onChange={(event) => { setVesselKey(event.target.value); setEngineKey(""); }}>
            {vesselKeys.map((key) => <option key={key} value={key}>{config.vessels[key].label || key}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-slate-300">Engine / channel source
          <select className={fieldClass} value={engineKey} onChange={(event) => setEngineKey(event.target.value)}>
            <option value="">All engines / vessel default</option>
            {engines.map((engine) => <option key={engine.key} value={engine.key}>{engine.label} - {engine.serialNo}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-400">
        <span>{loadingChannels ? "Loading database channels..." : `${channels.length} database channels available`}</span>
        <span>Shared fleet profile: {target.profile || "--"}</span>
      </div>
      <p className="rounded-lg border border-sky-900/70 bg-sky-950/30 px-3 py-2 text-xs text-sky-200">
        Applies to fleet vessels: {affectedVessels.join(", ") || "--"}. The selected vessel and engine are only used to load available database channels.
      </p>
      {channelError ? <p className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{channelError}</p> : null}
      <div className="overflow-hidden rounded-lg border border-slate-700">
        <div className="grid grid-cols-[90px_minmax(220px,1fr)_minmax(280px,1.2fr)] gap-3 bg-slate-950/80 px-3 py-2 text-xs font-semibold uppercase text-slate-400"><span>Address</span><span>Label</span><span>Database channel</span></div>
        <div className="max-h-[62vh] divide-y divide-slate-800 overflow-y-auto">
          {rows.map((row) => (
            <div key={row.key} className="grid grid-cols-[90px_minmax(220px,1fr)_minmax(280px,1.2fr)] items-center gap-3 bg-slate-900/40 px-3 py-2">
              <span className="font-mono text-xs text-slate-500">{row.detail}</span>
              <div><p className="text-sm text-slate-100">{row.label}</p><p className="text-[11px] text-slate-500">{row.key}</p></div>
              <select className={fieldClass} value={row.aliases?.[0] ?? ""} onChange={(event) => updateMapping(row.key, event.target.value)} disabled={loadingChannels}>
                <option value="">-- Not mapped --</option>
                {row.aliases?.filter((alias) => !channels.some((channel) => channel.channelDescription === alias)).map((alias) => <option key={alias} value={alias}>{alias} (configured)</option>)}
                {channels.map((channel) => <option key={`${channel.channelDescription}:${channel.unit}`} value={channel.channelDescription}>{channel.channelDescription}{channel.unit ? ` [${channel.unit}]` : ""}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const BackendConfigPage = ({ authToken, user, onLogout }) => {
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState("");
  const [revision, setRevision] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [view, setView] = useState("mapping");
  const dirty = draft !== saved;
  const parsedConfig = useMemo(() => {
    try { return JSON.parse(draft); } catch { return null; }
  }, [draft]);

  const accept = (payload) => {
    const text = JSON.stringify(payload.config, null, 2);
    setDraft(text);
    setSaved(text);
    setRevision(payload.revision);
    setLastUpdated(new Date());
  };

  useEffect(() => {
    let active = true;
    fetchBackendConfig(authToken)
      .then((payload) => { if (active) accept(payload); })
      .catch((cause) => { if (active) setError(cause.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [authToken]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const reload = async () => {
    if (dirty && !window.confirm("Discard unsaved changes and reload configuration?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try { accept(await fetchBackendConfig(authToken)); }
    catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  };

  const parseDraft = () => {
    const config = JSON.parse(draft);
    if (!config || Array.isArray(config) || typeof config !== "object") {
      throw new Error("Configuration must be a JSON object.");
    }
    return config;
  };

  const save = async () => {
    setError("");
    setMessage("");
    try {
      const config = parseDraft();
      setBusy(true);
      const payload = await saveBackendConfig(authToken, { config, revision });
      accept(payload);
      if (payload.restartScheduled) {
        setMessage("Configuration saved. Backend restart scheduled; the service may be unavailable briefly. Your session will be kept.");
      } else {
        setError(payload.warning || "Configuration saved, but the backend still needs restarting.");
      }
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  };

  const format = () => {
    setError("");
    try { setDraft(JSON.stringify(parseDraft(), null, 2)); }
    catch (cause) { setError(cause.message); }
  };

  const buttonClass = "rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="flex min-h-screen flex-col bg-[#07111f] text-slate-100">
      <Header user={user} onLogout={onLogout} />
      <main className="flex flex-1 flex-col lg:flex-row">
        <NavigationSidebar user={user} className="w-full lg:w-56 lg:min-w-56" />
        <section className="min-w-0 flex-1 space-y-4 p-4 lg:p-6" aria-busy={busy}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">Backend configuration</h1>
              <p className="mt-2 text-sm text-slate-400">Edit database connections, vessels, engines and graph settings.</p>
              <p className="mt-1 text-sm text-amber-300">Saving automatically restarts the backend to apply changes.</p>
            </div>
            <span className="rounded-full border border-sky-800 bg-sky-950 px-3 py-1 text-xs text-sky-300">Admin only</span>
          </div>
          {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
          {message && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/50 p-3 text-sm text-emerald-200">{message}</p>}
          <div className="rounded-xl border border-slate-700 bg-slate-800 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <button type="button" onClick={() => setView("mapping")} className={`${buttonClass} ${view === "mapping" ? "border-sky-500 bg-sky-950 text-sky-200" : ""}`}>Data mapping</button>
                <button type="button" onClick={() => setView("json")} className={`${buttonClass} ${view === "json" ? "border-sky-500 bg-sky-950 text-sky-200" : ""}`}>Raw JSON</button>
              </div>
              <span className="text-xs text-slate-400">{busy ? "Loading / saving…" : dirty ? "Unsaved changes" : revision ? "Saved" : "Not loaded"}</span>
            </div>
            {view === "mapping" && parsedConfig ? (
              <MappingEditor authToken={authToken} config={parsedConfig} onChange={(nextConfig) => { setDraft(JSON.stringify(nextConfig, null, 2)); setMessage(""); }} />
            ) : view === "mapping" ? (
              <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-200">Fix JSON syntax in Raw JSON before using the mapping editor.</p>
            ) : <textarea
              id="backend-config-json"
              value={draft}
              onChange={(event) => { setDraft(event.target.value); setMessage(""); }}
              disabled={busy || !revision}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              className="min-h-[60vh] w-full resize-y rounded-lg border border-slate-600 bg-slate-950 p-4 font-mono text-sm leading-6 text-slate-200 outline-none focus:border-sky-400 disabled:opacity-60"
            />}
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={save} disabled={busy || !revision} className={`${buttonClass} border-blue-500 bg-blue-600 hover:bg-blue-500`}>Save and restart backend</button>
              <button type="button" onClick={format} disabled={busy || !revision} className={buttonClass}>Format JSON</button>
              <button type="button" onClick={reload} disabled={busy} className={buttonClass}>Reload from server</button>
            </div>
          </div>
        </section>
      </main>
      <Footer lastUpdated={lastUpdated} />
    </div>
  );
};

export default BackendConfigPage;
