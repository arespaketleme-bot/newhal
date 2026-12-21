-- Haftalık giriş kartı: her girişte puan yerine, 7 gün üst üste giren üye 7. günde 1.000 Para Puan alır.
-- Bir gün atlanırsa kart 1. günden başlar; 7. günden sonraki gün yeni kart açılır.
CREATE TABLE IF NOT EXISTS newhal_login_streaks (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_day DATE,
  gun SMALLINT NOT NULL DEFAULT 0 CHECK (gun BETWEEN 0 AND 7),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE newhal_login_streaks ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION newhal_haftalik_giris(p_user_id BIGINT, p_day DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE s newhal_login_streaks%ROWTYPE; yeni_gun SMALLINT; odul INTEGER := 0; kacti BOOLEAN;
BEGIN
  INSERT INTO newhal_login_streaks (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO s FROM newhal_login_streaks WHERE user_id = p_user_id FOR UPDATE;
  IF s.last_day IS NOT NULL AND s.last_day >= p_day THEN
    RETURN jsonb_build_object('gun', s.gun, 'yeni', false, 'odul', 0, 'sifirlandi', false);
  END IF;
  kacti := s.last_day IS NOT NULL AND s.last_day < p_day - 1 AND s.gun < 7;
  yeni_gun := CASE WHEN s.last_day = p_day - 1 AND s.gun < 7 THEN s.gun + 1 ELSE 1 END;
  UPDATE newhal_login_streaks SET last_day = p_day, gun = yeni_gun, updated_at = NOW() WHERE user_id = p_user_id;
  IF yeni_gun = 7 THEN
    INSERT INTO newhal_points_ledger (user_id, amount, reason, idempotency_key, created_by)
    VALUES (p_user_id, 1000, 'daily_login', 'haftalik:' || p_user_id::TEXT || ':' || p_day::TEXT, 'economy:weekly_login')
    ON CONFLICT (idempotency_key) DO NOTHING;
    IF FOUND THEN odul := 1000; END IF;
  END IF;
  RETURN jsonb_build_object('gun', yeni_gun, 'yeni', true, 'odul', odul, 'sifirlandi', kacti);
END;
$$;
REVOKE ALL ON FUNCTION newhal_haftalik_giris(BIGINT, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION newhal_haftalik_giris(BIGINT, DATE) TO service_role;
