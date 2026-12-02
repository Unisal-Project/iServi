// =====================================================================
//  MesaFlow | Backend --TCP 9100--> ESP32 --UART/RS232--> Epson TM-T20
//
//  O ESP32 é um servidor TCP "raw": tudo que o backend enviar (comandos
//  ESC/POS já em Latin-1) é repassado, byte a byte, à impressora.
//  Quem monta a comanda/conta é o backend (modulo printing); o firmware
//  não interpreta nada, então qualquer novo layout dispensa regravar o ESP.
//
//  Evolução de ESP32_EPSON_REDE.ino: antes o ESP32 era CLIENTE de um PC
//  com a PonteImpressora.java; agora ele é o destino direto do backend.
//  O mesmo protocolo continua valendo para a ponte Java (porta 9100).
//
//  Teste: digite "t" no Serial Monitor (115200) para imprimir um ticket.
// =====================================================================
#include <WiFi.h>
#include <HardwareSerial.h>

#include "config.h"   // copie de config.h.example

HardwareSerial impressora(1);   // UART1
WiFiServer servidor(PORTA_TCP);
WiFiClient cliente;
bool temCliente = false;   // flag própria: connected() some antes do buffer esvaziar

// Sem dados por este tempo, a conexão é encerrada (cliente travado).
const unsigned long TEMPO_OCIOSO_MS = 4000;
unsigned long ultimoDado = 0;

void conectarWiFi() {
  WiFi.mode(WIFI_STA);
#ifdef USAR_IP_FIXO
  WiFi.config(IPAddress(IP_ESP), IPAddress(IP_GATEWAY), IPAddress(IP_MASCARA));
#endif
  WiFi.begin(WIFI_NOME, WIFI_SENHA);
  Serial.print("Conectando no Wi-Fi");
  unsigned long inicio = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    // Rede fora do ar: reinicia a tentativa em vez de ficar preso aqui.
    if (millis() - inicio > 30000) {
      Serial.println("\nSem Wi-Fi, reiniciando...");
      ESP.restart();
    }
  }
  Serial.print("\nConectado! IP do ESP32 (use em PRINTER_HOST): ");
  Serial.println(WiFi.localIP());
}

void encerrarCliente() {
  impressora.flush();   // espera a UART esvaziar antes de fechar
  cliente.stop();
  temCliente = false;
}

// Repassa o que chegou do backend. write() bloqueia quando o buffer da UART
// enche, e o TCP faz o resto do controle de fluxo.
void repassarDados() {
  uint8_t bloco[256];
  while (cliente.available()) {
    int n = cliente.read(bloco, sizeof(bloco));
    if (n <= 0) break;
    impressora.write(bloco, n);
    ultimoDado = millis();
  }
}

void atenderCliente() {
  if (!temCliente) {
    WiFiClient novo = servidor.accept();   // aceita um cliente por vez
    if (!novo) return;
    cliente = novo;
    cliente.setNoDelay(true);
    temCliente = true;
    ultimoDado = millis();
    return;
  }

  repassarDados();

  // O backend fecha a conexão ao terminar (socket.end): só encerra depois de
  // drenar todo o buffer recebido.
  if (!cliente.connected() && !cliente.available()) {
    encerrarCliente();
    Serial.println("Ticket recebido e enviado a impressora.");
  } else if (millis() - ultimoDado > TEMPO_OCIOSO_MS) {
    Serial.println("Cliente ocioso, encerrando conexao.");
    encerrarCliente();
  }
}

void imprimirTeste() {
  const uint8_t reset[] = {0x1B, 0x40};
  const uint8_t latin1[] = {0x1B, 0x74, 0x10};          // WPC1252
  const uint8_t corte[] = {0x1D, 0x56, 0x42, 0x00};
  impressora.write(reset, sizeof(reset));
  impressora.write(latin1, sizeof(latin1));
  impressora.print("MesaFlow - teste do ESP32\n");
  // "Acentuacao: ç ã é" em Latin-1.
  const uint8_t acentos[] = {'A', 'c', 'e', 'n', 't', 'o', ':', ' ', 0xE7, ' ', 0xE3, ' ', 0xE9, '\n'};
  impressora.write(acentos, sizeof(acentos));
  impressora.print("IP: ");
  impressora.print(WiFi.localIP().toString());
  impressora.print("\n\n\n\n\n");
  impressora.write(corte, sizeof(corte));
  impressora.flush();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  impressora.begin(BAUD_IMPRESSORA, SERIAL_8N1, PIN_RX_IMPRESSORA, PIN_TX_IMPRESSORA);
  conectarWiFi();
  servidor.begin();
  servidor.setNoDelay(true);
  Serial.printf("Servidor de impressao na porta %d. Digite 't' para testar.\n", PORTA_TCP);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    if (temCliente) encerrarCliente();
    conectarWiFi();
  }

  atenderCliente();

  if (Serial.available()) {
    char c = Serial.read();
    if (c == 't' || c == 'T') imprimirTeste();
  }
}
