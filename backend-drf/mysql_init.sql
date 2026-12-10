-- Run in MySQL 8+ before running `python manage.py migrate` with DB_ENGINE=mysql
CREATE DATABASE IF NOT EXISTS digital_wellbeing_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
