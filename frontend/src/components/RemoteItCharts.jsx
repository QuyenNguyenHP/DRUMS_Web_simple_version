import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";

import {
  DARK, agesOption, durationHeight, durationOption, reasonsOption, statusOption, summarize,
} from "../services/remoteItCharts";

function Chart({ title, hint, option, height = 270, wide = false }) {
  const container = useRef(null);
  const chart = useRef(null);

  useEffect(() => {
    chart.current = echarts.init(container.current, null, { renderer: "svg" });
    const observer = new ResizeObserver(() => chart.current?.resize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      chart.current.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chart.current.setOption({ ...option, animation: !still, animationDuration: 800 }, { notMerge: true });
  }, [option]);

  return <section className={`remoteit-chart${wide ? " remoteit-chart-wide" : ""}`}>
    <h2>{title}</h2>
    <p>{hint}</p>
    <div ref={container} style={{ height }} role="img" aria-label={`${title}. The table below lists every device.`} />
  </section>;
}

export default function RemoteItCharts({ devices, capturedAt }) {
  const { summary, options } = useMemo(() => {
    const next = summarize(devices, capturedAt);
    return {
      summary: next,
      options: {
        status: statusOption(next, DARK),
        ages: agesOption(next, DARK),
        reasons: reasonsOption(next, DARK),
        duration: durationOption(next, DARK),
      },
    };
  }, [devices, capturedAt]);

  return <div className="remoteit-charts">
    <Chart title="Online and offline" hint="Share of all devices" option={options.status} />
    {summary.offline > 0 && <>
      <Chart title="Offline devices by duration" hint="Number of devices" option={options.ages} />
      <Chart title="Offline devices by reason" hint="Number of devices, from saved reasons" option={options.reasons} />
    </>}
    {summary.known.length > 0 && <Chart wide title="Days offline by device" hint="Since each device's last report, most recent first" option={options.duration} height={durationHeight(summary)} />}
  </div>;
}
