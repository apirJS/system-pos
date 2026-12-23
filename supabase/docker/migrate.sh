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
        migrations/20260610000000_database_driven_auth.sql)
            # The legacy seed must insert its cashier before auth makes the
            # credential columns required. Existing staff keep their IDs.
            sed 's/\r$//; /^-- 2\. Insert Default Shift Kasir/,$d' seed.sql
            sed 's/\r$//; /^BEGIN;$/d; /^COMMIT;$/d; /^-- Alter constraints to not null$/,$d' "$file"
            cat docker/legacy-credentials.sql
            sed 's/\r$//; /^-- Alter constraints to not null$/,$!d; /^COMMIT;$/d' "$file"
            ;;
        seed.sql)
            sed 's/\r$//; /^-- 2\. Insert Default Shift Kasir/,$!d' "$file"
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
        # Keep the old ledger key. Local fixtures are loaded after all schema migrations.
        if [ "$name" = 20261222010000_local_manual_test_data.sql ]; then
            continue
        fi
        if printf '%s\n' "$name" | grep -Eq '^[0-9]{14}_[a-zA-Z0-9_]+\.sql$'; then
            append_migration "$name" "$file"
        fi
    done
    append_migration seed.sql seed.sql
    append_migration seed_services.sql seed_services.sql
    append_migration 20261222010000_local_manual_test_data.sql docker/demo-barbershop.sql
    append_migration terminal-accounts.sql docker/terminal-accounts.sql
    printf '%s\n' "NOTIFY pgrst, 'reload schema';"
}

migration_stream=$(mktemp)
trap 'rm -f "$migration_stream"' EXIT
build_migration_stream > "$migration_stream"
psql -Xq -v ON_ERROR_STOP=1 -f "$migration_stream"
