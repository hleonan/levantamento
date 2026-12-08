# Backlog da versão 4.3 do app Levantamento das Unidades

Achados do teste de campo de Hugo em 08/12/2026 (celular, 4.2.1), com a decisão de cada um.
Tudo aqui entra numa única troca de servidor (Apps Script), no fim do pacote.

| # | Achado (hora, BRT) | Decisão | Muda servidor? |
|---|---|---|---|
| 1 | 07h34 - Unidade cadastrada só com HAB pode ter DIC (ou outra área) no local | Já coberto: "O que funciona nesta unidade?" mostra as 5 áreas sempre. Equipamentos são contados por área, não na infraestrutura | Não |
| 2 | 07h34 - Área em outro andar ou outro prédio | Novo campo por área: "Onde fica esta área?" (mesmo salão / outro andar / outro prédio) | Sim (coluna nova em Áreas) |
| 3 | 07h36 - "Localização registrada (precisão de 10 m)" lido como distância até o posto; app não compara com o endereço | Mostrar no celular a distância até o endereço cadastrado; texto "Você está a X km do endereço (margem do GPS: N m)". O servidor 4.1 já calcula e grava distancia_endereco_m e localizacao_confere | Não para a distância; coordenadas das 210 unidades precisam ir para o app (preencher geo_lat/geo_lon na Base CGIS pelo geocodificador do Apps Script e copiar para unidades_app.json) |
| 4 | 07h37 - Validar "estou na unidade" | Dentro do raio: "Você está na unidade". Fora: "O endereço não bate. Você está na unidade?" Se sim, a posição vai como PROPOSTA de nova localização para a CGIS validar; nunca sobrescreve o cadastro. Se não, registrar de novo ao chegar | Sim (campo da proposta) |
| 5 | 07h39 - Vínculos em Pessoas confusos | Por área: Efetivos sem cargo em comissão / Efetivos com cargo em comissão / Extraquadro (comissionado sem vínculo) / Cedidos / prestadores da área. "da diretoria X" vai no subtítulo, não em cada linha | Sim (linha nova) |
| 6 | 07h39 - SAT não tem terceirizado | SAT: só linhas de servidor, sem prestador nenhum | Não |
| 7 | 07h40 - Recepção, vigilância e limpeza são do posto | Recepção sai das áreas e vai para "Pessoas do prédio" (vigilância e limpeza já estão lá); empresa da recepção vai para "Empresas do prédio" | Sim |
| 8 | 07h42 - Tela "Empresa dos prestadores" lista todas as empresas | Sai a pergunta. A empresa vem do contrato e aparece no rótulo da linha. Habilitação conta por empresa (MD e Montreal). Fica opcional: "Algum prestador de empresa diferente da prevista?" | Sim |
| 9 | 07h45 - Nomes das empresas | Nome do contrato vigente com a função entre parênteses: IBAP (veículos: atendimento e vistoria, CPS 103/2020), MD (habilitação, CPS 098/2020), Montreal (biometria da habilitação, CPS 135/2021), Cix (identificação civil, CPS 106/2020), TERA (recepção, CPS 102/2020; a lista do app trazia "Ellos"), FXX (vigilância, CPS 033/2026), Rio Shop (limpeza, CPS 069/2020). Fonte: nota "CGIS — contratos do DETRAN (panorama)" e Painel de contratos | Sim (opções) |
| 10 | 07h43 - DRV: guichê | Servidores (efetivo, efetivo com cargo, extraquadro) ou IBAP; IBAP faz vistoria e atendimento | Sim |
| 11 | 07h43 - "Informação e orientação" com "Agendamento?" | Sai 5.07 das linhas de serviço. Por diretoria, duas perguntas Sim/Não/Parcial: "Tem orientação ao público?" e "Atende com agendamento?" | Sim |
| 13 | 07h49 - SAT e CIRETRAN também precisam da lista real de serviços | Mesmo formato das diretorias (marcar o que oferece, Outro, orientação e agendamento Sim/Não/Parcial). Lista abaixo | Sim |
| 14 | 07h51 - Etapa "Tecnologia geral" parece recontar os computadores das diretorias | Hoje ela conta só "Computadores administrativos" (3.11, uma vez para a unidade), mas a leitura é dúbia. Decisão: computador fica só nas diretorias; 3.11 sai da etapa e vira linha "Computadores fora do guichê (chefia e retaguarda)" no Equipamentos de cada área. A etapa passa a se chamar "Sistemas, internet e insumos": sistema fora do ar ou lento na visita (3.22 a 3.23b), quedas em 30 dias (3.24), falta de papel e toner (3.25) e uma pergunta nova "A internet funcionou durante a visita?" (Sim / Lenta / Caiu) | Sim |
| 12 | 07h44 - Serviços genéricos | Lista real por diretoria, para marcar o que o posto oferece (ex.: posto com tudo menos prova teórica), com "Outro (escrever)". Fonte: páginas de agendamento do site DETRAN-RJ, consultadas em 08/12/2026 07h50 | Sim |

Lista de serviços (item 12)
- Habilitação: 1ª habilitação; renovação; 2ª via; adição de categoria; mudança de categoria; troca de permissão por definitiva; alteração de dados; prova teórica (com ACC); provas de reciclagem, atualização e cursos especializados.
- Veículos: 1ª licença; transferência de propriedade; transferência de jurisdição e troca de município; 2ª via de documentos; alteração de características; retificação de dados; baixa de gravame ou de veículo; ATPV-e; troca de placa Mercosul; cancelamento de certidão; vistoria.
- Identificação civil: carteira de identidade (1ª e 2ª via); entrega do documento.
- Recursos e protocolo onde houver.
- CIRETRAN (balcão único): emissão de CRLV; DUDA, boletos e guias; consulta e acompanhamento de processos; abertura de processo administrativo no SEI; comunicação de venda (e cancelamento e alteração); intenção de venda ATPV-e (e cancelamento, 2ª via da ATPV-e e do código de segurança); transferência de propriedade, comum, com troca de município e especial (DAP); transferência de jurisdição e mudança de município; 1ª licença; baixa e inclusão de alienação (gravame); cadastramento de placa de experiência ou fabricante; troca de placa e mudança para placa única; alteração de características, mudança de cor e transformação (categoria, combustível); 2ª via de CRV; atualização cadastral, acerto de dados e prontuário; remarcação de chassi, cadastramento e regularização de motor; baixa de veículo; recursos e protocolo de infrações.
- SAT (lista menor): emissão de CRLV; DUDA, boletos e guias; consulta e acompanhamento de processos; abertura de processo administrativo no SEI (encaminha à CSD); comunicação de venda; intenção de venda ATPV-e e 2ª via; transferência especial (DAP): T.P. especial, T.P. município especial, T.J. especial; licenciamento anual. Na produção de mai/2025 a mai/2026 as 60 SATs só registram esses códigos; os demais aparecem só nas CIRETRANs.
- Vistoria, prova e habilitação não aparecem como serviço de balcão da SAT/CIRETRAN nas fontes: quando existem no prédio, são marcadas como área própria (DRV, HAB, DIC) em "O que funciona nesta unidade?".
  Fontes: "Relatório executivo de levantamento organizacional - CIRETRANs e SATs" (CGIS, seção 2.1) e "Relatório de serviços SATs e CIRETRANs" (produção mai/2025 a mai/2026, códigos de serviço), em /mnt/project-files/knowledge/. Os de maior volume: intenção de venda (110 mil), T.J. especial, T.P. município especial, T.P. especial, comunicação de venda.

Pendências anteriores que entram junto
- Dica da busca citar o tipo; recarregar a Conferência mantendo a posição.
- Bairros "a validar" no Rio: U102, U106, U126, U128, U166.
