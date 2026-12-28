-- Local staff logins and the public profiles required by the Auth terminal accounts.
INSERT INTO public.users (id, email, username, nama_lengkap, role, password_salt, password_hash, is_active)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kasir@fenina.com', 'kasir', 'Kasir Barbershop', 'Kasir/Front Desk',
     '9f72b64d1f2e4a8b', '315a8c4f14ed9b2bf09fb48af8be56a0aead98230f273a5a7cce2538a278856d', true),
    ('e0000000-0000-0000-0000-000000000001', 'owner@fenina.com', 'owner', 'Owner Utama', 'Owner/Manager',
     '5c91a32b8e0f1d7a', '75e2c1fb2e2554f62b188ae39a1469e573d6c3744e550048cff47f4584a701b5', true),
    ('e0000000-0000-0000-0000-000000000002', 'cashier-terminal@fenina.com', 'cashier_terminal', 'Terminal Kasir',
     'Kasir/Front Desk', 'terminal-managed', 'terminal-managed', true),
    ('e0000000-0000-0000-0000-000000000003', 'owner-terminal@fenina.com', 'owner_terminal', 'Terminal Owner',
     'Owner/Manager', 'terminal-managed', 'terminal-managed', true)
ON CONFLICT (id) DO NOTHING;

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
