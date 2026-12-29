declare const EdgeRuntime: {
  userWorkers: {
    create(options: {
      servicePath: string;
      memoryLimitMb: number;
      workerTimeoutMs: number;
      noModuleCache: boolean;
      envVars: [string, string][];
    }): Promise<{ fetch(request: Request): Promise<Response> }>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const functions = new Set(['authenticate', 'sync_transactions']);
const envVars = Object.entries(Deno.env.toObject()).filter(([name]) =>
  ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TERMINAL_PASSWORD'].includes(name)
);

async function storeTelemetry(request: Request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });

  let event: Record<string, unknown>;

  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) throw new Error('Invalid event');
    event = body;
  } catch {
    return Response.json({ error: 'Invalid telemetry event' }, { status: 400 });
  }

  const fields = isRecord(event.properties) ? event.properties : event;
  const integer = (value: unknown) => Number.isInteger(value) ? value : null;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const url = Deno.env.get('SUPABASE_URL');

  if (!serviceKey || !url) return Response.json({ error: 'Telemetry is unavailable' }, { status: 503 });
  const response = await fetch(`${url}/rest/v1/telemetry_logs`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=ignore-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id: event.event_id || undefined,
      event: event.event_name || fields.event || 'unknown',
      queue_depth: integer(fields.queue_depth),
      success_count: integer(fields.success_count),
      fail_count: integer(fields.fail_count),
      device_storage_pct: typeof fields.device_storage_pct === 'number' ? fields.device_storage_pct : null,
      error_message: typeof fields.error_message === 'string' ? fields.error_message : null,
      metadata: fields.metadata ?? fields,
    }),
  });

  return response.ok
    ? Response.json({ status: 'Accepted' }, { status: 202 })
    : Response.json({ error: 'Telemetry write failed' }, { status: 502 });
}

Deno.serve(async (request) => {
  const [, name] = new URL(request.url).pathname.split('/');

  if (name === 'telemetry') return storeTelemetry(request);
  if (!functions.has(name)) {
    return new Response('Function not found', { status: 404 });
  }

  const worker = await EdgeRuntime.userWorkers.create({
    servicePath: `/home/deno/functions/${name}`,
    memoryLimitMb: 256,
    workerTimeoutMs: 60_000,
    noModuleCache: false,
    envVars,
  });

  return worker.fetch(request);
});
