const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const isCleanup = args.includes('--cleanup');
const customDbArg = args.find(a => !a.startsWith('--'));
const dbPath = path.resolve(customDbArg || path.join(__dirname, 'sensor_data.db'));

const TEST_SENSOR_ID = 'esp8266-test-balcony';
const TEST_SENSOR_NAME = 'Test Sensor (Balcony)';
const TEST_SENSOR_IP = '192.168.1.99';

if (!fs.existsSync(dbPath)) {
    console.error(`Database not found at: ${dbPath}`);
    process.exit(1);
}

function calculateAQI(pm25) {
    if (pm25 == null || isNaN(pm25) || pm25 < 0) return 0;
    const c = Math.floor(pm25 * 10) / 10;
    if (c <= 12.0)  return Math.round(((50 - 0)   / (12.0 - 0.0))   * (c - 0.0)   + 0);
    if (c <= 35.4)  return Math.round(((100 - 51) / (35.4 - 12.1))  * (c - 12.1)  + 51);
    if (c <= 55.4)  return Math.round(((150 - 101)/ (55.4 - 35.5))  * (c - 35.5)  + 101);
    if (c <= 150.4) return Math.round(((200 - 151)/ (150.4 - 55.5)) * (c - 55.5)  + 151);
    if (c <= 250.4) return Math.round(((300 - 201)/ (250.4 - 150.5))* (c - 150.5) + 201);
    if (c <= 350.4) return Math.round(((400 - 301)/ (350.4 - 250.5))* (c - 250.5) + 301);
    if (c <= 500.4) return Math.round(((500 - 401)/ (500.4 - 350.5))* (c - 350.5) + 401);
    return Math.round(((500 - 401) / (500.4 - 350.5)) * (c - 350.5) + 401);
}

const db = new sqlite3.Database(dbPath);

if (isCleanup) {
    db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        db.run(`DELETE FROM readings WHERE sensor_id = ?`, [TEST_SENSOR_ID], function (err) {
            if (err) {
                console.error('Cleanup failed:', err.message);
                db.run('ROLLBACK', () => db.close());
                return;
            }
            const removedRows = this.changes;
            db.run(`DELETE FROM sensors WHERE sensor_id = ?`, [TEST_SENSOR_ID], (err2) => {
                if (err2) {
                    console.error('Cleanup failed:', err2.message);
                    db.run('ROLLBACK', () => db.close());
                    return;
                }
                db.run('COMMIT', () => {
                    console.log(`Cleanup complete! Removed '${TEST_SENSOR_ID}' and ${removedRows} test readings.`);
                    db.close();
                });
            });
        });
    });
} else {
    const backupPath = `${dbPath}.before_test.bak`;
    if (!fs.existsSync(backupPath)) {
        fs.copyFileSync(dbPath, backupPath);
        console.log(`Backup created: ${backupPath}`);
    }

    const selectSql = `
        SELECT timestamp, pm1_0, pm2_5, pm10, temperature, humidity, pressure
        FROM readings
        WHERE (sensor_id IS NULL OR sensor_id != ?)
          AND timestamp >= datetime('now', '-2 months')
        ORDER BY id ASC
    `;

    db.all(selectSql, [TEST_SENSOR_ID], (err, rows) => {
        if (err) {
            console.error('Failed to read database:', err.message);
            db.close();
            process.exit(1);
        }

        if (!rows.length) {
            console.log('No readings found within the last 2 months.');
            db.close();
            return;
        }

        const firstTs = rows[0].timestamp;
        const lastTs = rows[rows.length - 1].timestamp;

        db.serialize(() => {
            db.run('BEGIN TRANSACTION');

            db.run(`DELETE FROM readings WHERE sensor_id = ?`, [TEST_SENSOR_ID]);
            db.run(
                `INSERT OR REPLACE INTO sensors (sensor_id, custom_name, ip_address, first_seen, last_seen)
                 VALUES (?, ?, ?, ?, ?)`,
                [TEST_SENSOR_ID, TEST_SENSOR_NAME, TEST_SENSOR_IP, firstTs, lastTs]
            );

            const stmt = db.prepare(`
                INSERT INTO readings (timestamp, sensor_id, pm1_0, pm2_5, pm10, temperature, humidity, pressure, aqi_score)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);

            for (const r of rows) {
                const pm1   = r.pm1_0 != null ? +(r.pm1_0 * 0.65).toFixed(2) : 0;
                const pm25  = r.pm2_5 != null ? +(r.pm2_5 * 0.68).toFixed(2) : 0;
                const pm10  = r.pm10  != null ? +(r.pm10  * 0.72).toFixed(2) : 0;
                const temp  = r.temperature != null ? +(r.temperature - 3.5).toFixed(1) : null;
                const hum   = r.humidity != null ? Math.min(100, +(r.humidity + 7).toFixed(1)) : null;
                const press = r.pressure;
                const aqi   = calculateAQI(pm25);

                stmt.run(r.timestamp, TEST_SENSOR_ID, pm1, pm25, pm10, temp, hum, press, aqi);
            }

            stmt.finalize((finErr) => {
                if (finErr) {
                    console.error('Insert failed, rolling back:', finErr.message);
                    db.run('ROLLBACK', () => db.close());
                    return;
                }
                db.run('COMMIT', (commitErr) => {
                    if (commitErr) console.error('Commit failed:', commitErr.message);
                    else console.log(`Done! Added '${TEST_SENSOR_ID}' (${TEST_SENSOR_NAME}) with ${rows.length} readings from the last 2 months.`);
                    db.close();
                });
            });
        });
    });
}