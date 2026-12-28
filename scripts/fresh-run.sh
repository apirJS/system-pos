#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
cd "$project_dir"

compose() {
    docker compose --project-name "${COMPOSE_PROJECT_NAME:-system-pos}" --project-directory "$project_dir" \
        --file "$project_dir/compose.yaml" "$@"
}

compose config --quiet

printf '%s\n' 'Resetting System POS containers and volumes (including database and receipts)...'
compose down --volumes --remove-orphans

printf '%s\n' 'Building System POS and applying migrations and demo seeds...'
compose up --build --detach --wait --wait-timeout 180

printf '%s\n' "System POS is ready at http://localhost:${POS_PORT:-8080}"
