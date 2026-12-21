# Como cadastrar uma oferta (painel, sem código)

Painel: http://localhost:3000/admin → **Produtos** → **Novo produto**.

1. **Título, loja e seu link de afiliada.** Cole o link exatamente como a loja gerou. Só você gera esses links. A loja precisa estar aprovada em **Conformidade** (hoje só a Shopee está).
2. **Categoria:** Casa, Skincare, Maquiagem, Cabelo ou Moda.
3. **Preço:** digite o preço, marque "preço verificado" e "conferi agora" (isso grava a data e a hora). O preço aparece no site com a data da conferência. Depois de 7 dias sem reconferir, o card continua no ar e mostra "Ver o preço de hoje". Preço antigo só aparece com prova.
4. **Detalhes da oferta:** cupom (opcional, vira botão de copiar), frete grátis, e **Oferta encerrada** (o card fica cinza, sem preço e sem botão de compra; nada é apagado).
5. **Foto:** botão de enviar arquivo (PNG, JPG ou WebP, até 5 MB), marque a autorização e informe a fonte. Foto da loja só aparece quando a permissão de imagens da loja estiver aprovada em Conformidade.
6. **Vídeo:** envie um MP4 vertical de 10 a 18 segundos. O painel avisa se estiver pesado (acima de 8 MB), longo ou curto demais, horizontal, ou sem início rápido. O limite máximo é 30 MB. A capa é gerada sozinha a partir do vídeo; se não conseguir, envie uma imagem. Clique em **Este vídeo é meu** para preencher a autorização.
7. **Destaque** e **ativo** para publicar. Clique em **Criar produto** ou **Salvar alterações**.

## Onde os arquivos ficam
Na pasta `media-store/` do projeto (fora do Git e fora da pasta pública). Eles são entregues pelo endereço `/midia/<código>`. O cadastro guarda só esse endereço. Para ligar um serviço gratuito de arquivos no futuro, troca-se apenas o "driver" em `src/lib/media-store.js`; as ofertas já cadastradas não precisam ser refeitas. Nenhuma conta em serviço externo foi criada.
O backup automático inclui `media-store/` (cópia com verificação de integridade). Os arquivos são nomeados pelo próprio conteúdo, então a mesma foto enviada duas vezes ocupa um lugar só. Para restaurar, informe também a pasta de destino das mídias (veja `docs/security/backup-recovery.md`).
