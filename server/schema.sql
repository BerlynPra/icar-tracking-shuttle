PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS campuses (
 campus_id TEXT PRIMARY KEY, campus_code TEXT NOT NULL UNIQUE, campus_name TEXT NOT NULL,
 timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta', is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
 user_id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_hash TEXT, is_platform_admin INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campus_memberships (
 campus_id TEXT NOT NULL REFERENCES campuses(campus_id), user_id TEXT NOT NULL REFERENCES users(user_id),
 role TEXT NOT NULL CHECK(role IN('campus_admin','operator','analyst')), is_active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, PRIMARY KEY(campus_id,user_id)
);
CREATE TABLE IF NOT EXISTS routes (
 route_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL REFERENCES campuses(campus_id), route_code TEXT NOT NULL,
 route_name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL,
 UNIQUE(campus_id,route_code), UNIQUE(route_id,campus_id)
);
CREATE TABLE IF NOT EXISTS vehicles (
 vehicle_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL REFERENCES campuses(campus_id), vehicle_code TEXT NOT NULL,
 vehicle_name TEXT NOT NULL, capacity_passengers INTEGER NOT NULL CHECK(capacity_passengers BETWEEN 1 AND 100),
 operational_condition TEXT NOT NULL CHECK(operational_condition IN('available','maintenance','retired')),
 default_route_id TEXT, created_at TEXT NOT NULL, UNIQUE(campus_id,vehicle_code), UNIQUE(vehicle_id,campus_id),
 FOREIGN KEY(default_route_id,campus_id) REFERENCES routes(route_id,campus_id)
);
CREATE TABLE IF NOT EXISTS route_versions (
 route_version_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, route_id TEXT NOT NULL,
 version_number INTEGER NOT NULL CHECK(version_number>0), status TEXT NOT NULL CHECK(status IN('draft','published','archived')),
 is_loop INTEGER NOT NULL DEFAULT 1, path_geojson TEXT, published_at TEXT, created_at TEXT NOT NULL,
 UNIQUE(route_id,version_number), UNIQUE(route_version_id,campus_id),
 FOREIGN KEY(route_id,campus_id) REFERENCES routes(route_id,campus_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_published_version ON route_versions(route_id) WHERE status='published';
CREATE TABLE IF NOT EXISTS stops (
 stop_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL REFERENCES campuses(campus_id), stop_code TEXT NOT NULL,
 stop_name TEXT NOT NULL, latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180), is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL,
 UNIQUE(campus_id,stop_code), UNIQUE(stop_id,campus_id)
);
CREATE TABLE IF NOT EXISTS route_stops (
 route_stop_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, route_version_id TEXT NOT NULL, stop_id TEXT NOT NULL,
 stop_sequence INTEGER NOT NULL CHECK(stop_sequence>0), stop_name_snapshot TEXT NOT NULL,
 latitude_snapshot REAL NOT NULL CHECK(latitude_snapshot BETWEEN -90 AND 90), longitude_snapshot REAL NOT NULL CHECK(longitude_snapshot BETWEEN -180 AND 180),
 distance_from_start_m REAL, expected_seconds_from_previous INTEGER CHECK(expected_seconds_from_previous>=0),
 UNIQUE(route_version_id,stop_sequence), UNIQUE(route_stop_id,campus_id,route_version_id),
 FOREIGN KEY(route_version_id,campus_id) REFERENCES route_versions(route_version_id,campus_id),
 FOREIGN KEY(stop_id,campus_id) REFERENCES stops(stop_id,campus_id)
);
CREATE TABLE IF NOT EXISTS devices (
 device_id TEXT PRIMARY KEY, device_uid TEXT NOT NULL UNIQUE, device_kind TEXT NOT NULL CHECK(device_kind IN('gps','occupancy')),
 source_mode TEXT NOT NULL CHECK(source_mode IN('live','simulation')), credential_digest TEXT, firmware_version TEXT,
 last_seen_at TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, UNIQUE(device_id,device_kind)
);
CREATE TABLE IF NOT EXISTS device_installations (
 installation_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, device_id TEXT NOT NULL,
 device_kind TEXT NOT NULL CHECK(device_kind IN('gps','occupancy')), installed_at TEXT NOT NULL, removed_at TEXT,
 CHECK(removed_at IS NULL OR removed_at>=installed_at), UNIQUE(installation_id,campus_id,vehicle_id),
 FOREIGN KEY(vehicle_id,campus_id) REFERENCES vehicles(vehicle_id,campus_id),
 FOREIGN KEY(device_id,device_kind) REFERENCES devices(device_id,device_kind)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_device ON device_installations(device_id) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS one_kind_per_vehicle ON device_installations(vehicle_id,device_kind) WHERE removed_at IS NULL;
CREATE TRIGGER IF NOT EXISTS installation_overlap BEFORE INSERT ON device_installations BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM device_installations i WHERE (i.device_id=NEW.device_id OR (i.vehicle_id=NEW.vehicle_id AND i.device_kind=NEW.device_kind))
 AND NEW.installed_at<COALESCE(i.removed_at,'9999') AND COALESCE(NEW.removed_at,'9999')>i.installed_at)
 THEN RAISE(ABORT,'Periode pemasangan bertumpang tindih') END;
END;
CREATE TABLE IF NOT EXISTS trips (
 trip_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, route_version_id TEXT NOT NULL,
 capacity_snapshot INTEGER NOT NULL CHECK(capacity_snapshot BETWEEN 1 AND 100), data_mode TEXT NOT NULL CHECK(data_mode IN('live','simulation')),
 status TEXT NOT NULL CHECK(status IN('planned','in_progress','completed','cancelled')),
 start_trigger TEXT NOT NULL CHECK(start_trigger IN('manual','automatic','simulator')), created_by_user_id TEXT,
 planned_start_at TEXT, started_at TEXT, ended_at TEXT, created_at TEXT NOT NULL,
 CHECK(ended_at IS NULL OR (started_at IS NOT NULL AND ended_at>=started_at)),
 CHECK(status!='in_progress' OR (started_at IS NOT NULL AND ended_at IS NULL)),
 UNIQUE(trip_id,campus_id,vehicle_id), UNIQUE(trip_id,campus_id,route_version_id), UNIQUE(trip_id,campus_id),
 FOREIGN KEY(vehicle_id,campus_id) REFERENCES vehicles(vehicle_id,campus_id),
 FOREIGN KEY(route_version_id,campus_id) REFERENCES route_versions(route_version_id,campus_id),
 FOREIGN KEY(campus_id,created_by_user_id) REFERENCES campus_memberships(campus_id,user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_running_trip ON trips(vehicle_id) WHERE status='in_progress';
CREATE TRIGGER IF NOT EXISTS trip_overlap BEFORE INSERT ON trips WHEN NEW.started_at IS NOT NULL AND NEW.status IN('in_progress','completed') BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM trips t WHERE t.vehicle_id=NEW.vehicle_id AND t.status IN('in_progress','completed')
 AND NEW.started_at<COALESCE(t.ended_at,'9999') AND COALESCE(NEW.ended_at,'9999')>t.started_at)
 THEN RAISE(ABORT,'Periode perjalanan bertumpang tindih') END;
END;
CREATE TABLE IF NOT EXISTS trip_stops (
 trip_stop_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, trip_id TEXT NOT NULL, route_version_id TEXT NOT NULL, route_stop_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN('pending','arrived','departed','skipped')), arrived_at TEXT, departed_at TEXT,
 event_source TEXT CHECK(event_source IN('geofence','manual','simulator')),
 CHECK(departed_at IS NULL OR (arrived_at IS NOT NULL AND departed_at>=arrived_at)),
 UNIQUE(trip_id,route_stop_id), UNIQUE(trip_stop_id,campus_id,trip_id),
 FOREIGN KEY(trip_id,campus_id,route_version_id) REFERENCES trips(trip_id,campus_id,route_version_id),
 FOREIGN KEY(route_stop_id,campus_id,route_version_id) REFERENCES route_stops(route_stop_id,campus_id,route_version_id)
);
CREATE TABLE IF NOT EXISTS gps_readings (
 gps_reading_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, installation_id TEXT NOT NULL, trip_id TEXT,
 recorded_at TEXT NOT NULL, received_at TEXT NOT NULL, latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180), speed_mps REAL CHECK(speed_mps>=0), heading_deg REAL CHECK(heading_deg>=0 AND heading_deg<360), accuracy_m REAL CHECK(accuracy_m>=0),
 quality_status TEXT NOT NULL CHECK(quality_status IN('valid','suspect','unreviewed')), UNIQUE(gps_reading_id,campus_id,trip_id),
 FOREIGN KEY(installation_id,campus_id,vehicle_id) REFERENCES device_installations(installation_id,campus_id,vehicle_id),
 FOREIGN KEY(trip_id,campus_id,vehicle_id) REFERENCES trips(trip_id,campus_id,vehicle_id)
);
CREATE TABLE IF NOT EXISTS occupancy_readings (
 occupancy_reading_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, installation_id TEXT NOT NULL, trip_id TEXT,
 recorded_at TEXT NOT NULL, received_at TEXT NOT NULL, raw_count INTEGER NOT NULL CHECK(raw_count>=0),
 passenger_count INTEGER CHECK(passenger_count>=0), quality_status TEXT NOT NULL CHECK(quality_status IN('valid','suspect','unreviewed')),
 model_version TEXT, manual_reference_count INTEGER CHECK(manual_reference_count>=0), checked_by_user_id TEXT, checked_at TEXT,
 CHECK(quality_status!='valid' OR passenger_count IS NOT NULL),
 FOREIGN KEY(installation_id,campus_id,vehicle_id) REFERENCES device_installations(installation_id,campus_id,vehicle_id),
 FOREIGN KEY(trip_id,campus_id,vehicle_id) REFERENCES trips(trip_id,campus_id,vehicle_id),
 FOREIGN KEY(campus_id,checked_by_user_id) REFERENCES campus_memberships(campus_id,user_id)
);
CREATE TABLE IF NOT EXISTS eta_predictions (
 eta_prediction_id TEXT PRIMARY KEY, campus_id TEXT NOT NULL, trip_id TEXT NOT NULL, trip_stop_id TEXT NOT NULL, gps_reading_id TEXT,
 generated_at TEXT NOT NULL, predicted_arrival_at TEXT NOT NULL, expires_at TEXT NOT NULL, algorithm_version TEXT NOT NULL,
 FOREIGN KEY(trip_stop_id,campus_id,trip_id) REFERENCES trip_stops(trip_stop_id,campus_id,trip_id),
 FOREIGN KEY(gps_reading_id,campus_id,trip_id) REFERENCES gps_readings(gps_reading_id,campus_id,trip_id)
);
CREATE INDEX IF NOT EXISTS gps_vehicle_time ON gps_readings(campus_id,vehicle_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS occupancy_vehicle_time ON occupancy_readings(campus_id,vehicle_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS eta_target_time ON eta_predictions(trip_stop_id,generated_at DESC);
CREATE INDEX IF NOT EXISTS trip_campus_time ON trips(campus_id,started_at DESC);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(user_id),expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sim_vehicle_state (
 vehicle_id TEXT PRIMARY KEY REFERENCES vehicles(vehicle_id), progress REAL NOT NULL DEFAULT 0,
 offline INTEGER NOT NULL DEFAULT 0, forced_count INTEGER, last_gps_at TEXT,last_occupancy_at TEXT
);
