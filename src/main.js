const { app, BrowserWindow, Tray, Menu, nativeImage, dialog, ipcMain, net } = require('electron');
const { autoUpdater } = require('electron-updater');
autoUpdater.autoDownload = false;
const path = require('path');
const fs = require('fs');

// 1. SINGLE INSTANCE LOCK (Must run before starting Express/SQLite)
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    let mainWindow = null;
    let splashWindow = null;
    let tray = null;
    let isQuitting = false;
    let hasShownTrayNotice = false;

    app.setAppUserModelId('com.refloow.airquality');

    process.env.REFLOOW_DB_DIR = app.isPackaged ? app.getPath('userData') : __dirname;
    require('./server.js');

    // --- Settings Persistence (for Start with Windows toggle) ---
    function getSettingsPath() {
        return path.join(app.getPath('userData'), 'app-settings.json');
    }

    function loadSettings() {
        try {
            const raw = fs.readFileSync(getSettingsPath(), 'utf8');
            return JSON.parse(raw);
        } catch {
            return { autoStartInitialized: false, autoStart: true, autoUpdate: true };
        }
    }

    function saveSettings(settings) {
        try {
            fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2));
        } catch (err) {
            console.error('Failed to save settings:', err.message);
        }
    }

    function applyAutoStart(enabled) {
        // Only modify Windows startup registry in packaged builds (not during `npm start`)
        if (!app.isPackaged) return;
        app.setLoginItemSettings({
            openAtLogin: enabled,
            path: app.getPath('exe'),
            args: ['--hidden']
        });
    }

    // --- GitHub Auto-Updater (Automatically disabled for Microsoft Store builds) ---
    function checkForAppUpdates(manualTrigger = false) {
        if (process.windowsStore) {
            console.log('Running as a Microsoft Store app. GitHub auto-updater disabled.');
            return;
        }
        if (!app.isPackaged) {
            if (manualTrigger) {
                dialog.showMessageBox({
                    type: 'info',
                    title: 'Development Mode',
                    message: 'Auto-updates only run in packaged builds.'
                });
            }
            return;
        }
        if (!net.isOnline()) return;

        autoUpdater.checkForUpdates().catch((err) => {
            console.warn('Update check skipped/failed:', err.message || err);
        });
    }

    autoUpdater.on('error', (err) => {
        console.warn('Updater error:', err.message || err);
    });

    autoUpdater.on('update-available', async (info) => {
        const { response } = await dialog.showMessageBox({
            type: 'info',
            title: 'Update Available',
            message: `Version ${info.version} of Refloow Air Quality is available. Would you like to download and install it?`,
            buttons: ['Yes, Upgrade', 'No, Cancel']
        });

        if (response === 0) {
            autoUpdater.downloadUpdate();
        }
    });

    autoUpdater.on('update-downloaded', async () => {
        const { response } = await dialog.showMessageBox({
            type: 'info',
            title: 'Update Ready',
            message: 'The update has been downloaded. Restart Refloow Air Quality to apply the changes?',
            buttons: ['Restart Now', 'Later']
        });

        if (response === 0) {
            // Crucial: bypass the minimize-to-tray close trap before restarting
            isQuitting = true;
            autoUpdater.quitAndInstall(true, true);
        }
    });

    autoUpdater.on('before-quit-for-update', () => {
        isQuitting = true;
    });

    ipcMain.on('check-updates', (_event, enabled) => {
        if (enabled === 'true' || enabled === true) checkForAppUpdates(false);
    });

    ipcMain.handle('get-app-version', () => app.getVersion());

    function showMainWindow() {
        if (!mainWindow) {
            createWindow(false);
            return;
        }
        if (!mainWindow.isVisible()) mainWindow.show();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    }

function getIconPath() {
    const baseDir = app.isPackaged ? process.resourcesPath : __dirname;
    const winIcon = path.join(baseDir, 'build', 'icon.ico');
    const pngIcon = path.join(baseDir, 'build', 'refloow-airquality-logo.png');
    if (process.platform === 'win32' && fs.existsSync(winIcon)) return winIcon;
    if (fs.existsSync(pngIcon)) return pngIcon;
    return winIcon;
}

function createTray(settings) {
        const icon = nativeImage.createFromPath(getIconPath());
        tray = new Tray(icon);
        tray.setToolTip('Refloow Air Quality — Monitoring in background');

        const buildMenu = () => {
            const template = [
                {
                    label: 'Open Refloow Air Quality',
                    click: () => showMainWindow()
                },
                { type: 'separator' },
                {
                    label: 'Start with Windows',
                    type: 'checkbox',
                    checked: settings.autoStart,
                    click: (menuItem) => {
                        settings.autoStart = menuItem.checked;
                        settings.autoStartInitialized = true;
                        saveSettings(settings);
                        applyAutoStart(settings.autoStart);
                        tray.setContextMenu(buildMenu());
                    }
                }
            ];

            if (!process.windowsStore) {
                template.push(
                    {
                        label: 'Auto-Check for Updates',
                        type: 'checkbox',
                        checked: settings.autoUpdate !== false,
                        click: (menuItem) => {
                            settings.autoUpdate = menuItem.checked;
                            saveSettings(settings);
                            tray.setContextMenu(buildMenu());
                        }
                    },
                    {
                        label: 'Check for Updates Now',
                        click: () => checkForAppUpdates(true)
                    }
                );
            }

            template.push(
                { type: 'separator' },
                {
                    label: 'Quit',
                    click: () => {
                        isQuitting = true;
                        app.quit();
                    }
                }
            );

            return Menu.buildFromTemplate(template);
        };

        tray.setContextMenu(buildMenu());

        tray.on('click', () => showMainWindow());
        tray.on('double-click', () => showMainWindow());
    }

function createWindow(startHidden = false) {
        if (!startHidden) {
            splashWindow = new BrowserWindow({
                width: 450,
                height: 350,
                frame: false,
                transparent: true,
                alwaysOnTop: true,
                center: true,
                show: false,
                skipTaskbar: true,
                icon: getIconPath(),
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true,
                    sandbox: true
                }
            });

            splashWindow.setAlwaysOnTop(true, 'screen-saver');
            splashWindow.setVisibleOnAllWorkspaces(true);
            splashWindow.loadFile('splash.html');

            splashWindow.once('ready-to-show', () => {
                if (splashWindow && !splashWindow.isDestroyed()) splashWindow.show();
            });
        }

        mainWindow = new BrowserWindow({
            width: 1100,
            height: 750,
            minWidth: 820,
            minHeight: 600,
            show: false, // Revealed cleanly after splash finishes
            title: 'Refloow Air Quality',
            backgroundColor: '#0d0d0f',
            autoHideMenuBar: true,
            titleBarStyle: 'hidden',
            ...(process.platform !== 'darwin' ? {
                titleBarOverlay: {
                    color: '#16161a',
                    symbolColor: '#94a3b8',
                    height: 34
                }
            } : {}),
            icon: getIconPath(),
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        });

        mainWindow.loadFile('index.html');

        mainWindow.webContents.once('did-finish-load', () => {
            if (startHidden) return; // Stay quietly in tray on Windows boot

            setTimeout(() => {
                if (splashWindow && !splashWindow.isDestroyed()) {
                    splashWindow.close();
                    splashWindow = null;
                }
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.maximize();
                    mainWindow.show();
                    mainWindow.focus();
                }
            }, 1200);
        });

        // Hide to tray instead of closing so sensor collection never stops
        mainWindow.on('close', (event) => {
            if (!isQuitting) {
                event.preventDefault();
                mainWindow.hide();

                if (process.platform === 'win32' && tray && !hasShownTrayNotice) {
                    hasShownTrayNotice = true;
                    tray.displayBalloon({
                        iconType: 'info',
                        title: 'Refloow Air Quality is still running',
                        content: 'Minimized to the system tray to keep capturing sensor data. Right-click the tray icon to quit.'
                    });
                }
            }
        });
    }

    // Focus existing window if the user tries to launch a second instance
    app.on('second-instance', () => {
        showMainWindow();
    });

    app.on('before-quit', () => {
        isQuitting = true;
    });

    app.whenReady().then(() => {
        const settings = loadSettings();

        // Enable Windows startup automatically on first packaged launch
        if (!settings.autoStartInitialized) {
            settings.autoStart = true;
            settings.autoStartInitialized = true;
            saveSettings(settings);
        }
        applyAutoStart(settings.autoStart);

        createTray(settings);

        const startHidden = process.argv.includes('--hidden');
        createWindow(startHidden);

        if (settings.autoUpdate !== false) {
            setTimeout(() => checkForAppUpdates(false), 5000);
            setInterval(() => {
                const latestSettings = loadSettings();
                if (latestSettings.autoUpdate !== false) checkForAppUpdates(false);
            }, 12 * 60 * 60 * 1000);
        }

        app.on('activate', () => {
            showMainWindow();
        });
    });

    // Keep background process alive when window is hidden in tray
    app.on('window-all-closed', () => {
        if (isQuitting && process.platform !== 'darwin') {
            app.quit();
        }
    });
}