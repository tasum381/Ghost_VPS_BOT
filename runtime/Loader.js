const fs = require('fs');
const path = require('path');

class Loader {
    constructor(commandsDir = './commands') {
        this.commandsDir = commandsDir;
        this.commands = {};
        this.loadCommands();
    }

    loadCommands(dir = this.commandsDir, prefix = '') {
        const files = fs.readdirSync(dir);

        for (const file of files) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);

            if (stat.isDirectory()) {
                this.loadCommands(fullPath, prefix + file + '/');
            } else if (file.endsWith('.js')) {
                this.parseCommand(fullPath);
            }
        }
    }

    parseCommand(filePath) {
        const content = fs.readFileSync(filePath, 'utf8');
        const cmdMatch = content.match(/\/\*CMD([\s\S]*?)CMD\*\//);

        if (!cmdMatch) return;

        const header = cmdMatch[1];
        const code = content.substring(cmdMatch.index + cmdMatch[0].length);

        // Parse command metadata
        const commandMatch = header.match(/command:\s*(.+)/);
        const needReplyMatch = header.match(/need_reply:\s*(.+)/);
        const aliasesMatch = header.match(/aliases:\s*(.+)/);
        const answerMatch = header.match(/answer:\s*(.+)/);

        if (!commandMatch) return;

        const commandName = commandMatch[1].trim();
        const needReply = needReplyMatch ? needReplyMatch[1].trim() === 'true' : false;
        const aliases = aliasesMatch ? aliasesMatch[1].split(',').map(a => a.trim()).filter(Boolean) : [];
        const answer = answerMatch ? answerMatch[1].trim() : null;

        const commandData = {
            name: commandName,
            needReply,
            aliases,
            answer,
            code,
            filePath
        };

        // Register command and aliases
        this.commands[commandName] = commandData;
        aliases.forEach(alias => {
            this.commands[alias] = commandData;
        });
    }

    getCommand(trigger) {
        return this.commands[trigger];
    }

    getAllCommands() {
        return this.commands;
    }
}

module.exports = Loader;
