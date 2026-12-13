-- 036: booking flow.
--
-- 1. Fees copied onto each booking at booking time (cities.visiting_fee and
--    platform_fee, migration 035), and the total the customer pays. `amount`
--    stays the service price; commission is still taken from `amount` only.
-- 2. How long a provider has to accept a new booking, per city (15 minutes,
--    or until the slot starts if sooner). No answer = declined automatically.
-- 3. Booking codes KC-1001, KC-1002, ... from a sequence.
-- 4. Why a booking was cancelled, and whether the customer cancelled inside the
--    free-cancellation window (allowed, marked late; no fee while there are no
--    payments).

ALTER TABLE cities
    ADD COLUMN offer_timeout_minutes smallint NOT NULL DEFAULT 15 CHECK (offer_timeout_minutes BETWEEN 1 AND 1440);

ALTER TABLE bookings
    ADD COLUMN visiting_fee      money_inr NOT NULL DEFAULT 0 CHECK (visiting_fee >= 0),
    ADD COLUMN platform_fee      money_inr NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
    ADD COLUMN total_amount      numeric(10,2) GENERATED ALWAYS AS (amount + visiting_fee + platform_fee) STORED,
    -- declined: the provider said no; no_response: the provider did not answer in time;
    -- customer / partner / admin: cancelled by them after booking
    ADD COLUMN cancel_code       text CHECK (cancel_code IN ('declined', 'no_response', 'customer', 'partner', 'admin')),
    ADD COLUMN late_cancellation boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT bookings_cancel_code CHECK ((status = 'cancelled') = (cancel_code IS NOT NULL));

CREATE SEQUENCE booking_code_seq START 1001;

-- Open offers that have run out of time (the expiry job).
CREATE INDEX booking_offers_expiry_idx ON booking_offers (expires_at) WHERE status = 'offered';
