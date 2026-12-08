# Off-peak

Aviso e pausa da tarifa de pico da API DeepSeek.

## O que faz

- **Pílula abaixo do composer**: âmbar durante o pico, com o horário local da próxima mudança; discreta fora dele.
- **Aviso durante o pico**: explica que as chamadas ao modelo esperam e oferece **Liberar agora**.

No Host, todo passo que gastaria modelo — prompt, rodada de goal, loop, subagente — é segurado até a janela de pico terminar. Nada é cobrado enquanto espera, e tudo volta sozinho. O botão **Liberar agora** (ou `/peak now`) libera a janela atual; **Pausar de novo** (`/peak hold`) volta a segurar. `/peak status` mostra o estado.

## Regra de tarifa

Pico: **01:00–04:00** e **06:00–10:00 UTC**, de segunda a sexta, exceto feriados chineses. Feriado cobre o dia inteiro.

## Limitações

- Só o passo que chamaria o modelo é segurado; ferramenta já em execução termina.
- A espera é uma promessa no processo: fechar o Harness durante a pausa abandona a espera; a fila da sessão continua.
- A tabela de feriados cobre **somente 2026**. Em 2027 o plugin passa a superestimar pico; o tooltip avisa. Atualize `HOLIDAYS_UTC_2026` em `peak-window.js` e `client.js`.
- O estado da pausa vive no Host; cada aba espelha a liberação em `localStorage`.
- Só faz sentido com provedor DeepSeek.

## Instalação

Pelo Discover do DSH, usando o índice do repositório `teintinu/dhp`, ou localmente pelo diretório deste pacote.
