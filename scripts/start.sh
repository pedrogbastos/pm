#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec docker compose --file "$script_dir/../compose.yaml" up --build --wait --wait-timeout 30
