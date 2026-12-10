-- The contact form's row carries the message as the owner's inbox reads it: a
-- name and the JSON payload (name, email, message) beside the flat columns,
-- even on a database made before those columns existed.
ALTER TABLE shipsite_contact_messages ADD COLUMN name TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT;
