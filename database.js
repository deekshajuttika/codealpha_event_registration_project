const sqlite3 = require("sqlite3").verbose();

const bcrypt = require("bcryptjs");

/*
==================================
CREATE DATABASE
==================================
*/

const db = new sqlite3.Database("./events.db", (err) => {
    if (err) {
        console.log(err.message);
    } else {
        console.log("SQLite Connected");
    }
});

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            description TEXT,
            date TEXT,
            location TEXT,
            category TEXT,
            capacity INTEGER DEFAULT 100
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            email TEXT UNIQUE,
            password TEXT,
            role TEXT DEFAULT 'user'
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS registrations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId INTEGER,
            eventId INTEGER
        )
    `);
    /*
==================================
ADMIN TABLE
==================================
*/

db.run(`
CREATE TABLE IF NOT EXISTS admins (

    id INTEGER PRIMARY KEY AUTOINCREMENT,

    username TEXT UNIQUE,

    password TEXT
)
`);

    const addColumn = (sql) => {
        db.run(sql, (err) => {
            if (err && !/duplicate column name/i.test(err.message)) {
                console.log("Schema update error:", err.message);
            }
        });
    };

    addColumn(`ALTER TABLE events ADD COLUMN location TEXT`);
    addColumn(`ALTER TABLE events ADD COLUMN category TEXT`);
    addColumn(`ALTER TABLE events ADD COLUMN capacity INTEGER DEFAULT 100`);
    addColumn(`ALTER TABLE events ADD COLUMN imageUrl TEXT`);

    addColumn(`ALTER TABLE users ADD COLUMN name TEXT`);
    addColumn(`ALTER TABLE users ADD COLUMN email TEXT`);
    addColumn(`ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'`);

    addColumn(`ALTER TABLE registrations ADD COLUMN userId INTEGER`);
});

db.serialize(() => {
    bcrypt.hash("admin123", 10, (err, hash) => {
        if (err) {
            console.error("Failed to create admin seed:", err.message);
            return;
        }

        db.get("SELECT id FROM users WHERE email = ?", ["admin@test.com"], (err, row) => {
            if (err) {
                console.error(err.message);
                return;
            }

            if (!row) {
                db.run(
                    `INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'admin')`,
                    ["System Admin", "admin@test.com", hash],
                    (err) => {
                        if (err) console.error("Admin seed error:", err.message);
                    }
                );
            }
        });

        db.get("SELECT id FROM users WHERE email = ?", ["user@test.com"], (err, row) => {
            if (err) {
                console.error(err.message);
                return;
            }

            if (!row) {
                bcrypt.hash("123456", 10, (errHash, hashUser) => {
                    if (errHash) {
                        console.error("Failed to create user seed:", errHash.message);
                        return;
                    }
                    db.run(
                        `INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'user')`,
                        ["Regular User", "user@test.com", hashUser],
                        (err) => {
                            if (err) console.error("User seed error:", err.message);
                        }
                    );
                });
            }
        });
    });
});

module.exports = db;