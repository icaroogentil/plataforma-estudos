// O Vite não resolve `node:sqlite` dentro do ambiente jsdom: este alias entrega o módulo embutido do Node
// para os testes que sobem o servidor real (buildApp) ao lado do front.
const m = (process as unknown as { getBuiltinModule: (id: string) => { DatabaseSync: unknown } }).getBuiltinModule('node:sqlite');
export const DatabaseSync = m.DatabaseSync;
export default m;
