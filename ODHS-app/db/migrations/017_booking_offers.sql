-- 017: booking_offers. Live job pings: one row per partner offered a booking.
-- The partner has ~30 s (expires_at) to accept or decline. A booking can go to
-- several partners in turn, but only one offer can be accepted.

CREATE TABLE booking_offers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id   uuid         NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    partner_id   uuid         NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    distance_km  numeric(5,2) CHECK (distance_km >= 0),
    status       offer_status NOT NULL DEFAULT 'offered',
    offered_at   timestamptz  NOT NULL DEFAULT now(),
    expires_at   timestamptz  NOT NULL,
    responded_at timestamptz,
    UNIQUE (booking_id, partner_id),
    CHECK (expires_at > offered_at),
    CHECK ((status = 'offered') = (responded_at IS NULL))
);

-- Only one accepted offer per booking.
CREATE UNIQUE INDEX booking_offers_one_accepted ON booking_offers (booking_id) WHERE status = 'accepted';
-- A partner's open pings.
CREATE INDEX booking_offers_open_idx ON booking_offers (partner_id, expires_at) WHERE status = 'offered';
