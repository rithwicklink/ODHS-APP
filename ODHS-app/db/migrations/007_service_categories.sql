-- 007: service_categories. Cleaning, Plumbing, Electrical, AC Repair.
-- A table, not an enum, so new categories need no migration.
-- requires_license drives the KSEB licence KYC rule for Electrical.

CREATE TABLE service_categories (
    id               smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code             text     NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]*$'),
    name             text     NOT NULL UNIQUE,
    requires_license boolean  NOT NULL DEFAULT false,
    sort_order       smallint NOT NULL DEFAULT 0,
    is_active        boolean  NOT NULL DEFAULT true
);
