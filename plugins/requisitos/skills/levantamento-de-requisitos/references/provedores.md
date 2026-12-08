# Provedores, fontes e licença

## Fonte não é dependência

`planejar-rota` não depende de um fornecedor. Depende da **capacidade** de calcular rota. Quem realiza é a fonte.

Três relações distintas:

| Relação | Onde aparece | Significa |
|---|---|---|
| feature → feature | coluna `depende` do mapa | "sem esta, não funciona" |
| feature → fonte | coluna `fontes` do mapa | "quem pode responder" |
| flag → fonte | tabela de flags | "quem participa agora" |

Adicionar provedor novo não cria feature nem altera card: entra na tabela de fontes e na flag.

## Três modos de uso

| | gerenciado | chave própria | provedor próprio |
|---|---|---|---|
| quem chama | backend do produto | aplicativo, direto | aplicativo, direto |
| quem paga | pessoa → produto | pessoa → provedor | pessoa → serviço dela |
| dado passa pelo backend | sim | não | não |
| custo visível | no aplicativo | painel do provedor | o que o provedor mostrar |
| cache central | possível | não | não |

## Regra de licença

O backend só guarda e processa dado para o qual existe licença. Antes de ligar qualquer fonte, conferir:

- pode guardar? por quanto tempo?
- pode cachear?
- pode redistribuir?
- exige atribuição? como?
- pode combinar com outro provedor?
- dado derivado herda licença?
- pode usar offline?
- pode aparecer em tela de terceiro?

Sem resposta, a fonte não entra. Licença é regra de produto, não feature.

## Estrutura de referência

```
product/provedores/
  README.md        modos, cobertura por família, limites
  catalogo.md      nome | o que faz | pricing | API/docs
  por-feature.md   feature → fontes gratuitas e pagas
  licencas.md      regra e situação por provedor
  <dominio>.md     comparação por domínio (mapas, pagamento, OCR...)
```

## Tabela de domínio

```markdown
| Provedor | O que faz | Preço | Grátis | Limite | Link |
|---|---|---|---|---|---|
| ... | ... | ... | ... | ... | ... |
```

## Custo

- preço é por requisição, salvo indicação
- sempre multiplicar pelo volume diário
- onde não há preço público, escrever "sob consulta"; não inventar
- preço é referência, não decisão

## Licença por provedor

| Provedor | Licença/termos | Atenção |
|---|---|---|
| ... | ... | cache, atribuição, redistribuição |

Onde não houver certeza, escrever "conferir na fonte".

## Perguntas que o levantamento deve responder

- qual família depende de fonte externa?
- o que acontece quando a fonte falha?
- o que acontece quando duas fontes discordam?
- o dado pode ser guardado? por quem?
- o produto precisa medir custo? como, se a chamada é direta?
