\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE cashier uuid := (SELECT id FROM public.users WHERE username = 'kasir');
    old_key uuid;
    new_key uuid;
    result jsonb;
BEGIN
    SET LOCAL ROLE authenticated;
    BEGIN
        PERFORM public.enroll_terminal_pin(cashier, NULL, '524738');
        RAISE EXCEPTION 'A browser role directly enrolled a PIN';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM public.verify_terminal_pin(gen_random_uuid(), '524738');
        RAISE EXCEPTION 'A browser role directly tried the PIN RPC';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    SET LOCAL ROLE service_role;
    old_key := public.enroll_terminal_pin(cashier, NULL, '524738');
    IF public.verify_terminal_pin(gen_random_uuid(), '524738')->>'error' IS DISTINCT FROM 'invalid' THEN
        RAISE EXCEPTION 'A different device key could open the account';
    END IF;
    FOR attempt IN 1..4 LOOP
        IF public.verify_terminal_pin(old_key, '000000')->>'error' IS DISTINCT FROM 'invalid' THEN
            RAISE EXCEPTION 'Incorrect PIN accepted or throttled early';
        END IF;
    END LOOP;
    IF public.verify_terminal_pin(old_key, '000000')->>'error' IS DISTINCT FROM 'locked'
        OR public.verify_terminal_pin(old_key, '524738')->>'error' IS DISTINCT FROM 'locked' THEN
        RAISE EXCEPTION 'PIN lockout was not enforced';
    END IF;

    new_key := public.enroll_terminal_pin(cashier, old_key, '416285');
    IF public.verify_terminal_pin(old_key, '524738')->>'error' IS DISTINCT FROM 'invalid' THEN
        RAISE EXCEPTION 'Replacing the terminal PIN did not revoke the old key';
    END IF;
    result := public.verify_terminal_pin(new_key, '416285');
    IF result->'user'->>'id' IS DISTINCT FROM cashier::text OR result->'user'->>'role' IS DISTINCT FROM 'Kasir/Front Desk' THEN
        RAISE EXCEPTION 'PIN returned the wrong staff profile';
    END IF;

    RESET ROLE;
    UPDATE public.users SET is_active = false WHERE id = cashier;
    SET LOCAL ROLE service_role;
    IF public.verify_terminal_pin(new_key, '416285')->>'error' IS DISTINCT FROM 'invalid' THEN
        RAISE EXCEPTION 'A disabled account could sign in';
    END IF;
END;
$$;

ROLLBACK;
