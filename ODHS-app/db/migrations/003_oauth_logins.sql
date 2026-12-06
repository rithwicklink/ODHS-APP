-- 003: oauth_logins. One row per Google sign-in attempt. Holds what the
-- Authorization Code flow must remember between the redirect to Google and
-- the callback, plus the one-time code the app uses to collect its session.
--
--   1. GET /auth/google/login     -> row created with state, PKCE verifier
--                                    and nonce; browser redirected to Google
--   2. GET /auth/google/callback?code&state
--                                 -> state matched, code exchanged with
--                                    Google, user found or created; user_id
--                                    and a one-time exchange code stored
--   3. The browser goes back to the app (web URL or app deep link) carrying
--      the exchange code; the app swaps it once for its API session.
--
-- Rows expire after a few minutes; a cleanup job deletes old ones.

CREATE TABLE oauth_logins (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider            oauth_provider NOT NULL DEFAULT 'google',
    state_hash          text           NOT NULL UNIQUE,   -- CSRF check; only the hash is kept
    code_verifier       text           NOT NULL,          -- PKCE value sent to Google in step 2
    nonce               text           NOT NULL,          -- must match the ID token's nonce
    client_app          text           NOT NULL CHECK (client_app IN ('customer_web', 'customer_app', 'partner_app', 'admin_web')),
    redirect_after      text           NOT NULL,          -- allow-listed URL or deep link to return to
    ip_address          inet,
    created_at          timestamptz    NOT NULL DEFAULT now(),
    expires_at          timestamptz    NOT NULL,          -- ~10 minutes to finish at Google

    -- filled in by the callback
    user_id             uuid           REFERENCES users(id) ON DELETE CASCADE,
    is_new_user         boolean,
    exchange_code_hash  text           UNIQUE,
    exchange_expires_at timestamptz,                      -- ~60 seconds
    callback_at         timestamptz,
    error               text,                             -- e.g. 'access_denied' from Google

    -- set when the app swaps the exchange code for a session
    exchanged_at        timestamptz,

    CHECK (expires_at > created_at),
    -- a finished callback has either a user or an error, never both
    CHECK (callback_at IS NULL OR ((user_id IS NOT NULL) <> (error IS NOT NULL))),
    CHECK ((exchange_code_hash IS NULL) = (exchange_expires_at IS NULL)),
    CHECK (exchange_code_hash IS NULL OR user_id IS NOT NULL),
    CHECK (exchanged_at IS NULL OR exchange_code_hash IS NOT NULL)
);

CREATE INDEX oauth_logins_expires_idx ON oauth_logins (expires_at);
