# Local Docker scripts

Use `start.ps1` and `stop.ps1` from PowerShell on Windows. Use `sh scripts/start.sh` and `sh scripts/stop.sh` from the project root on macOS and Linux. Each script resolves the root Compose file relative to its own location. The start scripts wait for the health endpoint. The stop scripts preserve the named data volume.
