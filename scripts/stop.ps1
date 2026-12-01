$ErrorActionPreference = 'Stop'
$composeFile = Join-Path $PSScriptRoot '../compose.yaml'

docker compose --file $composeFile down
exit $LASTEXITCODE
