-- 001: users. One login identity per phone number (phone + OTP auth).
-- A user is a customer by default. If they register a business, a `partners`
-- row points back here. Ops staff have is_admin = true.

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone         phone_in    NOT NULL UNIQUE,
    full_name     text        CHECK (length(trim(full_name)) > 0),
    email         citext      UNIQUE,
    is_admin      boolean     NOT NULL DEFAULT false,
    is_blocked    boolean     NOT NULL DEFAULT false,
    last_login_at timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
