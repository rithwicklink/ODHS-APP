-- 014: partner_bank_accounts. Payout bank account(s).
-- The account number is encrypted by the application (or pgcrypto). Only the
-- last 4 digits are stored in clear text, for display.

CREATE TABLE partner_bank_accounts (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id               uuid        NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    account_holder           text        NOT NULL,
    account_number_encrypted bytea       NOT NULL,
    account_last4            char(4)     NOT NULL CHECK (account_last4 ~ '^[0-9]{4}$'),
    ifsc                     char(11)    NOT NULL CHECK (ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    bank_name                text,
    is_primary               boolean     NOT NULL DEFAULT true,
    is_verified              boolean     NOT NULL DEFAULT false,   -- penny-drop check
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, partner_id)                                        -- target for payouts' composite FK
);

CREATE UNIQUE INDEX partner_bank_accounts_one_primary ON partner_bank_accounts (partner_id) WHERE is_primary;

CREATE TRIGGER partner_bank_accounts_set_updated_at
    BEFORE UPDATE ON partner_bank_accounts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
