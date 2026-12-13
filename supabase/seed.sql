-- seed.sql
-- 1. Seed 4 printers with time-tier metadata
INSERT INTO public.printers (id, name, tier_label, min_minutes, max_minutes, status)
VALUES
  (1, 'เครื่องพิมพ์ 1 (งานด่วน ≤ 2 ชม.)', '≤ 2 ชั่วโมง', 1, 120, 'available'),
  (2, 'เครื่องพิมพ์ 2 (งานด่วน ≤ 2 ชม.)', '≤ 2 ชั่วโมง', 1, 120, 'available'),
  (3, 'เครื่องพิมพ์ 3 (งานกลาง 2–5 ชม.)', '2–5 ชั่วโมง', 121, 300, 'available'),
  (4, 'เครื่องพิมพ์ 4 (งานยาว > 5 ชม.)', '> 5 ชั่วโมง', 301, NULL, 'available')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  tier_label = EXCLUDED.tier_label,
  min_minutes = EXCLUDED.min_minutes,
  max_minutes = EXCLUDED.max_minutes;

-- 2. Seed initial active academic term (adjust dates as needed)
INSERT INTO public.academic_terms (name, start_date, end_date, is_active)
VALUES ('ภาคเรียนที่ 2/2569', '2026-11-01', '2027-03-31', true)
ON CONFLICT (name) DO NOTHING;

-- 3. Seed Admin emails (<ADMIN_EMAILS> — replace with real @psuwit.ac.th admin addresses)
INSERT INTO public.users_role (email, full_name, role)
VALUES
  ('admin1@psuwit.ac.th', 'ผู้ดูแลระบบ 1', 'admin'),
  ('admin2@psuwit.ac.th', 'ผู้ดูแลระบบ 2', 'admin')
ON CONFLICT (email) DO UPDATE SET role = 'admin';
