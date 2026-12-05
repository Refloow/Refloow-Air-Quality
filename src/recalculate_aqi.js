const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'sensor_data.db');
const db = new sqlite3.Database(dbPath);

function calculateAQI(pm25) {
    if (pm25 == null || isNaN(pm25) || pm25 < 0) return 0;

    // Truncate to 1 decimal place per US EPA / AQICN specification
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

db.all('SELECT id, pm2_5, aqi_score FROM readings', [], (err, rows) => {
    if (err) {
        console.error('Failed to read database:', err.message);
        db.close();
        process.exit(1);
    }

    let updatedCount = 0;

    db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        const stmt = db.prepare('UPDATE readings SET aqi_score = ? WHERE id = ?');

        for (const row of rows) {
            const newAqi = calculateAQI(row.pm2_5);
            if (newAqi !== row.aqi_score) {
                stmt.run(newAqi, row.id);
                updatedCount++;
            }
        }

        stmt.finalize((finalizeErr) => {
            if (finalizeErr) {
                console.error('Update failed, rolling back:', finalizeErr.message);
                db.run('ROLLBACK', () => db.close());
                return;
            }

            db.run('COMMIT', (commitErr) => {
                if (commitErr) {
                    console.error('Commit failed:', commitErr.message);
                } else {
                    console.log(`Done! Checked ${rows.length} rows and updated ${updatedCount} AQI scores.`);
                }
                db.close();
            });
        });
    });
});