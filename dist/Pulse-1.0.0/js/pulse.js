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
        disk: {
            badge: document.getElementById("diskMetric"),
            value: document.getElementById("diskValue"),
            name: "Disk activity"
        }
    };

    var nodeRequire = typeof window.require === "function"
        ? window.require
        : (typeof require === "function" ? require : null);

    var os = null;
    var path = null;
    var childProcess = null;
    var diskProcess = null;
    var diskRestartTimer = null;
    var sampleTimer = null;
    var firstSampleTimer = null;
    var previousCpu = null;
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

    function readCpuSnapshot() {
        var cores = os.cpus();
        var idle = 0;
        var total = 0;
        var i;
        var type;

        for (i = 0; i < cores.length; i += 1) {
            idle += cores[i].times.idle;
            for (type in cores[i].times) {
                if (Object.prototype.hasOwnProperty.call(cores[i].times, type)) {
                    total += cores[i].times[type];
                }
            }
        }

        return { idle: idle, total: total };
    }

    function sampleCpuAndRam() {
        var currentCpu = readCpuSnapshot();
        var idleDelta;
        var totalDelta;
        var cpuUsage = null;
        var totalMemory = os.totalmem();
        var freeMemory = os.freemem();

        if (previousCpu) {
            idleDelta = currentCpu.idle - previousCpu.idle;
            totalDelta = currentCpu.total - previousCpu.total;
            if (totalDelta > 0) {
                cpuUsage = (1 - idleDelta / totalDelta) * 100;
            }
        }

        previousCpu = currentCpu;
        showMetric("cpu", cpuUsage);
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
                rawPath = decodeURIComponent(rawPath.replace(/^file:\/\/\/?/i, ""));
                if (/^\/[a-z]:/i.test(rawPath)) {
                    rawPath = rawPath.slice(1);
                }
            }
        }

        return rawPath.replace(/\//g, path.sep);
    }

    function scheduleDiskRestart() {
        if (!running || diskRestartTimer) {
            return;
        }

        showMetric("disk", null);
        diskRestartTimer = window.setTimeout(function () {
            diskRestartTimer = null;
            startDiskCollector();
        }, 12000);
    }

    function startDiskCollector() {
        var systemRoot;
        var powershell;
        var collector;
        var bufferedOutput = "";

        if (!running || process.platform !== "win32") {
            showMetric("disk", null);
            return;
        }

        systemRoot = process.env.SystemRoot || "C:\\Windows";
        powershell = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
        collector = path.join(extensionRoot(), "scripts", "disk-activity.ps1");

        try {
            diskProcess = childProcess.spawn(powershell, [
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
            diskProcess = null;
            scheduleDiskRestart();
            return;
        }

        diskProcess.stdout.setEncoding("utf8");
        diskProcess.stdout.on("data", function (chunk) {
            var lines;
            var i;
            var value;

            bufferedOutput += chunk;
            lines = bufferedOutput.split(/\r?\n/);
            bufferedOutput = lines.pop();

            for (i = 0; i < lines.length; i += 1) {
                value = Number(lines[i]);
                if (lines[i] !== "" && isFinite(value)) {
                    showMetric("disk", value);
                }
            }
        });

        diskProcess.on("error", function () {
            diskProcess = null;
            scheduleDiskRestart();
        });

        diskProcess.on("close", function () {
            diskProcess = null;
            scheduleDiskRestart();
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
        if (firstSampleTimer) {
            window.clearTimeout(firstSampleTimer);
            firstSampleTimer = null;
        }
        if (diskRestartTimer) {
            window.clearTimeout(diskRestartTimer);
            diskRestartTimer = null;
        }
        if (diskProcess) {
            diskProcess.removeAllListeners();
            diskProcess.kill();
            diskProcess = null;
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
        previousCpu = readCpuSnapshot();
        showMetric("ram", ((os.totalmem() - os.freemem()) / os.totalmem()) * 100);

        firstSampleTimer = window.setTimeout(function () {
            sampleCpuAndRam();
            firstSampleTimer = null;
        }, 350);
        sampleTimer = window.setInterval(sampleCpuAndRam, 1000);
        startDiskCollector();
    }

    window.addEventListener("beforeunload", stop);
    start();
}());
