const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 250,  // 厳密に250x200の枠内に収める
    height: 200,
    transparent: true, // 背景を完全に透過
    frame: false,      // ウィンドウの枠を消す
    hasShadow: false,  // ウィンドウの影を消す
    resizable: false,  // サイズ変更不可
    alwaysOnTop: true, // 常に最前面に表示
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile('index.html');
  
  // 初期状態はマウスクリックを透過（裏側のアプリを操作可能にする）
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// renderer.js 側で実装されているドラッグ移動機能との通信
ipcMain.on('get-window-pos', (event) => {
  event.returnValue = mainWindow.getPosition();
});

ipcMain.on('set-window-pos', (event, pos) => {
  mainWindow.setPosition(pos.x, pos.y);
});

// マウスクリックの透過制御（rendererからの指示で切り替え）
ipcMain.on('set-ignore-mouse-events', (event, ignore) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    win.setIgnoreMouseEvents(ignore, { forward: true });
  }
});
