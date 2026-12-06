-- 004: localities. Neighbourhoods inside a city (Kozhikode: Mavoor Road,
-- Nadakkavu, ...). Used for partner base locations, service areas, addresses
-- and sellers.
--
-- UNIQUE (id, city_id) lets other tables store both a locality and a city and
-- have the database check that the locality is really in that city.

CREATE TABLE localities (
    id         smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    city_id    smallint     NOT NULL REFERENCES cities(id),
    name       text         NOT NULL,
    pincode    char(6)      CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    latitude   numeric(9,6) CHECK (latitude  BETWEEN -90  AND 90),
    longitude  numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
    is_active  boolean      NOT NULL DEFAULT true,
    UNIQUE (city_id, name),
    UNIQUE (id, city_id)
);
