-- 034: users.gender. Optional; chosen during onboarding and editable on the
-- profile page. 'prefer_not_to_say' is an answer, NULL means "not asked yet".

CREATE TYPE gender AS ENUM ('male', 'female', 'other', 'prefer_not_to_say');

ALTER TABLE users ADD COLUMN gender gender;
