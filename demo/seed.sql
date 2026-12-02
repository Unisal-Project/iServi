-- Dados SÓ PARA TESTE LOCAL. Login: admin@admin.com / 1234
INSERT INTO users (name, email, password_hash, role)
VALUES ('Admin Teste', 'admin@admin.com', '$2b$12$aeHW2d6zOCMcgwuS4iWB0uNWW3yfirMNimsnrRD8m06YDYulw/7Jy', 'ADMIN')
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), active = TRUE;

UPDATE restaurant_settings
SET name = 'Bar do Zé (teste)', address = 'Rua das Flores, 10 - Centro',
    contact = '(11) 99999-0000', opening_hours = 'Ter a Dom, 11h às 23h',
    service_fee_rate = 10.00
WHERE id = 1;

INSERT IGNORE INTO categories (name, description) VALUES
  ('Hambúrgueres', 'Artesanais, pão brioche'),
  ('Porções', 'Para dividir'),
  ('Pratos', 'Executivos do dia'),
  ('Bebidas', 'Geladas'),
  ('Sobremesas', 'Feitas na casa');

INSERT INTO products (category_id, name, description, price, stock_quantity, track_stock, featured)
SELECT c.id, p.name, p.description, p.price, p.stock, p.stock > 0, p.featured
FROM (
  SELECT 'Hambúrgueres' cat, 'Hambúrguer Clássico' name, 'Carne 160g, queijo, salada' description, 32.90 price, 600 stock, TRUE featured
  UNION ALL SELECT 'Hambúrgueres', 'X-Bacon Artesanal', 'Bacon crocante e cheddar', 38.50, 600, TRUE
  UNION ALL SELECT 'Hambúrgueres', 'Hambúrguer Vegetariano', 'Grão-de-bico e legumes', 34.00, 400, FALSE
  UNION ALL SELECT 'Hambúrgueres', 'Smash Duplo', 'Duas carnes de 90g', 36.90, 400, FALSE
  UNION ALL SELECT 'Porções', 'Batata Frita Grande', 'Com cheddar e bacon', 29.00, 500, TRUE
  UNION ALL SELECT 'Porções', 'Onion Rings', 'Anéis de cebola empanados', 21.50, 400, FALSE
  UNION ALL SELECT 'Porções', 'Isca de Frango', '500g com molho', 39.90, 300, FALSE
  UNION ALL SELECT 'Pratos', 'Parmegiana com Arroz', 'Filé à parmegiana, arroz e fritas', 49.90, 300, FALSE
  UNION ALL SELECT 'Pratos', 'Salada Caesar', 'Frango grelhado e croutons', 31.00, 300, FALSE
  UNION ALL SELECT 'Bebidas', 'Refrigerante Lata', '350 ml', 6.50, 0, FALSE
  UNION ALL SELECT 'Bebidas', 'Suco de Laranja', 'Natural, 400 ml', 9.90, 0, FALSE
  UNION ALL SELECT 'Bebidas', 'Água com Gás', '500 ml', 5.00, 0, FALSE
  UNION ALL SELECT 'Bebidas', 'Chopp Pilsen', '300 ml', 12.00, 0, TRUE
  UNION ALL SELECT 'Bebidas', 'Caipirinha', 'Limão, cachaça', 18.00, 0, FALSE
  UNION ALL SELECT 'Sobremesas', 'Petit Gâteau', 'Com sorvete de creme', 24.90, 200, TRUE
  UNION ALL SELECT 'Sobremesas', 'Pudim', 'Fatia', 14.00, 200, FALSE
) p JOIN categories c ON c.name = p.cat
WHERE NOT EXISTS (SELECT 1 FROM products x WHERE x.name = p.name);

INSERT IGNORE INTO restaurant_tables (number, name, qr_token, seats) VALUES
  (1, NULL, 'teste-mesa-1', 4), (2, NULL, 'teste-mesa-2', 4),
  (3, 'Varanda', 'teste-mesa-3', 6), (4, NULL, 'teste-mesa-4', 2),
  (5, NULL, 'teste-mesa-5', 4), (6, 'Janela', 'teste-mesa-6', 4),
  (7, NULL, 'teste-mesa-7', 8), (8, NULL, 'teste-mesa-8', 2),
  (9, 'Salão', 'teste-mesa-9', 6), (10, 'Balcão', 'teste-mesa-10', 2);
