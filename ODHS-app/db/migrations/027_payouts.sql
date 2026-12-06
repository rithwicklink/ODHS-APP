-- 027: payouts. Withdrawals from a partner's balance to their bank account.
-- reference is the bank UTR once paid.

CREATE TABLE payouts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id      uuid          NOT NULL REFERENCES partners(id) ON DELETE RESTRICT,
    bank_account_id uuid          NOT NULL,
    amount          money_inr     NOT NULL CHECK (amount > 0),
    status          payout_status NOT NULL DEFAULT 'processing',
    reference       text          UNIQUE,
    failure_reason  text,
    requested_at    timestamptz   NOT NULL DEFAULT now(),
    paid_at         timestamptz,
    updated_at      timestamptz   NOT NULL DEFAULT now(),
    -- the bank account must belong to the same partner
    FOREIGN KEY (bank_account_id, partner_id) REFERENCES partner_bank_accounts (id, partner_id),
    CHECK ((status = 'paid') = (paid_at IS NOT NULL)),
    CHECK (status <> 'paid' OR reference IS NOT NULL),
    CHECK (status <> 'failed' OR failure_reason IS NOT NULL)
);

CREATE INDEX payouts_partner_idx ON payouts (partner_id, requested_at DESC);

CREATE TRIGGER payouts_set_updated_at
    BEFORE UPDATE ON payouts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
