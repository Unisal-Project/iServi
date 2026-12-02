// Impressora simulada: aceita TCP cru na 9100 (como o ESP32), grava cada ticket
// em /out/ticket-N.bin e mostra o texto decodificado (Latin-1) no log.
import net from "node:net";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";

const OUT = process.env.OUT_DIR ?? "/out";
mkdirSync(OUT, { recursive: true });
let n = readdirSync(OUT).filter((f) => f.endsWith(".bin")).length;

net
  .createServer((socket) => {
    const chunks = [];
    socket.on("data", (c) => chunks.push(c));
    socket.on("error", () => {});
    socket.on("end", () => {
      const data = Buffer.concat(chunks);
      n += 1;
      writeFileSync(`${OUT}/ticket-${n}.bin`, data);
      // Remove comandos ESC/POS (para leitura): corte, GS ! n, ESC @, ESC t/E/a n.
      const text = data
        .toString("latin1")
        .replace(/\x1dVB\x00/g, "\n[CORTE]")
        .replace(/\x1d!./gs, "")
        .replace(/\x1b@/g, "")
        .replace(/\x1b[tEa]./gs, "");
      writeFileSync(`${OUT}/ticket-${n}.txt`, text);
      console.log(`--- ticket ${n} (${data.length} bytes) ---\n${text}\n`);
      socket.end();
    });
  })
  .listen(9100, () => console.log("Impressora simulada na porta 9100"));
