#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
cd "$project_dir"

port=${POS_PORT:-8080}
case "$port" in
    ''|*[!0-9]*) printf '%s\n' 'POS_PORT must be a numeric port.' >&2; exit 1 ;;
esac

compose() {
    docker compose --project-name "${COMPOSE_PROJECT_NAME:-system-pos}" --project-directory "$project_dir" \
        --file "$project_dir/compose.yaml" "$@"
}

compose config --quiet

printf '%s\n' 'Resetting System POS containers and volumes (including database and receipts)...'
compose down --volumes --remove-orphans

# The reset applies to this demo port and survives a regular Compose restart.
reset_dir="$project_dir/.pos-demo-reset/$port"
generation="$(date +%s)-$$"
cookie="auradesk_demo_$port"
mkdir -p "$reset_dir"
cp "$project_dir/supabase/docker/browser-reset.js" "$reset_dir/browser-reset.js"

cat > "$reset_dir/browser.http.conf" <<EOF
map \$cookie_$cookie \$pos_demo_reset_pending {
    default 1;
    "$generation" 0;
}

map \$pos_demo_reset_pending \$pos_demo_clear_site_data {
    default "";
    1 '"cache", "storage"';
}

map "\$request_method:\$http_sec_fetch_mode:\$uri:\$pos_demo_reset_pending" \$pos_demo_reset_navigation {
    default 0;
    "GET:navigate:/:1" 1;
    "GET:navigate:/index.html:1" 1;
}

map "\$request_method:\$http_sec_fetch_site:\$pos_demo_reset_pending" \$pos_demo_stale_write {
    default 0;
    ~^(POST|PUT|PATCH|DELETE):same-origin:1\$ 1;
}
EOF

cat > "$reset_dir/browser.server.conf" <<EOF
absolute_redirect off;

# A tab or service worker from the previous run must reload before it writes.
if (\$pos_demo_stale_write) { return 503; }
if (\$pos_demo_reset_navigation) { return 302 /__local_demo_reset; }

location = /__local_demo_reset {
    default_type text/html;
    add_header Cache-Control "no-store" always;
    return 200 '<!doctype html><html lang="en"><meta charset="utf-8"><title>AuraDesk demo</title><body data-generation="$generation" data-pending="\$pos_demo_reset_pending"><p>Checking the local demo session...</p><script src="/__local_demo_reset.js" defer></script></body></html>';
}

location = /__local_demo_reset.js {
    alias /etc/nginx/pos-demo-reset/browser-reset.js;
    add_header Cache-Control "no-store" always;
}

location = /__local_demo_clear {
    if (\$request_method != GET) { return 405; }
    if (\$http_sec_fetch_site = cross-site) { return 403; }
    if (\$pos_demo_reset_pending = 0) { return 303 /; }

    add_header Clear-Site-Data \$pos_demo_clear_site_data;
    add_header Cache-Control "no-store" always;
    add_header Set-Cookie "$cookie=$generation; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax";
    return 303 /__local_demo_reset?completed=1;
}

location = /__local_demo_ack {
    if (\$request_method != GET) { return 405; }
    if (\$http_sec_fetch_site = cross-site) { return 403; }
    add_header Cache-Control "no-store" always;
    add_header Set-Cookie "$cookie=$generation; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax";
    return 303 /__local_demo_reset?completed=1;
}
EOF

printf '%s\n' 'Building System POS and applying migrations and demo seeds...'
compose up --build --detach --wait --wait-timeout 180

printf '%s\n' "System POS is ready at http://localhost:$port"
printf '%s\n' 'Reload any open demo tabs. On the first visit, the browser clears old local demo data and asks you to sign in again.'
