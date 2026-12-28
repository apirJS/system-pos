#!/bin/sh
set -eu
export LC_ALL=C
cd /pos/supabase

# Apply and record each file in one transaction. The session lock also covers
# two migration services starting against the same database.
append_migration() {
    name=$1
    file=$2
    printf '%s\n' "\\echo Checking $name" \
        "SELECT NOT EXISTS (SELECT FROM pos_local.migrations WHERE name = '$name') AS pending" \
        '\gset' '\if :pending' 'BEGIN;'

    case "$file" in
        migrations/20260529000000_idempotency.sql)
            # This function declares LANGUAGE plpgsql twice in the historical file.
            sed 's/\r$//; s/^\$\$ LANGUAGE plpgsql;$/$$;/' "$file"
            ;;
        *)
            sed 's/\r$//; /^BEGIN;$/d; /^COMMIT;$/d' "$file"
            ;;
    esac

    printf "\nINSERT INTO pos_local.migrations (name) VALUES ('%s');\n" "$name"
    printf '%s\n' 'COMMIT;' '\endif'
}

build_migration_stream() {
    cat <<'SQL'
SELECT pg_advisory_lock(hashtext('system-pos compose migrations'));
CREATE SCHEMA IF NOT EXISTS pos_local;
CREATE TABLE IF NOT EXISTS pos_local.migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
SQL
    append_migration schema.sql schema.sql
    for file in migrations/*.sql; do
        name=$(basename "$file")
        if printf '%s\n' "$name" | grep -Eq '^[0-9]{14}_[a-zA-Z0-9_]+\.sql$'; then
            append_migration "$name" "$file"
        fi
    done
    append_migration terminal-accounts.sql docker/terminal-accounts.sql
    append_migration seed_services.sql seed_services.sql
    append_migration demo-barbershop.sql docker/demo-barbershop.sql
    append_migration demo-dashboard-history.sql docker/demo-dashboard-history.sql
    append_migration demo-products.sql docker/demo-products.sql
    printf '%s\n' "NOTIFY pgrst, 'reload schema';"
}

migration_stream=$(mktemp)
trap 'rm -f "$migration_stream"' EXIT
build_migration_stream > "$migration_stream"
psql -Xq -v ON_ERROR_STOP=1 -f "$migration_stream"
