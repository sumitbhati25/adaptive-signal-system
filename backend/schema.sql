CREATE DATABASE IF NOT EXISTS adaptive_signal_db;
USE adaptive_signal_db;

CREATE TABLE IF NOT EXISTS lane_telemetry (
    id INT AUTO_INCREMENT PRIMARY KEY,
    intersection_id VARCHAR(50) DEFAULT 'INT-01',
    direction ENUM('North', 'East', 'South', 'West') NOT NULL,
    cars INT DEFAULT 0,
    bikes INT DEFAULT 0,
    buses INT DEFAULT 0,
    trucks INT DEFAULT 0,
    emergency_detected BOOLEAN DEFAULT FALSE,
    wait_seconds INT DEFAULT 0,
    density_score FLOAT NOT NULL,
    emission_pressure FLOAT NOT NULL,
    allocated_green_sec INT NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS camera_health_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id VARCHAR(50) DEFAULT 'CAM-01',
    status ENUM('NORMAL', 'FOG', 'GLARE', 'FROZEN', 'OFFLINE') NOT NULL,
    brightness_score FLOAT,
    blur_variance FLOAT,
    fallback_triggered BOOLEAN DEFAULT FALSE,
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
