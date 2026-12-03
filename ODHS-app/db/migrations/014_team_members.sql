-- 014: team_members. An agency's field staff, who can be assigned to jobs.

CREATE TABLE team_members (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id  uuid        NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    name        text        NOT NULL CHECK (length(trim(name)) > 0),
    phone       phone_in    NOT NULL,
    skill_id    smallint    NOT NULL REFERENCES service_categories(id),
    is_active   boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (partner_id, phone),
    UNIQUE (id, partner_id)          -- lets bookings check the member belongs to the partner
);

CREATE TRIGGER team_members_set_updated_at
    BEFORE UPDATE ON team_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();
