// Everything is wrapped in a function so it does not clash with the globals of table.js
(function () {
    "use strict";

    /* ======================================================================
       Theme (light / dark)
       ====================================================================== */
    const rootEl = document.documentElement;
    const theme = {};            // Colours read from the CSS variables in style.css
    let barChart = null;
    let explorerChart = null;

    // Read the current CSS variables so the canvas charts match the page theme
    function readTheme() {
        const css = getComputedStyle(rootEl);
        const get = function (name) { return css.getPropertyValue(name).trim(); };
        theme.text = get("--text");
        theme.muted = get("--muted");
        theme.grid = get("--grid");
        theme.surface = get("--surface");
        theme.border = get("--border");
        theme.accent = get("--accent");
        theme.accentSoft = get("--accent-soft");
        theme.danger = get("--danger");
        theme.dangerSoft = get("--danger-soft");
    }

    function applyThemeToCharts() {
        readTheme();
        if (barChart) { styleBarChart(); barChart.update("none"); }
        if (explorerChart) { styleExplorerChart(); explorerChart.update("none"); }
    }

    document.getElementById("themeToggle").addEventListener("click", function () {
        const next = rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
        rootEl.setAttribute("data-theme", next);
        try { localStorage.setItem("theme", next); } catch (e) { /* storage may be blocked */ }
        applyThemeToCharts();
    });

    readTheme();
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 12;

    /* ======================================================================
       Helpers
       ====================================================================== */
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const HOUR = 3600000;
    const MINUTE = 60000;

    function pad(n) { return n < 10 ? "0" + n : String(n); }

    // "motor_overheat" -> "Motor overheat"
    function prettify(text) {
        const s = String(text).replace(/_/g, " ");
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    function formatNumber(value) {
        return value.toLocaleString("en-US", { maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2 });
    }

    // Timestamps are treated as plain clock values (UTC) so the result never depends on the viewer's timezone
    function parseTimestamp(text) {
        const parts = String(text).split(" ");
        const d = parts[0].split("-").map(Number);
        const t = (parts[1] || "00:00:00").split(":").map(Number);
        return Date.UTC(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0, Math.floor(t[2] || 0));
    }

    function formatDay(ms) {
        const d = new Date(ms);
        return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate();
    }

    function formatClock(ms) {
        const d = new Date(ms);
        return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
    }

    /* ======================================================================
       1) Bar chart: records per failure type (the "none" bar is left out)
       ====================================================================== */
    const failureCounts = {};
    let healthyCount = 0;

    data.forEach(function (item) {
        const type = String(item.failure_type || "none").toLowerCase();
        if (type === "none") {
            healthyCount += 1;
            return;
        }
        failureCounts[type] = (failureCounts[type] || 0) + 1;
    });

    // Largest bar first
    const barEntries = Object.keys(failureCounts)
        .map(function (type) { return [type, failureCounts[type]]; })
        .sort(function (a, b) { return b[1] - a[1]; });

    const barLabels = barEntries.map(function (e) { return prettify(e[0]); });
    const barValues = barEntries.map(function (e) { return e[1]; });
    const barTotal = barValues.reduce(function (sum, v) { return sum + v; }, 0);

    document.getElementById("failureChartNote").textContent =
        "Records with a failure only. " + healthyCount.toLocaleString("en-US") +
        " records without failure are not shown.";

    // Small plugin that prints the value above each bar
    const barValueLabels = {
        id: "barValueLabels",
        afterDatasetsDraw: function (chart) {
            const ctx = chart.ctx;
            ctx.save();
            ctx.fillStyle = theme.text;
            ctx.font = "600 12px " + Chart.defaults.font.family;
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            chart.getDatasetMeta(0).data.forEach(function (bar, i) {
                ctx.fillText(barValues[i].toLocaleString("en-US"), bar.x, bar.y - 6);
            });
            ctx.restore();
        }
    };

    function styleBarChart() {
        const o = barChart.options;
        o.scales.x.ticks.color = theme.muted;
        o.scales.y.ticks.color = theme.muted;
        o.scales.y.grid.color = theme.grid;
        o.scales.y.border.color = "transparent";
        o.scales.y.title.color = theme.muted;
        o.plugins.tooltip.backgroundColor = theme.surface;
        o.plugins.tooltip.titleColor = theme.text;
        o.plugins.tooltip.bodyColor = theme.text;
        o.plugins.tooltip.borderColor = theme.border;
        const ds = barChart.data.datasets[0];
        ds.backgroundColor = theme.accent;
        ds.hoverBackgroundColor = theme.accent;
    }

    barChart = new Chart(document.getElementById("failureChart").getContext("2d"), {
        type: "bar",
        data: {
            labels: barLabels,
            datasets: [{
                label: "Records",
                data: barValues,
                borderWidth: 0,
                borderRadius: 6,
                maxBarThickness: 72
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    borderWidth: 1,
                    padding: 10,
                    displayColors: false,
                    callbacks: {
                        label: function (ctx) {
                            const share = barTotal ? (ctx.parsed.y / barTotal * 100).toFixed(1) : "0.0";
                            return ctx.parsed.y.toLocaleString("en-US") + " records (" + share + "% of failures)";
                        }
                    }
                }
            },
            scales: {
                x: { grid: { display: false }, border: { display: false }, ticks: {} },
                y: {
                    beginAtZero: true,
                    grace: "12%",
                    grid: {},
                    border: {},
                    title: { display: true, text: "Number of records" },
                    ticks: { precision: 0 }
                }
            }
        },
        plugins: [barValueLabels]
    });
    styleBarChart();
    barChart.update("none");

    /* ======================================================================
       2) Interactive time-series explorer
       ====================================================================== */
    // One entry per toggle button. "group" only decides where the button is listed.
    const METRICS = [
        { key: "vibration_rms", label: "Vibration", unit: "", group: "Sensors", color: "#6366f1", on: true,
          icon: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>' },
        { key: "temperature_motor", label: "Motor temp", unit: "°C", group: "Sensors", color: "#f59e0b", on: true,
          icon: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>' },
        { key: "current_phase_avg", label: "Current", unit: "A", group: "Sensors", color: "#10b981",
          icon: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>' },
        { key: "pressure_level", label: "Pressure", unit: "", group: "Sensors", color: "#06b6d4",
          icon: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>' },
        { key: "rpm", label: "RPM", unit: "rpm", group: "Sensors", color: "#a855f7",
          icon: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>' },
        { key: "ambient_temp", label: "Ambient temp", unit: "°C", group: "Sensors", color: "#64748b",
          icon: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>' },
        { key: "hours_since_maintenance", label: "Since maintenance", unit: "h", group: "Maintenance", color: "#d946ef",
          icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
        { key: "rul_hours", label: "Remaining life", unit: "h", group: "Maintenance", color: "#84cc16",
          icon: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>' },
        { key: "estimated_repair_cost", label: "Repair cost", unit: "", group: "Maintenance", color: "#f97316",
          icon: '<circle cx="12" cy="12" r="9"/><path d="M12 6v1.5M12 16.5V18"/><path d="M14.5 9.5A2.5 2.5 0 0 0 12 8c-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2a2.5 2.5 0 0 1-2.5-1.5"/>' }
    ];

    const metricByKey = {};
    METRICS.forEach(function (m) { metricByKey[m.key] = m; });

    // Group the flat "data" array by machine (rows are already in time order)
    const machineMap = new Map();
    data.forEach(function (row) {
        let machine = machineMap.get(row.machine_id);
        if (!machine) {
            machine = { id: row.machine_id, type: row.machine_type, rows: [], prepared: false };
            machineMap.set(row.machine_id, machine);
        }
        machine.rows.push(row);
    });
    const machines = Array.from(machineMap.values()).sort(function (a, b) { return a.id - b.id; });

    // Pre-compute timestamps, per-metric ranges and failure events (once per machine, on first use)
    function prepareMachine(machine) {
        if (machine.prepared) return machine;

        machine.times = machine.rows.map(function (r) { return parseTimestamp(r.timestamp); });

        machine.series = {};
        METRICS.forEach(function (metric) {
            let min = Infinity;
            let max = -Infinity;
            const values = machine.rows.map(function (r) {
                const v = r[metric.key];
                // Missing readings (NaN in data.js) become null, so the chart skips them
                if (typeof v !== "number" || !isFinite(v)) return null;
                if (v < min) min = v;
                if (v > max) max = v;
                return v;
            });
            machine.series[metric.key] = { values: values, min: min, max: max };
        });

        machine.events = findFailureEvents(machine);
        machine.prepared = true;
        return machine;
    }

    // A failure event = a run of consecutive records flagged failure_within_24h = 1.
    // The run is the 24h warning window; the failure itself happens when the remaining life reaches zero.
    function findFailureEvents(machine) {
        const runs = [];
        let current = null;

        machine.rows.forEach(function (row, i) {
            if (row.failure_within_24h === 1) {
                if (current && current.type !== row.failure_type) {
                    runs.push(current);
                    current = null;
                }
                if (!current) current = { type: row.failure_type, startIdx: i };
                current.endIdx = i;
            } else if (current) {
                runs.push(current);
                current = null;
            }
        });
        if (current) runs.push(current);

        return runs.map(function (run) {
            const last = machine.rows[run.endIdx];
            return {
                type: run.type,
                label: prettify(run.type),
                start: machine.times[run.startIdx],
                failure: machine.times[run.endIdx] + (Number(last.rul_hours) || 0) * HOUR
            };
        });
    }

    // Current UI state
    const state = {
        machine: null,
        active: new Set(METRICS.filter(function (m) { return m.on; }).map(function (m) { return m.key; })),
        showFailures: false
    };
    let drag = null; // { x0, x1 } in canvas pixels while the user is selecting a zoom range

    const els = {
        select: document.getElementById("machineSelect"),
        meta: document.getElementById("machineMeta"),
        toggles: document.getElementById("metricToggles"),
        failureToggle: document.getElementById("failureToggle"),
        resetZoom: document.getElementById("resetZoom"),
        canvas: document.getElementById("explorerChart"),
        empty: document.getElementById("chartEmpty"),
        scaleNote: document.getElementById("scaleNote"),
        failureList: document.getElementById("failureList")
    };

    /* ---------- Chart.js plugins (drawn on the canvas) ---------- */

    // Shaded 24h warning window + dashed line at the failure moment
    const failureMarkers = {
        id: "failureMarkers",
        beforeDatasetsDraw: function (chart) {
            if (!state.showFailures || !state.machine) return;
            const ctx = chart.ctx;
            const area = chart.chartArea;
            const xScale = chart.scales.x;

            ctx.save();
            ctx.beginPath();
            ctx.rect(area.left, area.top, area.width, area.height);
            ctx.clip();

            state.machine.events.forEach(function (ev) {
                const x0 = xScale.getPixelForValue(ev.start);
                const x1 = xScale.getPixelForValue(ev.failure);
                if (x1 < area.left || x0 > area.right) return;

                ctx.fillStyle = theme.dangerSoft;
                ctx.fillRect(x0, area.top, x1 - x0, area.height);

                ctx.strokeStyle = theme.danger;
                ctx.lineWidth = 1.5;
                ctx.setLineDash([5, 4]);
                ctx.beginPath();
                ctx.moveTo(x1, area.top);
                ctx.lineTo(x1, area.bottom);
                ctx.stroke();
                ctx.setLineDash([]);

                // Failure type, written vertically next to the line
                ctx.save();
                ctx.translate(x1 - 4, area.top + 6);
                ctx.rotate(Math.PI / 2);
                ctx.fillStyle = theme.danger;
                ctx.font = "600 11px " + Chart.defaults.font.family;
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText(ev.label, 0, 0);
                ctx.restore();
            });

            ctx.restore();
        }
    };

    // Thin vertical guide line that follows the tooltip
    const crosshair = {
        id: "crosshair",
        beforeDatasetsDraw: function (chart) {
            const active = chart.tooltip && chart.tooltip.getActiveElements();
            if (!active || !active.length || drag) return;
            const x = active[0].element.x;
            const area = chart.chartArea;
            const ctx = chart.ctx;
            ctx.save();
            ctx.strokeStyle = theme.muted;
            ctx.globalAlpha = 0.5;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, area.top);
            ctx.lineTo(x, area.bottom);
            ctx.stroke();
            ctx.restore();
        }
    };

    // Rectangle shown while dragging to zoom
    const selectionBox = {
        id: "selectionBox",
        afterDraw: function (chart) {
            if (!drag) return;
            const area = chart.chartArea;
            const left = Math.min(drag.x0, drag.x1);
            const width = Math.abs(drag.x1 - drag.x0);
            const ctx = chart.ctx;
            ctx.save();
            ctx.fillStyle = theme.accentSoft;
            ctx.strokeStyle = theme.accent;
            ctx.lineWidth = 1;
            ctx.fillRect(left, area.top, width, area.height);
            ctx.strokeRect(left + 0.5, area.top + 0.5, width, area.height - 1);
            ctx.restore();
        }
    };

    /* ---------- Chart setup ---------- */

    // Choose "nice" tick positions (whole minutes / hours / days) for the current zoom level
    const TICK_STEPS = [
        10 * MINUTE, 30 * MINUTE, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR,
        24 * HOUR, 48 * HOUR
    ];

    function buildTimeTicks(scale) {
        const range = scale.max - scale.min;
        let step = TICK_STEPS[TICK_STEPS.length - 1];
        for (let i = 0; i < TICK_STEPS.length; i++) {
            if (range / TICK_STEPS[i] <= 9) { step = TICK_STEPS[i]; break; }
        }
        const ticks = [];
        for (let v = Math.ceil(scale.min / step) * step; v <= scale.max; v += step) {
            ticks.push({ value: v });
        }
        scale.ticks = ticks;
    }

    function formatTick(value, index, ticks) {
        const step = ticks.length > 1 ? ticks[1].value - ticks[0].value : 24 * HOUR;
        if (step >= 24 * HOUR) return formatDay(value);
        return [formatClock(value), formatDay(value)];
    }

    function styleExplorerChart() {
        const o = explorerChart.options;
        o.scales.x.ticks.color = theme.muted;
        o.scales.x.grid.color = theme.grid;
        o.scales.x.border.color = theme.border;
        o.scales.y.ticks.color = theme.muted;
        o.scales.y.grid.color = theme.grid;
        o.scales.y.border.color = "transparent";
        o.scales.y.title.color = theme.muted;
        o.plugins.tooltip.backgroundColor = theme.surface;
        o.plugins.tooltip.titleColor = theme.text;
        o.plugins.tooltip.bodyColor = theme.text;
        o.plugins.tooltip.footerColor = theme.muted;
        o.plugins.tooltip.borderColor = theme.border;
    }

    explorerChart = new Chart(els.canvas.getContext("2d"), {
        type: "line",
        data: { datasets: [] },
        options: {
            parsing: false,      // data points are already {x, y} objects
            normalized: true,
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", axis: "x", intersect: false },
            plugins: {
                legend: { display: false }, // the toggle buttons act as the legend
                tooltip: {
                    borderWidth: 1,
                    padding: 10,
                    boxPadding: 4,
                    callbacks: {
                        title: function (items) {
                            const ms = items[0].raw.x;
                            return formatDay(ms) + ", " + formatClock(ms);
                        },
                        label: function (ctx) {
                            const metric = metricByKey[ctx.dataset.key];
                            const raw = ctx.raw.raw;
                            const text = raw === null ? "no reading" : formatNumber(raw) + (metric.unit ? " " + metric.unit : "");
                            return " " + ctx.dataset.label + ": " + text;
                        },
                        labelColor: function (ctx) {
                            return { borderColor: ctx.dataset.borderColor, backgroundColor: ctx.dataset.borderColor, borderRadius: 2 };
                        },
                        footer: function (items) {
                            const row = state.machine.rows[items[0].dataIndex];
                            const lines = ["Mode: " + row.operating_mode];
                            if (row.failure_within_24h === 1) {
                                lines.push("Failure window: " + prettify(row.failure_type));
                            }
                            return lines;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: "linear",
                    grid: {},
                    border: {},
                    afterBuildTicks: buildTimeTicks,
                    ticks: { callback: formatTick, autoSkip: false, maxRotation: 0 }
                },
                y: {
                    grid: {},
                    border: {},
                    title: { display: true, text: "" },
                    ticks: {}
                }
            }
        },
        plugins: [failureMarkers, crosshair, selectionBox]
    });
    styleExplorerChart();

    /* ---------- Rendering ---------- */

    function buildDatasets() {
        const machine = state.machine;
        const active = METRICS.filter(function (m) { return state.active.has(m.key); });
        // With one metric the real values are plotted; with several they are normalised to 0-100%
        const single = active.length === 1;

        return active.map(function (metric) {
            const s = machine.series[metric.key];
            const span = s.max - s.min;

            const points = machine.times.map(function (x, i) {
                const v = s.values[i];
                let y = null;
                if (v !== null) y = single ? v : (span > 0 ? (v - s.min) / span * 100 : 50);
                return { x: x, y: y, raw: v };
            });

            return {
                label: metric.label,
                key: metric.key,
                data: points,
                borderColor: metric.color,
                backgroundColor: metric.color,
                borderWidth: 1.5,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0,
                spanGaps: true
            };
        });
    }

    function refreshChart() {
        const active = METRICS.filter(function (m) { return state.active.has(m.key); });
        const single = active.length === 1;
        const yScale = explorerChart.options.scales.y;

        explorerChart.data.datasets = buildDatasets();

        if (single) {
            const m = active[0];
            yScale.min = undefined;
            yScale.max = undefined;
            yScale.grace = "5%";
            yScale.title.text = m.label + (m.unit ? " (" + m.unit + ")" : "");
            yScale.ticks.callback = undefined;
            els.scaleNote.textContent = "Showing real values of one metric.";
        } else {
            yScale.min = 0;
            yScale.max = 100;
            yScale.grace = 0;
            yScale.title.text = "Relative value (% of this machine's range)";
            yScale.ticks.callback = function (v) { return v + "%"; };
            els.scaleNote.textContent = active.length === 0
                ? ""
                : "Metrics are scaled to 0–100% so they can be compared. Select a single metric to see real values; hover for exact readings.";
        }

        els.empty.hidden = active.length !== 0;
        explorerChart.update("none");
    }

    function setRange(min, max) {
        const xScale = explorerChart.options.scales.x;
        xScale.min = min;
        xScale.max = max;
        els.resetZoom.disabled = min === undefined;
        explorerChart.update("none");
    }

    function renderMeta() {
        const m = state.machine;
        const first = m.times[0];
        const last = m.times[m.times.length - 1];
        els.meta.textContent = m.type + " · " + m.rows.length.toLocaleString("en-US") + " records · " +
            m.events.length + (m.events.length === 1 ? " failure" : " failures") + " · " +
            formatDay(first) + " – " + formatDay(last);
    }

    function renderFailureList() {
        const m = state.machine;
        els.failureList.innerHTML = "";

        if (m.events.length === 0) {
            const none = document.createElement("span");
            none.className = "failure-empty";
            none.textContent = "No failures recorded for this machine.";
            els.failureList.appendChild(none);
            return;
        }

        m.events.forEach(function (ev) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "event-chip";
            btn.title = "Zoom to this failure";

            const dot = document.createElement("span");
            dot.className = "dot";
            const name = document.createElement("strong");
            name.textContent = ev.label;
            const when = document.createElement("span");
            when.className = "when";
            when.textContent = formatDay(ev.failure) + ", " + formatClock(ev.failure);

            btn.appendChild(dot);
            btn.appendChild(name);
            btn.appendChild(when);

            // Jump to the failure (with some context around it) and turn the markers on
            btn.addEventListener("click", function () {
                setFailureMarkers(true);
                setRange(ev.start - 4 * HOUR, ev.failure + 4 * HOUR);
            });
            els.failureList.appendChild(btn);
        });
    }

    function setFailureMarkers(on) {
        state.showFailures = on;
        els.failureToggle.setAttribute("aria-pressed", String(on));
        explorerChart.update("none");
    }

    function selectMachine(id) {
        state.machine = prepareMachine(machineMap.get(id));
        // A new machine always starts with the full time range
        const xScale = explorerChart.options.scales.x;
        xScale.min = undefined;
        xScale.max = undefined;
        els.resetZoom.disabled = true;
        renderMeta();
        renderFailureList();
        refreshChart();
    }

    /* ---------- Controls ---------- */

    // Machine drop-down, grouped by machine type
    const optionGroups = {};
    machines.forEach(function (m) {
        if (!optionGroups[m.type]) {
            const group = document.createElement("optgroup");
            group.label = m.type;
            optionGroups[m.type] = group;
            els.select.appendChild(group);
        }
        const option = document.createElement("option");
        option.value = String(m.id);
        option.textContent = "Machine " + m.id;
        optionGroups[m.type].appendChild(option);
    });

    els.select.addEventListener("change", function () {
        selectMachine(Number(els.select.value));
    });

    // Metric toggle buttons, one per recorded value
    const groupBoxes = {};
    METRICS.forEach(function (metric) {
        if (!groupBoxes[metric.group]) {
            const box = document.createElement("div");
            box.className = "metric-group";
            const label = document.createElement("span");
            label.className = "group-label";
            label.textContent = metric.group;
            const chips = document.createElement("div");
            chips.className = "chips";
            chips.setAttribute("role", "group");
            chips.setAttribute("aria-label", metric.group);
            box.appendChild(label);
            box.appendChild(chips);
            els.toggles.appendChild(box);
            groupBoxes[metric.group] = chips;
        }

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.style.setProperty("--c", metric.color);
        btn.setAttribute("aria-pressed", String(state.active.has(metric.key)));
        btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + metric.icon + "</svg>";
        const text = document.createElement("span");
        text.textContent = metric.label;
        btn.appendChild(text);

        btn.addEventListener("click", function () {
            if (state.active.has(metric.key)) state.active.delete(metric.key);
            else state.active.add(metric.key);
            btn.setAttribute("aria-pressed", String(state.active.has(metric.key)));
            refreshChart();
        });
        groupBoxes[metric.group].appendChild(btn);
    });

    els.failureToggle.addEventListener("click", function () {
        setFailureMarkers(!state.showFailures);
    });

    els.resetZoom.addEventListener("click", function () { setRange(undefined, undefined); });
    els.canvas.addEventListener("dblclick", function () { setRange(undefined, undefined); });

    // Drag on the chart to zoom into a time range (works with mouse, pen and touch)
    function pointerX(e) {
        const rect = els.canvas.getBoundingClientRect();
        const area = explorerChart.chartArea;
        return Math.max(area.left, Math.min(area.right, e.clientX - rect.left));
    }

    els.canvas.addEventListener("pointerdown", function (e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const rect = els.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const area = explorerChart.chartArea;
        if (px < area.left || px > area.right) return;
        drag = { x0: px, x1: px };
        els.canvas.setPointerCapture(e.pointerId);
    });

    els.canvas.addEventListener("pointermove", function (e) {
        if (!drag) return;
        drag.x1 = pointerX(e);
        explorerChart.draw();
    });

    function endDrag(e) {
        if (!drag) return;
        drag.x1 = pointerX(e);
        const selection = drag;
        drag = null;

        if (Math.abs(selection.x1 - selection.x0) > 8) {
            const xScale = explorerChart.scales.x;
            const a = xScale.getValueForPixel(Math.min(selection.x0, selection.x1));
            const b = xScale.getValueForPixel(Math.max(selection.x0, selection.x1));
            setRange(a, b);
        } else {
            explorerChart.draw();
        }
    }

    els.canvas.addEventListener("pointerup", endDrag);
    els.canvas.addEventListener("pointercancel", function () {
        drag = null;
        explorerChart.draw();
    });

    // Start with the first machine
    els.select.value = String(machines[0].id);
    selectMachine(machines[0].id);
})();
