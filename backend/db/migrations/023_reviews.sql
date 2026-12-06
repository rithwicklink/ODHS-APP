-- 023: reviews. A customer's rating of a completed booking (one per booking).
-- customer_id, partner_id and service_id are copied from the booking by a
-- trigger, so they always match it. Another trigger keeps rating_avg and
-- the review count current on services and partners.

CREATE TABLE reviews (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id  uuid        NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    customer_id uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    partner_id  uuid        NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    service_id  uuid        NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    rating      smallint    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     text,
    is_hidden   boolean     NOT NULL DEFAULT false,   -- moderated by ops
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reviews_partner_idx ON reviews (partner_id, created_at DESC);
CREATE INDEX reviews_service_idx ON reviews (service_id, created_at DESC);

CREATE TRIGGER reviews_set_updated_at
    BEFORE UPDATE ON reviews FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Fill parties from the booking; only completed bookings can be reviewed.
CREATE FUNCTION reviews_fill_from_booking() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    b bookings%ROWTYPE;
BEGIN
    SELECT * INTO b FROM bookings WHERE id = NEW.booking_id;
    IF NOT FOUND OR b.status <> 'completed' THEN
        RAISE EXCEPTION 'booking % is not completed and cannot be reviewed', NEW.booking_id
            USING ERRCODE = 'check_violation';
    END IF;
    NEW.customer_id := b.customer_id;
    NEW.partner_id  := b.partner_id;
    NEW.service_id  := b.service_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER reviews_fill
    BEFORE INSERT OR UPDATE OF booking_id ON reviews
    FOR EACH ROW EXECUTE FUNCTION reviews_fill_from_booking();

-- Recompute rating aggregates (hidden reviews do not count).
CREATE FUNCTION refresh_rating_aggregates(p_partner uuid, p_service uuid) RETURNS void
LANGUAGE sql AS $$
    UPDATE services s
       SET rating_avg   = COALESCE(r.avg, 0),
           review_count = r.cnt
      FROM (SELECT round(avg(rating), 2) AS avg, count(*) AS cnt
              FROM reviews WHERE service_id = p_service AND NOT is_hidden) r
     WHERE s.id = p_service;

    UPDATE partners p
       SET rating_avg   = COALESCE(r.avg, 0),
           rating_count = r.cnt
      FROM (SELECT round(avg(rating), 2) AS avg, count(*) AS cnt
              FROM reviews WHERE partner_id = p_partner AND NOT is_hidden) r
     WHERE p.id = p_partner;
$$;

CREATE FUNCTION reviews_after_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM refresh_rating_aggregates(OLD.partner_id, OLD.service_id);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        PERFORM refresh_rating_aggregates(NEW.partner_id, NEW.service_id);
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER reviews_refresh_ratings
    AFTER INSERT OR UPDATE OR DELETE ON reviews
    FOR EACH ROW EXECUTE FUNCTION reviews_after_change();
