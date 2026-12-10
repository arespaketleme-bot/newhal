-- Google Play ve Telegram Yıldızı ile satın alınan Para Puan kayıtlarına izin ver.
ALTER TABLE newhal_points_ledger DROP CONSTRAINT IF EXISTS newhal_points_ledger_reason_check;
ALTER TABLE newhal_points_ledger ADD CONSTRAINT newhal_points_ledger_reason_check
  CHECK (reason IN ('daily_login', 'referral', 'admin_credit', 'play_purchase', 'telegram_stars'));
