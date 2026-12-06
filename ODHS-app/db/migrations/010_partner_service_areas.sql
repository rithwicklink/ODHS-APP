-- 010: partner_service_areas. Localities a partner accepts jobs in.

CREATE TABLE partner_service_areas (
    partner_id  uuid     NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    locality_id smallint NOT NULL REFERENCES localities(id),
    PRIMARY KEY (partner_id, locality_id)
);

-- Dispatch: "who serves Nadakkavu?"
CREATE INDEX partner_service_areas_locality_idx ON partner_service_areas (locality_id);
