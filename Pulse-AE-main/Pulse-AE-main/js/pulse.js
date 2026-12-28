(function () {
    "use strict";

    var metrics = {
        cpu: {
            badge: document.getElementById("cpuMetric"),
            value: document.getElementById("cpuValue"),
            name: "CPU usage"
        },
        ram: {
            badge: document.getElementById("ramMetric"),
            value: document.getElementById("ramValue"),
            name: "RAM usage"
        },
        gpu: {
            badge: document.getElementById("gpuMetric"),
            value: document.getElementById("gpuValue"),
            name: "GPU usage"
        }
    };

    var nodeRequire = typeof window.require === "function"
        ? window.require
        : (typeof require === "function" ? require : null);

    var os = null;
    var path = null;
    var childProcess = null;
    var telemetryProcess = null;
    var telemetryRestartTimer = null;
    var sampleTimer = null;
    var running = false;

    function clampPercent(value) {
        if (!isFinite(value)) {
            return null;
        }
        return Math.max(0, Math.min(100, Math.round(value)));
    }

    function showMetric(key, value) {
        var metric = metrics[key];
        var normalized = value === null || typeof value === "undefined"
            ? null
            : clampPercent(value);

        if (normalized === null) {
            metric.value.textContent = "--";
            metric.badge.classList.add("is-unavailable");
            metric.badge.setAttribute("aria-label", metric.name + " unavailable");
            return;
        }

        metric.value.textContent = String(normalized);
        metric.badge.classList.remove("is-unavailable");
        metric.badge.setAttribute("aria-label", metric.name + " " + normalized + " percent");
    }

    function sampleRam() {
        var totalMemory = os.totalmem();
        var freeMemory = os.freemem();

        showMetric("ram", totalMemory > 0 ? ((totalMemory - freeMemory) / totalMemory) * 100 : null);
    }

    function extensionRoot() {
        var rawPath = "";
        var urlModule;

        if (window.__adobe_cep__ && typeof window.__adobe_cep__.getSystemPath === "function") {
            rawPath = window.__adobe_cep__.getSystemPath("extension");
        }

        if (!rawPath) {
            return process.cwd();
        }

        if (/^file:/i.test(rawPath)) {
            try {
                urlModule = nodeRequire("url");
                if (typeof urlModule.fileURLToPath === "function") {
                    return urlModule.fileURLToPath(rawPath);
                }
            } catch (ignore) {
                // CEP 9 bundles Node 8, which has no url.fileURLToPath().
            }

            rawPath = decodeURIComponent(rawPath.replace(/^file:\/\/\/?/i, ""));
            if (/^\/[a-z]:/i.test(rawPath)) {
                rawPath = rawPath.slice(1);
            }
        }

        return rawPath.replace(/\//g, path.sep);
    }

    function scheduleTelemetryRestart() {
        if (!running || telemetryRestartTimer) {
            return;
        }

        showMetric("cpu", null);
        showMetric("gpu", null);
        telemetryRestartTimer = window.setTimeout(function () {
            telemetryRestartTimer = null;
            startTelemetryCollector();
        }, 12000);
    }

    function startTelemetryCollector() {
        var systemRoot;
        var powershell;
        var collector;
        var bufferedOutput = "";

        if (!running || process.platform !== "win32") {
            showMetric("cpu", null);
            showMetric("gpu", null);
            return;
        }

        systemRoot = process.env.SystemRoot || "C:\\Windows";
        powershell = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
        collector = path.join(extensionRoot(), "scripts", "telemetry.ps1");

        try {
            telemetryProcess = childProcess.spawn(powershell, [
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-WindowStyle",
                "Hidden",
                "-File",
                collector
            ], {
                windowsHide: true,
                stdio: ["ignore", "pipe", "ignore"]
            });
        } catch (error) {
            telemetryProcess = null;
            scheduleTelemetryRestart();
            return;
        }

        telemetryProcess.stdout.setEncoding("utf8");
        telemetryProcess.stdout.on("data", function (chunk) {
            var lines;
            var i;
            var values;
            var cpuValue;
            var gpuValue;

            bufferedOutput += chunk;
            lines = bufferedOutput.split(/\r?\n/);
            bufferedOutput = lines.pop();

            for (i = 0; i < lines.length; i += 1) {
                values = lines[i].split(",");
                if (values.length === 2) {
                    cpuValue = Number(values[0]);
                    gpuValue = Number(values[1]);
                    showMetric("cpu", isFinite(cpuValue) ? cpuValue : null);
                    showMetric("gpu", isFinite(gpuValue) && gpuValue >= 0 ? gpuValue : null);
                }
            }
        });

        telemetryProcess.on("error", function () {
            telemetryProcess = null;
            scheduleTelemetryRestart();
        });

        telemetryProcess.on("close", function () {
            telemetryProcess = null;
            scheduleTelemetryRestart();
        });
    }

    function syncHostTheme() {
        var environment;
        var color;

        if (!window.__adobe_cep__ || typeof window.__adobe_cep__.getHostEnvironment !== "function") {
            return;
        }

        try {
            environment = JSON.parse(window.__adobe_cep__.getHostEnvironment());
            color = environment.appSkinInfo.panelBackgroundColor.color;
            document.documentElement.style.setProperty(
                "--host-background",
                "rgb(" + Math.round(color.red) + ", " + Math.round(color.green) + ", " + Math.round(color.blue) + ")"
            );
        } catch (ignore) {
            // The CSS fallback already matches After Effects' dark panel theme.
        }
    }

    function stop() {
        running = false;

        if (sampleTimer) {
            window.clearInterval(sampleTimer);
            sampleTimer = null;
        }
        if (telemetryRestartTimer) {
            window.clearTimeout(telemetryRestartTimer);
            telemetryRestartTimer = null;
        }
        if (telemetryProcess) {
            telemetryProcess.removeAllListeners();
            telemetryProcess.kill();
            telemetryProcess = null;
        }
    }

    function start() {
        syncHostTheme();

        if (window.__adobe_cep__ && typeof window.__adobe_cep__.addEventListener === "function") {
            window.__adobe_cep__.addEventListener(
                "com.adobe.csxs.events.ThemeColorChanged",
                syncHostTheme
            );
        }

        if (!nodeRequire) {
            return;
        }

        try {
            os = nodeRequire("os");
            path = nodeRequire("path");
            childProcess = nodeRequire("child_process");
        } catch (ignore) {
            return;
        }

        running = true;
        sampleRam();
        sampleTimer = window.setInterval(sampleRam, 1000);
        startTelemetryCollector();
    }

    window.addEventListener("beforeunload", stop);
    start();
}());
