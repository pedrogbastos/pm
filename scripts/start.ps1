$ErrorActionPreference = 'Stop'
$composeFile = Join-Path $PSScriptRoot '../compose.yaml'

docker compose --file $composeFile up --build --wait --wait-timeout 30
exit $LASTEXITCODE
