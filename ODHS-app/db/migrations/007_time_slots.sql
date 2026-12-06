-- 007: time_slots. Bookable visit windows, e.g. '09:00 AM - 11:00 AM' and
-- the 'Express (Within 60 mins)' slot, which has no fixed times.

CREATE TABLE time_slots (
    id          smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    label       text     NOT NULL UNIQUE,
    is_express  boolean  NOT NULL DEFAULT false,
    starts_at   time,
    ends_at     time,
    sort_order  smallint NOT NULL DEFAULT 0,
    is_active   boolean  NOT NULL DEFAULT true,
    CHECK (
        (is_express AND starts_at IS NULL AND ends_at IS NULL)
        OR (NOT is_express AND starts_at IS NOT NULL AND ends_at > starts_at)
    )
);

-- Only one express slot.
CREATE UNIQUE INDEX time_slots_single_express ON time_slots (is_express) WHERE is_express;
