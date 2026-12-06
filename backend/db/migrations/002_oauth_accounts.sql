-- 002: oauth_accounts. External sign-in accounts linked to a user. Today
-- only Google: provider_user_id is the `sub` claim from Google's ID token.
-- It never changes, unlike the email. One Google account maps to one user.
--
-- Nothing Google returns for API access is kept: the profile is read once
-- during the callback. If Need ever calls Google APIs for the user, add
-- encrypted columns for that then.

CREATE TABLE oauth_accounts (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          uuid           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         oauth_provider NOT NULL,
    provider_user_id text           NOT NULL,             -- Google `sub`
    email            citext,                              -- as reported by the provider
    email_verified   boolean        NOT NULL DEFAULT false,
    display_name     text,
    avatar_url       text,
    created_at       timestamptz    NOT NULL DEFAULT now(),
    last_login_at    timestamptz    NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_user_id),
    UNIQUE (user_id, provider)                            -- one Google account per user
);
