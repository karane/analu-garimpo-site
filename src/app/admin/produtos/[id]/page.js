import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { getPlatforms, canPublish, canShowImage, canShowVideo, canShowPrice } from "@/lib/platforms";
import { CATEGORIES, OFFICIAL, PRIORITY } from "@/lib/internal";
import { fmtDateTime, lastCheckMs } from "@/lib/admin-data";
import ProductForm from "@/components/admin/ProductForm";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { deleteProduct } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Produto · Painel Garimpo" };

const MSG = {
  1: "Confira o título e a foto (envie o arquivo ou use um endereço https).",
  link: "Link de afiliada inválido: use https, porta padrão, sem usuário/senha, e o domínio precisa estar entre os domínios permitidos cadastrados para a plataforma em Conformidade. Sem domínios cadastrados, nenhum link é aceito.",
  imagem: "Foto: marque a autorização de uso e informe a fonte/permissão da imagem.",
  video: "Vídeo: marque a autorização e informe a origem, o titular dos direitos e onde a autorização está registrada.",
  videofmt: "Vídeo: envie um arquivo MP4 pelo botão, ou cole o endereço direto de um .mp4 ou .webm (https). Links de YouTube, TikTok ou da página da loja não funcionam aqui.",
  cupom: "Cupom: use só letras, números, _ e - (de 2 a 30 caracteres). O restante do produto foi salvo.",
};

export default async function EditProduct({ params, searchParams }) {
  await requireAdmin();
  const { id } = await params;
  const { erro } = await searchParams;
  const isNew = id === "novo";
  const [p] = isNew ? [{}] : await query("SELECT * FROM products WHERE id = ?", [Number(id) || 0]);
  if (!p) return <div className="emp"><b>Produto não encontrado</b><Link href="/admin/produtos">Voltar para a biblioteca</Link></div>;

  const platforms = await getPlatforms();
  const flags = Object.fromEntries(Object.keys(STORES).map((s) => [s, {
    publishable: canPublish(platforms[s]), images: canShowImage(platforms[s]), videos: canShowVideo(platforms[s]), prices: canShowPrice(s, platforms[s]),
  }]));
  const prod = { ...p, checkedLabel: fmtDateTime(p.price_checked_at ? Date.parse(p.price_checked_at) : null) };

  return (
    <>
      <div className="adm-head">
        <div><h1>{isNew ? "Novo produto" : p.title}</h1><p>{isNew ? "Preencha o essencial; o resto pode ficar vazio." : `Produto #${p.id}${p.i_checked_at ? ` · última conferência ${fmtDateTime(lastCheckMs(p))}` : ""}`}</p></div>
        <div className="acts"><Link className="ab" href="/admin/produtos">← Biblioteca</Link></div>
      </div>
      <ProductForm p={prod} isNew={isNew} stores={STORES} flags={flags} categories={CATEGORIES} official={OFFICIAL} priority={PRIORITY} error={erro ? MSG[erro] || MSG[1] : null} />
      {!isNew && (
        <section className="card sec" style={{ marginTop: 16 }}>
          <header><div><h2>Zona de risco</h2><p className="subt">Excluir remove o produto e não pode ser desfeito. Para só retirar do site, desmarque &quot;Ativo&quot;.</p></div></header>
          <form action={deleteProduct}>
            <input type="hidden" name="id" value={p.id} />
            <ConfirmButton title="Excluir este produto?" message={`“${p.title}” será removido definitivamente. Os cliques já registrados deixam de ter produto associado.`} confirmLabel="Excluir definitivamente">Excluir produto</ConfirmButton>
          </form>
        </section>
      )}
    </>
  );
}
