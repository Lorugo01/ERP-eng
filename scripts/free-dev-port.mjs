/**
 * Encerra o Next/Node que estiver escutando na porta 3000.
 * Sem isso, um `npm run dev` antigo impede o seguinte (lock do Next 16).
 */
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { execSync } from "node:child_process";

const PORTA = 3000;

function pidsNaPorta(porta) {
  try {
    const saida = execSync(`netstat -ano`, { encoding: "utf8" });
    const pids = new Set();
    const alvo = `:${porta}`;
    for (const linha of saida.split(/\r?\n/)) {
      if (!linha.includes("LISTENING")) continue;
      if (!linha.includes(alvo)) continue;
      const partes = linha.trim().split(/\s+/);
      const endereco = partes[1] ?? "";
      if (!endereco.endsWith(alvo) && !endereco.endsWith(`:${porta}`)) continue;
      const pid = Number(partes.at(-1));
      if (Number.isInteger(pid) && pid > 0) pids.add(pid);
    }
    return [...pids];
  } catch {
    return [];
  }
}

function encerrar(pid) {
  try {
    execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" });
    console.log(`Porta ${PORTA}: encerrei o processo ${pid}.`);
  } catch {
    console.log(`Porta ${PORTA}: nao consegui encerrar o PID ${pid} (talvez ja tenha saido).`);
  }
}

const pids = pidsNaPorta(PORTA);
if (pids.length === 0) {
  console.log(`Porta ${PORTA} livre.`);
} else {
  for (const pid of pids) encerrar(pid);
}

const cacheNext = resolve(import.meta.dirname, "../frontend/.next");
if (existsSync(cacheNext) && process.argv.includes("--limpar-cache")) {
  rmSync(cacheNext, { recursive: true, force: true });
  console.log("Cache frontend/.next removido.");
}
