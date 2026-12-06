-- 005: auth_sessions. The API's own sessions, one per signed-in device,
-- created after a successful Google sign-in or phone OTP. The API issues a
-- short-lived access token plus a refresh token; only the refresh token's
-- hash is stored.

CREATE TABLE auth_sessions (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    login_method       login_method NOT NULL,
    client_app         text        NOT NULL CHECK (client_app IN ('customer_web', 'customer_app', 'partner_app', 'admin_web')),
    refresh_token_hash text        NOT NULL UNIQUE,
    user_agent         text,
    ip_address         inet,
    expires_at         timestamptz NOT NULL,
    revoked_at         timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    last_used_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id) WHERE revoked_at IS NULL;
