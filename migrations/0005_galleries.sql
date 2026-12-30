CREATE TABLE IF NOT EXISTS product_galleries (
  slug TEXT PRIMARY KEY REFERENCES products(slug) ON DELETE CASCADE,
  urls TEXT NOT NULL CHECK(json_valid(urls) AND json_type(urls)='array' AND json_array_length(urls) BETWEEN 0 AND 10)
);
