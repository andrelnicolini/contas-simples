// Ponte mínima entre a página e o Windows: só estas funções ficam disponíveis para o index.html
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('minhasContas', {
  salvarBackup: (json, pasta) => ipcRenderer.invoke('backup:salvar', json, pasta),
  escolherPasta: () => ipcRenderer.invoke('backup:escolher'),
  abrirPasta: pasta => ipcRenderer.invoke('backup:abrir', pasta),
  abrirComWindows: ligar => ipcRenderer.invoke('login', ligar), // sem argumento: só consulta
  usuario: () => ipcRenderer.invoke('usuario'),
  refocar: () => ipcRenderer.send('refocar')
});
