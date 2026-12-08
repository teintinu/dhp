# @teintinu/dhp-anexar-comentario

Anexa um trecho da conversa ou de um arquivo aberto à mensagem, com um
comentário.

## Como funciona

1. Selecione um trecho na conversa **ou** na prévia de um arquivo à direita
   (texto puro, código ou Markdown).
2. Um botão **Citar texto** aparece ao lado da seleção.
3. Clique nele e escreva o comentário no popover.
4. Confirme: o trecho e o comentário entram como um **anexo** na mensagem, com um
   título curto derivado do comentário e da seleção.
5. Clique no anexo para reabrir o popover, **editar** o comentário, ir para o
   trecho ou **remover** o anexo. Backspace sobre o anexo também o remove.
6. **Ir para o trecho** (anexos de arquivo) abre o arquivo no painel da direita,
   se preciso, e rola até a primeira linha citada. Texto puro e código têm
   âncoras de linha; no Markdown o arquivo abre, mas sem rolagem.

Ao enviar, o modelo recebe o título, a origem (arquivo ou conversa), o trecho
citado e o comentário. O anexo em si é um chip de referência do compositor, como
uma referência `@arquivo`.

## Limites

- Na conversa, o botão de citação do compositor é substituído pelo do plugin,
  na mesma posição: toda citação pede um comentário. Citar sem comentário deixa
  de ser possível por esse botão.
- O botão de citação de arquivos aparece nas prévias que renderizam o texto na
  mesma página (texto puro, código e Markdown). PDF, Office, planilhas e HTML em
  iframe não são detectados.
- O trecho citado é limitado a 12.000 caracteres. Seleções maiores mostram um
  aviso no popover e anexam apenas o começo.
- O título é derivado localmente do comentário e do trecho — não é uma chamada
  ao modelo, então não gasta tokens nem adiciona latência. Comentários curtos
  ganham um trecho da seleção no título.
- O corpo do comentário fica no `localStorage` do navegador sob a referência do
  anexo. Anexos sem uso há mais de 30 dias são descartados na carga do plugin;
  se o armazenamento for limpo, o anexo mostra que não está mais disponível e
  pode ser removido.
- Clicar no chip abre o editor, mas o chip do compositor não é focável por
  teclado: editar e remover dependem do mouse. Backspace continua removendo o
  anexo com o cursor ao lado dele.
- Um comentário digitado não é descartado por clique fora nem por Escape; use
  **Cancelar** para sair sem anexar.
- Desativar o plugin deixa os anexos existentes sem serializador e bloqueia o
  envio; remova-os antes de desativar.
