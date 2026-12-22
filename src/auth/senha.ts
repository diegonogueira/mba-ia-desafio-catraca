import { randomBytes, type ScryptOptions, scrypt, timingSafeEqual } from 'node:crypto';

const CUSTO: ScryptOptions = { N: 16384, r: 8, p: 5 };
const TAMANHO = 32;

function derivar(senha: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(senha, sal, TAMANHO, CUSTO, (erro, chave) => (erro ? reject(erro) : resolve(chave)));
  });
}

/** Devolve `sal:chave` em base64url, com sal próprio a cada chamada. */
export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal);
  return `${sal.toString('base64url')}:${chave.toString('base64url')}`;
}

export async function conferirSenha(senha: string, hash: string): Promise<boolean> {
  const [sal = '', chave = ''] = hash.split(':');
  const esperada = Buffer.from(chave, 'base64url');
  const obtida = await derivar(senha, Buffer.from(sal, 'base64url'));
  return esperada.length === obtida.length && timingSafeEqual(esperada, obtida);
}
