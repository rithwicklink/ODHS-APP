-- 001: users. One row per person, linked to their Firebase Authentication
-- account. Sign-in happens in the apps through Firebase:
--   * Google sign-in (primary)
--   * Phone OTP via Firebase Phone Auth (secondary)
-- The API verifies the Firebase ID token on every request and finds the user
-- by firebase_uid. Firebase sends and checks the OTP itself, so there are no
-- OTP or session tables here.
--
-- phone and email are copied only from *verified* claims in the Firebase
-- token. A Google user has an email but no phone until they verify one
-- (Firebase linkWithPhoneNumber). The API requires a verified phone before a
-- first booking or partner registration, so partners can always call the customer.
-- Firebase sends phone numbers as +91XXXXXXXXXX; the API stores the 10 digits.

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    firebase_uid  text        NOT NULL UNIQUE CHECK (length(firebase_uid) BETWEEN 1 AND 128),
    phone         phone_in    UNIQUE,
    email         citext      UNIQUE,
    full_name     text        CHECK (length(trim(full_name)) > 0),
    avatar_url    text,                                  -- Google profile photo
    is_admin      boolean     NOT NULL DEFAULT false,
    is_blocked    boolean     NOT NULL DEFAULT false,
    last_login_at timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    -- every account is reachable by at least one verified contact
    CONSTRAINT users_has_contact CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
