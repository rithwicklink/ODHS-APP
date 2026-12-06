-- 001: users. One row per person. A user is a customer by default. If they
-- register a business, a `partners` row points back here. Ops staff have
-- is_admin = true.
--
-- Sign-in methods:
--   * Google (primary): OAuth 2.0 Authorization Code flow run by the API.
--     The Google account is linked in oauth_accounts (migration 002).
--   * Phone OTP (secondary): codes in otp_codes (migration 004).
--
-- A Google user has a verified email but no phone until they verify one by
-- OTP. The API requires a verified phone before a first booking or partner
-- registration, so partners can always call the customer.

CREATE TABLE users (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone             phone_in    UNIQUE,
    phone_verified_at timestamptz,
    email             citext      UNIQUE,
    email_verified_at timestamptz,
    full_name         text        CHECK (length(trim(full_name)) > 0),
    avatar_url        text,                                -- e.g. Google profile photo
    is_admin          boolean     NOT NULL DEFAULT false,
    is_blocked        boolean     NOT NULL DEFAULT false,
    last_login_at     timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    -- every account can be reached by at least one contact
    CONSTRAINT users_has_contact CHECK (phone IS NOT NULL OR email IS NOT NULL),
    CONSTRAINT users_phone_verified_needs_phone CHECK (phone_verified_at IS NULL OR phone IS NOT NULL),
    CONSTRAINT users_email_verified_needs_email CHECK (email_verified_at IS NULL OR email IS NOT NULL)
);

CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
