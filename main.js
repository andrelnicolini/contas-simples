const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_BACKUPS = 30;
const NOME_BACKUP = /^minhas-contas-\d{4}-\d{2}-\d{2}_\d{6}\.json$/;

// Testes: MINHAS_CONTAS_DADOS isola os dados e os backups numa pasta à parte
if (process.env.MINHAS_CONTAS_DADOS) app.setPath('userData', process.env.MINHAS_CONTAS_DADOS);
app.setAppUserModelId('com.andre.contassimples'); // necessário para as notificações do Windows

const pastaPadrao = () => process.env.MINHAS_CONTAS_DADOS
  ? path.join(app.getPath('userData'), 'backups')
  : path.join(app.getPath('documents'), 'Minhas Contas', 'backups');
const pastaValida = p => typeof p === 'string' && p !== '' && fs.existsSync(p) && fs.statSync(p).isDirectory();

ipcMain.handle('backup:salvar', (e, json, pasta) => {
  if (typeof json !== 'string' || json.length > 50e6) throw new Error('backup inválido');
  JSON.parse(json); // nunca grava um arquivo que não abre depois
  // pasta escolhida indisponível (ex.: OneDrive desconectado) -> usa a padrão para não ficar sem backup
  const dir = pastaValida(pasta) ? pasta : pastaPadrao();
  fs.mkdirSync(dir, { recursive: true });
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const nome = `minhas-contas-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
  const tmp = path.join(dir, nome + '.tmp');
  fs.writeFileSync(tmp, json, 'utf8');
  fs.renameSync(tmp, path.join(dir, nome)); // grava inteiro ou nada
  // apaga só backups antigos deste app (pelo padrão do nome), mantendo os 30 mais recentes
  fs.readdirSync(dir).filter(f => NOME_BACKUP.test(f)).sort().slice(0, -MAX_BACKUPS).forEach(f => fs.unlinkSync(path.join(dir, f)));
  return { pasta: dir, arquivo: nome };
});

ipcMain.handle('backup:escolher', async e => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Pasta para os backups automáticos', properties: ['openDirectory', 'createDirectory']
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('backup:abrir', (e, pasta) => {
  const dir = pastaValida(pasta) ? pasta : pastaPadrao();
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});

ipcMain.handle('usuario', () => require('os').userInfo().username);
// Bug do Electron no Windows: depois de alert/confirm os campos param de aceitar digitação até a janela perder e ganhar o foco
ipcMain.on('refocar', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) { w.blur(); w.focus(); } });
ipcMain.handle('login', (e, ligar) => {
  if (typeof ligar === 'boolean') app.setLoginItemSettings({ openAtLogin: ligar });
  return app.getLoginItemSettings().openAtLogin;
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 420,
    minHeight: 500,
    title: 'Minhas Contas',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
