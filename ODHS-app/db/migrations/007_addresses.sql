-- 007: addresses. A customer's saved addresses (Home / Office / Other).
-- Bookings and orders copy the address text, so later edits here never
-- change past orders.

CREATE TABLE addresses (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    location_type location_type NOT NULL DEFAULT 'home',
    label         text,                                   -- e.g. "Mom's flat"
    line1         text          NOT NULL,                 -- house / building
    line2         text,                                   -- street
    landmark      text,
    city_id       smallint      NOT NULL REFERENCES cities(id),
    locality_id   smallint,                               -- optional: address may be outside known localities
    pincode       char(6)       CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    latitude      numeric(9,6)  CHECK (latitude  BETWEEN -90  AND 90),
    longitude     numeric(9,6)  CHECK (longitude BETWEEN -180 AND 180),
    is_default    boolean       NOT NULL DEFAULT false,
    created_at    timestamptz   NOT NULL DEFAULT now(),
    updated_at    timestamptz   NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, city_id) REFERENCES localities (id, city_id)
);

CREATE INDEX addresses_user_idx ON addresses (user_id);
-- At most one default address per user.
CREATE UNIQUE INDEX addresses_one_default_per_user ON addresses (user_id) WHERE is_default;

CREATE TRIGGER addresses_set_updated_at
    BEFORE UPDATE ON addresses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
