-- 022: product_categories. Cleaning, Electrical, Repair & Tools.

CREATE TABLE product_categories (
    id         smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       text     NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]*$'),
    name       text     NOT NULL UNIQUE,
    sort_order smallint NOT NULL DEFAULT 0,
    is_active  boolean  NOT NULL DEFAULT true
);
