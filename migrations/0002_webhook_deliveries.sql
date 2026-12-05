-- Delivery records for the payment platform's webhooks, so a repeated delivery
-- (the platform retries) can never grant the same purchase twice.
CREATE TABLE IF NOT EXISTS shipsite_webhook_deliveries (
  id TEXT PRIMARY KEY,
  event_type TEXT,
  received_at TEXT NOT NULL
);
