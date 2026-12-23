\getenv postgres_password POSTGRES_PASSWORD

ALTER ROLE authenticator PASSWORD :'postgres_password';
ALTER ROLE supabase_auth_admin PASSWORD :'postgres_password';
ALTER ROLE supabase_storage_admin PASSWORD :'postgres_password';

-- The local migration service installs receipt policies and seeds Auth users.
GRANT supabase_storage_admin, supabase_auth_admin TO postgres WITH INHERIT TRUE;
