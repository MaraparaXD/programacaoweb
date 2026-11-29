const { emitKeypressEvents } = require('node:readline');
const { timingSafeEqual } = require('node:crypto');
const auth = require('./auth');

function lerSegredo(rotulo) {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') throw new Error('Execute esta recuperação em um terminal local interativo.');
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdout.write(rotulo);
    return new Promise((resolve, reject) => {
        let valor = '';
        const finalizar = resultado => {
            process.stdin.off('keypress', tecla);
            process.stdin.setRawMode(false);
            process.stdin.pause();
            process.stdout.write('\n');
            resolve(resultado);
        };
        const cancelar = () => {
            process.stdin.off('keypress', tecla);
            process.stdin.setRawMode(false);
            process.stdin.pause();
            process.stdout.write('\n');
            reject(new Error('Recuperação cancelada.'));
        };
        const tecla = (caractere, teclaInfo) => {
            if (teclaInfo.ctrl && teclaInfo.name === 'c') { cancelar(); return; }
            if (teclaInfo.name === 'return') { finalizar(valor); return; }
            if (teclaInfo.name === 'backspace') { valor = valor.slice(0, -1); return; }
            if (!teclaInfo.ctrl && caractere) { valor += caractere; process.stdout.write('*'); }
        };
        process.stdin.on('keypress', tecla);
    });
}

async function executar() {
    const comando = process.argv[2];
    const usuario = process.argv[3];
    if (comando !== 'recuperar-senha' || !usuario) throw new Error('Uso: npm run admin:recuperar -- recuperar-senha <usuário>');
    const senha = await lerSegredo('Nova senha: ');
    const confirmacao = await lerSegredo('Confirme a nova senha: ');
    const primeiro = Buffer.from(senha);
    const segundo = Buffer.from(confirmacao);
    if (primeiro.length !== segundo.length || !timingSafeEqual(primeiro, segundo)) throw new Error('As senhas não coincidem.');
    auth.recuperarLocal(usuario, senha);
    process.stdout.write('Senha atualizada e sessões anteriores revogadas.\n');
}

executar().catch(erro => { process.stderr.write(erro.message + '\n'); process.exitCode = 1; });
