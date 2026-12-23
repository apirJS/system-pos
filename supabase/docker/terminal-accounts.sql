\getenv terminal_password TERMINAL_PASSWORD

INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, reauthentication_token, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
)
SELECT
    id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', email,
    extensions.crypt(:'terminal_password', extensions.gen_salt('bf')), now(),
    '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('role', role, 'username', username, 'email_verified', true), now(), now()
FROM public.users
WHERE username IN ('cashier_terminal', 'owner_terminal')
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (user_id, identity_data, provider, provider_id, created_at, updated_at)
SELECT id, jsonb_build_object('sub', id, 'email', email, 'email_verified', true),
    'email', id::text, now(), now()
FROM auth.users
WHERE email IN ('cashier-terminal@fenina.com', 'owner-terminal@fenina.com')
ON CONFLICT (provider_id, provider) DO NOTHING;
