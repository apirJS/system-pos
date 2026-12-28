BEGIN;

CREATE TABLE public.terminal_pins (
    device_key uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    pin_hash text NOT NULL,
    failed_attempts integer NOT NULL DEFAULT 0,
    locked_until timestamptz
);
ALTER TABLE public.terminal_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.terminal_pins FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.enroll_terminal_pin(operator uuid, previous_key uuid, pin text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE new_key uuid;
BEGIN
    IF NOT coalesce(pin ~ '^[0-9]{6}$', false) OR NOT EXISTS (
        SELECT 1 FROM public.users u WHERE u.id = operator AND u.is_active AND u.role IN ('Owner/Manager', 'Kasir/Front Desk')
    ) THEN RAISE EXCEPTION 'Invalid PIN enrollment' USING ERRCODE = '22023'; END IF;
    DELETE FROM public.terminal_pins WHERE device_key = previous_key AND user_id = operator;
    INSERT INTO public.terminal_pins (user_id, pin_hash) VALUES (operator, extensions.crypt(pin, extensions.gen_salt('bf')))
    RETURNING device_key INTO new_key;
    RETURN new_key;
END;
$$;

CREATE FUNCTION public.verify_terminal_pin(device uuid, pin text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE entry public.terminal_pins%ROWTYPE;
    profile jsonb;
BEGIN
    SELECT * INTO entry FROM public.terminal_pins WHERE device_key = device FOR UPDATE;
    IF NOT FOUND THEN RETURN '{"error":"invalid"}'::jsonb; END IF;
    IF entry.locked_until > now() THEN RETURN '{"error":"locked"}'::jsonb; END IF;

    SELECT jsonb_build_object('id', u.id, 'email', u.email, 'username', u.username,
        'nama_lengkap', u.nama_lengkap, 'role', u.role, 'is_active', u.is_active, 'created_at', u.created_at)
    INTO profile FROM public.users u WHERE u.id = entry.user_id AND u.is_active AND u.role IN ('Owner/Manager', 'Kasir/Front Desk');
    IF profile IS NULL THEN RETURN '{"error":"invalid"}'::jsonb; END IF;

    IF NOT coalesce(pin ~ '^[0-9]{6}$' AND extensions.crypt(pin, entry.pin_hash) = entry.pin_hash, false) THEN
        UPDATE public.terminal_pins SET
            failed_attempts = CASE WHEN entry.failed_attempts >= 4 THEN 0 ELSE entry.failed_attempts + 1 END,
            locked_until = CASE WHEN entry.failed_attempts >= 4 THEN now() + interval '5 minutes' END
        WHERE device_key = device;
        RETURN CASE WHEN entry.failed_attempts >= 4 THEN '{"error":"locked"}'::jsonb ELSE '{"error":"invalid"}'::jsonb END;
    END IF;
    UPDATE public.terminal_pins SET failed_attempts = 0, locked_until = NULL WHERE device_key = device;
    RETURN jsonb_build_object('user', profile);
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_terminal_pin(uuid,uuid,text), public.verify_terminal_pin(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_terminal_pin(uuid,uuid,text), public.verify_terminal_pin(uuid,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
