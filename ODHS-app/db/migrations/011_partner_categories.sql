-- 011: partner_categories. The categories a partner works in (many-to-many).

CREATE TABLE partner_categories (
    partner_id  uuid     NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    category_id smallint NOT NULL REFERENCES service_categories(id),
    PRIMARY KEY (partner_id, category_id)
);

CREATE INDEX partner_categories_category_idx ON partner_categories (category_id);
