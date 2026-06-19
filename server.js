const bcrypt = require("bcryptjs");

const jwt = require("jsonwebtoken");

require("dotenv").config();

const express = require("express");

const db = require("./database");

const app = express();

app.use(express.json());

app.use(express.static("public"));

/*
==================================
HOME ROUTE
==================================
*/

app.get("/", (req, res) => {

    res.sendFile(__dirname + "/public/index.html");
});

/*
==================================
user SIGNUP API
==================================
*/

app.post("/signup", async (req, res) => {
    const { name, email, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);

    const query = `
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, 'user')
    `;

    db.run(query,
        [name, email, hashedPassword],
        function(err) {
            if (err) {
                const isUniqueError = err.message && err.message.toLowerCase().includes("unique");
                return res.status(isUniqueError ? 409 : 500).json({
                    message: isUniqueError ? "User already exists" : "Signup failed"
                });
            }

            res.json({
                message: "Signup Successful",
                user: {
                    id: this.lastID,
                    name,
                    email,
                    role: 'user'
                }
            });
        });
});
/*
==================================
ADMIN SIGNUP
==================================
*/

app.post("/admin/signup", async (req, res) => {

    const { username, password } = req.body;

    try {

        // Encrypt Password
        const hashedPassword =
            await bcrypt.hash(password, 10);

        const query = `
        INSERT INTO admins (username, password)
        VALUES (?, ?)
        `;

        db.run(
            query,
            [username, hashedPassword],
            function(err) {

                if (err) {

                    return res.status(500).json({
                        message: "Admin already exists"
                    });
                }

                res.json({
                    message: "Admin Signup Successful"
                });
            }
        );

    } catch (error) {

        res.status(500).json({
            message: "Server Error"
        });
    }
});
/*
==================================
User LOGIN API
==================================
*/

app.post("/login", (req, res) => {
    const { email, password } = req.body;
    const identifier = (email || '').trim();

    if (!identifier || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }

    const sendInvalid = () => res.status(400).json({ message: "Invalid Credentials" });

    db.get("SELECT * FROM users WHERE email = ?", [identifier], async (err, user) => {
        if (err) {
            return res.status(500).json({ message: err.message });
        }

        if (user) {
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return sendInvalid();
            }

            const token = jwt.sign({ id: user.id, role: user.role || 'user' }, "secretkey");
            return res.json({
                message: "Login Successful",
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role || 'user'
                }
            });
        }

        db.get("SELECT * FROM admins WHERE username = ?", [identifier], async (errAdmin, admin) => {
            if (errAdmin) {
                return res.status(500).json({ message: errAdmin.message });
            }
            if (!admin) {
                return sendInvalid();
            }

            const isMatch = await bcrypt.compare(password, admin.password);
            if (!isMatch) {
                return sendInvalid();
            }

            const token = jwt.sign({ adminId: admin.id, role: "admin" }, "secretkey");
            res.json({
                message: "Login Successful",
                token,
                user: {
                    id: admin.id,
                    name: admin.username,
                    email: admin.username,
                    role: 'admin'
                }
            });
        });
    });
});
/*
==================================
ADMIN LOGIN
==================================
*/

app.post("/admin/login", (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
    }

    db.get("SELECT * FROM admins WHERE username = ?", [username], async (err, admin) => {
        if (err) {
            return res.status(500).json({ message: err.message });
        }
        if (!admin) {
            return res.status(400).json({ message: "Invalid Admin Credentials" });
        }

        const isMatch = await bcrypt.compare(password, admin.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Invalid Admin Credentials" });
        }

        const token = jwt.sign({ adminId: admin.id, role: "admin" }, "secretkey", { expiresIn: "1h" });
        res.json({
            message: "Admin Login Successful",
            token,
            user: {
                id: admin.id,
                name: admin.username,
                email: admin.username,
                role: 'admin'
            }
        });
    });
});
/*
==================================
GET ALL EVENTS
==================================
*/

app.get("/events", (req, res) => {
    const query = `
        SELECT
            events.id,
            events.title,
            events.description,
            events.date,
            events.location,
            events.category,
            events.capacity,
            events.imageUrl,
            COUNT(registrations.id) AS registered
        FROM events
        LEFT JOIN registrations
            ON events.id = registrations.eventId
        GROUP BY events.id
        ORDER BY events.date
    `;

    db.all(query, [], (err, rows) => {
        if (err) {
            return res.status(500).json({
                message: err.message
            });
        }
        res.json(rows);
    });
});

/*
==================================
ADD EVENT
==================================
*/

app.post("/events", (req, res) => {
    const { title, description, date, location, category, capacity, imageUrl } = req.body;
    const query = `
    INSERT INTO events (title, description, date, location, category, capacity, imageUrl)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    db.run(query, [title, description, date, location, category, capacity, imageUrl || null], function(err) {
        if (err) {
            return res.status(500).json({
                message: err.message
            });
        }

        res.json({
            message: "Event Added Successfully",
            eventId: this.lastID
        });
    });
});

/*
==================================
REGISTER EVENT
==================================
*/

app.post("/register", (req, res) => {
    const { userId, eventId } = req.body;

    if (!userId || !eventId) {
        return res.status(400).json({ message: "Missing registration details" });
    }

    db.get("SELECT id FROM events WHERE id = ?", [eventId], (err, event) => {
        if (err || !event) {
            return res.status(400).json({ message: "Event not found" });
        }

        const query = `
            INSERT INTO registrations (userId, eventId)
            VALUES (?, ?)
        `;

        db.run(query, [userId, eventId], function(err) {
            if (err) {
                return res.status(500).json({
                    message: err.message
                });
            }

            res.json({
                message: "Registration Successful"
            });
        });
    });
});

app.delete("/registrations/:id", (req, res) => {
    db.run("DELETE FROM registrations WHERE id = ?", [req.params.id], function(err) {
        if (err) {
            return res.status(500).json({ message: err.message });
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: "Registration not found" });
        }
        res.json({ message: "Registration deleted" });
    });
});

/*
==================================
DELETE EVENT
==================================
*/

app.put("/events/:id", (req, res) => {
    const { title, description, date, location, category, capacity, imageUrl } = req.body;
    const query = `
        UPDATE events
        SET title = ?, description = ?, date = ?, location = ?, category = ?, capacity = ?, imageUrl = ?
        WHERE id = ?
    `;

    db.run(query, [title, description, date, location, category, capacity, imageUrl || null, req.params.id], function(err) {
        if (err) {
            return res.status(500).json({ message: err.message });
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: "Event not found" });
        }
        res.json({ message: "Event updated successfully" });
    });
});

app.put("/events/images/replace", (req, res) => {
    const theme = req.body?.theme || "technology";
    db.all("SELECT id FROM events", [], (err, rows) => {
        if (err) {
            return res.status(500).json({ message: err.message });
        }

        const updatePromises = rows.map((row) => {
            return new Promise((resolve, reject) => {
                const imageUrl = `https://source.unsplash.com/400x200/?${encodeURIComponent(theme)},code&sig=${row.id}`;
                db.run("UPDATE events SET imageUrl = ? WHERE id = ?", [imageUrl, row.id], function(updateErr) {
                    if (updateErr) return reject(updateErr);
                    resolve();
                });
            });
        });

        Promise.all(updatePromises)
            .then(() => res.json({ message: "All event images replaced" }))
            .catch((updateErr) => res.status(500).json({ message: updateErr.message }));
    });
});

app.delete("/events/:id", (req, res) => {

    db.run(
        "DELETE FROM events WHERE id = ?",
        [req.params.id],
        function(err) {

            if (err) {

                return res.status(500).json({
                    message: err.message
                });
            }

            res.json({
                message: "Event Deleted"
            });
        }
    );
});

/*
==================================
START SERVER
==================================
*/

app.listen(5000, () => {

    console.log("Server running on port 5000");
});
/*
==================================
REGISTRATION HISTORY
==================================
*/

app.get("/registrations", (req, res) => {
    let query = `
        SELECT
            registrations.id,
            registrations.userId,
            registrations.eventId,
            users.name AS username,
            users.email,
            events.title AS eventTitle,
            events.date AS eventDate,
            events.location AS eventLocation
        FROM registrations
        JOIN users ON registrations.userId = users.id
        JOIN events ON registrations.eventId = events.id
    `;

    const params = [];
    if (req.query.userId) {
        query += ` WHERE registrations.userId = ?`;
        params.push(req.query.userId);
    }

    db.all(query, params, (err, rows) => {
        if (err) {
            return res.status(500).json({
                message: err.message
            });
        }
        res.json(rows);
    });
});

app.get("/users", (req, res) => {
    db.all("SELECT id, name, email, role FROM users", [], (err, rows) => {
        if (err) {
            return res.status(500).json({ message: err.message });
        }
        res.json(rows);
    });
});