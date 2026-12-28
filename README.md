# Pulse

Pulse is a compact system monitor for Adobe After Effects. It runs as a dockable CEP panel and displays live CPU, RAM, and GPU usage without graphs, settings, or unnecessary controls.

## Features

- Live CPU, RAM, and GPU percentages
- Compact, responsive panel designed for docking
- CPU and GPU readings based on native Windows performance counters
- No third-party dependencies or network requests

## Compatibility

- Windows 10 or Windows 11
- Adobe After Effects 2020–2024
- CEP 9–11
- WDDM 2.0 or newer for GPU monitoring

## Installation

1. Download and extract the latest release.
2. Close After Effects.
3. Run the installer from PowerShell:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

4. Restart After Effects.
5. Open **Window > Extensions > Pulse** or **Window > Extensions (Legacy) > Pulse**.

The extension is installed for the current Windows user at:

```text
%APPDATA%\Adobe\CEP\extensions\com.pulse.monitor
```

## Development

Run `install-dev.ps1` to create a directory junction from the Adobe CEP extensions folder to the repository. Source changes will load after reopening the Pulse panel; manifest changes require restarting After Effects.

## Credits

Created by Ansh.

- Discord: `absolxteansh`
- Telegram: `Ansh srivastav`
