const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const os = require('os');

const app = express();
const PORT = 5000;

app.use(express.json());
app.use(express.static(__dirname));

const dbDir = process.env.REFLOOW_DB_DIR || __dirname;
const dbPath = path.join(dbDir, 'sensor_data.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) return console.error('DB Error:', err.message);

    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            sensor_id TEXT DEFAULT 'default',
            pm1_0 REAL, pm2_5 REAL, pm10 REAL,
            temperature REAL, humidity REAL, pressure REAL,
            aqi_score INTEGER
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS sensors (
            sensor_id TEXT PRIMARY KEY,
            custom_name TEXT,
            ip_address TEXT,
            first_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
            last_seen DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        db.all(`PRAGMA table_info(readings)`, [], (pragmaErr, cols) => {
            if (pragmaErr) return;
            const hasSensorId = cols.some(c => c.name === 'sensor_id');
            if (!hasSensorId) {
                db.run(`ALTER TABLE readings ADD COLUMN sensor_id TEXT DEFAULT 'default'`, () => {
                    seedLegacySensor();
                });
            } else {
                seedLegacySensor();
            }
        });
    });
});

function seedLegacySensor() {
    db.run(`UPDATE readings SET sensor_id = 'default' WHERE sensor_id IS NULL OR sensor_id = ''`, () => {
        db.get(
            `SELECT COUNT(*) as cnt, MIN(timestamp) as first_ts, MAX(timestamp) as last_ts FROM readings WHERE sensor_id = 'default'`,
            [],
            (err, row) => {
                if (!err && row && row.cnt > 0) {
                    db.run(
                        `INSERT OR IGNORE INTO sensors (sensor_id, custom_name, first_seen, last_seen) VALUES ('default', 'Primary Sensor', ?, ?)`,
                        [row.first_ts, row.last_ts]
                    );
                }
            }
        );
    });
}

function getLocalEndpoints() {
    const interfaces = os.networkInterfaces();
    const urls = [];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                urls.push(`http://${iface.address}:${PORT}/api/data`);
            }
        }
    }
    return urls.length ? urls : [`http://localhost:${PORT}/api/data`];
}

function extractSensorIdentity(req) {
    const rawIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString();
    const cleanIp = rawIp.split(',')[0].trim().replace(/^::ffff:/, '') || 'unknown';

    const fromHeader = req.headers['x-sensor'] || req.headers['x-mac-id'];
    const fromBody = req.body.esp8266id || req.body.sensor_id || req.body.chip_id;
    const rawId = (fromHeader || fromBody || `sensor-${cleanIp}`).toString().trim();

    return { sensorId: rawId || 'default', ipAddress: cleanIp };
}

function calculateAQI(pm25) {
    if (isNaN(pm25) || pm25 < 0) return 0;

    // Truncate to 1 decimal place per US EPA / AQICN specification
    const c = Math.floor(pm25 * 10) / 10;

    if (c <= 12.0)  return Math.round(((50 - 0)   / (12.0 - 0.0))   * (c - 0.0)   + 0);
    if (c <= 35.4)  return Math.round(((100 - 51) / (35.4 - 12.1))  * (c - 12.1)  + 51);
    if (c <= 55.4)  return Math.round(((150 - 101)/ (55.4 - 35.5))  * (c - 35.5)  + 101);
    if (c <= 150.4) return Math.round(((200 - 151)/ (150.4 - 55.5)) * (c - 55.5)  + 151);
    if (c <= 250.4) return Math.round(((300 - 201)/ (250.4 - 150.5))* (c - 150.5) + 201);
    if (c <= 350.4) return Math.round(((400 - 301)/ (350.4 - 250.5))* (c - 250.5) + 301);
    if (c <= 500.4) return Math.round(((500 - 401)/ (500.4 - 350.5))* (c - 350.5) + 401);

    // Continue linear scaling above 500 for extreme readings (matches AQICN behavior)
    return Math.round(((500 - 401) / (500.4 - 350.5)) * (c - 350.5) + 401);
}

app.post('/api/data', (req, res) => {
    const sensorValues = req.body.sensordatavalues;
    if (!sensorValues) return res.status(400).send('Invalid data');

    let pm1 = 0.0, pm25 = 0.0, pm10 = 0.0;
    let temp = 0.0, hum = 0.0, press = 0.0;

    sensorValues.forEach(item => {
        const key = item.value_type.toUpperCase();
        const val = parseFloat(item.value);

        // Smart-match Particulates (Matches P0, PMS_P0, SDS_P0, etc.)
        if (key.endsWith('P0') || key.includes('PM1.0')) pm1 = val;
        if (key.endsWith('P2') || key.includes('PM2.5')) pm25 = val;
        if (key.endsWith('P1') || key.includes('PM10')) pm10 = val;
        
        // Smart-match Environmentals (Matches TEMP, BME280_TEMPERATURE, DHT_TEMP, etc.)
        if (key.includes('TEMP')) temp = val;
        if (key.includes('HUMID')) hum = val;
        
        // Smart-match Pressure & Auto-correct units
        if (key.includes('PRESS')) {
            press = val > 10000 ? (val / 100) : val;
        }
    });

const aqi = calculateAQI(pm25);
    const { sensorId, ipAddress } = extractSensorIdentity(req);

    const saveReading = () => {
        db.run(
            `INSERT INTO sensors (sensor_id, ip_address, first_seen, last_seen)
             VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON CONFLICT(sensor_id) DO UPDATE SET
                ip_address = excluded.ip_address,
                last_seen = CURRENT_TIMESTAMP`,
            [sensorId, ipAddress]
        );

        const sql = `INSERT INTO readings (sensor_id, pm1_0, pm2_5, pm10, temperature, humidity, pressure, aqi_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
        db.run(sql, [sensorId, pm1, pm25, pm10, temp, hum, press, aqi], (err) => {
            if (err) return res.status(500).send(err.message);
            console.log(`[${new Date().toLocaleTimeString()}] [${sensorId}] Saved - PM2.5: ${pm25} | AQI: ${aqi}`);
            res.status(200).json({ status: "success", sensor_id: sensorId });
        });
    };

    if (sensorId !== 'default') {
        db.get(
            `SELECT COUNT(*) as total, SUM(CASE WHEN sensor_id = 'default' THEN 1 ELSE 0 END) as defCount FROM sensors`,
            [],
            (err, info) => {
                if (!err && info && info.total === 1 && info.defCount === 1) {
                    db.serialize(() => {
                        db.run(`UPDATE readings SET sensor_id = ? WHERE sensor_id = 'default'`, [sensorId]);
                        db.run(`UPDATE sensors SET sensor_id = ?, ip_address = ?, last_seen = CURRENT_TIMESTAMP WHERE sensor_id = 'default'`, [sensorId, ipAddress], saveReading);
                    });
                } else {
                    saveReading();
                }
            }
        );
    } else {
        saveReading();
    }
});

// LIST ALL DETECTED SENSORS + LATEST TELEMETRY
app.get('/api/sensors', (req, res) => {
    const query = `
        SELECT
            s.sensor_id,
            s.custom_name,
            s.ip_address,
            s.first_seen,
            s.last_seen,
            (SELECT COUNT(*) FROM readings r WHERE r.sensor_id = s.sensor_id) as total_readings,
            r_latest.timestamp as latest_timestamp,
            r_latest.aqi_score as latest_aqi,
            r_latest.pm1_0 as latest_pm1,
            r_latest.pm2_5 as latest_pm25,
            r_latest.pm10 as latest_pm10,
            r_latest.temperature as latest_temp,
            r_latest.humidity as latest_hum,
            r_latest.pressure as latest_press
        FROM sensors s
        LEFT JOIN readings r_latest ON r_latest.id = (
            SELECT id FROM readings
            WHERE sensor_id = s.sensor_id
            ORDER BY id DESC LIMIT 1
        )
        ORDER BY s.last_seen DESC
    `;

    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).send(err.message);
        res.json({
            sensors: rows,
            endpoints: getLocalEndpoints()
        });
    });
});


app.post('/api/sensors/rename', (req, res) => {
    const { sensor_id, custom_name } = req.body || {};
    if (!sensor_id) return res.status(400).json({ error: 'Missing sensor_id' });
    const cleanName = (custom_name || '').trim().slice(0, 40) || null;

    db.run(`UPDATE sensors SET custom_name = ? WHERE sensor_id = ?`, [cleanName, sensor_id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ status: 'success', sensor_id, custom_name: cleanName });
    });
});

// FULL TIMEFRAME ENDPOINT (Scoped by ?sensor=<id>)
app.get('/api/history', (req, res) => {
    const range = req.query.range || 'live';
    const sensorId = req.query.sensor;
    const hasFilter = sensorId && sensorId !== 'all';
    const whereClause = hasFilter ? 'WHERE sensor_id = ?' : '';
    const params = hasFilter ? [sensorId] : [];
    let query = '';

    if (range === 'live') {
        query = `SELECT timestamp, pm1_0, pm2_5, pm10, temperature, humidity, pressure, aqi_score
                 FROM readings ${whereClause} ORDER BY id DESC LIMIT 60`;
    } else if (range === 'daily') {
        query = `SELECT strftime('%Y-%m-%d %H:00', timestamp) as timestamp,
                 AVG(pm1_0) as pm1_0, AVG(pm2_5) as pm2_5, AVG(pm10) as pm10,
                 AVG(temperature) as temperature, AVG(humidity) as humidity, AVG(pressure) as pressure,
                 AVG(aqi_score) as aqi_score
                 FROM readings ${whereClause}
                 GROUP BY strftime('%Y-%m-%d %H:00', timestamp) ORDER BY timestamp DESC LIMIT 24`;
    } else if (range === 'weekly') {
        query = `SELECT strftime('%Y-%m-%d', timestamp) as timestamp,
                 AVG(pm1_0) as pm1_0, AVG(pm2_5) as pm2_5, AVG(pm10) as pm10,
                 AVG(temperature) as temperature, AVG(humidity) as humidity, AVG(pressure) as pressure,
                 AVG(aqi_score) as aqi_score
                 FROM readings ${whereClause}
                 GROUP BY strftime('%Y-%m-%d', timestamp) ORDER BY timestamp DESC LIMIT 7`;
    } else if (range === 'monthly') {
        query = `SELECT strftime('%Y-%m-%d', timestamp) as timestamp,
                 AVG(pm1_0) as pm1_0, AVG(pm2_5) as pm2_5, AVG(pm10) as pm10,
                 AVG(temperature) as temperature, AVG(humidity) as humidity, AVG(pressure) as pressure,
                 AVG(aqi_score) as aqi_score
                 FROM readings ${whereClause}
                 GROUP BY strftime('%Y-%m-%d', timestamp) ORDER BY timestamp DESC LIMIT 30`;
    }

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).send(err.message);
        res.json(rows.reverse());
    });
});

// ALL-TIME DAILY OVERVIEW ENDPOINT (Scoped by ?sensor=<id>)
app.get('/api/overview', (req, res) => {
    const sensorId = req.query.sensor;
    const hasFilter = sensorId && sensorId !== 'all';
    const whereClause = hasFilter
        ? 'WHERE timestamp IS NOT NULL AND sensor_id = ?'
        : 'WHERE timestamp IS NOT NULL';
    const params = hasFilter ? [sensorId] : [];

    const query = `
        SELECT
            date(timestamp, 'localtime') as day,
            COUNT(*) as readings_count,
            ROUND(AVG(aqi_score), 1) as avg_aqi,
            MAX(aqi_score) as max_aqi,
            MIN(aqi_score) as min_aqi,
            ROUND(AVG(pm1_0), 1) as avg_pm1,
            ROUND(AVG(pm2_5), 1) as avg_pm25,
            ROUND(MAX(pm2_5), 1) as max_pm25,
            ROUND(AVG(pm10), 1) as avg_pm10,
            ROUND(MAX(pm10), 1) as max_pm10,
            ROUND(AVG(temperature), 1) as avg_temp,
            ROUND(MIN(temperature), 1) as min_temp,
            ROUND(MAX(temperature), 1) as max_temp,
            ROUND(AVG(humidity), 1) as avg_hum,
            ROUND(MIN(humidity), 1) as min_hum,
            ROUND(MAX(humidity), 1) as max_hum,
            ROUND(AVG(NULLIF(pressure, 0)), 1) as avg_press,
            ROUND(MIN(NULLIF(pressure, 0)), 1) as min_press,
            ROUND(MAX(NULLIF(pressure, 0)), 1) as max_press
        FROM readings
        ${whereClause}
        GROUP BY date(timestamp, 'localtime')
        ORDER BY day ASC
    `;

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).send(err.message);
        res.json(rows);
    });
});

// SENSOR.COMMUNITY NEARBY OUTDOOR STATIONS PROXY (3-min cache + required User-Agent)
const publicSensorCache = new Map();
const publicWeatherCache = new Map();
const PUBLIC_SENSOR_TTL_MS = 3 * 60 * 1000;   // 3 minutes
const PUBLIC_WEATHER_TTL_MS = 15 * 60 * 1000; // 15 minutes
const REFLOOW_USER_AGENT = 'RefloowAirQuality/1.0 (https://refloow.com; legal@refloow.com)';

function calcMedian(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

async function fetchSensorCommunityArea(lat, lon, radiusKm) {
    const url = `https://data.sensor.community/airrohr/v1/filter/area=${lat},${lon},${radiusKm}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': REFLOOW_USER_AGENT, 'Accept': 'application/json' }
        });
        if (!response.ok) return null;
        return await response.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

function summarizeOutdoorStations(entries, centerLat, centerLon) {
    if (!Array.isArray(entries) || !entries.length) return null;

    const latestBySensor = new Map();
    for (const item of entries) {
        if (Number(item.location?.indoor) === 1 || item.location?.indoor === true) continue;
        const sid = item.sensor?.id;
        if (!sid || !Array.isArray(item.sensordatavalues)) continue;

        const prev = latestBySensor.get(sid);
        if (!prev || (item.timestamp && (!prev.timestamp || item.timestamp > prev.timestamp))) {
            latestBySensor.set(sid, item);
        }
    }

    const pm25Vals = [];
    const pm10Vals = [];
    const pm1Vals = [];
    const stations = [];

    for (const station of latestBySensor.values()) {
        let sPm25 = null, sPm10 = null, sPm1 = null;

        for (const v of station.sensordatavalues) {
            const type = (v.value_type || '').toUpperCase();
            const num = parseFloat(v.value);
            if (isNaN(num) || num < 0 || num > 1000) continue;

            if (type === 'P2') sPm25 = num;
            else if (type === 'P1') sPm10 = num;
            else if (type === 'P0') sPm1 = num;
        }

        if (sPm25 != null) {
            pm25Vals.push(sPm25);
            if (sPm10 != null) pm10Vals.push(sPm10);
            if (sPm1 != null) pm1Vals.push(sPm1);

            const sLat = parseFloat(station.location?.latitude);
            const sLon = parseFloat(station.location?.longitude);
            const dist = (!isNaN(sLat) && !isNaN(sLon))
                ? +haversineKm(centerLat, centerLon, sLat, sLon).toFixed(1)
                : null;

            stations.push({
                id: station.sensor.id,
                distance_km: dist,
                pm2_5: +sPm25.toFixed(1),
                pm10: sPm10 != null ? +sPm10.toFixed(1) : null,
                aqi: calculateAQI(sPm25)
            });
        }
    }

    if (!pm25Vals.length) return null;

    stations.sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
    const pm25 = +calcMedian(pm25Vals).toFixed(1);

    return {
        station_count: pm25Vals.length,
        pm2_5: pm25,
        pm2_5_min: +Math.min(...pm25Vals).toFixed(1),
        pm2_5_max: +Math.max(...pm25Vals).toFixed(1),
        pm10: pm10Vals.length ? +calcMedian(pm10Vals).toFixed(1) : null,
        pm10_min: pm10Vals.length ? +Math.min(...pm10Vals).toFixed(1) : null,
        pm10_max: pm10Vals.length ? +Math.max(...pm10Vals).toFixed(1) : null,
        pm1_0: pm1Vals.length ? +calcMedian(pm1Vals).toFixed(1) : null,
        us_aqi: calculateAQI(pm25),
        stations: stations.slice(0, 24)
    };
}

app.get('/api/public-sensors', async (req, res) => {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    if (isNaN(lat) || isNaN(lon)) {
        return res.status(400).json({ found: false, error: 'Invalid coordinates' });
    }

    const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const cached = publicSensorCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < PUBLIC_SENSOR_TTL_MS) {
        return res.json(cached.data);
    }

    let summary = null;
    let usedRadius = 10;

    for (const radius of [10, 25]) {
        const raw = await fetchSensorCommunityArea(lat.toFixed(4), lon.toFixed(4), radius);
        const parsed = summarizeOutdoorStations(raw, lat, lon);
        if (parsed) {
            summary = parsed;
            usedRadius = radius;
            break;
        }
    }

    const result = summary
        ? { found: true, radius_km: usedRadius, ...summary, fetched_at: new Date().toISOString() }
        : { found: false };

    publicSensorCache.set(cacheKey, { ts: Date.now(), data: result });
    res.json(result);
});

app.get('/api/public-weather', async (req, res) => {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    if (isNaN(lat) || isNaN(lon)) {
        return res.status(400).json({ found: false, error: 'Invalid coordinates' });
    }

    const latFixed = lat.toFixed(4);
    const lonFixed = lon.toFixed(4);
    const cacheKey = `${latFixed},${lonFixed}`;
    const cached = publicWeatherCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < PUBLIC_WEATHER_TTL_MS) {
        return res.json(cached.data);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    try {
        const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${latFixed}&lon=${lonFixed}`;
        const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': REFLOOW_USER_AGENT, 'Accept': 'application/json' }
        });

        if (!response.ok) return res.json({ found: false });

        const raw = await response.json();
        const first = raw?.properties?.timeseries?.[0]?.data?.instant?.details;
        if (!first) return res.json({ found: false });

        const result = {
            found: true,
            temperature: first.air_temperature ?? null,
            humidity: first.relative_humidity ?? null,
            wind_kmh: first.wind_speed != null ? +(first.wind_speed * 3.6).toFixed(1) : null,
            pressure: first.air_pressure_at_sea_level ?? null
        };

        publicWeatherCache.set(cacheKey, { ts: Date.now(), data: result });
        res.json(result);
    } catch {
        res.json({ found: false });
    } finally {
        clearTimeout(timeout);
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`API backend listening on port ${PORT}`);
}).on('error', (err) => {
    console.error('Server error:', err.message);
});

module.exports = app;