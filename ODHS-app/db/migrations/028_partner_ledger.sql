-- 028: partner_ledger. Append-only record of every change to a partner's
-- balance. Withdrawable balance = SUM(amount).
--
--   job_earning      +partner_earning  booking completed and paid online (pay_now)
--   cash_commission  -commission       booking paid in cash to the partner: they
--                                      already hold the money and owe the commission
--   payout           -amount           payout requested
--   payout_reversal  +amount           payout failed, money returned to balance
--   adjustment       +/-               manual correction by ops (note required)

CREATE TABLE partner_ledger (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id  uuid              NOT NULL REFERENCES partners(id) ON DELETE RESTRICT,
    entry_type  ledger_entry_type NOT NULL,
    amount      numeric(10,2)     NOT NULL CHECK (amount <> 0),
    booking_id  uuid              REFERENCES bookings(id) ON DELETE RESTRICT,
    payout_id   uuid              REFERENCES payouts(id) ON DELETE RESTRICT,
    note        text,
    created_by  uuid              REFERENCES users(id) ON DELETE SET NULL,
    created_at  timestamptz       NOT NULL DEFAULT now(),
    CHECK (CASE entry_type
             WHEN 'job_earning'     THEN booking_id IS NOT NULL AND amount > 0
             WHEN 'cash_commission' THEN booking_id IS NOT NULL AND amount < 0
             WHEN 'payout'          THEN payout_id  IS NOT NULL AND amount < 0
             WHEN 'payout_reversal' THEN payout_id  IS NOT NULL AND amount > 0
             WHEN 'adjustment'      THEN note       IS NOT NULL
           END)
);

-- Each booking or payout is entered only once per entry type.
CREATE UNIQUE INDEX partner_ledger_booking_once ON partner_ledger (booking_id, entry_type) WHERE booking_id IS NOT NULL;
CREATE UNIQUE INDEX partner_ledger_payout_once  ON partner_ledger (payout_id,  entry_type) WHERE payout_id  IS NOT NULL;
CREATE INDEX partner_ledger_partner_idx ON partner_ledger (partner_id, created_at DESC);

-- Ledger rows are never edited or deleted. Fix mistakes with an adjustment.
CREATE FUNCTION forbid_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'partner_ledger is append-only; post an adjustment instead'
        USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER partner_ledger_append_only
    BEFORE UPDATE OR DELETE ON partner_ledger
    FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();
