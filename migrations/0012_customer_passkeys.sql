-- FIDO2 / WebAuthn Passkeys for phishing-resistant passwordless customer login
CREATE TABLE IF NOT EXISTS customer_passkeys (
  credential_id TEXT PRIMARY KEY,
  normalized_email TEXT NOT NULL,
  public_key_jwk TEXT NOT NULL,
  alg INTEGER NOT NULL DEFAULT -7,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT '[]',
  device_label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_customer_passkeys_email
  ON customer_passkeys(normalized_email);
