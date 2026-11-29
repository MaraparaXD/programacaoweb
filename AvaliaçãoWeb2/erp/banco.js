const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Caminho do arquivo persistente; os testes usam um arquivo separado.
const caminho = process.env.ERP_BANCO || join(__dirname, 'banco', 'erp.sqlite');
const db = new DatabaseSync(caminho);

// Lê um script SQL da pasta banco.
function script(nome) {
    return readFileSync(join(__dirname, 'banco', nome), 'utf8');
}

// Aplica as migrações pendentes; o número da versão fica em PRAGMA user_version.
function inicializarBanco() {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec('BEGIN IMMEDIATE');
    try {
        const versao = db.prepare('PRAGMA user_version').get().user_version;
        // Versão 1: estrutura original de estoque e vendas.
        if (versao < 1) {
            db.exec(script('schema.sql'));
            db.exec(script('dados.sql'));
            db.exec('PRAGMA user_version = 1');
        }
        // Versão 2: módulos do ERP; o movimento de demonstração só entra em bancos novos.
        if (versao < 2) {
            db.exec(script('migracao_v2.sql'));
            db.exec(script('dados_v2.sql'));
            if (versao === 0) db.exec(script('dados_demo.sql'));
            if (db.prepare('PRAGMA foreign_key_check').all().length) {
                throw new Error('Migração gerou referências inválidas.');
            }
            db.exec('PRAGMA user_version = 2');
        }
        if (versao < 3) {
            db.exec(script('migracao_v3.sql'));
            db.exec('PRAGMA user_version = 3');
        }
        if (versao < 4) {
            db.exec(script('migracao_v4.sql'));
            db.exec('PRAGMA user_version = 4');
        }
        db.exec('COMMIT');
    } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
    }
}

inicializarBanco();
module.exports = db;
if (require.main === module) {
    require('./auth').criarAdministradorInicial();
    console.log('Banco inicializado: ' + caminho);
    db.close();
}
