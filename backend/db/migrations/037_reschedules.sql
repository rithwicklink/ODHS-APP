-- 037: reschedules. A customer can move a booking to another date and time slot.
--
-- * While the booking is still waiting for the provider ('searching'), the new
--   time applies at once (status 'applied') and the provider's answer window
--   starts again.
-- * Once accepted, it is a request (status 'pending') that the provider accepts
--   or declines within the city's offer timeout, or before the new slot starts
--   if sooner. Declined / no answer ('expired') keeps the old time.
-- * A pending request holds the new slot, so the provider's capacity counts it
--   (view partner_slot_holds).
-- * At most 2 per booking (every request counts), and one pending at a time.

ALTER TABLE bookings
    ADD COLUMN reschedule_count smallint NOT NULL DEFAULT 0 CHECK (reschedule_count BETWEEN 0 AND 2);

CREATE TABLE booking_reschedules (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,   -- also the order requests were made
    booking_id    uuid        NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    from_date     date        NOT NULL,
    from_slot_id  smallint    NOT NULL REFERENCES time_slots(id),
    to_date       date        NOT NULL,
    to_slot_id    smallint    NOT NULL REFERENCES time_slots(id),
    -- applied: changed at once (booking not yet accepted); pending: waiting for the
    -- provider; accepted / declined / expired: the provider's answer (or none);
    -- withdrawn: the booking was cancelled or started while the request was open
    status        text        NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('applied', 'pending', 'accepted', 'declined', 'expired', 'withdrawn')),
    reason        text,       -- the provider's reason when declining
    requested_at  timestamptz NOT NULL DEFAULT now(),
    expires_at    timestamptz,             -- pending only: the provider must answer before this
    responded_at  timestamptz,
    CHECK ((from_date, from_slot_id) IS DISTINCT FROM (to_date, to_slot_id)),
    CHECK ((status = 'pending') = (responded_at IS NULL)),
    CHECK (status <> 'pending' OR expires_at > requested_at)
);

CREATE INDEX booking_reschedules_booking_idx ON booking_reschedules (booking_id, id);
-- One open request per booking.
CREATE UNIQUE INDEX booking_reschedules_one_pending ON booking_reschedules (booking_id) WHERE status = 'pending';
-- Requests that have run out of time (the expiry job).
CREATE INDEX booking_reschedules_expiry_idx ON booking_reschedules (expires_at) WHERE status = 'pending';

-- Places a partner has taken in each date + slot: live bookings, plus the new
-- slot of each pending reschedule request.
CREATE VIEW partner_slot_holds AS
    SELECT s.partner_id, b.scheduled_date, b.time_slot_id, b.id AS booking_id
      FROM bookings b
      JOIN services s ON s.id = b.service_id
     WHERE b.status <> 'cancelled'
    UNION ALL
    SELECT s.partner_id, r.to_date, r.to_slot_id, b.id
      FROM booking_reschedules r
      JOIN bookings b ON b.id = r.booking_id
      JOIN services s ON s.id = b.service_id
     WHERE r.status = 'pending';
