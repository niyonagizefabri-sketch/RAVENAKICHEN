CREATE DATABASE IF NOT EXISTS ravenakichen_db;
USE ravenakichen_db;

-- 1. Staff / Users Table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  role ENUM('Admin', 'Manager', 'Storekeeper') NOT NULL DEFAULT 'Storekeeper',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Inventory Items Table
CREATE TABLE IF NOT EXISTS inventory_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_name VARCHAR(120) NOT NULL UNIQUE,
  quantity INT NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  low_stock_threshold INT NOT NULL DEFAULT 5,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. Stock Movements Table (Stock In / Stock Out)
CREATE TABLE IF NOT EXISTS stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  movement_type ENUM('IN', 'OUT') NOT NULL,
  quantity INT NOT NULL,
  unit_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  performed_by_role ENUM('Admin', 'Manager', 'Storekeeper') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_movement_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE
);

-- 4. Sales & Profit/Loss Table (POS & Receipts)
CREATE TABLE IF NOT EXISTS sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  item_id INT NOT NULL,
  qty_sold INT NOT NULL,
  unit_price DECIMAL(12, 2) NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL,
  cost_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  profit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  sold_by_role ENUM('Admin', 'Manager', 'Storekeeper') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sale_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT
);

-- Sample initial roles
INSERT INTO users (full_name, role) VALUES
  ('System Administrator', 'Admin'),
  ('Kitchen Manager', 'Manager'),
  ('Store Attendant', 'Storekeeper');