# Prototipação

Preset que transforma o levantamento em esboços navegáveis.

## O que faz

- lê features, cenários e casos do repositório principal com `req_*`
- grava roles, cenários, testes, serviços, telas e componentes em `prototyping/src/data/`
- mantém `prototyping/src/data/requirements.json` como índice do que existe
- marca **prototipado** quando o arquivo existe e **aprovado** quando você aprova

## Ferramentas

| Ferramenta | Uso |
|---|---|
| `proto_status` | contagens por modo e pendências |
| `proto_list` | lista identificadores com estado |
| `proto_read` | lê o artefato |
| `proto_write` | grava role, cenário, teste, serviço, tela ou componente |
| `proto_approve` | aprova ou desaprova |
| `proto_config` | tamanho do iframe, cenário e caso selecionados |
| `proto_requirements` | lê o bloco do levantamento |
| `proto_index` | regenera `requirements.json` |
| `proto_scaffold` | cria o app de prototipação em `prototyping/` a partir do template |

## Regra

O plugin edita **somente** `prototyping/`. O levantamento é fonte de leitura.

`proto_scaffold` gera o app em qualquer projeto: o template vive em `templates/app/` e é copiado com o nome do projeto.
