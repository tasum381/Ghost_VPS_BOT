const fs = require('fs');
const path = require('path');

class Store {
    constructor(dbPath = './database.json') {
        this.dbPath = dbPath;
        this.data = this.load();
    }

    load() {
        if (fs.existsSync(this.dbPath)) {
            try {
                return JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
            } catch (e) {
                console.error('Error loading database:', e);
                return { bot: {}, users: {} };
            }
        }
        return { bot: {}, users: {} };
    }

    save() {
        fs.writeFileSync(this.dbPath, JSON.stringify(this.data, null, 2));
    }

    getBotProperty(key) {
        return this.data.bot[key];
    }

    setBotProperty(key, value) {
        this.data.bot[key] = value;
        this.save();
    }

    getUserProperty(userId, key) {
        if (!this.data.users[userId]) return undefined;
        return this.data.users[userId][key];
    }

    setUserProperty(userId, key, value) {
        if (!this.data.users[userId]) {
            this.data.users[userId] = {};
        }
        this.data.users[userId][key] = value;
        this.save();
    }

    getUser(userId) {
        return this.data.users[userId] || {};
    }
}

module.exports = Store;
