-- Demo data, part 3 (DEVELOPMENT ONLY): for trying the partner app.
--   python db/migrate.py up --demo
--
-- 1. Team members for two agencies, so jobs can be assigned when accepting.
-- 2. A partner still under review (phone 70000 00009), to see the
--    "account under review" screen. It gets no jobs.

-- 1. team members ------------------------------------------------------------------

INSERT INTO team_members (partner_id, name, phone, skill_id)
SELECT p.id, x.name, x.phone, sc.id
  FROM (VALUES
    ('Malabar Deep Cleaners',    'Suresh P.',   '7200000001', 'cleaning'),
    ('Malabar Deep Cleaners',    'Ameena K.',   '7200000002', 'cleaning'),
    ('Malabar Deep Cleaners',    'Vineeth R.',  '7200000003', 'cleaning'),
    ('Calicut CoolTech AC Care', 'Nikhil T.',   '7200000004', 'ac_repair'),
    ('Calicut CoolTech AC Care', 'Rahul Dev',   '7200000005', 'ac_repair')
  ) AS x (business_name, name, phone, category)
  JOIN partners p           ON p.business_name = x.business_name
  JOIN service_categories sc ON sc.code = x.category
ON CONFLICT (partner_id, phone) DO NOTHING;

-- 2. partner under review ------------------------------------------------------------

INSERT INTO users (phone, phone_verified_at, full_name)
VALUES ('7000000009', now(), 'Pending Tester')
ON CONFLICT DO NOTHING;

INSERT INTO partners (owner_user_id, provider_type, business_name, owner_name, phone, city_id, base_locality_id,
                      experience_years)
SELECT u.id, 'individual', 'Fresh Start Electricals', 'Pending Tester', u.phone, c.id, l.id, 3
  FROM users u
  JOIN cities c     ON c.slug = 'kozhikode'
  JOIN localities l ON l.city_id = c.id AND l.name = 'Palayam'
 WHERE u.phone = '7000000009'
ON CONFLICT (owner_user_id) DO NOTHING;

INSERT INTO partner_categories (partner_id, category_id)
SELECT p.id, sc.id
  FROM partners p, service_categories sc
 WHERE p.business_name = 'Fresh Start Electricals' AND sc.code = 'electrical'
ON CONFLICT DO NOTHING;
