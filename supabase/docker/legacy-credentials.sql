-- Reserve a unique login name for old reference rows without assigning passwords.
UPDATE public.users
SET username = COALESCE(username, 'legacy-' || id::text),
    password_hash = COALESCE(password_hash, 'unconfigured'),
    password_salt = COALESCE(password_salt, 'unconfigured')
WHERE username IS NULL OR password_hash IS NULL OR password_salt IS NULL;
