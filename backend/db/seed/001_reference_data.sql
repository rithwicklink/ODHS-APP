-- Reference data the apps need on day one (taken from the current mocks).

INSERT INTO service_categories (code, name, requires_license, sort_order) VALUES
    ('cleaning',   'Cleaning',   false, 1),
    ('plumbing',   'Plumbing',   false, 2),
    ('electrical', 'Electrical', true,  3),
    ('ac_repair',  'AC Repair',  false, 4);

INSERT INTO product_categories (code, name, sort_order) VALUES
    ('cleaning',       'Cleaning',       1),
    ('electrical',     'Electrical',     2),
    ('repair_tools',   'Repair & Tools', 3);

-- Launch city. To add a city later: insert it with is_live = false, add its
-- localities, onboard partners, then set is_live = true and launched_at = now().
INSERT INTO cities (slug, name, state, latitude, longitude, is_live, launched_at) VALUES
    ('kozhikode', 'Kozhikode', 'Kerala', 11.258753, 75.780411, true, now());

INSERT INTO localities (city_id, name)
SELECT c.id, l.name
  FROM cities c,
       unnest(ARRAY['Mavoor Road', 'Nadakkavu', 'Thondayad Bypass', 'Eranhipaalam',
                    'Kallai Road', 'Meenchanda', 'West Hill', 'Kovoor',
                    'Palayam', 'SM Street']) AS l(name)
 WHERE c.slug = 'kozhikode';

INSERT INTO time_slots (label, is_express, starts_at, ends_at, sort_order) VALUES
    ('Express (Within 60 mins)', true,  NULL,    NULL,    0),
    ('09:00 AM - 11:00 AM',      false, '09:00', '11:00', 1),
    ('11:00 AM - 01:00 PM',      false, '11:00', '13:00', 2),
    ('02:00 PM - 04:00 PM',      false, '14:00', '16:00', 3),
    ('04:00 PM - 06:00 PM',      false, '16:00', '18:00', 4),
    ('06:00 PM - 08:00 PM',      false, '18:00', '20:00', 5);
