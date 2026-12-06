-- 003: cities. Every city Need operates in, or plans to.
-- Kozhikode is the launch city. Adding a city is a new row, not a migration.
--
-- is_live controls what customers see: the catalogue only lists services in
-- live cities. Partners can register in a city before it goes live, so there
-- is supply on launch day.

CREATE TABLE cities (
    id                      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug                    text         NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name                    text         NOT NULL,
    state                   text         NOT NULL,
    country_code            char(2)      NOT NULL DEFAULT 'IN' CHECK (country_code ~ '^[A-Z]{2}$'),
    timezone                text         NOT NULL DEFAULT 'Asia/Kolkata',
    latitude                numeric(9,6) CHECK (latitude  BETWEEN -90  AND 90),
    longitude               numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
    -- Commission new partners in this city start with (copied to partners.commission_rate).
    default_commission_rate numeric(5,4) NOT NULL DEFAULT 0.15 CHECK (default_commission_rate BETWEEN 0 AND 1),
    is_live                 boolean      NOT NULL DEFAULT false,
    launched_at             timestamptz,
    created_at              timestamptz  NOT NULL DEFAULT now(),
    updated_at              timestamptz  NOT NULL DEFAULT now(),
    UNIQUE (country_code, state, name),
    CHECK (NOT is_live OR launched_at IS NOT NULL)
);

CREATE TRIGGER cities_set_updated_at
    BEFORE UPDATE ON cities FOR EACH ROW EXECUTE FUNCTION set_updated_at();
