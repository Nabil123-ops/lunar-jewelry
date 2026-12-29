-- Preserve existing order history. All current product listings are inquiry only.
UPDATE products SET price = 0 WHERE price <> 0;
CREATE TRIGGER products_inquiry_only_insert BEFORE INSERT ON products
WHEN NEW.price <> 0 BEGIN SELECT RAISE(ABORT, 'Products are inquiry only'); END;
CREATE TRIGGER products_inquiry_only_update BEFORE UPDATE OF price ON products
WHEN NEW.price <> 0 BEGIN SELECT RAISE(ABORT, 'Products are inquiry only'); END;
