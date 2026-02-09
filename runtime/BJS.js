const fs = require('fs');
const path = require('path');

// BJS List Class Implementation
class BJSList {
    constructor(options, store) {
        this.name = options.name;
        this.userId = options.user_id;
        this.store = store;
    }

    _getKey() {
        return 'LIST_' + this.name;
    }

    get exist() {
        return this.store.getBotProperty(this._getKey()) !== undefined;
    }

    create() {
        if (!this.exist) {
            this.store.setBotProperty(this._getKey(), []);
        }
    }

    addUser(user) {
        let list = this.store.getBotProperty(this._getKey()) || [];
        list.push(user);
        this.store.setBotProperty(this._getKey(), list);
    }

    getUsers() {
        return this.store.getBotProperty(this._getKey()) || [];
    }

    get() {
        let users = this.getUsers();

        // Handle order_by
        if (this.order_by === "integer_value" || this.order_by === "numeric_value") {
            users.sort((a, b) => {
                const valA = parseFloat(a.value) || 0;
                const valB = parseFloat(b.value) || 0;
                return this.order_ascending ? valA - valB : valB - valA;
            });
        }

        // Handle pagination
        if (this.page && this.per_page) {
            const start = (this.page - 1) * this.per_page;
            users = users.slice(start, start + this.per_page);
        }

        return users;
    }

    // Add other List methods as needed
    add(val) { this.addUser(val); }
    getAll() { return this.getUsers(); }
}

class BJS {
    constructor(bot, store, msg, sessions = {}) {
        this.telegramBot = bot;
        this.store = store;
        this.msg = msg;
        this.sessions = sessions;
        this.currentChatId = msg.chat.id;
        this.currentUserId = msg.from.id;
        this.options = {}; // Default options for commands (used by on_result)

        // Create context objects FIRST
        this.Bot = this.createBotObject();
        this.User = this.createUserObject();
        this.Api = this.createApiObject();
        this.user = this.createUserContext();
        this.chat = this.createChatContext();
        this.request = this.createRequestContext();
        this.message = msg.text || '';

        // Calculate params
        const parts = this.message.split(' ');
        this.params = parts.slice(1).join(' ');

        // Load libs AFTER Api is created
        this.libs = this.loadLibs();
        this.Libs = this.libs;
    }

    loadLibs() {
        const self = this;
        const libs = {};
        const libsDir = path.join(__dirname, '..', 'libs');

        if (!fs.existsSync(libsDir)) return libs;

        class List extends BJSList {
            constructor(options) {
                super(options, self.store);
            }
        }

        const files = fs.readdirSync(libsDir);
        for (const file of files) {
            if (file.endsWith('.js')) {
                const libName = file.replace('.js', '');
                const libPath = path.join(libsDir, file);
                const libContent = fs.readFileSync(libPath, 'utf8');

                try {
                    const libExports = {};
                    const publish = (exports) => {
                        Object.assign(libExports, exports);
                    };

                    // Execute library code in a wrapper function to inject context
                    const runLib = new Function(
                        'Bot', 'User', 'Api', 'user', 'chat', 'request', 'message', 'params', 'bot', 'Libs', 'RefLib', 'List', 'publish',
                        libContent
                    );

                    // Context helpers
                    const Bot = this.Bot;
                    const User = this.User;
                    const Api = this.Api;
                    const user = this.user;
                    const chat = this.chat;
                    const request = this.request;
                    const message = self.message;
                    const params = self.params;
                    const bot = { name: 'Nejswojg_bot' };
                    const Libs = libs;
                    const RefLib = libs.ReferralLib || {};

                    runLib(Bot, User, Api, user, chat, request, message, params, bot, Libs, RefLib, List, publish);

                    libs[libName] = libExports;
                } catch (e) {
                    console.error(`Error loading lib ${libName}:`, e);
                }
            }
        }

        return libs;
    }

    createBotObject() {
        const self = this;
        return {
            sendMessage: (text, options = {}) => {
                const opts = typeof options === 'string' ? { parse_mode: options } : options;
                return self.telegramBot.sendMessage(self.currentChatId, text, opts).then(res => {
                    if (opts.on_result) {
                        const Loader = require('./Loader');
                        const loader = new Loader();
                        const command = loader.getCommand(opts.on_result);
                        if (command) {
                            const resultBjs = new BJS(self.telegramBot, self.store, self.msg, self.sessions);
                            resultBjs.options = { result: res };
                            resultBjs.executeCommand(command.code).catch(e => console.error('Error in on_result:', e));
                        }
                    }
                    return res;
                });
            },

            editMessage: (text, messageId, options = {}) => {
                const msgId = messageId || self.msg.message_id;
                const opts = typeof options === 'string' ? { parse_mode: options } : options;
                return self.telegramBot.editMessageText(text, {
                    chat_id: self.currentChatId,
                    message_id: msgId,
                    parse_mode: opts.parse_mode || 'Markdown',
                    reply_markup: opts.reply_markup,
                    disable_web_page_preview: opts.disable_web_page_preview
                }).catch(err => {
                    console.error('Error in Bot.editMessage:', err.message);
                });
            },

            inspect: (obj) => {
                return JSON.stringify(obj, null, 2);
            },

            sendInlineKeyboard: (buttons, text) => {
                const keyboard = buttons.map(row =>
                    row.map(btn => ({
                        text: btn.title,
                        callback_data: btn.command
                    }))
                );

                return self.telegramBot.sendMessage(self.currentChatId, text, {
                    parse_mode: 'Markdown',
                    reply_markup: { inline_keyboard: keyboard }
                });
            },

            sendKeyboard: (buttons, text) => {
                // Parse BJS keyboard format: "Button1,Button2\nButton3,Button4"
                const rows = buttons.split('\n');
                const keyboard = rows.map(row =>
                    row.split(',').map(btn => ({ text: btn.trim() }))
                );

                return self.telegramBot.sendMessage(self.currentChatId, text, {
                    parse_mode: 'Markdown',
                    reply_markup: {
                        keyboard: keyboard,
                        resize_keyboard: true
                    }
                });
            },

            runAll: (options) => {
                console.log('Bot.runAll called (not fully implemented):', options);
            },

            runCommand: (commandName) => {
                // Simulate running another command
                const Loader = require('./Loader');
                const loader = new Loader();
                const command = loader.getCommand(commandName);
                if (command) {
                    self.executeCommand(command.code).catch(e => console.error('Error in runCommand:', e));
                }
            },

            run: (options) => {
                if (!options.command) return;

                const Loader = require('./Loader');
                const loader = new Loader();
                const command = loader.getCommand(options.command);

                if (!command) {
                    console.error('Bot.run: Command not found:', options.command);
                    return;
                }

                if (options.need_reply) {
                    // Set next command for user session
                    self.sessions[self.currentUserId] = command;
                    // Note: Bots.Business usually doesn't send message here, it's done by the caller
                } else {
                    // Execute immediately
                    self.executeCommand(command.code).catch(e => console.error('Error in Bot.run:', e));
                }
            },

            getProperty: (key) => {
                return self.store.getBotProperty(key);
            },

            setProperty: (key, value, type) => {
                self.store.setBotProperty(key, value);
            }
        };
    }

    createUserObject() {
        const self = this;
        return {
            setProperty: (keyOrObj, value, type) => {
                let userId = self.currentUserId;
                let key = keyOrObj;

                // Handle object signature: { name, value, user_id, type, list }
                if (typeof keyOrObj === 'object') {
                    userId = keyOrObj.user_id || userId;
                    key = keyOrObj.name;
                    value = keyOrObj.value;

                    // Handle list update (used for top lists)
                    if (keyOrObj.list) {
                        const userData = self.store.getUser(userId);
                        const list = keyOrObj.list;
                        let users = list.getUsers();

                        // Find or update user in list
                        let userEntry = users.find(u => u.user.telegramid === userId);
                        if (userEntry) {
                            userEntry.value = value;
                        } else {
                            users.push({
                                user: {
                                    telegramid: userId,
                                    first_name: userData.first_name || 'User',
                                    username: userData.username || ''
                                },
                                value: value
                            });
                        }
                        self.store.setBotProperty(list._getKey(), users);
                    }
                }

                self.store.setUserProperty(userId, key, value);
            },

            getProperty: (keyOrObj) => {
                let userId = self.currentUserId;
                let key = keyOrObj;

                // Handle object signature: { name, user_id }
                if (typeof keyOrObj === 'object') {
                    userId = keyOrObj.user_id || userId;
                    key = keyOrObj.name;
                }

                return self.store.getUserProperty(userId, key);
            }
        };
    }

    createApiObject() {
        const self = this;
        return {
            sendMessage: (options) => {
                const chatId = options.chat_id || self.currentChatId;
                return self.telegramBot.sendMessage(chatId, options.text, {
                    parse_mode: options.parse_mode,
                    reply_markup: options.reply_markup,
                    disable_web_page_preview: options.disable_web_page_preview
                });
            },

            sendPhoto: (options) => {
                const chatId = options.chat_id || self.currentChatId;
                return self.telegramBot.sendPhoto(chatId, options.photo, {
                    caption: options.caption,
                    parse_mode: options.parse_mode,
                    reply_markup: options.reply_markup
                });
            },

            editMessageText: (options) => {
                return self.telegramBot.editMessageText(options.text, {
                    chat_id: self.currentChatId,
                    message_id: options.message_id,
                    parse_mode: options.parse_mode,
                    reply_markup: options.reply_markup,
                    disable_web_page_preview: options.disable_web_page_preview
                });
            },

            sendChatAction: (options) => {
                const chatId = options.chat_id || self.currentChatId;
                return self.telegramBot.sendChatAction(chatId, options.action);
            },

            getChatMember: (options, callback) => {
                const chatId = options.chat_id;
                const userId = options.user_id;
                self.telegramBot.getChatMember(chatId, userId)
                    .then(res => callback(res))
                    .catch(err => {
                        console.error('getChatMember error:', err);
                        callback(null);
                    });
            },

            answerCallbackQuery: (options) => {
                // Store callback query ID from message context
                if (self.msg.callback_query_id) {
                    return self.telegramBot.answerCallbackQuery(self.msg.callback_query_id, {
                        text: options.text,
                        show_alert: options.show_alert
                    });
                }
            },

            deleteMessage: (options) => {
                const chatId = options.chat_id || self.currentChatId;
                const messageId = options.message_id;
                return self.telegramBot.deleteMessage(chatId, messageId).catch(e => {
                    console.log('Could not delete message:', e.message);
                });
            }
        };
    }

    createUserContext() {
        return {
            id: this.currentUserId,
            telegramid: this.currentUserId,
            first_name: this.msg.from.first_name || '',
            last_name: this.msg.from.last_name || '',
            username: this.msg.from.username || ''
        };
    }

    createChatContext() {
        return {
            chatid: this.currentChatId,
            title: this.msg.chat.title || ''
        };
    }

    createRequestContext() {
        return {
            message_id: this.msg.message_id,
            message: this.msg,
            id: this.msg.callback_query_id || null
        };
    }

    async executeCommand(commandCode) {
        try {
            const { Bot, User, Api, Libs, user, chat, request, message, params, options } = this;
            class List extends BJSList {
                constructor(options) {
                    super(options, this.store);
                }
            }
            const RefLib = Libs.ReferralLib || {};  // Backward compatibility
            const bot = { name: 'Nejswojg_bot' };  // Bot info

            // Validate that RefLib is properly loaded
            if (!RefLib.getRefLink && Libs.ReferralLib) {
                console.error('Warning: RefLib exists but getRefLink is missing');
            }

            await eval(`(async () => { ${commandCode} })()`);
        } catch (error) {
            console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            console.error('❌ Error executing command:');
            console.error('Error:', error.message);
            console.error('Stack:', error.stack);
            console.error('User ID:', this.currentUserId);
            console.error('Chat ID:', this.currentChatId);
            console.error('Message:', this.msg.text);
            console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

            // Send user-friendly error message
            this.Bot.sendMessage('⚠️ An error occurred while processing your command.\n\nPlease try again or contact support if the issue persists.');
        }
    }
}

module.exports = BJS;
