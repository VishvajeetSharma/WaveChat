ALTER TABLE messages
  ADD COLUMN client_id VARCHAR(64);

CREATE UNIQUE INDEX messages_sender_client_id_unique
  ON messages (sender_id, client_id)
  WHERE client_id IS NOT NULL;
