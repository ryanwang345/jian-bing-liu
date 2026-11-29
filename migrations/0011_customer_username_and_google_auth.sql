-- Upgrade customer wallet accounts to support traditional username+password login and Google OAuth login

ALTER TABLE customer_wallet_accounts ADD COLUMN username TEXT;
ALTER TABLE customer_wallet_accounts ADD COLUMN normalized_username TEXT;
ALTER TABLE customer_wallet_accounts ADD COLUMN password_hash TEXT;
ALTER TABLE customer_wallet_accounts ADD COLUMN google_sub TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_wallet_username
  ON customer_wallet_accounts(normalized_username)
  WHERE normalized_username IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_wallet_google_sub
  ON customer_wallet_accounts(google_sub)
  WHERE google_sub IS NOT NULL;
