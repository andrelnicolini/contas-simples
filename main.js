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

// Relatórios: salva a tela atual como PDF onde o usuário escolher
ipcMain.handle('pdf', async (e, nome) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { title: 'Salvar PDF', defaultPath: path.join(app.getPath('documents'), String(nome || 'relatorio') + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, await e.sender.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'default' } }));
  shell.openPath(r.filePath);
  return r.filePath;
});

// Sincronização com o celular por uma pasta do Google Drive/OneDrive.
// O celular pode salvar como "minhas-contas-sync (1).json", então a leitura pega o mais novo de todos.
const NOME_SYNC = /^minhas-contas-sync.*\.json$/i;
ipcMain.handle('sync:escrever', (e, pasta, json) => {
  if (!pastaValida(pasta)) throw new Error('pasta de sincronização indisponível');
  if (typeof json !== 'string' || json.length > 50e6) throw new Error('dados inválidos');
  JSON.parse(json);
  const destino = path.join(pasta, 'minhas-contas-sync.json'), tmp = destino + '.tmp';
  fs.writeFileSync(tmp, json, 'utf8');
  fs.renameSync(tmp, destino);
  return true;
});
ipcMain.handle('sync:ler', (e, pasta) => {
  if (!pastaValida(pasta)) return null;
  let melhor = null;
  for (const f of fs.readdirSync(pasta).filter(f => NOME_SYNC.test(f))) {
    try {
      const txt = fs.readFileSync(path.join(pasta, f), 'utf8'), d = JSON.parse(txt);
      if (d && d.salvoEm && (!melhor || d.salvoEm > melhor.salvoEm)) melhor = { salvoEm: d.salvoEm, txt };
    } catch (err) { /* arquivo pela metade (ainda sincronizando): ignora */ }
  }
  return melhor && melhor.txt;
});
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
