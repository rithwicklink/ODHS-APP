-- 005: localities. Kozhikode areas (Mavoor Road, Nadakkavu, ...).
-- Used for partner base locations, service areas, addresses and sellers.

CREATE TABLE localities (
    id         smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text         NOT NULL,
    city       text         NOT NULL DEFAULT 'Kozhikode',
    pincode    char(6)      CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    latitude   numeric(9,6) CHECK (latitude  BETWEEN -90  AND 90),
    longitude  numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
    is_active  boolean      NOT NULL DEFAULT true,
    UNIQUE (city, name)
);
