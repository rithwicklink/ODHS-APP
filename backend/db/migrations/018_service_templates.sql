-- 018: service_templates. Starter services offered during partner
-- registration and when adding a service (SERVICE_TEMPLATES in seed.ts).

CREATE TABLE service_templates (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id      smallint    NOT NULL REFERENCES service_categories(id),
    name             text        NOT NULL,
    suggested_price  money_inr   NOT NULL,
    duration_minutes smallint    NOT NULL CHECK (duration_minutes > 0),
    tag              text,
    description      text        NOT NULL DEFAULT '',
    inclusions       text[]      NOT NULL DEFAULT '{}',
    sort_order       smallint    NOT NULL DEFAULT 0,
    is_active        boolean     NOT NULL DEFAULT true,
    UNIQUE (category_id, name)
);
