CREATE TABLE IF NOT EXISTS photo_chunks (
  image_key TEXT NOT NULL,
  part INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY(image_key, part)
) WITHOUT ROWID;
