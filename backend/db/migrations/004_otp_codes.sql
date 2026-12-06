-- 004: otp_codes. One row per OTP sent by SMS.
--   purpose 'login'        - phone OTP sign-in (the secondary method)
--   purpose 'verify_phone' - a Google user confirming their phone number
--                            before their first booking
-- Only a hash of the code is stored. Not tied to users, because the phone may
-- not have an account yet (new partner / new customer).

CREATE TABLE otp_codes (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone        phone_in    NOT NULL,
    purpose      otp_purpose NOT NULL DEFAULT 'login',
    code_hash    text        NOT NULL,
    attempts     smallint    NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
    expires_at   timestamptz NOT NULL,
    consumed_at  timestamptz,
    ip_address   inet,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (expires_at > created_at)
);

-- Look up the latest live code for a phone; also used for rate limiting.
CREATE INDEX otp_codes_phone_created_idx ON otp_codes (phone, created_at DESC);
