-- 006: device_tokens. Push tokens (FCM/APNs via expo-notifications).
-- Live job pings reach partners through these.

CREATE TABLE device_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token        text            NOT NULL UNIQUE,
    platform     device_platform NOT NULL,
    app          text            NOT NULL CHECK (app IN ('customer', 'partner')),
    last_seen_at timestamptz     NOT NULL DEFAULT now(),
    created_at   timestamptz     NOT NULL DEFAULT now()
);

CREATE INDEX device_tokens_user_idx ON device_tokens (user_id);
