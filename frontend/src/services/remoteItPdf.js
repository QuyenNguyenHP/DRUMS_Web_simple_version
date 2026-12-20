// Builds the Remote.It report as a real PDF file (A4, selectable Vietnamese text).
// Loaded only when someone exports, because the PDF library is large.
import * as echarts from "echarts";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

import {
  LIGHT, agesOption, durationHeight, durationOption, formatOffline, formatTime,
  offlineHours, reasonsOption, sortDevices, statusOption, summarize,
} from "./remoteItCharts";

const FONT = "NotoSans";
const MARGIN = 14;
const WIDTH = 210 - MARGIN * 2;
const PAGE_BOTTOM = 280;

const loadFont = async (doc, file, style) => {
  const response = await fetch(`/fonts/${file}`);
  if (!response.ok) throw new Error("The report font could not be loaded.");
  const blob = await response.blob();
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  doc.addFileToVFS(file, dataUrl.slice(dataUrl.indexOf(",") + 1));
  doc.addFont(file, FONT, style);
};

const chartImage = (option, width, height) => {
  const holder = document.createElement("div");
  const chart = echarts.init(holder, null, { renderer: "canvas", width, height });
  try {
    chart.setOption({ ...option, animation: false });
    return chart.getDataURL({ type: "png", pixelRatio: 2.5, backgroundColor: LIGHT.surface });
  } finally {
    chart.dispose();
  }
};

export const buildRemoteItPdf = async (data) => {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  await Promise.all([
    loadFont(doc, "NotoSans-Regular.ttf", "normal"),
    loadFont(doc, "NotoSans-Bold.ttf", "bold"),
  ]);
  const summary = summarize(data.devices, data.capturedAt);
  const text = (value, x, y, { size = 10, bold = false, color = LIGHT.ink, ...options } = {}) => {
    doc.setFont(FONT, bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    doc.text(value, x, y, options);
  };

  doc.setFillColor("#123a63").rect(0, 0, 210, 30, "F");
  text("Remote.It Device Status", MARGIN, 14, { size: 18, bold: true, color: "#ffffff" });
  text(`DRUMS  |  Status as of ${formatTime(data.capturedAt)}`, MARGIN, 22, { size: 10, color: "#dbeafe" });

  let y = 40;
  if (!data.live) {
    text("Saved status, not live: devices may have changed since the time above.", MARGIN, y, { size: 10, color: "#9a3412" });
    y += 8;
  }
  const recent = summary.known.filter((device) => device.hours < 168).length;
  [["Devices", summary.total], ["Online", summary.online], ["Offline", summary.offline], ["Offline under 7 days", recent]]
    .forEach(([label, value], index) => {
      const x = MARGIN + index * (WIDTH / 4);
      text(String(value), x, y + 5, { size: 20, bold: true });
      text(label, x, y + 11, { size: 9, color: LIGHT.muted });
    });
  y += 22;

  const third = (WIDTH - 10) / 3;
  const charts = [["Online and offline", statusOption], ["Offline devices by duration", agesOption], ["Offline devices by reason", reasonsOption]];
  charts.forEach(([title, option], index) => {
    const x = MARGIN + index * (third + 5);
    text(title, x, y, { size: 10, bold: true });
    doc.addImage(chartImage(option(summary, LIGHT), 330, 300), "PNG", x, y + 3, third, third * (300 / 330));
  });
  y += third * (300 / 330) + 13;

  if (summary.known.length) {
    const pixels = durationHeight(summary);
    let height = WIDTH * (pixels / 760);
    let width = WIDTH;
    if (y + 3 + height > PAGE_BOTTOM && height > PAGE_BOTTOM - 70) {
      doc.addPage();
      y = 20;
    }
    if (y + 3 + height > PAGE_BOTTOM) {
      const scale = (PAGE_BOTTOM - y - 3) / height;
      width *= scale;
      height *= scale;
    }
    text("Days offline by device", MARGIN, y, { size: 10, bold: true });
    doc.addImage(chartImage(durationOption(summary, LIGHT), 760, pixels), "PNG", MARGIN, y + 3, width, height);
  }

  doc.addPage();
  text("All devices", MARGIN, 18, { size: 14, bold: true });
  autoTable(doc, {
    startY: 23,
    margin: { left: MARGIN, right: MARGIN, top: 16, bottom: 18 },
    head: [["Device", "Status", "Offline for", "Last report", "Offline reason", "Note"]],
    body: sortDevices(data.devices).map((device) => [
      device.name,
      device.online ? "Online" : "Offline",
      device.online ? "–" : formatOffline(offlineHours(device, data.capturedAt)),
      formatTime(device.lastReported),
      device.annotation?.reason ?? "",
      device.annotation?.note ?? "",
    ]),
    theme: "grid",
    rowPageBreak: "avoid",
    styles: { font: FONT, fontSize: 8.5, cellPadding: 2, textColor: LIGHT.ink, lineColor: "#d4dbe3", lineWidth: 0.2, overflow: "linebreak" },
    headStyles: { font: FONT, fontStyle: "bold", fillColor: "#123a63", textColor: "#ffffff" },
    columnStyles: { 0: { cellWidth: 36 }, 1: { cellWidth: 16 }, 2: { cellWidth: 24 }, 3: { cellWidth: 26 }, 4: { cellWidth: 34 } },
    didParseCell: ({ section, column, cell }) => {
      if (section !== "body" || column.index !== 1) return;
      cell.styles.fontStyle = "bold";
      cell.styles.textColor = cell.raw === "Online" ? "#006c10" : "#b02a2b";
    },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    text("DRUMS by Daikai  |  Remote.It Device Status", MARGIN, 290, { size: 8, color: LIGHT.muted });
    text(`Page ${page} of ${pages}`, 210 - MARGIN, 290, { size: 8, color: LIGHT.muted, align: "right" });
  }
  return doc;
};

export const exportRemoteItPdf = async (data) => {
  const captured = new Date(data.capturedAt);
  const local = new Date(captured.getTime() - captured.getTimezoneOffset() * 60000);
  const stamp = local.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
  (await buildRemoteItPdf(data)).save(`remoteit-status-${stamp}.pdf`);
};
