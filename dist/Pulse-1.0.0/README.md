# Pulse

Pulse is a tiny dockable CEP panel for Adobe After Effects 2024 on Windows. It shows only three live percentages: CPU usage, physical RAM usage, and total physical-disk activity.

There are no dependencies, settings, analytics, network requests, or files written at runtime. CPU and RAM are sampled through CEP's bundled Node.js runtime. Disk activity is read by one hidden Windows PowerShell process using the native `PhysicalDisk(_Total)\% Idle Time` performance counter.

## Install for development

1. Close After Effects.
2. Run `install-dev.ps1` in Windows PowerShell:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install-dev.ps1
   ```

3. Start After Effects 2024.
4. Open **Window > Extensions > Pulse**. Depending on the After Effects build, the menu may be named **Extensions (Legacy)**.

The installer copies the panel to:

```text
%APPDATA%\Adobe\CEP\extensions\com.pulse.monitor
```

It also enables unsigned CEP 11 extensions for the current Windows user by setting `PlayerDebugMode=1` under `HKCU\Software\Adobe\CSXS.11`.

## Manual install

Copy this entire folder to:

```text
%APPDATA%\Adobe\CEP\extensions\com.pulse.monitor
```

For an unsigned development build, create the following string registry value and restart After Effects:

```text
Key:   HKEY_CURRENT_USER\Software\Adobe\CSXS.11
Name:  PlayerDebugMode
Type:  REG_SZ
Value: 1
```

For distribution, sign the extension as a ZXP with Adobe's `ZXPSignCMD` instead of requiring debug mode.

## Compatibility

- Windows 10 or Windows 11
- Adobe After Effects 2024 (AEFT 24.x)
- CEP 11

Pulse samples CPU and RAM once per second. Disk activity is the inverse of Windows' `_Total` physical-disk idle percentage, clamped to 0–100%.
