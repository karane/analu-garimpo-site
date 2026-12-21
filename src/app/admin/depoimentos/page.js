import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { saveTestimonial, deleteTestimonial } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Depoimentos · Painel Garimpo" };

export default async function Depoimentos({ searchParams }) {
  await requireAdmin();
  const { erro } = await searchParams;
  const list = await query("SELECT * FROM testimonials ORDER BY id DESC");
  return (
    <>
      <div className="adm-head"><div><h1>Depoimentos</h1><p>Só mensagens reais, de pessoas que <b>autorizaram</b> a publicação. Em prints, esconda telefone e sobrenome. Sem a autorização documentada, o depoimento não vai para o site.</p></div></div>
      {erro === "prova" && <div className="callout warn" role="alert"><Icon name="alert" /><span>Salvo como oculto: marque a autorização e indique onde ela está documentada.</span></div>}
      {erro === "1" && <div className="callout bad" role="alert"><Icon name="alert" /><span>Informe o nome e uma mensagem ou a URL do print (https).</span></div>}
      <section className="card sec">
        <header><div><h2>Novo depoimento</h2></div></header>
        <form action={saveTestimonial}>
          <div className="fgrid">
            <label className="fld"><span className="t">Nome (ou apelido) como aparece no site</span><input type="text" name="author" required maxLength={60} /></label>
            <label className="fld"><span className="t">URL do print (opcional, https)</span><input type="url" name="image_url" /></label>
            <label className="fld full"><span className="t">Mensagem (texto)</span><input type="text" name="message" maxLength={400} /></label>
            <label className="chk full"><input type="checkbox" name="consent" /><span>A pessoa autorizou a publicação</span></label>
            <label className="fld full"><span className="t">Onde a autorização está documentada (obrigatório)</span><input type="text" name="consent_proof" maxLength={300} /><small>Ex.: &quot;print da conversa de 10/12 guardado na pasta X&quot;.</small></label>
          </div>
          <div style={{ marginTop: 16 }}><SubmitButton pendingText="Adicionando…">Adicionar depoimento</SubmitButton></div>
        </form>
      </section>
      <section className="card">
        <div style={{ padding: "18px 20px 0" }}><h2>Cadastrados</h2></div>
        {list.length === 0 ? <div style={{ padding: 18 }}><div className="emp"><b>Nenhum depoimento ainda</b>Adicione apenas depoimentos reais e autorizados.</div></div> : (
          <div className="tw"><table className="tbl resp"><thead><tr><th>Autor</th><th>Mensagem</th><th>Situação</th><th></th></tr></thead>
            <tbody>{list.map((t) => (
              <tr key={t.id}><td><b>{t.author}</b></td><td>{t.message || "(print)"}</td>
                <td><span className={`chip ${t.active ? "ok" : ""}`}><span className="dot" />{t.active ? "no site" : "oculto"}</span></td>
                <td><form action={deleteTestimonial}><input type="hidden" name="id" value={t.id} />
                  <ConfirmButton className="ab sm danger" title="Apagar depoimento?" message={`O depoimento de ${t.author} será removido definitivamente.`} confirmLabel="Apagar">Apagar</ConfirmButton></form></td></tr>))}</tbody></table></div>)}
      </section>
    </>
  );
}
