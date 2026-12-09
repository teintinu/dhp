# Processo

## 1. Entrevista de enquadramento

Pergunte, nesta ordem, e anote as respostas:

1. **Problema** — "o que a pessoa não consegue fazer hoje?"
2. **Pessoa** — "quem sente isso, com que frequência, em que situação?"
3. **Mundo** — "que lugares, objetos, papéis e regras existem nesse domínio?"
4. **Limite** — "o que está claramente fora?"
5. **Material** — "o que já existe escrito: PRD, planilha, conversa, protótipo?"
6. **Marca** — "já existe logomarca e paleta de cores? o que pode e o que não pode?"
7. **Sucesso** — "como você saberá que o requisito está bem descrito?" (não é métrica de produto)

Não pergunte tecnologia. Se o usuário trouxer solução, traduza para problema e confirme.

Perguntar e recomendar é esperado nesta fase. Leia o que já existe antes de perguntar; agrupe as dúvidas por impacto e diga o que a resposta muda. Recomendação vem com contexto e não substitui confirmação.

## 2. Semear

Crie os arquivos a partir dos templates. Comece pelo `AGENTS.md`, porque ele governa o resto. Depois `README.md`, `product/`, `domain/` e só então `features/`.

Todo arquivo nasce com título e resumo `>`; todo identificador nasce com descrição e `Importância`/`Prioridade`; os templates já trazem. Antes de semear, rode `req_marca`: marcas `!!`, `@@` e `##` deixados no repositório são trabalho desta rodada e precisam ser cumpridos e concluídos. Depois `req_meta normalizar` escreve o padrão 1 onde falta.

Commit: `estrutura: separa negócio, produto e domínio`.

## 3. Descobrir o domínio

Ordem que funciona:

1. personas — 5 a 15, com motivação e restrição, não com idade e signo
2. entidades — lugares reais, veículos reais, trechos reais
3. cenários — 3 a 5 por persona central, com dia, hora e imprevisto
4. casos — verificação observável de uma feature

Cada persona precisa de uma tensão: o que ela quer, o que a impede, o que ela aceita fazer.

## 4. Escrever features

Comece pelas capacidades que a persona usa mais. Uma feature por comportamento distinto, não por tela.

Roteiro de perguntas para o card:

- o que entra? (informação, dado do mundo, decisão)
- o que sai? (resultado visível, registro, mudança de estado)
- o que varia? (integração, flag, veículo, região)
- o que dá errado? (sem dado, dado velho, duas integrações discordando, offline)
- o que não faz? (limite explícito)

Se duas features compartilham todo o comportamento e diferem só na integração que as atende, a capacidade é uma feature e cada integração é outra feature, ligada a ela em `features relacionadas`.

Se diferem no que entra ou no que sai, são duas features.

### Integrações

Quando o pedido citar provedor, API ou SDK:

1. crie a feature de integração `integracao-<provedor>` em `features/integracoes/`
2. liste em `## features relacionadas` as features que ela consegue atender
3. pesquise o preço na fonte oficial e escreva `## pricing` por unidade de uso
4. registre a URL de documentação, de preço e de termos
5. leia a licença e escreva `## licenciamento`: guardar, cachear, redistribuir, atribuir, uso comercial
6. se houver SDK, escreva `## sdk` com as linguagens suportadas
7. descreva em `## bordas` o que acontece quando o provedor falha, limita ou não cobre a feature
8. se o pricing não couber no card, abra `estudar-pricing-<integracao>` com impacto

Três ou mais features relacionadas com preço diferente pedem tabela. Não crie catálogo de provedores nem coluna `fontes`: a integração é feature e a relação vive no card dela.

## 5. Absorver legado

Para cada documento antigo:

1. recorte os requisitos em linhas (RF, seção, item)
2. monte a tabela de destino:

| origem | destino | observação |
|---|---|---|
| RF-01 cadastro | `criar-conta` | já existia |
| RF-02 perfil | `escolher-perfil-de-uso` | card novo |
| critério "6 etapas" | `caso-cadastro-em-seis-etapas` | caso novo |

3. crie o que falta, uma família por vez
4. mova critérios para casos
5. rode o validador
6. apague o documento
7. conserte índice, navegação e links

Nunca apague antes de o mapa de destino estar completo.

## 6. Revisar

Ciclo curto:

1. pedir o diagnóstico do repositório e ler todos os lotes, sem pular documento
2. rodar a validação da gramática
3. procurar duplicata conceitual (dois cards para o mesmo comportamento)
4. procurar solução vazada (tecnologia, arquitetura, prazo)
5. procurar órfão (identificador citado e não definido)
6. corrigir em lote e commitar uma vez

Quando o repositório for editado pelo harness, use a ferramenta `req_review`: `diagnostico` para a varredura mecânica, `lote` até o cursor terminar e `registrar` para o que não for corrigido na hora.

### Revisão em lote

Quando a pessoa disser "revisar tudo":

1. rode `req_revisao` com `acao: iniciar`; todo arquivo de `01-gather/` ganha uma linha em branco no fim e aparece no `git status`
2. revise um arquivo por vez: perguntas, recomendações, ligações com outros arquivos e o efeito da mudança (melhora ou piora o conceito)
3. edite o que for claro; o resto vira pergunta aberta ou `TODO.md`
4. quando a pessoa disser "concluir revisão", rode `req_revisao` com `acao: concluir`; as marcas sem alteração real são restauradas e a ferramenta lista `alterados` e `semAlteracao`

`acao: estado` mostra o andamento antes de concluir. Mexa apenas em `01-gather/`.

## 7. Lidar com ambiguidade

- dúvida de produto → pergunta aberta com identificador e impacto
- dúvida de vocabulário → define no `domain/`
- dúvida de escopo → `## fora de escopo` com motivo
- dúvida que trava tudo → pergunte ao usuário, não invente

## 8. Volume grande

- trabalhe por família, não por arquivo
- um módulo legado por rodada
- ao final de cada rodada, valide e commite
- não deixe metade de uma absorção sem commit

## 9. Ritmo de commit

```
estrutura: cria camadas e gramática
domain: define personas e lugares
features: adiciona família de busca
product: explica modelo de negócio
features: absorve módulo de custos
domain: liga casos a cenários
```

Uma edição coerente por commit. Nunca commite metade de uma absorção.
