import { useEffect, useState } from "react";

import Header from "../components/Header";
import NavigationSidebar from "../components/NavigationSidebar";
import RemoteItCharts from "../components/RemoteItCharts";
import { fetchRemoteItDevices, saveRemoteItAnnotation } from "../services/remoteItApi";
import { formatOffline, formatTime, offlineHours, sortDevices } from "../services/remoteItCharts";
import "./Overview.css";
import "./RemoteItStatus.css";

const POLL_MS = 60000;
const REASONS = [
  "Power off",
  "No internet / SIM issue",
  "Vessel in dry dock",
  "Hardware fault",
  "Under maintenance",
  "Decommissioned",
];

function DeviceRow({ device, capturedAt, onSave }) {
  const saved = device.annotation;
  // null means "not edited", so background refreshes never overwrite typing.
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const value = draft ?? { reason: saved?.reason ?? "", note: saved?.note ?? "", base: saved?.updatedAt ?? null };
  const edit = (field) => (event) => {
    setStatus("");
    setDraft({ ...value, [field]: event.target.value });
  };

  const submit = async () => {
    setBusy(true);
    setStatus("");
    try {
      await onSave(device.id, { reason: value.reason, note: value.note, baseUpdatedAt: value.base });
      setDraft(null);
      setStatus("Saved");
    } catch (failure) {
      if (failure.status === 409) {
        const other = failure.payload?.annotation;
        const text = [other?.reason, other?.note].filter(Boolean).join(" – ") || "(empty)";
        setDraft({ ...value, base: other?.updatedAt ?? null });
        setStatus(`${other?.updatedBy ?? "Someone"} saved “${text}” meanwhile. Save again to replace it.`);
      } else {
        setStatus(failure.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return <tr>
    <td data-label="Device"><strong>{device.name}</strong><small>{[device.platform, ...device.tags].join(" · ")}</small></td>
    <td data-label="Status"><span className={device.online ? "remoteit-online" : "remoteit-offline"}>{device.online ? "● Online" : "○ Offline"}</span></td>
    <td data-label="Offline for">{device.online ? "—" : formatOffline(offlineHours(device, capturedAt))}<small>Last report: {formatTime(device.lastReported)}</small></td>
    <td data-label="Offline reason"><input list="remoteit-reasons" maxLength={200} disabled={busy} placeholder="Type or pick a reason" aria-label={`Offline reason for ${device.name}`} value={value.reason} onChange={edit("reason")} /></td>
    <td data-label="Note">
      <textarea rows={2} maxLength={2000} disabled={busy} placeholder="Add a note" aria-label={`Note for ${device.name}`} value={value.note} onChange={edit("note")} />
      {saved && <small>{saved.updatedBy}, {formatTime(saved.updatedAt)}</small>}
      {status && <small className={status === "Saved" ? "remoteit-online" : "remoteit-problem"} role="status">{status}</small>}
    </td>
    <td><button className="remoteit-button" aria-label={`Save ${device.name}`} disabled={!draft || busy} onClick={submit}>{busy ? "Saving…" : "Save"}</button></td>
  </tr>;
}

export default function RemoteItStatus({ authToken, user, onLogout }) {
  const [expired, setExpired] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const token = expired ? null : authToken;

  const exportPdf = async () => {
    setExporting(true);
    setExportError("");
    try {
      const { exportRemoteItPdf } = await import("../services/remoteItPdf");
      await exportRemoteItPdf(data);
    } catch (failure) {
      console.error("PDF export failed:", failure);
      setExportError("The PDF could not be created. Reload the page and try again.");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    let timer;
    const poll = async () => {
      try {
        const next = await fetchRemoteItDevices(token, controller.signal);
        if (controller.signal.aborted) return;
        setData(next);
        setError("");
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.status === 401) {
          setExpired(true);
          setData(null);
          return;
        }
        setError(failure.message);
      }
      timer = window.setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [token, refresh]);

  const save = async (id, values) => {
    const { annotation } = await saveRemoteItAnnotation(token, id, values);
    setData((current) => ({
      ...current,
      devices: current.devices.map((device) => (device.id === id ? { ...device, annotation } : device)),
    }));
  };

  const devices = data?.devices ?? [];
  const online = devices.filter((device) => device.online).length;
  const recent = devices.filter((device) => {
    const hours = offlineHours(device, data.capturedAt);
    return hours !== null && hours < 168;
  }).length;
  const needle = query.trim().toLowerCase();
  const visible = sortDevices(devices)
    .filter((device) => filter === "all" || device.online === (filter === "online"))
    .filter((device) => [device.name, ...device.tags, device.annotation?.reason, device.annotation?.note]
      .some((text) => text?.toLowerCase().includes(needle)));

  return <div className="fleet-shell">
    <Header user={user} onLogout={onLogout} />
    <div className="fleet-layout">
      <NavigationSidebar className="w-full min-w-0 lg:w-56 lg:min-w-56" />
      <main className="fleet-main">
        <header className="fleet-heading">
          <div><p className="fleet-eyebrow">REMOTE ACCESS</p><h1>Remote.It Devices</h1><p>See which devices are online and record why the others are not.</p></div>
          {data && <div className="remoteit-actions">
            <button className="remoteit-button" onClick={() => setRefresh((count) => count + 1)}>Refresh</button>
            <button className="remoteit-button remoteit-primary" disabled={exporting} onClick={exportPdf}>{exporting ? "Creating PDF…" : "Export PDF"}</button>
          </div>}
        </header>
        {!token ? <div className="remoteit-signin">
          <h2>Use your DRUMS account</h2>
          <p>You are in a demo session. This page shows real equipment, so sign out, then sign in on the main page with your DRUMS account and its real password.</p>
          <button className="remoteit-button" onClick={onLogout}>Sign out and switch account</button>
        </div> : <>
          {exportError && <div className="fleet-message fleet-error" role="alert">{exportError}</div>}
          {error && <div className="fleet-message fleet-error" role="alert">{error}</div>}
          {data && !data.live && <div className="fleet-message fleet-error" role="status">{data.message} Status below is from {formatTime(data.capturedAt)}; notes can still be saved.</div>}
          {!data && !error && <p className="fleet-message" role="status">Loading devices…</p>}
          {data && <>
            <section className="fleet-summary" aria-label="Device summary">
              <div><strong>{devices.length}</strong><span>Devices</span></div>
              <div><strong className="remoteit-online">{online}</strong><span>Online</span></div>
              <div><strong className="remoteit-offline">{devices.length - online}</strong><span>Offline</span></div>
              <div><strong>{recent}</strong><span>Offline under 7 days</span></div>
            </section>
            <RemoteItCharts devices={devices} capturedAt={data.capturedAt} />
            <div className="remoteit-tools">
              <div role="group" aria-label="Filter by status">
                {["all", "online", "offline"].map((name) => <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name[0].toUpperCase() + name.slice(1)}</button>)}
              </div>
              <label className="fleet-search">Search<input type="search" placeholder="Name, tag, reason or note" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            </div>
            <datalist id="remoteit-reasons">{REASONS.map((reason) => <option key={reason} value={reason} />)}</datalist>
            <div className="remoteit-table">
              <table>
                <thead><tr><th>Device</th><th>Status</th><th>Offline for</th><th>Offline reason</th><th>Note</th><th><span className="sr-only">Save</span></th></tr></thead>
                <tbody>{visible.map((device) => <DeviceRow key={device.id} device={device} capturedAt={data.capturedAt} onSave={save} />)}</tbody>
              </table>
              {!visible.length && <p className="fleet-message" role="status">No devices match.</p>}
            </div>
            <footer className="fleet-footer"><span>Status as of {formatTime(data.capturedAt)}</span><span>Notes are shared with every DRUMS account. The PDF includes all devices and saved notes.</span></footer>
          </>}
        </>}
      </main>
    </div>
  </div>;
}
