-- 000: Extensions, enum types, domains and shared trigger functions.
-- Every later migration depends on this file.

CREATE EXTENSION IF NOT EXISTS citext;   -- case-insensitive emails

-- ---------------------------------------------------------------------------
-- Domains
-- ---------------------------------------------------------------------------
-- Indian mobile number, stored as 10 national digits (e.g. 9876543210).
CREATE DOMAIN phone_in AS text
    CHECK (VALUE ~ '^[6-9][0-9]{9}$');

-- Rupee amount, never negative.
CREATE DOMAIN money_inr AS numeric(10,2)
    CHECK (VALUE >= 0);

-- ---------------------------------------------------------------------------
-- Enums (lower snake case; the API maps them to app labels such as 'Agency')
-- ---------------------------------------------------------------------------
CREATE TYPE provider_type        AS ENUM ('agency', 'individual');
CREATE TYPE location_type        AS ENUM ('home', 'office', 'other');
CREATE TYPE verification_status  AS ENUM ('pending', 'verified', 'rejected');
CREATE TYPE document_kind        AS ENUM ('aadhaar', 'pan', 'license', 'gst', 'bank');
CREATE TYPE document_status      AS ENUM ('not_uploaded', 'pending_review', 'approved', 'rejected');
CREATE TYPE otp_purpose          AS ENUM ('login', 'verify_phone');
CREATE TYPE oauth_provider       AS ENUM ('google');              -- add 'apple' etc. later
CREATE TYPE login_method         AS ENUM ('google', 'phone_otp');
CREATE TYPE device_platform      AS ENUM ('android', 'ios', 'web');
CREATE TYPE actor_type           AS ENUM ('customer', 'partner', 'admin', 'system');

-- Service bookings (customer "BookedOrder" = partner "Job")
CREATE TYPE booking_status       AS ENUM ('searching', 'accepted', 'in_progress', 'completed', 'cancelled');
CREATE TYPE offer_status         AS ENUM ('offered', 'accepted', 'declined', 'expired', 'withdrawn');
CREATE TYPE payment_method       AS ENUM ('pay_now', 'pay_after', 'cod');
CREATE TYPE payment_status       AS ENUM ('pending', 'paid', 'pay_after_service', 'collected', 'refunded', 'failed');

-- Money movement
CREATE TYPE payment_instrument   AS ENUM ('upi', 'card', 'netbanking', 'wallet', 'cash');
CREATE TYPE transaction_status   AS ENUM ('created', 'succeeded', 'failed', 'refunded');
CREATE TYPE payout_status        AS ENUM ('processing', 'paid', 'failed');
CREATE TYPE ledger_entry_type    AS ENUM ('job_earning', 'cash_commission', 'payout', 'payout_reversal', 'adjustment');

-- Supplies shop
CREATE TYPE order_status         AS ENUM ('placed', 'confirmed', 'out_for_delivery', 'delivered', 'cancelled');

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
