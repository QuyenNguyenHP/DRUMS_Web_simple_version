import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import Footer from "../components/Footer";
import Header from "../components/Header";
import NavigationSidebar from "../components/NavigationSidebar";
import VesselEngineSelector from "../components/VesselEngineSelector";
import EngineTrendChart from "../components/EngineTrendChart";
import { fetchVesselConfig } from "../services/apiClient";
import { fetchEngineMonitorData } from "../services/pidMonitorApi";

const DEFAULT_POLL_INTERVAL_MS = 2000;
const ENGINE_CANVAS_WIDTH = 1630;
const ENGINE_CANVAS_HEIGHT = 917;
const ENGINE_DISPLAY_SCALE = 0.8;
const ENGINE_DISPLAY_WIDTH = ENGINE_CANVAS_WIDTH * ENGINE_DISPLAY_SCALE;
const ENGINE_ASPECT_RATIO = `${ENGINE_CANVAS_WIDTH} / ${ENGINE_CANVAS_HEIGHT}`;
const ENGINE_ASPECT_RATIO_VALUE = ENGINE_CANVAS_WIDTH / ENGINE_CANVAS_HEIGHT;
const ENGINE_VIEWPORT_OFFSET_PX = 120;

// Put the SVG file in /public, then set its URL here.
const SVG_SOURCE = "/Engine_indicator.svg";

// Each entry connects one API value to one element id inside the SVG.
// Example:
// { elementId: "temperature-value", dataKey: "temperature", unit: " °C", digits: 1 }
const getValues = (payload) => payload?.values ?? payload?.data ?? {};

const isDigitalActive = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const normalized = String(value ?? "").trim().toLowerCase();
  const numericValue = Number(normalized);
  if (normalized !== "" && Number.isFinite(numericValue)) return numericValue !== 0;
  return ["true", "on", "active", "run", "running"].includes(normalized);
};

const DigitalSignalPanel = ({ signals = [], selectedSignalId, selectedTimestampMs, loading, onSignalSelect, onReturnLive }) => {
  const midpoint = Math.ceil(signals.length / 2);
  const columns = [signals.slice(0, midpoint), signals.slice(midpoint)];
  const groupColumn = (columnSignals) => columnSignals.reduce((result, signal) => {
    const group = signal.group || "Other";
    (result[group] ||= []).push(signal);
    return result;
  }, {});
  const activeAlarms = signals.filter(
    (signal) => signal.kind === "alarm" && signal.mapped && isDigitalActive(signal.value)
  ).length;
  const mappedCount = signals.filter((signal) => signal.mapped).length;

  if (signals.length === 0) return null;

  return (
    <section className="mt-4 rounded-lg border border-slate-700 bg-slate-800/90 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Engine digital status</h2>
          <p className="mt-1 text-xs text-slate-400">42 configured values · {mappedCount} receiving data</p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${activeAlarms ? "border-red-500/60 bg-red-950/60 text-red-200" : "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"}`}>
          {activeAlarms ? `${activeAlarms} active alarm${activeAlarms === 1 ? "" : "s"}` : "No active alarms"}
        </span>
      </div>
      {Number.isFinite(selectedTimestampMs) ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-cyan-700/60 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-100">
          <span>{loading ? "Loading digital snapshot..." : `Historical snapshot: ${new Date(selectedTimestampMs).toISOString().replace("T", " ").replace(".000Z", " UTC")}`}</span>
          <button type="button" onClick={onReturnLive} className="rounded border border-cyan-600 px-2 py-1 font-semibold hover:bg-cyan-900/60">Return to live</button>
        </div>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {columns.map((columnSignals, columnIndex) => (
          <div key={columnIndex} className="grid gap-4">
            {Object.entries(groupColumn(columnSignals)).map(([group, groupSignals]) => (
              <div key={group} className="overflow-hidden rounded-md border border-slate-700/80 bg-slate-950/30">
                <div className="border-b border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">{group}</div>
                <div className="divide-y divide-slate-800">
                  {groupSignals.map((signal) => {
                const active = signal.mapped && isDigitalActive(signal.value);
                const alarm = signal.kind === "alarm";
                const stateLabel = !signal.mapped ? "No data" : active ? (alarm ? "Alarm" : "Active") : (alarm ? "Normal" : "Inactive");
                const stateClass = !signal.mapped
                  ? "border-slate-600 bg-slate-800 text-slate-400"
                  : active
                    ? alarm ? "border-red-500 bg-red-950/70 text-red-200" : "border-emerald-500 bg-emerald-950/70 text-emerald-200"
                    : alarm ? "border-emerald-700/60 bg-emerald-950/30 text-emerald-300" : "border-slate-600 bg-slate-800 text-slate-300";
                return (
                  <button
                    key={signal.id}
                    type="button"
                    disabled={!signal.channelDescription}
                    aria-pressed={signal.id === selectedSignalId}
                    title={signal.channelDescription ? `View history: ${signal.label}` : "No mapped history channel"}
                    onClick={() => onSignalSelect?.(signal)}
                    className="grid w-full grid-cols-[54px_minmax(0,1fr)_68px] items-center gap-2 px-3 py-2 text-left text-xs transition enabled:cursor-pointer enabled:hover:bg-cyan-950/35 disabled:cursor-default aria-pressed:bg-cyan-950/60 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-cyan-500/60"
                  >
                    <span className="font-mono text-slate-500">{signal.address}</span>
                    <span className="leading-5 text-slate-200">{signal.label}</span>
                    <span className={`rounded border px-2 py-1 text-center text-[10px] font-semibold uppercase ${stateClass}`}>{stateLabel}</span>
                  </button>
                );
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
};

const renderSvgValues = (markup, payload, selectedElementId) => {
  if (!markup) {
    return "";
  }

  const values = getValues(payload);
  const parser = new DOMParser();
  const document = parser.parseFromString(markup, "image/svg+xml");

  Object.entries(values).forEach(([elementId, value]) => {
    const element = document.getElementById(elementId);

    if (!element) {
      return;
    }

    const nextValue =
      value === null || value === undefined || value === "" ? "--" : String(value);

    element.textContent = nextValue;
    element.setAttribute("data-value", nextValue);
  });

  Object.entries(payload?.channels ?? {}).forEach(([elementId, channel]) => {
    const element = document.getElementById(elementId);
    if (!element) return;
    const hitArea = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    const large = Number(element.getAttribute("font-size")) > 30;
    hitArea.setAttribute("x", Number(element.getAttribute("x")) - (large ? 130 : 42));
    hitArea.setAttribute("y", Number(element.getAttribute("y")) - (large ? 38 : 20));
    hitArea.setAttribute("width", large ? "260" : "84");
    hitArea.setAttribute("height", large ? "76" : "40");
    hitArea.setAttribute("rx", "6");
    hitArea.setAttribute("fill", "transparent");
    hitArea.setAttribute("stroke", "none");
    hitArea.setAttribute("data-channel-id", elementId);
    hitArea.setAttribute("role", "button");
    hitArea.setAttribute("tabindex", "0");
    hitArea.setAttribute("aria-label", `View history: ${channel.channelDescription}`);
    hitArea.setAttribute("aria-pressed", String(elementId === selectedElementId));
    hitArea.setAttribute("style", "cursor: pointer;");
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = `View history: ${channel.channelDescription}`;
    hitArea.appendChild(title);
    element.parentNode.appendChild(hitArea);
  });

  return new XMLSerializer().serializeToString(document.documentElement);
};

const EnginePage = ({ user, onLogout }) => {
  const [searchParams] = useSearchParams();
  const requestedVessel = searchParams.get("vessel");
  const requestedEngine = searchParams.get("engine");
  const [svgMarkup, setSvgMarkup] = useState("");
  const [svgError, setSvgError] = useState("");
  const [payload, setPayload] = useState(null);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [pollIntervalMs, setPollIntervalMs] = useState(DEFAULT_POLL_INTERVAL_MS);
  const [vesselOptions, setVesselOptions] = useState([]);
  const [selectedVessel, setSelectedVessel] = useState("");
  const [selectedEngine, setSelectedEngine] = useState("");
  const [vesselError, setVesselError] = useState("");
  const [selectedElementId, setSelectedElementId] = useState("");
  const [selectedDigitalSignalId, setSelectedDigitalSignalId] = useState("");
  const [selectedHistoryTimestampMs, setSelectedHistoryTimestampMs] = useState(null);
  const [historicalPayload, setHistoricalPayload] = useState(null);
  const [isHistoricalLoading, setIsHistoricalLoading] = useState(false);
  const currentPayload = payload?.meta?.vessel?.key === selectedVessel &&
    payload?.meta?.engine?.key === selectedEngine ? payload : null;
  const selectedDigitalSignal = currentPayload?.digitalSignals?.find((signal) => signal.id === selectedDigitalSignalId);
  const selectedChannel = selectedDigitalSignal?.channelDescription ? {
    channelDescription: selectedDigitalSignal.channelDescription,
    unit: selectedDigitalSignal.unit ?? "",
    isDigital: true,
  } : currentPayload?.channels?.[selectedElementId];
  const displayPayload = historicalPayload ?? currentPayload;
  const selectDiagramChannel = (event) => {
    const elementId = event.target.closest("[data-channel-id]")?.getAttribute("data-channel-id");
    if (currentPayload?.channels?.[elementId]) {
      setSelectedElementId(elementId);
      setSelectedDigitalSignalId("");
      setSelectedHistoryTimestampMs(null);
      setHistoricalPayload(null);
    }
  };

  useEffect(() => {
    setSelectedElementId("");
    setSelectedDigitalSignalId("");
    setSelectedHistoryTimestampMs(null);
    setHistoricalPayload(null);
  }, [selectedVessel, selectedEngine]);

  useEffect(() => {
    if (!Number.isFinite(selectedHistoryTimestampMs) || !selectedVessel || !selectedEngine) {
      setHistoricalPayload(null);
      setIsHistoricalLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setHistoricalPayload(null);
    setIsHistoricalLoading(true);
    fetchEngineMonitorData({
      vessel: selectedVessel,
      engine: selectedEngine,
      timestampMs: selectedHistoryTimestampMs,
      signal: controller.signal,
    }).then((response) => {
      if (!controller.signal.aborted) setHistoricalPayload(response);
    }).catch((error) => {
      if (!controller.signal.aborted) console.error("Unable to load historical digital snapshot:", error);
    }).finally(() => {
      if (!controller.signal.aborted) setIsHistoricalLoading(false);
    });
    return () => controller.abort();
  }, [selectedHistoryTimestampMs, selectedVessel, selectedEngine]);

  const selectedVesselOption =
    vesselOptions.find((option) => option.value === selectedVessel) ?? vesselOptions[0] ?? null;
  const engineOptions = selectedVesselOption?.engines ?? [];
  const selectedEngineOption =
    engineOptions.find((option) => option.key === selectedEngine) ?? engineOptions[0] ?? null;

  const selectedVesselSummary = useMemo(
    () => selectedVesselOption?.label ?? "--",
    [selectedVesselOption]
  );
  const matchedElementCount = Number(payload?.meta?.matchedElementCount ?? 0);
  const snapshotRecordCount = Number(payload?.meta?.snapshotRecordCount ?? 0);
  const unmatchedChannels = Array.isArray(payload?.meta?.unmatchedChannels)
    ? payload.meta.unmatchedChannels
    : [];
  const renderedSvgMarkup = useMemo(
    () => renderSvgValues(svgMarkup, displayPayload, selectedElementId),
    [displayPayload, svgMarkup, selectedElementId]
  );

  useEffect(() => {
    let isActive = true;
    setVesselError("");

    fetchVesselConfig({ includeLatestRange: false })
      .then((response) => {
        if (!isActive) {
          return;
        }

        const nextVessels = Array.isArray(response?.vessels) ? response.vessels : [];
        const firstVessel = nextVessels.find((vessel) => vessel.value === requestedVessel)
          ?? nextVessels.find((vessel) => vessel.value?.toLowerCase() === "db66-02")
          ?? nextVessels[0]
          ?? null;
        const firstEngine = firstVessel?.engines?.find((engine) => engine.key === requestedEngine) ?? firstVessel?.engines?.[0];
        setVesselOptions(nextVessels);
        setSelectedVessel(firstVessel?.value ?? "");
        setSelectedEngine(firstEngine?.key ?? "");
      })
      .catch((loadError) => {
        if (!isActive) {
          return;
        }

        setVesselOptions([]);
        setVesselError(
          loadError instanceof Error ? loadError.message : "Unable to load vessel options."
        );
      });

    return () => {
      isActive = false;
    };
  }, [requestedVessel, requestedEngine]);

  useEffect(() => {
    if (engineOptions.length === 0) {
      setSelectedEngine("");
      return;
    }

    const validEngineKeys = new Set(engineOptions.map((option) => option.key));

    if (!validEngineKeys.has(selectedEngine)) {
      setSelectedEngine(engineOptions[0].key);
    }
  }, [engineOptions, selectedEngine]);

  useEffect(() => {
    const controller = new AbortController();

    fetch(SVG_SOURCE, { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to load SVG (${response.status}).`);
        }

        return response.text();
      })
      .then((markup) => {
        setSvgMarkup(markup);
        setSvgError("");
      })
      .catch((loadError) => {
        if (loadError?.name === "AbortError") return;

        setSvgError(
          loadError instanceof Error ? loadError.message : "Unable to load SVG."
        );
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timeoutId;
    let active = true;

    setPayload(null);
    setIsDataLoading(true);

    const poll = async () => {
      try {
        if (!selectedVessel || !selectedEngine) {
          setPayload(null);
          setIsDataLoading(false);
          timeoutId = window.setTimeout(poll, DEFAULT_POLL_INTERVAL_MS);
          return;
        }

        const nextPayload = await fetchEngineMonitorData({
          vessel: selectedVessel,
          engine: selectedEngine,
          signal: controller.signal,
        });

        if (!active) return;

        const requestedInterval = Number(nextPayload?.meta?.pollIntervalMs);
        const nextInterval =
          Number.isFinite(requestedInterval) && requestedInterval >= 500
            ? requestedInterval
            : DEFAULT_POLL_INTERVAL_MS;

        setPayload(nextPayload);
        setIsDataLoading(false);
        setLastUpdated(new Date());
        setPollIntervalMs(nextInterval);
        timeoutId = window.setTimeout(poll, nextInterval);
      } catch (loadError) {
        if (!active || loadError?.name === "AbortError") return;

        console.error("Unable to load engine data:", loadError);
        setIsDataLoading(false);
        timeoutId = window.setTimeout(poll, DEFAULT_POLL_INTERVAL_MS);
      }
    };

    poll();

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [selectedEngine, selectedVessel]);

  return (
    <div className="flex min-h-screen w-full flex-col overflow-hidden bg-[#07111f]">
      <Header user={user} onLogout={onLogout} />

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <NavigationSidebar className="w-full min-w-0 lg:w-56 lg:min-w-56" user={user} />

        <section className="flex-1 min-w-0 p-3 lg:p-5">
          <div
            className="relative flex min-h-[420px] flex-col items-center justify-start overflow-auto rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-4 lg:min-h-[calc(100vh-116px)] lg:justify-center lg:px-0 lg:py-0"
          >
            <div className="z-20 w-full lg:absolute lg:left-4 lg:right-4 lg:top-4 lg:w-auto">
              <div className="grid items-end justify-start gap-3 lg:grid-cols-[minmax(420px,500px)_500px]">
                <VesselEngineSelector
                  vesselOptions={vesselOptions}
                  selectedVessel={selectedVessel}
                  onVesselChange={(nextVesselValue) => {
                    const nextVessel =
                      vesselOptions.find((option) => option.value === nextVesselValue) ?? null;
                    setSelectedVessel(nextVesselValue);
                    setSelectedEngine(nextVessel?.engines?.[0]?.key ?? "");
                  }}
                  engineOptions={engineOptions}
                  selectedEngineValues={selectedEngine ? [selectedEngine] : []}
                  onEngineSelectionChange={(nextValues) => setSelectedEngine(nextValues[0] ?? "")}
                  engineSelectionMode="single-dropdown"
                  vesselDisabled={vesselOptions.length === 0}
                  engineDisabled={engineOptions.length === 0}
                  className="grid gap-3 sm:grid-cols-2"
                />
                <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 rounded-[8px] border border-slate-700/80 bg-slate-950/65 px-3 py-2 text-[12px] text-slate-300 backdrop-blur-sm">
                <span>
                  Vessel: <strong className="text-slate-100">{selectedVesselSummary}</strong>
                </span>
                <span>
                  Engine:{" "}
                  <strong className="text-slate-100">
                    {selectedEngineOption?.label ?? "--"}
                  </strong>
                </span>
                {selectedEngineOption?.serialNo ? (
                  <span>
                    SerialNo:{" "}
                    <strong className="text-slate-100">
                      {selectedEngineOption.serialNo}
                    </strong>
                  </span>
                ) : null}
                <span className={historicalPayload ? "font-semibold text-cyan-200" : ""}>
                  {historicalPayload ? "Historical time" : "Data time"}: {displayPayload?.meta?.latestTimestampLabel ?? "--"}
                </span>
                </div>
              </div>
              {vesselError ? (
                <div className="mt-2 rounded-[12px] border border-[#7f1d1d] bg-[#450a0a66] px-3 py-2 text-[12px] text-[#fecaca]">
                  {vesselError}
                </div>
              ) : null}
              {snapshotRecordCount > 0 && matchedElementCount === 0 ? (
                <div className="mt-2 rounded-[12px] border border-amber-500/60 bg-amber-950/40 px-3 py-2 text-[12px] text-amber-100">
                  Chua map duoc channel DB vao SVG. Unmatched sample:{" "}
                  {unmatchedChannels.slice(0, 6).join(", ") || "--"}
                </div>
              ) : null}
            </div>

            {svgMarkup ? (
              <div className="relative mt-4 w-full shrink-0 overflow-hidden px-0 sm:px-2 lg:mt-0 lg:px-4">
                <div
                  className="relative mx-auto w-full overflow-hidden"
                  style={{
                    width: `min(100%, ${ENGINE_DISPLAY_WIDTH}px, calc((100dvh - ${ENGINE_VIEWPORT_OFFSET_PX}px) * ${ENGINE_ASPECT_RATIO_VALUE}))`,
                    aspectRatio: ENGINE_ASPECT_RATIO,
                    maxHeight: `calc(100dvh - ${ENGINE_VIEWPORT_OFFSET_PX}px)`,
                  }}
                >
                  <img
                    src="/Engine_back_ground.png"
                    alt=""
                    aria-hidden="true"
                    draggable="false"
                    className="pointer-events-none absolute inset-0 block h-full w-full select-none"
                  />
                  <div
                    role="group"
                    aria-label="Engine monitoring diagram"
                    onClick={selectDiagramChannel}
                    onKeyDown={(event) => {
                      if ((event.key === "Enter" || event.key === " ") && event.target.closest("[data-channel-id]")) {
                        event.preventDefault();
                        selectDiagramChannel(event);
                      }
                    }}
                    className="absolute inset-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: renderedSvgMarkup }}
                  />
                  {isDataLoading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/28 backdrop-blur-[1px]">
                      <div className="flex items-center gap-3 rounded-full border border-slate-600/80 bg-slate-950/80 px-4 py-2 text-sm text-slate-100 shadow-lg">
                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-500 border-t-cyan-300" />
                        Loading engine data...
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="max-w-lg px-6 text-center">
                <div className="text-lg font-semibold text-slate-200">
                  {svgError || "Loading SVG..."}
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  The SVG overlay is loaded from {SVG_SOURCE}.
                </p>
              </div>
            )}
          </div>
          {selectedChannel ? (
            <EngineTrendChart
              key={`${selectedVessel}:${selectedEngine}:${selectedElementId || selectedDigitalSignalId}`}
              vessel={selectedVessel}
              serialNo={selectedEngineOption?.serialNo}
              channel={selectedChannel}
              latestTimestampMs={currentPayload?.meta?.latestTimestampMs}
              onPointSelect={setSelectedHistoryTimestampMs}
              onClose={() => {
                setSelectedElementId("");
                setSelectedDigitalSignalId("");
                setSelectedHistoryTimestampMs(null);
                setHistoricalPayload(null);
              }}
            />
          ) : null}
          <DigitalSignalPanel
            signals={displayPayload?.digitalSignals}
            selectedSignalId={selectedDigitalSignalId}
            selectedTimestampMs={historicalPayload?.meta?.latestTimestampMs ?? selectedHistoryTimestampMs}
            loading={isHistoricalLoading}
            onSignalSelect={(signal) => {
              setSelectedDigitalSignalId(signal.id);
              setSelectedElementId("");
              setSelectedHistoryTimestampMs(null);
              setHistoricalPayload(null);
            }}
            onReturnLive={() => {
              setSelectedHistoryTimestampMs(null);
              setHistoricalPayload(null);
            }}
          />
        </section>
      </main>

      <Footer lastUpdated={lastUpdated} pollIntervalMs={pollIntervalMs} />
    </div>
  );
};

export default EnginePage;
