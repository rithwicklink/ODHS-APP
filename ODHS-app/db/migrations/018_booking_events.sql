-- 018: booking_events. Audit trail of booking status changes, written by a
-- trigger. To record who made a change, the API sets these per transaction:
--   SET LOCAL app.actor_type    = 'partner';
--   SET LOCAL app.actor_user_id = '<uuid>';

CREATE TABLE booking_events (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id    uuid           NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    from_status   booking_status,                 -- NULL for the creation event
    to_status     booking_status NOT NULL,
    actor_type    actor_type     NOT NULL DEFAULT 'system',
    actor_user_id uuid           REFERENCES users(id) ON DELETE SET NULL,
    note          text,
    created_at    timestamptz    NOT NULL DEFAULT now()
);

CREATE INDEX booking_events_booking_idx ON booking_events (booking_id, created_at);

CREATE FUNCTION log_booking_status_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO booking_events (booking_id, from_status, to_status, actor_type, actor_user_id, note)
        VALUES (
            NEW.id,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END,
            NEW.status,
            COALESCE(NULLIF(current_setting('app.actor_type', true), '')::actor_type, 'system'),
            NULLIF(current_setting('app.actor_user_id', true), '')::uuid,
            CASE WHEN NEW.status = 'cancelled' THEN NEW.cancel_reason END
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER bookings_log_status
    AFTER INSERT OR UPDATE OF status ON bookings
    FOR EACH ROW EXECUTE FUNCTION log_booking_status_change();
