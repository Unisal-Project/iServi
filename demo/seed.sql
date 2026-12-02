-- Dados SÓ PARA TESTE LOCAL. Login: admin@admin.com / admin
INSERT INTO users (name, email, password_hash, role)
VALUES ('Admin Demo', 'admin@admin.com', '$2b$12$PPJ9ajBCsmIlolAJLzgPoe7DJynQunwlsYIH2Ix3I2IuwTKMar9S2', 'ADMIN')
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), active = TRUE;

UPDATE restaurant_settings
SET name = 'Bar do Zé (demo)', address = 'Rua das Flores, 10 - Centro',
    contact = '(11) 99999-0000', service_fee_rate = 10.00
WHERE id = 1;

INSERT IGNORE INTO categories (name, description) VALUES
  ('Hambúrgueres', 'Artesanais'),
  ('Acompanhamentos', 'Porções'),
  ('Bebidas', 'Geladas');

INSERT INTO products (category_id, name, description, price, stock_quantity, track_stock)
SELECT c.id, p.name, p.description, p.price, 200, TRUE
FROM (
  SELECT 'Hambúrgueres' cat, 'Hambúrguer Clássico' name, 'Pão, carne 160g, queijo' description, 32.90 price
  UNION ALL SELECT 'Hambúrgueres', 'X-Bacon Artesanal', 'Bacon crocante e cheddar', 38.50
  UNION ALL SELECT 'Hambúrgueres', 'Hambúrguer Vegetariano', 'Grão-de-bico e legumes', 34.00
  UNION ALL SELECT 'Acompanhamentos', 'Batata Frita Grande', 'Porção para dividir', 24.00
  UNION ALL SELECT 'Acompanhamentos', 'Onion Rings', 'Anéis de cebola empanados', 21.50
  UNION ALL SELECT 'Bebidas', 'Refrigerante Lata', '350 ml', 6.50
  UNION ALL SELECT 'Bebidas', 'Suco de Laranja', 'Natural, 400 ml', 9.90
  UNION ALL SELECT 'Bebidas', 'Água com Gás', '500 ml', 5.00
) p JOIN categories c ON c.name = p.cat
WHERE NOT EXISTS (SELECT 1 FROM products x WHERE x.name = p.name);

INSERT IGNORE INTO restaurant_tables (number, name, qr_token, seats) VALUES
  (1, NULL, 'demo-mesa-1', 4),
  (2, NULL, 'demo-mesa-2', 4),
  (3, 'Varanda', 'demo-mesa-3', 6),
  (4, NULL, 'demo-mesa-4', 2),
  (5, NULL, 'demo-mesa-5', 4);
