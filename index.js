const fs = require('fs');
const path = require('path');

// TP renewal reminders (send-tp-reminders command). Kept separate from CONFIG below so
// it can be validated before the WhatsApp client ever starts connecting.
const TP_REMINDER_CONFIG = {
    file: './tp.csv',
    templateFile: './config/tp-reminder-template.txt',
    countryCode: '91' // Prepended to 10-digit numbers that lack a country code
};

// Check for help command and validate commands first (before loading other dependencies)
const command = process.argv[2];
const validCommands = ['send-all', 'send-wa', 'send-telegram', 'send-wa-status', 'send-tp-reminders', 'wa-list', 'wa-find', 'clean-images', 'queue-status', 'clear-session', 'help', '-h', '--help'];

if (command === '-h' || command === '--help' || command === 'help' || !command) {
    console.log('Social Messenger - WhatsApp & Telegram\n');
    console.log('Usage: node index.js <command>\n');
    console.log('Commands:');
    console.log('  send-all             Send to WhatsApp status, groups, and Telegram (deletes content on success)');
    console.log('  send-wa              Send to WhatsApp groups only');
    console.log('  send-telegram        Send to Telegram groups only');
    console.log('  send-wa-status       Post images to your WhatsApp status only');
    console.log('  send-tp-reminders    Send personalized renewal reminders from tp.csv (add --dry-run to preview)');
    console.log('  wa-list              List all your WhatsApp groups');
    console.log('  wa-find <link>       Look up a group ID from its invite link (works even if wa-list misses it)');
    console.log('  queue-status         Show how many messages are queued');
    console.log('  clean-images         Delete content from queue or root folder');
    console.log('  clear-session        Delete the saved WhatsApp Web login session (fixes stuck/auth-timeout connections)');
    console.log('  help, -h             Show this help message\n');
    console.log('Queue Mode:');
    console.log('  Create queue/1/, queue/2/, etc. folders with e.jpg, t.jpg, english.txt, tamil.txt');
    console.log('  send-all will send from the lowest numbered folder and delete it on success');
    console.log('  Each successful send is recorded in the folder\'s .sent.json, so if anything fails,');
    console.log('  running send-all again retries only what failed (no duplicates to groups)\n');
    console.log('Examples:');
    console.log('  node index.js send-all');
    console.log('  node index.js send-telegram');
    console.log('  node index.js send-tp-reminders --dry-run');
    console.log('  node index.js queue-status');
    console.log('  node index.js clear-session');
    process.exit(0);
}

// Validate command before doing anything else
if (!validCommands.includes(command)) {
    console.log(`❌ Unknown command: "${command}"\n`);
    console.log('Run "node index.js help" to see available commands.');
    process.exit(1);
}

// Handle queue-status command without loading dependencies
if (command === 'queue-status') {
    const queuePath = './queue';

    console.log('📬 Queue Status\n');

    if (!fs.existsSync(queuePath)) {
        console.log('   Queue folder does not exist (using root folder mode)');
        console.log('   To use queue mode, create queue/1/, queue/2/, etc.\n');
    } else {
        const entries = fs.readdirSync(queuePath, { withFileTypes: true });
        const numericFolders = entries
            .filter(entry => entry.isDirectory() && /^\d+$/.test(entry.name))
            .map(entry => parseInt(entry.name, 10))
            .sort((a, b) => a - b);

        if (numericFolders.length === 0) {
            console.log('   📭 Queue is empty\n');
        } else {
            console.log(`   📬 ${numericFolders.length} message(s) queued\n`);
            console.log('   Folders: ' + numericFolders.join(', '));
            console.log(`\n   Next to send: queue/${numericFolders[0]}/\n`);

            const progressFile = path.join(queuePath, String(numericFolders[0]), '.sent.json');
            if (fs.existsSync(progressFile)) {
                try {
                    const done = Object.keys(JSON.parse(fs.readFileSync(progressFile, 'utf8')));
                    const statusDone = done.filter(k => k.startsWith('status:')).length;
                    const groupsDone = done.length - statusDone;
                    console.log(`   ⏯️  Partly sent already: ${statusDone} status post(s), ${groupsDone} group send(s)`);
                    console.log('      send-all will retry only what is left\n');
                } catch (error) {
                    console.log(`   ⚠️  ${progressFile} is unreadable (${error.message}) - send-all will refuse to run until it is fixed or deleted\n`);
                }
            }
        }
    }

    process.exit(0);
}

// Handle clean-images command without loading dependencies
if (command === 'clean-images') {
    const queuePath = './queue';
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const prefixes = ['e', 't'];

    console.log('🗑️  Cleaning up content...\n');

    // Check if queue folder exists
    if (fs.existsSync(queuePath)) {
        // Queue mode - delete the lowest numbered folder
        const entries = fs.readdirSync(queuePath, { withFileTypes: true });
        const numericFolders = entries
            .filter(entry => entry.isDirectory() && /^\d+$/.test(entry.name))
            .map(entry => parseInt(entry.name, 10))
            .sort((a, b) => a - b);

        if (numericFolders.length === 0) {
            console.log('   📭 Queue is empty - nothing to clean');
        } else {
            const folderToDelete = path.join(queuePath, numericFolders[0].toString());
            console.log(`   Deleting queue folder: ${folderToDelete}`);

            // Delete all files in the folder
            const files = fs.readdirSync(folderToDelete);
            for (const file of files) {
                fs.unlinkSync(path.join(folderToDelete, file));
                console.log(`   🗑️  Deleted: ${file}`);
            }

            // Remove the folder itself
            fs.rmdirSync(folderToDelete);
            console.log(`   🗑️  Removed folder: ${numericFolders[0]}/`);
        }
    } else {
        // Fallback mode - delete images from root
        let deletedCount = 0;
        const files = fs.readdirSync('.');

        for (const file of files) {
            const lower = file.toLowerCase();
            const name = path.parse(lower).name;
            const ext = path.parse(lower).ext;
            if (imageExtensions.includes(ext) && prefixes.includes(name)) {
                fs.unlinkSync(file);
                console.log(`   🗑️  Deleted: ${file}`);
                deletedCount++;
            }
        }

        if (deletedCount === 0) {
            console.log('   No content images found in root folder');
        }
    }

    console.log('\n✅ Done!');
    process.exit(0);
}

// Handle clear-session command without loading dependencies
if (command === 'clear-session') {
    console.log('🗑️  Clearing saved WhatsApp Web session...\n');

    const sessionPaths = ['./.wwebjs_auth', './.wwebjs_cache'];
    let deletedAny = false;

    for (const sessionPath of sessionPaths) {
        if (fs.existsSync(sessionPath)) {
            fs.rmSync(sessionPath, { recursive: true, force: true });
            console.log(`   🗑️  Deleted: ${sessionPath}`);
            deletedAny = true;
        }
    }

    if (!deletedAny) {
        console.log('   No saved session found - nothing to clear.');
    } else {
        console.log("\n✅ Done! You'll need to scan the QR code again on the next run.");
    }

    process.exit(0);
}

// Load dependencies only when needed
require('dotenv').config();
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const TelegramBot = require('node-telegram-bot-api');
const qrcode = require('qrcode-terminal');
const sharp = require('sharp');
const WA_JS_PATH = path.join(__dirname, 'node_modules/@wppconnect/wa-js/dist/wppconnect-wa.js');

// ============== CONFIGURATION ==============
const CONFIG = {
    // Delay between groups (in milliseconds)
    // Random delay between minDelay and maxDelay for safety
    minDelay: 15000,  // 15 seconds minimum
    maxDelay: 30000,  // 30 seconds maximum

    // Telegram Bot Token (get from @BotFather on Telegram)
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || 'YOUR_BOT_TOKEN_HERE',

    // Queue folder for multiple messages (optional - falls back to root if not present)
    queueFolder: './queue',

    // Language configurations (ordered - English first, then Tamil)
    // Content files: e.jpg/e.png for English, t.jpg/t.png for Tamil
    // Message files: english.txt, tamil.txt
    languages: [
        {
            name: 'english',
            groupListFile: './config/groups-english-list.json',
            messageFile: 'english.txt',
            imagePrefix: 'e',
            telegramGroupListFile: './config/telegram-groups-english-list.json'
        },
        {
            name: 'tamil',
            groupListFile: './config/groups-tamil-list.json',
            messageFile: 'tamil.txt',
            imagePrefix: 't',
            telegramGroupListFile: './config/telegram-groups-tamil-list.json'
        }
    ]
};

// ============== MAIN CODE ==============
// WPP must be injected before WhatsApp Web loads so it can hook the module loader.
// Skipped on the /login/ route: wa-js breaks WhatsApp's lightweight QR page there (socket stays OPENING).
const wppCode = `if (!location.pathname.startsWith('/login')) {\n${fs.readFileSync(WA_JS_PATH, 'utf8')}\n}`;
let loggedInWithQr = false;

const client = new Client({
    authStrategy: new LocalAuth(),
    bypassCSP: true,
    evalOnNewDoc: wppCode,
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        protocolTimeout: 180000
    }
});

// Initialize Telegram Bot (only if token is configured)
let telegramBot = null;
function initTelegramBot() {
    if (CONFIG.telegramBotToken && CONFIG.telegramBotToken !== 'YOUR_BOT_TOKEN_HERE') {
        telegramBot = new TelegramBot(CONFIG.telegramBotToken, { polling: false });
        console.log('✅ Telegram bot initialized');
        return true;
    }
    console.log('⚠️  Telegram bot token not configured - skipping Telegram');
    return false;
}

// Loading spinner for initialization
let spinnerInterval = null;
const isTTY = process.stdout.isTTY;
function startSpinner(message) {
    if (!isTTY) return;
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    let i = 0;
    process.stdout.write(`${message} ${frames[0]}`);
    spinnerInterval = setInterval(() => {
        i = (i + 1) % frames.length;
        process.stdout.clearLine(0);
        process.stdout.cursorTo(0);
        process.stdout.write(`${message} ${frames[i]}`);
    }, 80);
}

function stopSpinner(successMessage) {
    if (spinnerInterval) {
        clearInterval(spinnerInterval);
        spinnerInterval = null;
        if (isTTY) {
            process.stdout.clearLine(0);
            process.stdout.cursorTo(0);
        }
        if (successMessage) {
            console.log(successMessage);
        }
    } else if (successMessage) {
        console.log(successMessage);
    }
}

// Generate random delay for safety
function getRandomDelay() {
    return Math.floor(Math.random() * (CONFIG.maxDelay - CONFIG.minDelay + 1)) + CONFIG.minDelay;
}

// Sleep function
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Get content folder (queue mode or fallback to root)
// Returns: { folder: string|null, isQueue: boolean }
function getContentFolder() {
    const queuePath = CONFIG.queueFolder;

    // Check if queue folder exists
    if (!fs.existsSync(queuePath)) {
        // No queue folder - use root directory (fallback mode)
        return { folder: '.', isQueue: false };
    }

    // Queue folder exists - find lowest numbered subfolder
    const entries = fs.readdirSync(queuePath, { withFileTypes: true });
    const numericFolders = entries
        .filter(entry => entry.isDirectory() && /^\d+$/.test(entry.name))
        .map(entry => parseInt(entry.name, 10))
        .sort((a, b) => a - b);

    if (numericFolders.length === 0) {
        // Queue folder exists but is empty
        return { folder: null, isQueue: true };
    }

    // Return the lowest numbered folder
    const lowestFolder = path.join(queuePath, numericFolders[0].toString());
    return { folder: lowestFolder, isQueue: true };
}

// Get queue status (for queue-status command)
function getQueueStatus() {
    const queuePath = CONFIG.queueFolder;

    if (!fs.existsSync(queuePath)) {
        return { exists: false, count: 0, folders: [] };
    }

    const entries = fs.readdirSync(queuePath, { withFileTypes: true });
    const numericFolders = entries
        .filter(entry => entry.isDirectory() && /^\d+$/.test(entry.name))
        .map(entry => parseInt(entry.name, 10))
        .sort((a, b) => a - b);

    return {
        exists: true,
        count: numericFolders.length,
        folders: numericFolders
    };
}

// Delete a queue folder entirely
function deleteQueueFolder(folderPath) {
    if (!fs.existsSync(folderPath)) {
        return;
    }

    // Delete all files in the folder first
    const files = fs.readdirSync(folderPath);
    for (const file of files) {
        fs.unlinkSync(path.join(folderPath, file));
    }

    // Remove the folder itself
    fs.rmdirSync(folderPath);
    console.log(`   🗑️  Deleted queue folder: ${path.basename(folderPath)}`);
}

// ============== SEND PROGRESS (queue mode) ==============
// Each queue folder keeps a .sent.json recording every status/group that already received
// its content. Reruns skip those, so when one step fails (e.g. the status post) only that
// step is retried instead of re-sending to every group. The file is deleted with the folder.
// Root (fallback) mode is not tracked.
const PROGRESS_FILE = '.sent.json';
const progressCache = new Map();

function isQueueFolder(folder) {
    return path.resolve(path.dirname(folder)) === path.resolve(CONFIG.queueFolder);
}

function loadProgress(folder) {
    if (!progressCache.has(folder)) {
        const file = path.join(folder, PROGRESS_FILE);
        let sent = {};
        if (fs.existsSync(file)) {
            try {
                sent = JSON.parse(fs.readFileSync(file, 'utf8'));
            } catch (error) {
                // Refuse to guess: treating it as empty would re-send to every group
                console.log(`❌ Cannot read ${file}: ${error.message}`);
                console.log('   Fix or delete that file, then run again.');
                process.exit(1);
            }
        }
        progressCache.set(folder, sent);
    }
    return progressCache.get(folder);
}

function isAlreadySent(folder, key) {
    return isQueueFolder(folder) && Boolean(loadProgress(folder)[key]);
}

function markSent(folder, key) {
    if (!isQueueFolder(folder)) return;
    const sent = loadProgress(folder);
    sent[key] = new Date().toISOString();
    fs.writeFileSync(path.join(folder, PROGRESS_FILE), JSON.stringify(sent, null, 2));
}

const progressKey = {
    status: (lang) => `status:${lang}`,
    whatsapp: (lang, group) => `whatsapp:${lang}:${group.id}`,
    telegram: (lang, group) => `telegram:${lang}:${group.chatId}${group.topicId ? `/${group.topicId}` : ''}`
};

// Get chats with retry (WhatsApp internal data may not be ready immediately after 'ready' event)
async function getChatsWithRetry(maxRetries = 5, delayMs = 3000) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const chats = await client.getChats();
            return chats;
        } catch (error) {
            if (attempt < maxRetries) {
                console.log(`⚠️  getChats failed (attempt ${attempt}/${maxRetries}): ${error.message}`);
                console.log(`   Retrying in ${Math.round(delayMs / 1000)} seconds...`);
                await sleep(delayMs);
            } else {
                throw error;
            }
        }
    }
}

// Find image file in a folder by prefix (e.g., prefix 'e' matches e.jpg, e.png, e.jpeg, e.webp)
// Fallback: matches pattern like 88E-PER.jpg where part before '-' ends with the prefix letter (E/T)
// On fallback match, renames the file to the standard name (e.jpg / t.jpg) before returning.
function findImageInFolder(folder, prefix) {
    if (!fs.existsSync(folder)) {
        return null;
    }

    const imageExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
    const files = fs.readdirSync(folder);

    // Primary: exact prefix match (e.jpg, t.jpg, etc.)
    const imageFile = files.find(file => {
        const lower = file.toLowerCase();
        const name = path.parse(lower).name;
        const ext = path.parse(lower).ext;
        return name === prefix && imageExtensions.includes(ext);
    });

    if (imageFile) {
        return path.join(folder, imageFile);
    }

    // Fallback: pattern where filename before '-' ends with the prefix letter (case-insensitive)
    // e.g. 88E-PER.jpg → English (prefix 'e'), 88T-PER.jpg → Tamil (prefix 't')
    const fallbackFile = files.find(file => {
        const lower = file.toLowerCase();
        const { name, ext } = path.parse(lower);
        if (!imageExtensions.includes(ext)) return false;
        const hyphenIdx = name.indexOf('-');
        if (hyphenIdx === -1) return false;
        return name.slice(0, hyphenIdx).endsWith(prefix);
    });

    if (fallbackFile) {
        const ext = path.extname(fallbackFile).toLowerCase() || '.jpg';
        const newName = prefix + ext;
        const oldPath = path.join(folder, fallbackFile);
        const newPath = path.join(folder, newName);
        fs.renameSync(oldPath, newPath);
        console.log(`   🔄 Renamed ${fallbackFile} → ${newName}`);
        return newPath;
    }

    return null;
}

// Delete image files in a folder matching a prefix (keeps .txt files and other prefixes)
function deleteImagesInFolder(folder, prefix) {
    if (!fs.existsSync(folder)) {
        return;
    }

    const files = fs.readdirSync(folder);
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

    for (const file of files) {
        const lower = file.toLowerCase();
        const name = path.parse(lower).name;
        const ext = path.parse(lower).ext;
        if (imageExtensions.includes(ext) && name === prefix) {
            const filePath = path.join(folder, file);
            fs.unlinkSync(filePath);
            console.log(`   🗑️  Deleted: ${file}`);
        }
    }
}

// Upscale image to meet HD requirements (2560px width minimum)
async function upscaleImageForHD(imagePath) {
    const metadata = await sharp(imagePath).metadata();
    const currentWidth = metadata.width;

    // If already wide enough for HD, return original
    if (currentWidth >= 2560) {
        console.log(`   📏 Image is ${currentWidth}px wide - HD ready`);
        return imagePath;
    }

    // Calculate new dimensions maintaining aspect ratio
    const targetWidth = 2560;
    const scale = targetWidth / currentWidth;
    const targetHeight = Math.round(metadata.height * scale);

    console.log(`   📏 Upscaling from ${currentWidth}x${metadata.height}px to ${targetWidth}x${targetHeight}px`);

    // Create upscaled version (preserve original format)
    const ext = path.extname(imagePath);
    const base = imagePath.slice(0, -ext.length);
    const tempPath = `${base}-hd${ext}`;
    let pipeline = sharp(imagePath)
        .resize(targetWidth, targetHeight, {
            fit: 'contain',
            kernel: 'lanczos3' // High-quality upscaling algorithm
        });
    if (ext.toLowerCase() === '.png') {
        pipeline = pipeline.png({ quality: 95 });
    } else {
        pipeline = pipeline.jpeg({ quality: 95 });
    }
    await pipeline.toFile(tempPath);

    return tempPath;
}

// Validate language configuration files
// folder: the content folder to check (from getContentFolder())
function validateLanguageConfig(lang, config, folder) {
    const errors = [];

    // Check group list file
    if (!fs.existsSync(config.groupListFile)) {
        errors.push(`❌ Group list file not found: ${config.groupListFile}`);
    }

    // Check folder exists
    if (!fs.existsSync(folder)) {
        errors.push(`❌ Content folder not found: ${folder}`);
    } else {
        // Check for image file by prefix
        const imagePath = findImageInFolder(folder, config.imagePrefix);
        if (!imagePath) {
            errors.push(`❌ No image file found for prefix '${config.imagePrefix}' in: ${folder}`);
        }

        // Check for message file
        const messagePath = path.join(folder, config.messageFile);
        if (!fs.existsSync(messagePath)) {
            errors.push(`❌ Message file not found: ${messagePath}`);
        } else {
            const messageText = fs.readFileSync(messagePath, 'utf8').trim();
            if (!messageText) {
                errors.push(`❌ Message file is empty: ${messagePath}`);
            }
        }
    }

    return errors;
}

// Display QR code for login
client.on('qr', (qr) => {
    loggedInWithQr = true;
    stopSpinner();
    console.log('\n📱 Scan this QR code with WhatsApp:\n');
    qrcode.generate(qr, { small: true });
    console.log('\nOpen WhatsApp > Settings > Linked Devices > Link a Device\n');
    startSpinner('   Waiting for scan');
});

// When authenticated (use 'once' to prevent duplicate messages)
client.once('authenticated', () => {
    stopSpinner('✅ Authenticated successfully!');
    startSpinner('   Loading WhatsApp data');
});

// When ready (use 'once' to prevent multiple executions if event fires multiple times)
client.once('ready', async () => {
    stopSpinner('✅ WhatsApp client is ready!\n');

    // Verify WPP loaded (injected via evalOnNewDoc before WhatsApp Web)
    const wppReady = await client.pupPage.evaluate(() => !!(window.WPP && window.WPP.status));
    if (!wppReady && loggedInWithQr) {
        console.log('✅ Logged in and session saved. Please run the same command again to continue.');
        await client.destroy();
        process.exit(0);
    }
    if (!wppReady) throw new Error('WA-JS failed to initialize — was not injected before page load');
    console.log('✅ WA-JS ready!\n');

    // Initialize Telegram bot
    const telegramReady = initTelegramBot();

    // Check command line argument
    const command = process.argv[2];

    if (command === 'wa-list') {
        await listGroups();
    } else if (command === 'wa-find') {
        await findGroupByInvite(process.argv[3]);
    } else if (command === 'send-all') {
        // Get content folder (queue mode or fallback)
        const { folder: contentFolder, isQueue } = getContentFolder();

        if (contentFolder === null) {
            console.log('📭 Queue folder is empty - no messages to send.');
        } else {
            if (isQueue) {
                console.log(`📬 Queue mode: Sending from ${contentFolder}\n`);
            }

            let allSuccess = true;

            // Send to WhatsApp status first
            const statusSuccess = await sendToStatus(contentFolder);
            if (!statusSuccess) allSuccess = false;

            // Send to WhatsApp groups
            const waSuccess = await sendToAllLanguages(contentFolder);
            if (!waSuccess) allSuccess = false;

            // Also send to Telegram if configured
            if (telegramReady) {
                const telegramSuccess = await sendToAllTelegramLanguages(contentFolder);
                if (!telegramSuccess) allSuccess = false;
            }

            // Cleanup on success
            if (allSuccess) {
                if (isQueue) {
                    console.log('\n🗑️  Cleaning up queue folder...');
                    deleteQueueFolder(contentFolder);
                } else {
                    console.log('\n🗑️  Cleaning up images...');
                    for (const langConfig of CONFIG.languages) {
                        deleteImagesInFolder(contentFolder, langConfig.imagePrefix);
                    }
                    console.log('🗑️  Clearing text files...');
                    for (const langConfig of CONFIG.languages) {
                        const txtPath = path.join(contentFolder, langConfig.messageFile);
                        if (fs.existsSync(txtPath)) {
                            fs.writeFileSync(txtPath, '');
                            console.log(`   🗑️  Cleared: ${langConfig.messageFile}`);
                        }
                    }
                }
                console.log('✅ Cleanup complete!');
            } else {
                console.log('\n⚠️  Some sends failed - content NOT deleted');
            }
        }
    } else if (command === 'send-wa') {
        // Get content folder (queue mode or fallback)
        const { folder: contentFolder, isQueue } = getContentFolder();

        if (contentFolder === null) {
            console.log('📭 Queue folder is empty - no messages to send.');
        } else {
            if (isQueue) {
                console.log(`📬 Queue mode: Sending from ${contentFolder}\n`);
            }
            // Send to WhatsApp groups only (no cleanup - use send-all for that)
            await sendToAllLanguages(contentFolder);
        }
    } else if (command === 'send-telegram') {
        // Get content folder (queue mode or fallback)
        const { folder: contentFolder, isQueue } = getContentFolder();

        if (contentFolder === null) {
            console.log('📭 Queue folder is empty - no messages to send.');
        } else {
            if (isQueue) {
                console.log(`📬 Queue mode: Sending from ${contentFolder}\n`);
            }
            if (telegramReady) {
                await sendToAllTelegramLanguages(contentFolder);
            } else {
                console.log('❌ Telegram bot not configured. Set TELEGRAM_BOT_TOKEN environment variable.');
            }
        }
    } else if (command === 'send-wa-status') {
        // Get content folder (queue mode or fallback)
        const { folder: contentFolder, isQueue } = getContentFolder();

        if (contentFolder === null) {
            console.log('📭 Queue folder is empty - no messages to send.');
        } else {
            if (isQueue) {
                console.log(`📬 Queue mode: Sending from ${contentFolder}\n`);
            }
            await sendToStatus(contentFolder);
        }
    } else if (command === 'send-tp-reminders') {
        await sendTpReminders(false);
    } else {
        console.log('Usage:');
        console.log('  node index.js send-all             - Send to WhatsApp status, groups, and Telegram');
        console.log('  node index.js send-wa              - Send to WhatsApp groups only');
        console.log('  node index.js send-telegram        - Send to Telegram groups only');
        console.log('  node index.js send-wa-status       - Post images to your WhatsApp status');
        console.log('  node index.js send-tp-reminders    - Send renewal reminders from tp.csv (add --dry-run to preview)');
        console.log('  node index.js wa-list              - List all your WhatsApp groups');
        console.log('  node index.js queue-status         - Show queued message count');
    }

    // Keep running for a bit then exit
    setTimeout(() => {
        console.log('\n👋 Done! Exiting...');
        process.exit(0);
    }, 5000);
});

// List all groups
async function listGroups() {
    console.log('📋 Fetching your groups...\n');

    // Collect all IDs already in config files
    const configuredIds = new Set();
    for (const langConfig of CONFIG.languages) {
        if (fs.existsSync(langConfig.groupListFile)) {
            const entries = JSON.parse(fs.readFileSync(langConfig.groupListFile, 'utf8'));
            entries.forEach(e => configuredIds.add(e.id));
        }
    }

    const chats = await getChatsWithRetry();
    const groups = chats.filter(chat => chat.isGroup);

    const newGroups = groups.filter(g => !configuredIds.has(g.id._serialized));

    console.log(`Found ${groups.length} groups (${newGroups.length} not in any config):\n`);
    console.log('─'.repeat(60));

    groups.forEach((group, index) => {
        const isNew = !configuredIds.has(group.id._serialized);
        const tag = isNew ? '  *** NEW ***' : '';
        console.log(`${index + 1}.${tag} ${group.name}`);
        console.log(`   ID: ${group.id._serialized}`);
        console.log('');
    });

    console.log('─'.repeat(60));

    if (newGroups.length > 0) {
        console.log(`\n✨ ${newGroups.length} group(s) not yet in any config:\n`);
        newGroups.forEach(g => {
            console.log(`   Name: ${g.name}`);
            console.log(`   ID:   ${g.id._serialized}`);
            console.log('');
        });
    }

    // Save to file for reference
    const groupList = groups.map(g => ({
        name: g.name,
        id: g.id._serialized,
        inConfig: configuredIds.has(g.id._serialized)
    }));
    fs.writeFileSync('./config/groups-list.json', JSON.stringify(groupList, null, 2));
    console.log('📁 Full group list saved to config/groups-list.json');
}

// Resolve a group's ID from its invite link/code, even if it hasn't synced into wa-list yet
async function findGroupByInvite(linkOrCode) {
    if (!linkOrCode) {
        console.log('❌ Usage: node index.js wa-find <invite-link-or-code>');
        console.log('   Get the link from: Group info > Invite to group via link');
        return;
    }

    const inviteCode = linkOrCode.trim().replace(/^https?:\/\/chat\.whatsapp\.com\//, '').replace(/\/$/, '');

    console.log(`🔍 Looking up group for invite code: ${inviteCode}\n`);
    try {
        const info = await client.getInviteInfo(inviteCode);
        console.log(`✅ Name: ${info.subject}`);
        console.log(`   ID:   ${info.id._serialized}`);
        console.log(`   Members: ${info.size}`);
    } catch (error) {
        console.log('❌ Could not resolve invite:', error.message || error);
        console.log('   Make sure the link is current (invite links can be reset/expired).');
    }
}

// Send images to WhatsApp Status using WPP.status.sendImageStatus (wppconnect/wa-js)
async function sendToStatus(contentFolder) {
    console.log('📸 Posting images to WhatsApp Status...\n');
    console.log('🔍 Validating configurations...\n');

    let hasErrors = false;

    // Validate all language configurations
    for (const langConfig of CONFIG.languages) {
        console.log(`Checking ${langConfig.name.toUpperCase()} configuration:`);
        const errors = validateLanguageConfig(langConfig.name, langConfig, contentFolder);

        if (errors.length > 0) {
            hasErrors = true;
            errors.forEach(error => console.log(`  ${error}`));
        } else {
            console.log(`  ✅ All files found for ${langConfig.name}`);
        }
        console.log('');
    }

    if (hasErrors) {
        console.log('❌ Please fix the above errors before posting to status.');
        return false;
    }

    console.log('✅ All configurations validated successfully!\n');
    console.log('📤 Posting to status...\n');

    await client.pupPage.evaluate(installStatusReshareHook);
    const reshareCount = () => client.pupPage.evaluate(() => window.__statusReshareCount || 0);

    let allSuccess = true;

    // Post each language status (Tamil first, then English)
    const statusOrder = [...CONFIG.languages].reverse();
    for (const langConfig of statusOrder) {
        console.log('═'.repeat(60));
        console.log(`📨 Posting ${langConfig.name.toUpperCase()} status`);
        console.log('═'.repeat(60));

        if (isAlreadySent(contentFolder, progressKey.status(langConfig.name))) {
            console.log('⏭️  Already posted in an earlier run - skipping\n');
            continue;
        }

        const imagePath = findImageInFolder(contentFolder, langConfig.imagePrefix);
        let hdImagePath = imagePath;

        try {
            console.log(`📷 Image: ${path.basename(imagePath)}`);

            // Upscale image for HD quality
            hdImagePath = await upscaleImageForHD(imagePath);

            // Read image as base64 data URL for WPP.status.sendImageStatus
            const imageBuffer = fs.readFileSync(hdImagePath);
            const ext = path.extname(hdImagePath).toLowerCase();
            const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';
            const base64DataUrl = `data:${mimeType};base64,${imageBuffer.toString('base64')}`;

            const reshareCountBefore = await reshareCount();
            let ack;
            for (let attempt = 1; ; attempt++) {
                console.log(`📝 Posting image to status via WPP${attempt > 1 ? ` (attempt ${attempt}/${STATUS_MAX_ATTEMPTS})` : ''}...`);
                try {
                    ack = await postImageStatus(base64DataUrl);
                    break;
                } catch (error) {
                    if (attempt >= STATUS_MAX_ATTEMPTS) throw error;
                    console.log(`   ⚠️  ${error.message}`);
                    console.log('   🔁 Retrying in 10 seconds...');
                    await sleep(10000);
                }
            }

            console.log(`✅ ${langConfig.name.toUpperCase()} status posted - confirmed by WhatsApp server (ack ${ack})`);
            console.log((await reshareCount()) > reshareCountBefore
                ? '   🔁 Viewers can reshare it\n'
                : '   ⚠️  Posted without the share option - WhatsApp Web may have changed\n');
            markSent(contentFolder, progressKey.status(langConfig.name));
        } catch (error) {
            console.log(`❌ Failed to post ${langConfig.name} status: ${error.message}\n`);
            allSuccess = false;
        } finally {
            // Clean up temporary upscaled file (also on failure)
            if (hdImagePath && hdImagePath !== imagePath && fs.existsSync(hdImagePath)) {
                fs.unlinkSync(hdImagePath);
                console.log(`   🗑️  Cleaned up temporary HD file\n`);
            }
        }

        // Wait a bit between status posts
        if (langConfig !== statusOrder[statusOrder.length - 1]) {
            console.log('⏳ Waiting 5 seconds before next status...\n');
            await sleep(5000);
        }
    }

    console.log(allSuccess ? '✅ All statuses posted!' : '⚠️  Some statuses failed to post');
    return allSuccess;
}

const STATUS_MAX_ATTEMPTS = 2;
const STATUS_CONFIRM_TIMEOUT_MS = 180000;

// Runs inside the WhatsApp Web page. The phone's "allow sharing" sends a status with
// canBeReshared=true, but WhatsApp Web hard-codes it to false on every status it posts, so flip
// it just before WhatsApp builds the outgoing message, and count the statuses that really went
// out with the flag so the caller can report it.
function installStatusReshareHook() {
    let outgoing = null;
    try {
        outgoing = window.require('WAWebOutgoingMessage');
    } catch (error) {
        // Module renamed by a WhatsApp Web update: statuses still post, just without the share option
    }
    const original = outgoing && outgoing.createOutgoingMessageProtobuf;
    if (typeof original !== 'function' || !outgoing.OutgoingMessageOriginType) return;

    const hasReshareFlag = (node, depth) => {
        if (!node || typeof node !== 'object' || ArrayBuffer.isView(node) || depth > 5) return false;
        if (node.featureEligibilities && node.featureEligibilities.canBeReshared === true) return true;
        return Object.values(node).some(value => hasReshareFlag(value, depth + 1));
    };

    window.__statusReshareCount = 0;
    outgoing.createOutgoingMessageProtobuf = function (origin, record) {
        const msg = record && record.data;
        const ourStatus = origin === outgoing.OutgoingMessageOriginType.Status && msg && msg.canBeReshared === false;
        if (ourStatus) msg.canBeReshared = true;
        const proto = original.apply(this, arguments);
        if (ourStatus && hasReshareFlag(proto, 0)) window.__statusReshareCount++;
        return proto;
    };
}

// Post one image to WhatsApp Status and wait until WhatsApp's SERVER has acknowledged it
// (message ack > 0). Returns that ack; throws if it never arrives.
// The new status showing up in our own status list is NOT proof it posted: WhatsApp Web adds
// it there before the upload finishes, and if the upload then fails, nobody ever sees it.
async function postImageStatus(dataUrl) {
    const myStatusMsgs = () => client.pupPage.evaluate(async () => {
        const status = await WPP.status.getMyStatus();
        const msgs = status ? status.getAllMsgs() : [];
        return msgs.map(m => ({ id: m.id.toString(), ack: m.ack }));
    });

    const baselineIds = new Set((await myStatusMsgs()).map(m => m.id));

    // Fire without awaiting inside the page; we poll for the outcome below
    await client.pupPage.evaluate((url) => {
        window.__wppStatusResult = { done: false, error: null, ack: null };
        WPP.status.sendImageStatus(url)
            .then((r) => { window.__wppStatusResult = { done: true, error: null, ack: r && r.ack }; })
            .catch((e) => { window.__wppStatusResult = { done: true, error: e.message || String(e), ack: null }; });
    }, dataUrl);

    // wa-js itself resolves only after the server ack, but gives up after ~30s. A slow upload
    // can still land after that, so keep watching the new status message's own ack until our
    // deadline before calling it a failure.
    const deadline = Date.now() + STATUS_CONFIRM_TIMEOUT_MS;
    let wppError = null;
    let lastAck = null;
    while (Date.now() < deadline) {
        const result = await client.pupPage.evaluate(() => window.__wppStatusResult);
        if (result.done && !result.error) return result.ack;
        if (result.done) wppError = result.error;

        const fresh = (await myStatusMsgs()).filter(m => !baselineIds.has(m.id));
        if (fresh.length > 0) {
            lastAck = Math.max(...fresh.map(m => m.ack));
            if (lastAck > 0) return lastAck;
            if (lastAck < 0) throw new Error(`WhatsApp rejected the status upload (ack ${lastAck})`);
        } else if (wppError) {
            throw new Error(wppError); // failed before WhatsApp even created the status
        }

        await sleep(3000);
    }

    const detail = lastAck === null ? 'status was never created' : `stuck at ack ${lastAck}, upload not confirmed`;
    throw new Error(`No server confirmation after ${STATUS_CONFIRM_TIMEOUT_MS / 60000} minutes (${detail}${wppError ? `; wa-js: ${wppError}` : ''})`);
}

// Send to all language groups
async function sendToAllLanguages(contentFolder) {
    console.log('🔍 Validating configurations...\n');

    let hasErrors = false;
    const validationResults = {};

    // Validate all language configurations
    for (const langConfig of CONFIG.languages) {
        console.log(`Checking ${langConfig.name.toUpperCase()} configuration:`);
        const errors = validateLanguageConfig(langConfig.name, langConfig, contentFolder);

        if (errors.length > 0) {
            hasErrors = true;
            errors.forEach(error => console.log(`  ${error}`));
            validationResults[langConfig.name] = { valid: false, errors };
        } else {
            console.log(`  ✅ All files found for ${langConfig.name}`);
            validationResults[langConfig.name] = { valid: true };
        }
        console.log('');
    }

    if (hasErrors) {
        console.log('❌ Please fix the above errors before sending messages.');
        return false;
    }

    console.log('✅ All configurations validated successfully!\n');
    console.log('📤 Starting to send messages...\n');

    let allSuccess = true;

    // Send to each language (English first, then Tamil)
    for (const langConfig of CONFIG.languages) {
        console.log('═'.repeat(60));
        console.log(`📨 Sending ${langConfig.name.toUpperCase()} messages`);
        console.log('═'.repeat(60));

        const success = await sendToLanguageGroups(langConfig.name, langConfig, contentFolder);
        if (!success) allSuccess = false;
        console.log('');
    }

    console.log(allSuccess ? '✅ All messages sent!' : '⚠️  Some WhatsApp group sends failed');
    return allSuccess;
}

// Send to groups for a specific language (sends directly by group ID from config)
async function sendToLanguageGroups(lang, config, contentFolder) {
    // Load group list for this language, minus groups that got it in an earlier run
    const allGroups = JSON.parse(fs.readFileSync(config.groupListFile, 'utf8'));
    const groupList = allGroups.filter(g => !isAlreadySent(contentFolder, progressKey.whatsapp(lang, g)));
    const alreadySent = allGroups.length - groupList.length;

    if (groupList.length === 0) {
        console.log(`⏭️  Already sent to all ${allGroups.length} groups in an earlier run - skipping`);
        return true;
    }

    // Find image file by prefix and upscale for HD quality
    const imagePath = findImageInFolder(contentFolder, config.imagePrefix);
    console.log(`\n📷 Image: ${path.basename(imagePath)}`);

    // Upscale image for HD quality
    const hdImagePath = await upscaleImageForHD(imagePath);
    const media = MessageMedia.fromFilePath(hdImagePath);

    // Read message text
    const messagePath = path.join(contentFolder, config.messageFile);
    const messageText = fs.readFileSync(messagePath, 'utf8').trim();

    console.log(`\n📝 Message preview:`);
    console.log('─'.repeat(40));
    console.log(messageText.substring(0, 100) + (messageText.length > 100 ? '...' : ''));
    console.log('─'.repeat(40));

    const skippedNote = alreadySent > 0 ? ` (skipping ${alreadySent} already sent in an earlier run)` : '';
    console.log(`📱 Sending to ${groupList.length} groups${skippedNote}\n`);

    // Send to each group directly by ID
    let successCount = 0;
    for (let i = 0; i < groupList.length; i++) {
        const group = groupList[i];

        try {
            console.log(`[${i + 1}/${groupList.length}] Sending to: ${group.name}`);

            // Send Image with Caption (as a single message)
            // sendSeen: false to avoid markedUnread bug in whatsapp-web.js
            console.log(`   📷 Sending image with caption...`);
            await client.sendMessage(group.id, media, {
                caption: messageText,
                sendSeen: false
            });

            console.log(`   ✅ Sent successfully!`);
            markSent(contentFolder, progressKey.whatsapp(lang, group));
            successCount++;

            // Random delay before next group (except for last one)
            if (i < groupList.length - 1) {
                const delay = getRandomDelay();
                console.log(`   ⏳ Waiting ${Math.round(delay/1000)} seconds before next group...\n`);
                await sleep(delay);
            }
        } catch (error) {
            console.log(`   ❌ Failed: ${error.message}`);
        }
    }

    // Clean up temporary upscaled file if created
    if (hdImagePath !== imagePath && fs.existsSync(hdImagePath)) {
        fs.unlinkSync(hdImagePath);
        console.log(`🗑️  Cleaned up temporary HD file`);
    }

    console.log(`\n✅ ${lang.toUpperCase()}: Sent to ${successCount}/${groupList.length} groups`);

    // Return true only if all groups received the message
    return successCount === groupList.length;
}

// ============== TELEGRAM FUNCTIONS ==============

// Convert WhatsApp formatting to Telegram Markdown
function convertWhatsAppToTelegram(text) {
    // Convert triple backticks to italic (underscore) for Telegram
    // ```text``` -> _text_
    return text.replace(/```([^`]+)```/g, '_$1_');
}

// Validate Telegram configuration for a language
// folder: the content folder to check (from getContentFolder())
function validateTelegramConfig(lang, config, folder) {
    const errors = [];

    // Check telegram group list file
    if (!config.telegramGroupListFile) {
        errors.push(`❌ Telegram group list file not configured for ${lang}`);
        return errors;
    }

    if (!fs.existsSync(config.telegramGroupListFile)) {
        errors.push(`❌ Telegram group list file not found: ${config.telegramGroupListFile}`);
        return errors;
    }

    // Check folder exists (same as WhatsApp - shares content)
    if (!fs.existsSync(folder)) {
        errors.push(`❌ Content folder not found: ${folder}`);
    } else {
        // Check for image file by prefix
        const imagePath = findImageInFolder(folder, config.imagePrefix);
        if (!imagePath) {
            errors.push(`❌ No image file found for prefix '${config.imagePrefix}' in: ${folder}`);
        }

        // Check for message file
        const messagePath = path.join(folder, config.messageFile);
        if (!fs.existsSync(messagePath)) {
            errors.push(`❌ Message file not found: ${messagePath}`);
        } else {
            const messageText = fs.readFileSync(messagePath, 'utf8').trim();
            if (!messageText) {
                errors.push(`❌ Message file is empty: ${messagePath}`);
            }
        }
    }

    return errors;
}

// Send to all Telegram groups for all languages
async function sendToAllTelegramLanguages(contentFolder) {
    console.log('\n📱 TELEGRAM MESSAGING\n');
    console.log('🔍 Validating Telegram configurations...\n');

    let hasErrors = false;

    // Validate all language configurations for Telegram
    for (const langConfig of CONFIG.languages) {
        if (!langConfig.telegramGroupListFile) {
            console.log(`⚠️  ${langConfig.name.toUpperCase()}: No Telegram group list configured - skipping`);
            continue;
        }

        console.log(`Checking ${langConfig.name.toUpperCase()} Telegram configuration:`);
        const errors = validateTelegramConfig(langConfig.name, langConfig, contentFolder);

        if (errors.length > 0) {
            hasErrors = true;
            errors.forEach(error => console.log(`  ${error}`));
        } else {
            console.log(`  ✅ All files found for ${langConfig.name} Telegram`);
        }
        console.log('');
    }

    if (hasErrors) {
        console.log('❌ Please fix the above Telegram errors before sending messages.');
        return false;
    }

    console.log('✅ All Telegram configurations validated successfully!\n');
    console.log('📤 Starting to send Telegram messages...\n');

    let allSuccess = true;

    // Send to each language
    for (const langConfig of CONFIG.languages) {
        if (!langConfig.telegramGroupListFile || !fs.existsSync(langConfig.telegramGroupListFile)) {
            continue;
        }

        console.log('═'.repeat(60));
        console.log(`📨 Sending ${langConfig.name.toUpperCase()} Telegram messages`);
        console.log('═'.repeat(60));

        const success = await sendToTelegramGroups(langConfig.name, langConfig, contentFolder);
        if (!success) allSuccess = false;
        console.log('');
    }

    console.log(allSuccess ? '✅ All Telegram messages sent!' : '⚠️  Some Telegram sends failed');
    return allSuccess;
}

// Send to Telegram groups for a specific language
async function sendToTelegramGroups(lang, config, contentFolder) {
    // Load Telegram group list for this language, minus groups that got it in an earlier run
    const allGroups = JSON.parse(fs.readFileSync(config.telegramGroupListFile, 'utf8'));

    if (allGroups.length === 0) {
        console.log(`⚠️  No Telegram groups configured for ${lang}`);
        return true; // No groups to send to, consider it success
    }

    const groupList = allGroups.filter(g => !isAlreadySent(contentFolder, progressKey.telegram(lang, g)));
    const alreadySent = allGroups.length - groupList.length;

    if (groupList.length === 0) {
        console.log(`⏭️  Already sent to all ${allGroups.length} Telegram groups in an earlier run - skipping`);
        return true;
    }

    // Find image file by prefix
    const imagePath = findImageInFolder(contentFolder, config.imagePrefix);
    console.log(`\n📷 Image: ${path.basename(imagePath)}`);

    // Read message text
    const messagePath = path.join(contentFolder, config.messageFile);
    const messageText = fs.readFileSync(messagePath, 'utf8').trim();

    console.log(`\n📝 Message preview:`);
    console.log('─'.repeat(40));
    console.log(messageText.substring(0, 100) + (messageText.length > 100 ? '...' : ''));
    console.log('─'.repeat(40));

    const skippedNote = alreadySent > 0 ? ` (skipping ${alreadySent} already sent in an earlier run)` : '';
    console.log(`\n📱 Sending to ${groupList.length} Telegram groups${skippedNote}\n`);

    // Send to each group
    let successCount = 0;
    for (let i = 0; i < groupList.length; i++) {
        const group = groupList[i];

        try {
            console.log(`[${i + 1}/${groupList.length}] Sending to: ${group.name}`);

            // Send photo with caption to Telegram
            console.log(`   📷 Sending image with caption...`);
            const telegramText = convertWhatsAppToTelegram(messageText);
            const options = {
                caption: telegramText,
                parse_mode: 'Markdown'
            };
            // If topic/thread ID is specified (for Forum groups), add it
            if (group.topicId) {
                options.message_thread_id = group.topicId;
            }
            await telegramBot.sendPhoto(group.chatId, imagePath, options);

            console.log(`   ✅ Sent successfully!`);
            markSent(contentFolder, progressKey.telegram(lang, group));
            successCount++;

            // Random delay before next group (except for last one)
            if (i < groupList.length - 1) {
                const delay = getRandomDelay();
                console.log(`   ⏳ Waiting ${Math.round(delay/1000)} seconds before next group...\n`);
                await sleep(delay);
            }
        } catch (error) {
            console.log(`   ❌ Failed: ${error.message}`);
        }
    }

    console.log(`\n✅ ${lang.toUpperCase()} Telegram: Sent to ${successCount}/${groupList.length} groups`);

    // Return true only if all groups received the message
    return successCount === groupList.length;
}

// ============== TP RENEWAL REMINDER FUNCTIONS ==============

// Minimal RFC4180-ish CSV parser (handles quoted fields, embedded commas/newlines, "" escapes)
function parseCsv(content) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < content.length; i++) {
        const char = content[i];

        if (inQuotes) {
            if (char === '"') {
                if (content[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                field += char;
            }
        } else if (char === '"') {
            inQuotes = true;
        } else if (char === ',') {
            row.push(field);
            field = '';
        } else if (char === '\r') {
            // ignore - \n (or end of content) closes the row
        } else if (char === '\n') {
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += char;
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}

// Parse CSV content into an array of {header: value} records, skipping blank lines
function parseCsvRecords(content) {
    const withoutBom = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
    const rows = parseCsv(withoutBom).filter(r => r.some(cell => cell.trim() !== ''));

    if (rows.length === 0) return [];

    const headers = rows[0].map(h => h.trim());
    return rows.slice(1).map(r => {
        const record = {};
        headers.forEach((h, idx) => { record[h] = (r[idx] || '').trim(); });
        return record;
    });
}

// Normalize a raw phone number string into WhatsApp's <countrycode><number> digit format, or null if unparseable
function normalizePhoneNumber(raw, defaultCountryCode) {
    let digits = (raw || '').replace(/\D/g, '');
    if (!digits) return null;

    if (digits.length === 10) {
        digits = defaultCountryCode + digits;
    } else if (digits.length === 11 && digits.startsWith('0')) {
        digits = defaultCountryCode + digits.slice(1);
    }

    if (digits.length < 11 || digits.length > 15) return null;
    return digits;
}

// Replace {{key}} placeholders in a template with values from data
function renderTemplate(template, data) {
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key) => {
        return data[key] !== undefined ? data[key] : match;
    });
}

// Validate tp.csv + the reminder template WITHOUT touching the WhatsApp client, so
// bad data can be caught before we ever fire off a login/connection attempt.
// Returns { ok: true, records, template } or { ok: false }.
function validateTpReminderData() {
    if (!fs.existsSync(TP_REMINDER_CONFIG.file)) {
        console.log(`❌ CSV file not found: ${TP_REMINDER_CONFIG.file}`);
        return { ok: false };
    }
    if (!fs.existsSync(TP_REMINDER_CONFIG.templateFile)) {
        console.log(`❌ Template file not found: ${TP_REMINDER_CONFIG.templateFile}`);
        return { ok: false };
    }

    const csvContent = fs.readFileSync(TP_REMINDER_CONFIG.file, 'utf8');
    const records = parseCsvRecords(csvContent);

    if (records.length === 0) {
        console.log(`❌ No rows found in CSV: ${TP_REMINDER_CONFIG.file}`);
        return { ok: false };
    }

    const requiredColumns = ['TP Number', 'Name', 'Phone Number', 'Subscription End Date'];
    const missingColumns = requiredColumns.filter(col => !(col in records[0]));
    if (missingColumns.length > 0) {
        console.log(`❌ CSV is missing required column(s): ${missingColumns.join(', ')}`);
        return { ok: false };
    }

    const template = fs.readFileSync(TP_REMINDER_CONFIG.templateFile, 'utf8');

    // The template is static across records, so checking it once against the first
    // row is equivalent to checking every row.
    const sampleMessage = renderTemplate(template, {
        name: records[0]['Name'] || '',
        tp: records[0]['TP Number'] || '',
        end_date: records[0]['Subscription End Date'] || ''
    }).trim();
    if (/\{\{|\[FILL IN/.test(sampleMessage)) {
        console.log(`❌ Template still has unfilled placeholders — edit ${TP_REMINDER_CONFIG.templateFile} before sending.`);
        return { ok: false };
    }

    const unparsablePhones = records.filter(r => !normalizePhoneNumber(r['Phone Number'], TP_REMINDER_CONFIG.countryCode)).length;
    if (unparsablePhones > 0) {
        console.log(`⚠️  ${unparsablePhones}/${records.length} row(s) have a phone number that could not be parsed — they will be skipped.`);
    }

    return { ok: true, records, template };
}

// Send personalized WhatsApp renewal reminders from TP_REMINDER_CONFIG.file (a CSV with
// TP Number, Name, Phone Number, Subscription End Date columns)
async function sendTpReminders(dryRun) {
    console.log(dryRun ? '🔍 DRY RUN — no messages will be sent\n' : '📤 Sending TP renewal reminders...\n');

    const validation = validateTpReminderData();
    if (!validation.ok) return false;
    const { records, template } = validation;

    console.log(`📇 Found ${records.length} recipient(s) in ${TP_REMINDER_CONFIG.file}\n`);

    let successCount = 0;
    let skipCount = 0;

    for (let i = 0; i < records.length; i++) {
        const record = records[i];
        const name = record['Name'] || '(no name)';
        const rawPhone = record['Phone Number'] || '';

        const message = renderTemplate(template, {
            name,
            tp: record['TP Number'] || '',
            end_date: record['Subscription End Date'] || ''
        }).trim();

        console.log(`[${i + 1}/${records.length}] ${name} (${rawPhone})`);

        const digits = normalizePhoneNumber(rawPhone, TP_REMINDER_CONFIG.countryCode);
        if (!digits) {
            console.log(`   ⚠️  Skipped — could not parse phone number "${rawPhone}"`);
            skipCount++;
            continue;
        }

        if (dryRun) {
            console.log('   📝 Message preview:');
            console.log('   ' + '─'.repeat(40));
            message.split('\n').forEach(line => console.log('   ' + line));
            console.log('   ' + '─'.repeat(40));
            console.log(`   Would send to: ${digits}@c.us\n`);
            successCount++;
            continue;
        }

        try {
            const numberId = await client.getNumberId(digits);
            if (!numberId) {
                console.log(`   ⚠️  Skipped — ${digits} is not registered on WhatsApp`);
                skipCount++;
            } else {
                await client.sendMessage(numberId._serialized, message);
                console.log('   ✅ Sent successfully!');
                successCount++;
            }
        } catch (error) {
            console.log(`   ❌ Failed: ${error.message}`);
        }

        if (i < records.length - 1) {
            const delay = getRandomDelay();
            console.log(`   ⏳ Waiting ${Math.round(delay / 1000)} seconds before next recipient...\n`);
            await sleep(delay);
        }
    }

    const verb = dryRun ? 'previewed' : 'sent';
    console.log(`\n✅ ${dryRun ? 'Dry run' : 'TP reminders'} complete — ${successCount}/${records.length} ${verb}${skipCount > 0 ? `, ${skipCount} skipped` : ''}.`);
    return true;
}

// Handle errors
client.on('auth_failure', (msg) => {
    stopSpinner();
    console.log('❌ Authentication failed:', msg);
});

client.on('disconnected', (reason) => {
    stopSpinner();
    console.log('❌ Disconnected:', reason);
});

// Handle commands that don't need WhatsApp
if (command === 'send-telegram') {
    (async () => {
        console.log('📱 TELEGRAM ONLY MODE\n');

        // Get content folder (queue mode or fallback)
        const { folder: contentFolder, isQueue } = getContentFolder();

        if (contentFolder === null) {
            console.log('📭 Queue folder is empty - no messages to send.');
        } else {
            if (isQueue) {
                console.log(`📬 Queue mode: Sending from ${contentFolder}\n`);
            }

            const telegramReady = initTelegramBot();
            if (telegramReady) {
                await sendToAllTelegramLanguages(contentFolder);
            } else {
                console.log('❌ Telegram bot not configured. Set TELEGRAM_BOT_TOKEN in .env file.');
            }
        }

        console.log('\n👋 Done! Exiting...');
        process.exit(0);
    })();
} else if (command === 'send-tp-reminders' && process.argv[3] === '--dry-run') {
    // Dry run only reads tp.csv and previews messages - no WhatsApp connection needed
    (async () => {
        await sendTpReminders(true);
        process.exit(0);
    })();
} else {
    // Validate tp.csv + template up front so a bad file doesn't waste a WhatsApp login
    if (command === 'send-tp-reminders') {
        console.log('🔍 Validating tp-reminders data...\n');
        const validation = validateTpReminderData();
        if (!validation.ok) {
            console.log('\n❌ Please fix the above errors before sending reminders.');
            process.exit(1);
        }
        console.log(`✅ ${validation.records.length} recipient(s) validated in ${TP_REMINDER_CONFIG.file}\n`);
    }

    // Start WhatsApp client for other commands
    console.log('🚀 Starting WhatsApp client...\n');
    startSpinner('   Connecting to WhatsApp Web');
    client.initialize().catch((error) => {
        stopSpinner();
        console.log('❌ Failed to connect to WhatsApp Web:', error.message || error);
        console.log('   If this persists, try clearing the .wwebjs_auth/session folder and re-scanning the QR code.');
        process.exit(1);
    });
}
